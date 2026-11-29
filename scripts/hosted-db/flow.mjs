// D-081: orquestração das duas etapas do workflow de migrações controladas.
//   prevalidar: só leitura (papel de leitura). Confere entradas, projeto, CI, origem do commit, proteção do
//               ambiente de escrita, arquivos e sha256, marcador do ambiente, histórico remoto e dry-run.
//   aplicar:    roda SÓ depois da aprovação humana no ambiente de escrita. Repete todas as conferências,
//               faz backup verificado e criptografado, aplica sem --include-all e valida depois.
// As dependências externas (GitHub, identidade do destino) chegam por `deps`, para os testes usarem um
// banco descartável local; o ponto de entrada (run.mjs) sempre usa as reais.
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import {
  Blocked,
  bundleHash,
  checkDryRun,
  checkPassphrase,
  checkTargetIdentity,
  compareCounts,
  libpqEnv,
  newAdvisorIssues,
  parseInputs,
  planMigrations,
  sameList,
  sanitize,
  versionOf,
} from './lib.mjs';
import * as realTools from './tools.mjs';

const BACKUP_SCHEMAS = ['public', 'private', 'supabase_migrations'];

function ident(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

export function createReporter(write = () => {}) {
  const lines = [];
  return {
    lines,
    line(text) {
      lines.push(text);
      write(text);
    },
  };
}

async function readMigrationFiles(dir) {
  const names = (await readdir(dir)).filter((n) => !n.startsWith('.')).sort();
  const files = [];
  for (const name of names) {
    const info = await stat(join(dir, name));
    if (!info.isFile())
      throw new Blocked(
        `supabase/migrations do commit contém algo que não é arquivo: ${name}`,
      );
    files.push({ name, content: await readFile(join(dir, name)) });
  }
  return files;
}

async function dbState(tools, dbUrl) {
  const [[hasMarker, hasHistory]] = await tools.query(
    dbUrl,
    "select (to_regclass('private.environment_marker') is not null)::text, (to_regclass('supabase_migrations.schema_migrations') is not null)::text",
  );
  const marker =
    hasMarker === 'true'
      ? ((
          await tools.query(
            dbUrl,
            'select kind::text from private.environment_marker',
          )
        )[0]?.[0] ?? '')
      : '';
  const versions =
    hasHistory === 'true'
      ? (
          await tools.query(
            dbUrl,
            'select version from supabase_migrations.schema_migrations order by version',
          )
        ).map((r) => r[0])
      : [];
  return { marker, versions };
}

async function tablesIn(tools, dbUrl, schemas) {
  const list = schemas.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
  const rows = await tools.query(
    dbUrl,
    `select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in (${list}) order by 1, 2`,
  );
  return rows.map(([schema, table]) => ({ schema, table }));
}

async function existingSchemas(tools, dbUrl, candidates) {
  const list = candidates.map((s) => `'${s}'`).join(',');
  return (
    await tools.query(
      dbUrl,
      `select nspname from pg_namespace where nspname in (${list}) order by 1`,
    )
  ).map((r) => r[0]);
}

async function rowCounts(tools, dbUrl, tables) {
  const counts = new Map();
  if (!tables.length) return counts;
  // Uma consulta só, para todas as contagens saírem do mesmo instante.
  const sql = tables
    .map(
      ({ schema, table }) =>
        `select '${`${schema}.${table}`.replace(/'/g, "''")}', count(*) from ${ident(schema)}.${ident(table)}`,
    )
    .join(' union all ');
  for (const [key, value] of await tools.query(dbUrl, sql))
    counts.set(key, Number(value));
  return counts;
}

async function publicTablesWithoutRls(tools, dbUrl) {
  return (
    await tools.query(
      dbUrl,
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity order by 1`,
    )
  ).map((r) => r[0]);
}

async function advisors(tools, ctx, dbUrl) {
  const result = await tools.supabase(
    [
      'db',
      'advisors',
      `--remote=${dbUrl}`,
      '--type',
      'security',
      '--level',
      'warn',
    ],
    {
      workdir: ctx.workdir,
    },
  );
  if (!result.json || result.json._tag === 'Error')
    throw new Error(
      `advisors de segurança falharam: ${sanitize(result.json?.error?.message ?? result.stderr, ctx.secrets)}`,
    );
  return result.json.results ?? [];
}

async function dryRun(tools, ctx, dbUrl) {
  const result = await tools.supabase(
    ['db', 'push', `--remote=${dbUrl}`, '--dry-run', '--skip-vault', '--yes'],
    {
      workdir: ctx.workdir,
    },
  );
  return result.json;
}

// Conferências comuns às duas etapas. Devolve o estado lido do banco.
export async function preflight(ctx, { dbUrl, role }) {
  const { report, deps } = ctx;
  const tools = deps.tools ?? realTools;
  const inputs = parseInputs(ctx.inputs);
  report.line(
    `- Projeto: \`${inputs.projectRef}\` · commit \`${inputs.commitSha}\``,
  );
  report.line(
    `- Migrações aprovadas: ${inputs.migrations.map((m) => `\`${m}\``).join(', ')}`,
  );

  if (!ctx.configuredRef)
    throw new Blocked(
      'O ambiente não tem a variável SUPABASE_PROJECT_REF configurada.',
    );
  if (inputs.projectRef !== ctx.configuredRef)
    throw new Blocked(
      'O projeto informado não é o projeto autorizado deste ambiente.',
    );
  const target = (deps.checkTarget ?? checkTargetIdentity)(
    dbUrl,
    inputs.projectRef,
  );
  if (target.errors.length) throw new Blocked(target.errors);
  report.line(
    `- ✅ Conexão do ambiente aponta para o projeto autorizado (papel \`${target.role}\`).`,
  );

  const gh = deps.github;
  let ghErrors;
  let envCheck;
  try {
    ghErrors = [
      ...(await gh.repositoryIsPublic()),
      ...(await gh.checkCi(inputs.commitSha)),
      ...(await gh.checkProvenance(inputs.commitSha)),
    ];
    envCheck = await gh.checkEnvironment(ctx.writeEnvironment);
  } catch (error) {
    // Falha fechada: sem confirmar CI, origem e proteção, não segue.
    throw new Blocked(
      `Não foi possível conferir no GitHub (${sanitize(error.message, ctx.secrets)}).`,
    );
  }
  ghErrors.push(...envCheck.errors);
  if (ghErrors.length) throw new Blocked(ghErrors);
  report.line(
    '- ✅ CI do commit exato verde (`quality` e `banco-api-e2e`); commit revisado deste repositório.',
  );
  report.line(
    `- ✅ Ambiente \`${ctx.writeEnvironment}\` exige aprovação de: ${envCheck.reviewers.join(', ')}; só a branch main; sem exceção para administradores.`,
  );
  if (envCheck.preventSelf)
    report.line(
      '- ⚠️ "Prevent self-review" está ligado: quem dispara não consegue aprovar a própria execução.',
    );

  const files = await readMigrationFiles(ctx.migrationsDir);
  const expectedFiles = inputs.migrations
    .map((name) => files.find((f) => f.name === name))
    .filter(Boolean);
  if (expectedFiles.length !== inputs.migrations.length)
    throw new Blocked(
      `Arquivos aprovados que não existem no commit: ${inputs.migrations.filter((n) => !files.some((f) => f.name === n)).join(', ')}.`,
    );
  const hash = bundleHash(expectedFiles);
  if (hash !== inputs.bundleSha256)
    throw new Blocked(
      `O sha256 dos arquivos no commit (${hash}) é diferente do aprovado. Nada foi feito.`,
    );
  report.line('- ✅ sha256 dos arquivos aprovados confere.');

  const state = await dbState(tools, dbUrl);
  if (state.marker !== ctx.expectedKind)
    throw new Blocked(
      `O banco se declara "${state.marker || 'sem marcador'}", mas este ambiente espera "${ctx.expectedKind}".`,
    );
  report.line(`- ✅ Marcador do banco: \`${state.marker}\`.`);

  const plan = planMigrations({
    localFiles: files.map((f) => f.name),
    remoteVersions: state.versions,
    expected: inputs.migrations,
  });
  if (plan.errors.length) throw new Blocked(plan.errors);
  report.line(
    `- ✅ Histórico remoto: ${state.versions.length} migrações, última \`${plan.lastRemote || '-'}\`; pendentes = aprovadas.`,
  );

  const dry = checkDryRun(await dryRun(tools, ctx, dbUrl), inputs.migrations);
  if (dry.length) throw new Blocked(dry);
  report.line(
    `- ✅ Simulação (dry-run, papel ${role}) listou exatamente os arquivos aprovados, sem --include-all.`,
  );
  return { inputs, state, tools };
}

export async function prevalidate(ctx) {
  ctx.report.line('### Pré-validação (somente leitura)');
  const { tools } = await preflight(ctx, {
    dbUrl: ctx.dbUrl,
    role: 'de leitura',
  });
  try {
    const issues = await advisors(tools, ctx, ctx.dbUrl);
    ctx.report.line(
      `- ℹ️ Advisors de segurança agora: ${issues.length} aviso(s).`,
    );
  } catch (error) {
    ctx.report.line(
      `- ℹ️ Advisors não puderam rodar com o papel de leitura (${sanitize(error.message, ctx.secrets)}); rodam de novo na aplicação.`,
    );
  }
  ctx.report.line('- **Pré-validação aprovada.** Nada foi alterado no banco.');
}

async function backup(ctx, tools, dbUrl) {
  const { report } = ctx;
  await rm(ctx.backupDir, { recursive: true, force: true });
  await mkdir(ctx.backupDir, { recursive: true });
  const appSchemas = await existingSchemas(tools, dbUrl, BACKUP_SCHEMAS);
  if (!appSchemas.includes('public'))
    throw new Blocked('O banco não tem o esquema public.');
  const [hasAuth] = await existingSchemas(tools, dbUrl, ['auth']);
  const appTables = await tablesIn(tools, dbUrl, appSchemas);
  const authTables = hasAuth ? await tablesIn(tools, dbUrl, ['auth']) : [];
  const allTables = [...appTables, ...authTables];
  const before = await rowCounts(tools, dbUrl, allTables);

  const dumps = [
    {
      file: 'app.dump',
      args: ['--format=custom', ...appSchemas.flatMap((s) => ['--schema', s])],
      label: 'esquema e dados do aplicativo',
    },
  ];
  if (hasAuth)
    dumps.push({
      file: 'auth-dados.dump',
      args: ['--format=custom', '--data-only', '--schema', 'auth'],
      label: 'dados das contas (auth)',
    });
  for (const dump of dumps) {
    const result = await tools.pg(
      'pg_dump',
      [...dump.args, '--file', `/work/${dump.file}`],
      { dbUrl, workDir: ctx.backupDir },
    );
    if (result.code !== 0)
      throw new Blocked(
        `O backup (${dump.label}) falhou e nada foi aplicado: ${sanitize(result.stderr, ctx.secrets)}`,
      );
  }
  const afterDump = await rowCounts(tools, dbUrl, allTables);
  if (compareCounts(before, afterDump).length)
    throw new Blocked(
      'Os dados mudaram durante o backup (uso do site no mesmo momento). Nada foi aplicado; tente de novo.',
    );

  const inDumps = new Map();
  for (const dump of dumps)
    for (const [key, value] of await tools.countRowsInDump(
      ctx.backupDir,
      dump.file,
    ))
      inDumps.set(key, value);
  const missing = compareCounts(before, inDumps);
  if (missing.length)
    throw new Blocked(
      `O backup não confere com o banco em ${missing.length} tabela(s): ${missing.slice(0, 5).join(', ')}. Nada foi aplicado.`,
    );
  report.line(
    `- ✅ Backup conferido: ${allTables.length} tabelas, contagem de linhas idêntica ao banco (esquemas ${[...appSchemas, ...(hasAuth ? ['auth (dados)'] : [])].join(', ')}).`,
  );

  const manifest = {
    criado_em: new Date().toISOString(),
    commit: ctx.inputs.commitSha,
    arquivos: [],
  };
  for (const dump of dumps) {
    const plain = join(ctx.backupDir, dump.file);
    const encrypted = `${plain}.gpg`;
    const plainHash = await tools.fileSha256(plain);
    await tools.encryptFile(plain, encrypted, ctx.passphrase);
    if ((await tools.decryptedSha256(encrypted, ctx.passphrase)) !== plainHash)
      throw new Blocked(
        'O backup criptografado não decifra para o mesmo conteúdo. Nada foi aplicado.',
      );
    await rm(plain, { force: true });
    manifest.arquivos.push({
      arquivo: `${dump.file}.gpg`,
      conteudo: dump.label,
      sha256_decifrado: plainHash,
      sha256_cifrado: await tools.fileSha256(encrypted),
      bytes: (await stat(encrypted)).size,
    });
  }
  await writeFile(
    join(ctx.backupDir, 'manifesto.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  report.line(
    '- ✅ Backup criptografado (AES-256) e decifrado de volta para conferência; o arquivo aberto foi apagado.',
  );
  return { before, allTables };
}

export async function apply(ctx) {
  const { report } = ctx;
  report.line('### Aplicação (depois da aprovação humana)');
  const passErrors = checkPassphrase(ctx.passphrase);
  if (passErrors.length) throw new Blocked(passErrors);
  const { inputs, state, tools } = await preflight(ctx, {
    dbUrl: ctx.dbUrl,
    role: 'de escrita',
  });
  const advisorsBefore = await advisors(tools, ctx, ctx.dbUrl);
  const noRlsBefore = await publicTablesWithoutRls(tools, ctx.dbUrl);
  const { before, allTables } = await backup(ctx, tools, ctx.dbUrl);

  report.line('- ⏳ Aplicando as migrações aprovadas…');
  const pushed = await tools.supabase(
    ['db', 'push', `--remote=${ctx.dbUrl}`, '--skip-vault', '--yes'],
    {
      workdir: ctx.workdir,
    },
  );
  if (pushed.code !== 0 || !pushed.json || pushed.json._tag === 'Error') {
    const after = await dbState(tools, ctx.dbUrl).catch(() => null);
    const changed = after
      ? after.versions.filter((v) => !state.versions.includes(v))
      : null;
    throw new Error(
      `A aplicação falhou: ${sanitize(pushed.json?.error?.message ?? pushed.stderr, ctx.secrets)}\n` +
        (changed === null
          ? 'Não foi possível ler o histórico depois da falha: siga a recuperação do caso C.'
          : changed.length
            ? `Entraram no histórico antes da falha: ${changed.join(', ')}. Siga a recuperação do caso C.`
            : 'Nenhuma migração entrou no histórico (a transação desfez a que falhou). Siga a recuperação do caso B.'),
    );
  }
  if (
    !sameList(
      (pushed.json.migrations ?? []).map((m) => String(m).split('/').pop()),
      inputs.migrations,
    )
  )
    throw new Error(
      'A CLI aplicou uma lista diferente da aprovada. Siga a recuperação do caso C.',
    );
  report.line('- ✅ Migrações aplicadas.');

  await tools.query(ctx.dbUrl, "notify pgrst, 'reload schema'");
  report.line('- ✅ API avisada para recarregar o esquema.');

  const problems = [];
  const after = await dbState(tools, ctx.dbUrl);
  const expectedHistory = [
    ...state.versions,
    ...inputs.migrations.map(versionOf),
  ].sort();
  if (!sameList(after.versions, expectedHistory))
    problems.push(
      'o histórico de migrações não é exatamente o anterior mais as aprovadas',
    );
  if (after.marker !== state.marker)
    problems.push('o marcador do ambiente mudou');
  const dry = await dryRun(tools, ctx, ctx.dbUrl);
  if (!dry || dry._tag === 'Error' || (dry.migrations ?? []).length)
    problems.push('ainda há migração pendente depois da aplicação');
  const afterCounts = await rowCounts(tools, ctx.dbUrl, allTables);
  // O histórico de migrações cresce de propósito (conferido acima); as outras tabelas não podem mudar.
  const changedTables = compareCounts(before, afterCounts).filter(
    (t) => t !== 'supabase_migrations.schema_migrations',
  );
  if (changedTables.length)
    problems.push(`a contagem de linhas mudou em: ${changedTables.join(', ')}`);
  const noRlsAfter = await publicTablesWithoutRls(tools, ctx.dbUrl);
  const newNoRls = noRlsAfter.filter((t) => !noRlsBefore.includes(t));
  if (newNoRls.length)
    problems.push(
      `tabela(s) nova(s) em public sem RLS: ${newNoRls.join(', ')}`,
    );
  const newIssues = newAdvisorIssues(
    advisorsBefore,
    await advisors(tools, ctx, ctx.dbUrl),
  );
  if (newIssues.length)
    problems.push(
      `advisors de segurança novos: ${newIssues.map((i) => `${i.name} (${i.metadata?.schema ?? ''}.${i.metadata?.name ?? ''})`).join(', ')}`,
    );
  if (problems.length)
    throw new Error(
      `Aplicada, mas a validação posterior falhou: ${problems.join('; ')}. Siga a recuperação do caso D.`,
    );
  report.line(
    `- ✅ Validação posterior: histórico = anterior + aprovadas (${after.versions.length}); nada pendente; contagens iguais em ${allTables.length} tabelas; nenhuma tabela nova sem RLS; nenhum advisor de segurança novo.`,
  );
  report.line(
    '- **Concluído.** Nenhum merge ou publicação do site foi feito por este fluxo.',
  );
}

export function secretsOf(...values) {
  const out = [];
  for (const value of values) {
    if (!value) continue;
    out.push(value);
    try {
      out.push(...libpqEnv(value).secrets);
    } catch {
      // não é URL: já entrou como está
    }
  }
  return [...new Set(out)].filter((v) => v.length >= 4);
}
