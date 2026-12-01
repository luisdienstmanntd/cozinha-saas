// D-081: orquestração das etapas do workflow de migrações controladas.
//   prevalidar:      só leitura (papel de leitura). Confere entradas, projeto, TLS, tag de liberação, CI, origem
//                    do commit, proteção do ambiente de escrita, arquivos e sha256, marcador do ambiente,
//                    histórico remoto (versão, nome e conteúdo) e dry-run.
//   backup:          depois da aprovação humana. Repete as conferências e produz o backup verificado e criptografado.
//   conferirBackup:  depois do upload do artefato. Baixa o artefato do GitHub e compara com o manifesto.
//   aplicar:         só com backup íntegro, fresco, do mesmo commit e comprovadamente preservado. Aplica sem
//                    --include-all e valida depois.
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
  RETENTION_DAYS,
  Safe,
  bundleHash,
  checkAppliedMatchesCommit,
  checkDryRun,
  checkManifest,
  checkManifestPublic,
  checkPassphrase,
  checkTargetIdentity,
  checkTlsUrl,
  compareCounts,
  describeError,
  diagnose,
  libpqEnv,
  newAdvisorIssues,
  parseInputs,
  planMigrations,
  sameList,
  sanitize,
  splitSchemas,
  tablesInToc,
  versionOf,
} from './lib.mjs';
import {
  EXTENSIONS_SQL,
  checkTextQuery,
  SEARCH_PATH_SQL,
  readCatalog,
} from './catalog.mjs';
import * as realTools from './tools.mjs';

const MANIFEST = 'manifesto.json';
const COUNTS = 'estado-contagens.json';
const PRESERVED = 'estado-preservado.json';
const CATALOG = 'estado-catalogo.json';
export const CHECK_TEXTS = 'estado-textos-check.json';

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

function parseStatements(text) {
  try {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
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
  const applied =
    hasHistory === 'true'
      ? (
          await tools.query(
            dbUrl,
            "select version, coalesce(name, ''), coalesce(array_to_json(statements)::text, 'null') from supabase_migrations.schema_migrations order by version",
          )
        ).map(([version, name, json]) => ({
          version,
          name,
          statements: parseStatements(json),
        }))
      : [];
  return { marker, applied, versions: applied.map((r) => r.version) };
}

async function tablesIn(queryFn, schemas) {
  const list = schemas.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
  const rows = await queryFn(
    `select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname in (${list}) order by 1, 2`,
  );
  return rows.map(([schema, table]) => ({ schema, table }));
}

async function rowCounts(queryFn, tables) {
  const counts = new Map();
  if (!tables.length) return counts;
  // Uma consulta só, para todas as contagens saírem do mesmo instante.
  const sql = tables
    .map(
      ({ schema, table }) =>
        `select '${`${schema}.${table}`.replace(/'/g, "''")}', count(*) from ${ident(schema)}.${ident(table)}`,
    )
    .join(' union all ');
  for (const [key, value] of await queryFn(sql)) counts.set(key, Number(value));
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
    throw new Safe(
      `advisors de segurança falharam: ${diagnose(result.json?.error?.message ?? result.stderr)}`,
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
  if (!ctx.allowInsecureTls) {
    const tlsErrors = checkTlsUrl(dbUrl);
    if (tlsErrors.length) throw new Blocked(tlsErrors);
    report.line(
      '- ✅ TLS com verificação da identidade do servidor (certificado da autoridade fixado).',
    );
  }
  if (ctx.release)
    report.line(
      `- Liberação: \`${ctx.release.ref}\` · código do fluxo \`${ctx.fingerprint ?? 'n/d'}\``,
    );

  const gh = deps.github;
  let ghErrors;
  let envCheck;
  let rulesetCheck;
  try {
    ghErrors = [
      ...(await gh.repositoryIsPublic()),
      ...(await gh.checkRelease(ctx.release)),
      ...(await gh.checkCi(inputs.commitSha)),
      ...(await gh.checkProvenance(inputs.commitSha)),
    ];
    envCheck = await gh.checkEnvironment(ctx.writeEnvironment);
    rulesetCheck = await gh.checkTagRuleset({
      confirmedManually: ctx.tagsConfirmed === true,
    });
  } catch (error) {
    // Falha fechada: sem confirmar CI, origem e proteção, não segue.
    throw new Blocked(
      `Não foi possível conferir no GitHub (${sanitize(error.message, ctx.secrets)}).`,
    );
  }
  ghErrors.push(...envCheck.errors, ...rulesetCheck.errors);
  if (ghErrors.length) throw new Blocked(ghErrors);
  for (const warning of rulesetCheck.warnings)
    report.line(`- ⚠️ ${sanitize(warning, ctx.secrets)}`);
  report.line(
    '- ✅ CI do commit exato verde (`quality` e `banco-api-e2e`); commit revisado deste repositório.',
  );
  report.line(
    `- ✅ Ambiente \`${ctx.writeEnvironment}\` exige aprovação de: ${envCheck.reviewers.join(', ')}; só tags de liberação; sem exceção para administradores.`,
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
  const applied = checkAppliedMatchesCommit({
    remote: state.applied,
    local: files.map((f) => ({
      name: f.name,
      content: f.content.toString('utf8'),
    })),
  });
  if (applied.errors.length) throw new Blocked(applied.errors);
  for (const warning of applied.warnings) report.line(`- ⚠️ ${warning}`);
  report.line(
    '- ✅ Nome e conteúdo das migrações já aplicadas conferem com os arquivos deste commit.',
  );

  if (ctx.skipCli) {
    report.line(
      '- ℹ️ A CLI do Supabase não é usada neste caminho (ensaio): a lista de pendentes foi conferida pelo histórico.',
    );
  } else {
    const dry = checkDryRun(await dryRun(tools, ctx, dbUrl), inputs.migrations);
    if (dry.length) throw new Blocked(dry);
    report.line(
      `- ✅ Simulação (dry-run, papel ${role}) listou exatamente os arquivos aprovados, sem --include-all.`,
    );
  }
  return { inputs, state, tools, files };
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
      `- ℹ️ Advisors não puderam rodar com o papel de leitura (${describeError(error, ctx.secrets)}); rodam de novo na aplicação.`,
    );
  }
  ctx.report.line('- **Pré-validação aprovada.** Nada foi alterado no banco.');
}

function asBlocked(error, text) {
  if (error instanceof Blocked) return error;
  return new Blocked(`${text}: ${describeError(error)}`);
}

// Esquemas administrados pelo Supabase que têm dados que o pg_dump do aplicativo NÃO leva. Só contagem.
const UNCOVERED_COUNTS = [
  [
    'storage',
    'objects',
    'arquivo(s) no Storage (só os metadados estariam no banco; os arquivos não entram no backup)',
  ],
  ['vault', 'secrets', 'segredo(s) no Vault (não entram no backup)'],
  ['cron', 'job', 'tarefa(s) do pg_cron (não entram no backup)'],
];

// Etapa 2 (depois da aprovação): repete as conferências e produz o backup. Qualquer falha aqui acontece
// ANTES de qualquer alteração e impede a etapa seguinte. Tudo que é lido do banco (listas, contagens,
// catálogo) e os dois pg_dump usam O MESMO snapshot exportado por uma sessão somente leitura: o backup, as
// contagens e a impressão do catálogo descrevem o mesmo instante, então mudança por concorrência (uso do site
// durante o backup) não pode aparecer como diferença nem como "recuperação válida".
export async function backupPhase(ctx) {
  const { report } = ctx;
  const ensaio = ctx.operation === 'ensaio';
  report.line(
    ensaio ? '### Backup (ensaio)' : '### Backup (antes da aplicação)',
  );
  const passErrors = checkPassphrase(ctx.passphrase);
  if (passErrors.length) throw new Blocked(passErrors);
  const { state, tools } = await preflight(ctx, {
    dbUrl: ctx.dbUrl,
    role: 'de escrita',
  });
  await rm(ctx.backupDir, { recursive: true, force: true });
  await mkdir(ctx.backupDir, { recursive: true });
  const dumpFiles = [];
  let snap;
  try {
    snap = await tools.openSnapshot(ctx.dbUrl);
    report.line(
      '- ✅ Sessão somente leitura com snapshot exportado: dump, contagens e catálogo saem do mesmo instante.',
    );
    const all = (
      await snap.query('select nspname from pg_namespace order by 1')
    ).map((r) => r[0]);
    const { app, managed } = splitSchemas(all);
    if (!app.includes('public'))
      throw new Blocked('O banco não tem o esquema public.');
    const hasAuth = managed.includes('auth');
    const appTables = await tablesIn(snap.query, app);
    const authTables = hasAuth ? await tablesIn(snap.query, ['auth']) : [];
    const allTables = [...appTables, ...authTables];
    const before = await rowCounts(snap.query, allTables);
    // O catálogo cobre os esquemas do aplicativo e, quando existe, o auth (estrutura de contas).
    const catalogSchemas = hasAuth ? [...app, 'auth'] : app;
    const catalog = await readCatalog(snap.query, catalogSchemas);
    // Textos das CHECKs: só o ENSAIO precisa deles (prova de equivalência na restauração); a aplicação não os coleta.
    const checkEvidence = ensaio
      ? {
          search_path: (await snap.query(SEARCH_PATH_SQL))[0][0],
          checks: Object.fromEntries(
            await snap.query(checkTextQuery(catalogSchemas)),
          ),
        }
      : null;
    const extensions = await snap.query(EXTENSIONS_SQL);
    const [[serverVersion]] = await snap.query(
      "select current_setting('server_version_num')",
    );

    const uncovered = managed.filter((s) => s !== 'auth');
    report.line(
      `- ℹ️ Cobertura do backup: esquemas do aplicativo (${app.join(', ')}) com estrutura, dados e permissões; contas (auth) com estrutura e dados. NÃO entram: ${uncovered.length ? uncovered.join(', ') : 'nenhum esquema administrado encontrado'}, configurações do projeto, papéis e senhas, chaves, e-mail e provedores de login.`,
    );
    for (const [schema, table, label] of UNCOVERED_COUNTS) {
      if (!managed.includes(schema)) continue;
      try {
        const [[n]] = await snap.query(
          `select count(*) from ${ident(schema)}.${ident(table)}`,
        );
        if (Number(n) > 0) report.line(`- ⚠️ ${n} ${label}.`);
      } catch {
        report.line(
          `- ⚠️ Não foi possível contar ${schema}.${table}; confira à mão.`,
        );
      }
    }

    const snapshotArg = `--snapshot=${snap.id}`;
    const dumps = [
      {
        file: 'app.dump',
        args: [
          '--format=custom',
          snapshotArg,
          ...app.flatMap((s) => ['--schema', s]),
        ],
        label: 'esquema e dados do aplicativo',
      },
    ];
    if (hasAuth)
      dumps.push({
        file: 'auth-dados.dump',
        args: ['--format=custom', snapshotArg, '--schema', 'auth'],
        label: 'contas (auth): estrutura e dados',
      });
    for (const dump of dumps) {
      dumpFiles.push(join(ctx.backupDir, dump.file));
      const result = await tools.pg(
        'pg_dump',
        [...dump.args, '--file', `/work/${dump.file}`],
        { dbUrl: ctx.dbUrl, workDir: ctx.backupDir },
      );
      if (result.code !== 0)
        throw new Blocked(
          `O backup (${dump.label}) falhou e nada foi aplicado: ${diagnose(result.stderr)}`,
        );
    }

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
    const toc = tablesInToc(await tools.listDump(ctx.backupDir, 'app.dump'));
    const notInToc = appTables
      .map((t) => `${t.schema}.${t.table}`)
      .filter((name) => !toc.has(name));
    if (notInToc.length)
      throw new Blocked(
        `O sumário do backup não lista ${notInToc.length} tabela(s) do aplicativo: ${notInToc.slice(0, 5).join(', ')}. Nada foi aplicado.`,
      );
    report.line(
      `- ✅ Backup conferido: ${allTables.length} tabelas, contagem de linhas idêntica ao banco (mesmo snapshot) e sumário completo.`,
    );

    const manifest = {
      criado_em: new Date().toISOString(),
      commit: ctx.inputs.commitSha,
      operacao: ensaio ? 'ensaio' : 'aplicacao',
      esquemas_do_aplicativo: app,
      esquemas_fora_do_backup: uncovered,
      arquivos: [],
    };
    for (const dump of dumps) {
      const plain = join(ctx.backupDir, dump.file);
      const encrypted = `${plain}.gpg`;
      dumpFiles.push(encrypted);
      const plainHash = await tools.fileSha256(plain);
      await tools.encryptFile(plain, encrypted, ctx.passphrase);
      if (
        (await tools.decryptedSha256(encrypted, ctx.passphrase)) !== plainHash
      )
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
    // O repositório é público e o manifesto vai no artefato: só nomes de arquivo e de esquema, hashes,
    // tamanhos e o commit. Qualquer outra coisa bloqueia antes de existir qualquer upload.
    const publicErrors = checkManifestPublic(manifest);
    if (publicErrors.length) throw new Blocked(publicErrors);
    await writeFile(
      join(ctx.backupDir, MANIFEST),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    // Contagens e catálogo ficam só no executor (não vão para o artefato): servem para provar, na aplicação,
    // que o banco ainda é o mesmo do backup e, no ensaio, que a restauração é equivalente à origem.
    await writeFile(
      join(ctx.backupDir, COUNTS),
      JSON.stringify({
        tabelas: allTables,
        contagens: Object.fromEntries(before),
        historico: state.versions,
      }),
    );
    await writeFile(
      join(ctx.backupDir, CATALOG),
      JSON.stringify({
        esquemas: catalogSchemas,
        catalogo: catalog,
        extensoes: extensions.map(([name, schema]) => ({ name, schema })),
        servidor: serverVersion,
      }),
    );
    if (checkEvidence)
      // Só o dono lê (0600); fica no executor, fora do artefato (o upload só leva *.gpg e o manifesto).
      await writeFile(
        join(ctx.backupDir, CHECK_TEXTS),
        JSON.stringify(checkEvidence),
        {
          mode: 0o600,
        },
      );
    report.line(
      '- ✅ Backup criptografado (AES-256) e decifrado de volta para conferência; o arquivo aberto foi apagado. Falta preservar (upload) e conferir o artefato antes de seguir.',
    );
  } catch (error) {
    throw asBlocked(error, 'O backup falhou e nada foi aplicado');
  } finally {
    for (const file of dumpFiles)
      if (file.endsWith('.dump')) await rm(file, { force: true });
    if (snap) await snap.close().catch(() => {});
  }
}

async function gpgHashes(dir) {
  const hashes = new Map();
  for (const name of await readdir(dir))
    if (name.endsWith('.gpg'))
      hashes.set(name, await realTools.fileSha256(join(dir, name)));
  return hashes;
}

// Etapa 3 (depois do upload): baixa o artefato pelo GitHub e compara com o manifesto local. Só então grava o
// marcador que libera a aplicação.
export async function verifyPreserved(ctx) {
  const { report, deps } = ctx;
  const tools = deps.tools ?? realTools;
  report.line('### Conferência do backup preservado');
  let manifest;
  try {
    manifest = JSON.parse(
      await readFile(join(ctx.backupDir, MANIFEST), 'utf8'),
    );
  } catch {
    throw new Blocked(
      'Sem manifesto local do backup: a etapa de backup não terminou.',
    );
  }
  // O manifesto declara para que serve o backup; um backup de ensaio nunca vale para a aplicação, e vice-versa.
  const operation = ctx.operation === 'ensaio' ? 'ensaio' : 'aplicacao';
  if (manifest.operacao !== operation)
    throw new Blocked(
      `O manifesto é de "${String(manifest.operacao ?? 'sem operação')}", mas esta etapa exige um backup de "${operation}". Nada será aplicado.`,
    );
  if (!/^\d+$/.test(String(ctx.artifactId ?? '')))
    throw new Blocked(
      'O upload do backup não devolveu identificador de artefato: o backup NÃO foi preservado. Nada será aplicado.',
    );
  let hashes;
  try {
    hashes = await tools.zipHashes(
      await deps.github.downloadArtifact(ctx.artifactId),
    );
  } catch (error) {
    throw new Blocked(
      `Não foi possível baixar o backup preservado (${sanitize(error.message, ctx.secrets)}). Nada será aplicado.`,
    );
  }
  const manifestHash = await tools.fileSha256(join(ctx.backupDir, MANIFEST));
  const errors = [];
  if (hashes.get(MANIFEST) !== manifestHash)
    errors.push('O manifesto preservado difere do manifesto local.');
  const actual = new Map([...hashes].filter(([name]) => name !== MANIFEST));
  errors.push(
    ...checkManifest({
      manifest,
      actual,
      commit: ctx.inputs.commitSha,
      now: Date.now(),
      required: ['app.dump.gpg'],
    }),
  );
  if (errors.length) throw new Blocked(errors);
  await writeFile(
    join(ctx.backupDir, PRESERVED),
    JSON.stringify({
      artefato: String(ctx.artifactId),
      operacao: operation,
      manifesto_sha256: manifestHash,
      conferido_em: new Date().toISOString(),
    }),
  );
  report.line(
    `- ✅ Artefato ${ctx.artifactId} baixado de volta do GitHub: arquivos e manifesto idênticos aos locais. Backup preservado por ${RETENTION_DAYS[operation]} dias (retenção do artefato).`,
  );
}

// Etapa 4: só aplica com backup íntegro, fresco, do mesmo commit e comprovadamente preservado.
export async function applyPhase(ctx) {
  const { report } = ctx;
  report.line('### Aplicação');
  let manifest;
  let saved;
  let preserved;
  try {
    manifest = JSON.parse(
      await readFile(join(ctx.backupDir, MANIFEST), 'utf8'),
    );
    saved = JSON.parse(await readFile(join(ctx.backupDir, COUNTS), 'utf8'));
    preserved = JSON.parse(
      await readFile(join(ctx.backupDir, PRESERVED), 'utf8'),
    );
  } catch {
    throw new Blocked(
      'Não há backup verificado e preservado neste executor (manifesto, contagens ou conferência do artefato ausentes). Nada foi aplicado.',
    );
  }
  // Só um backup feito PARA a aplicação, conferido PARA a aplicação, libera a aplicação: nunca o do ensaio.
  if (manifest.operacao !== 'aplicacao' || preserved.operacao !== 'aplicacao')
    throw new Blocked(
      `O backup preservado não é de uma aplicação (manifesto: "${String(manifest.operacao ?? 'sem operação')}", conferência: "${String(preserved.operacao ?? 'sem operação')}"): um backup de ensaio nunca libera a aplicação. Nada foi aplicado.`,
    );
  const manifestHash = await realTools.fileSha256(
    join(ctx.backupDir, MANIFEST),
  );
  if (preserved.manifesto_sha256 !== manifestHash || !preserved.artefato)
    throw new Blocked(
      'A conferência do artefato não corresponde ao manifesto atual. Nada foi aplicado.',
    );
  const backupErrors = checkManifest({
    manifest,
    actual: await gpgHashes(ctx.backupDir),
    commit: ctx.inputs.commitSha,
    now: Date.now(),
    required: ['app.dump.gpg'],
  });
  if (backupErrors.length) throw new Blocked(backupErrors);
  report.line(
    `- ✅ Backup local íntegro, de hoje, do mesmo commit e preservado no artefato ${preserved.artefato}.`,
  );

  const { inputs, state, tools } = await preflight(ctx, {
    dbUrl: ctx.dbUrl,
    role: 'de escrita',
  });
  if (!sameList(saved.historico, state.versions))
    throw new Blocked(
      'O histórico de migrações mudou depois do backup. Nada foi aplicado; refaça desde o backup.',
    );
  const tables = saved.tabelas;
  const before = new Map(Object.entries(saved.contagens));
  const nowCounts = await rowCounts(
    (sql) => tools.query(ctx.dbUrl, sql),
    tables,
  );
  if (compareCounts(before, nowCounts).length)
    throw new Blocked(
      'Os dados mudaram depois do backup. Nada foi aplicado; refaça desde o backup para que ele reflita o banco.',
    );
  const advisorsBefore = await advisors(tools, ctx, ctx.dbUrl);
  const noRlsBefore = await publicTablesWithoutRls(tools, ctx.dbUrl);

  report.line('- ⏳ Aplicando as migrações aprovadas…');
  const pushed = await tools.supabase(
    ['db', 'push', `--remote=${ctx.dbUrl}`, '--skip-vault', '--yes'],
    { workdir: ctx.workdir },
  );
  if (pushed.code !== 0 || !pushed.json || pushed.json._tag === 'Error') {
    const after = await dbState(tools, ctx.dbUrl).catch(() => null);
    const changed = after
      ? after.versions.filter((v) => !state.versions.includes(v))
      : null;
    throw new Safe(
      `A aplicação falhou: ${diagnose(pushed.json?.error?.message ?? pushed.stderr)}\n` +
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
    throw new Safe(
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
  const afterCounts = await rowCounts(
    (sql) => tools.query(ctx.dbUrl, sql),
    tables,
  );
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
    throw new Safe(
      `Aplicada, mas a validação posterior falhou: ${problems.join('; ')}. Siga a recuperação do caso D.`,
    );
  report.line(
    `- ✅ Validação posterior: histórico = anterior + aprovadas (${after.versions.length}); nada pendente; contagens iguais em ${tables.length} tabelas; nenhuma tabela nova sem RLS; nenhum advisor de segurança novo.`,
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
