// D-081: ensaio de backup e restauração (operação `ensaio-backup` do workflow).
// Prova, SEM aplicar nenhuma migração e SEM escrever no banco hospedado, que: a conexão administrativa e o TLS
// funcionam; o backup é gerado de um snapshot consistente, criptografado, enviado, baixado e conferido; e o
// backup restaura num PostgreSQL DESCARTÁVEL (sem rede) equivalente à origem.
// Este módulo é o único caminho do ensaio. Ele NÃO importa a etapa de aplicação nem usa a CLI do Supabase.
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  Blocked,
  Safe,
  checkManifest,
  compareCounts,
  describeError,
  diagnose,
} from './lib.mjs';
import {
  DEPS_MD5,
  EXTENSIONS_SQL,
  describeDiffs,
  diffCatalogs,
  readCatalog,
  rolesInDumpSql,
} from './catalog.mjs';
import { CHECK_TEXTS, backupPhase, verifyPreserved } from './flow.mjs';
import * as realTools from './tools.mjs';

const MANIFEST = 'manifesto.json';
const COUNTS = 'estado-contagens.json';
const CATALOG = 'estado-catalogo.json';
const PRESERVED = 'estado-preservado.json';

// Ferramentas do ensaio: leitura apenas. Consultas com default_transaction_read_only = on; só pg_dump
// (que lê numa transação somente leitura) como ferramenta de cliente; a CLI do Supabase (db push, dry-run,
// advisors) simplesmente não existe aqui.
export function ensaioTools(base = realTools) {
  const forbidden = (name) => () => {
    throw new Safe(`Operação proibida no ensaio de backup: ${name}.`);
  };
  return {
    ...base,
    query: (dbUrl, sql) => base.query(dbUrl, sql, { readOnly: true }),
    pg: (tool, args, options) => {
      if (tool !== 'pg_dump')
        throw new Safe(`Ferramenta proibida no ensaio de backup: ${tool}.`);
      return base.pg(tool, args, options);
    },
    supabase: forbidden('CLI do Supabase'),
  };
}

function prepare(ctx) {
  ctx.operation = 'ensaio';
  ctx.skipCli = true;
  ctx.deps = { ...ctx.deps, tools: ensaioTools(ctx.deps?.tools ?? realTools) };
  return ctx;
}

// O ensaio nunca altera o banco hospedado: qualquer falha dele (inclusive conexão, TLS ou falta de espaço) é
// um BLOQUEIO ("nada foi alterado"), nunca um estado a recuperar.
async function safely(ctx, work) {
  try {
    await work();
  } catch (error) {
    if (error instanceof Blocked) throw error;
    throw new Blocked(
      `O ensaio falhou e nada foi alterado no banco hospedado: ${describeError(error, ctx.secrets)}`,
    );
  }
}

// Etapas A: conferências + backup, com a conexão administrativa SOMENTE LEITURA.
export async function ensaioBackup(ctx) {
  prepare(ctx);
  ctx.report.line(
    '- ℹ️ Ensaio: conexão administrativa em modo somente leitura; nenhuma migração será aplicada.',
  );
  await safely(ctx, () => backupPhase(ctx));
}

// Etapa C: baixa o artefato de volta e confere (mesmo código da aplicação). Não usa o banco.
export async function ensaioConferir(ctx) {
  prepare(ctx);
  await safely(ctx, () => verifyPreserved(ctx));
}

async function readState(ctx) {
  try {
    const [manifest, counts, catalog, preserved] = await Promise.all(
      [MANIFEST, COUNTS, CATALOG, PRESERVED].map(async (name) =>
        JSON.parse(await readFile(join(ctx.backupDir, name), 'utf8')),
      ),
    );
    return { manifest, counts, catalog, preserved };
  } catch {
    throw new Blocked(
      'Não há backup conferido neste executor (manifesto, contagens, catálogo ou conferência do artefato ausentes). Nada foi restaurado.',
    );
  }
}

async function localHashes(dir) {
  const hashes = new Map();
  for (const name of await readdir(dir))
    if (name.endsWith('.gpg'))
      hashes.set(name, await realTools.fileSha256(join(dir, name)));
  return hashes;
}

// Etapa E: decifra, restaura num PostgreSQL descartável SEM REDE e compara com a origem. Não recebe a
// conexão do banco hospedado: não há como alcançá-lo daqui.
export async function ensaioRestaurar(ctx) {
  prepare(ctx);
  await safely(ctx, () => restaurar(ctx));
}

async function restaurar(ctx) {
  const { report } = ctx;
  const tools = ctx.deps.tools;
  report.line('### Restauração em banco descartável (ensaio)');
  const { manifest, counts, catalog, preserved } = await readState(ctx);
  if (manifest.operacao !== 'ensaio')
    throw new Blocked(
      'O backup local não é de um ensaio. Nada foi restaurado.',
    );
  const manifestHash = await tools.fileSha256(join(ctx.backupDir, MANIFEST));
  if (preserved.operacao !== 'ensaio' || manifest.operacao !== 'ensaio')
    throw new Blocked(
      'Só um backup de ensaio, conferido para o ensaio, pode ser restaurado aqui.',
    );
  if (preserved.manifesto_sha256 !== manifestHash || !preserved.artefato)
    throw new Blocked(
      'A conferência do artefato não corresponde ao manifesto atual. Nada foi restaurado.',
    );
  const errors = checkManifest({
    manifest,
    actual: await localHashes(ctx.backupDir),
    commit: ctx.inputs.commitSha,
    now: Date.now(),
    required: ['app.dump.gpg'],
  });
  if (errors.length) throw new Blocked(errors);
  report.line(
    `- ✅ Backup local íntegro e preservado no artefato ${preserved.artefato}.`,
  );

  const plainDir = await mkdtemp(join(ctx.tempRoot ?? tmpdir(), 'ensaio-'));
  let scratch;
  try {
    for (const entry of manifest.arquivos) {
      const target = join(plainDir, entry.arquivo.replace(/\.gpg$/, ''));
      try {
        await tools.decryptToFile(
          join(ctx.backupDir, entry.arquivo),
          target,
          ctx.passphrase,
        );
      } catch {
        throw new Blocked(
          `Falha ao decifrar ${entry.arquivo}: a frase do backup não abre o arquivo.`,
        );
      }
      if ((await tools.fileSha256(target)) !== entry.sha256_decifrado)
        throw new Blocked(
          `O conteúdo decifrado de ${entry.arquivo} difere do que o backup registrou.`,
        );
    }
    report.line('- ✅ Arquivos decifrados com a mesma impressão do backup.');

    scratch = await tools.startScratch({ workDir: plainDir });
    report.line(
      '- ✅ PostgreSQL descartável no executor (imagem fixada por digest, sem rede).',
    );
    const dumps = ['auth-dados.dump', 'app.dump'].filter((f) =>
      manifest.arquivos.some((e) => e.arquivo === `${f}.gpg`),
    );

    // Papéis citados nas permissões e extensões instaladas na origem existem no banco descartável.
    const roles = new Set();
    const dumpSql = [];
    for (const dump of dumps) {
      const sql = await scratch.exec('pg_restore', [
        '--schema-only',
        '--file',
        '-',
        `/work/${dump}`,
      ]);
      if (sql.code !== 0)
        throw new Blocked(
          `O PostgreSQL de teste não consegue ler ${dump}: ${diagnose(sql.stderr)}`,
        );
      dumpSql.push(sql.stdout);
      for (const role of rolesInDumpSql(sql.stdout)) roles.add(role);
    }
    for (const role of roles)
      await scratch.query(
        `do $$ begin if not exists (select 1 from pg_roles where rolname = ${literal(role)}) then create role ${quote(role)} nologin; end if; end $$`,
      );
    // Extensões da origem: indisponível na imagem de teste (informativo, com limite explícito) é diferente de
    // erro ao criar uma extensão disponível (bloqueia). Dependência direta de uma extensão indisponível no
    // dump também bloqueia.
    const dumpText = dumpSql.join('\n');
    const unavailable = [];
    for (const { name, schema } of catalog.extensoes ?? []) {
      const [[available]] = await scratch.query(
        `select count(*) from pg_available_extensions where name = ${literal(name)}`,
      );
      if (available === '0') {
        unavailable.push({ name, schema });
        continue;
      }
      try {
        await scratch.query(
          `create schema if not exists ${quote(schema)}; create extension if not exists ${quote(name)} schema ${quote(schema)}`,
        );
      } catch (error) {
        throw new Blocked(
          `A extensão ${name} está disponível no PostgreSQL de teste, mas não pôde ser criada: ${describeError(error, ctx.secrets)}`,
        );
      }
    }
    for (const { name, schema } of unavailable) {
      const sharedSchema = ['public', 'extensions', 'pg_catalog'].includes(
        schema,
      );
      const refs = [
        new RegExp(`\\b${name}\\b`, 'i'),
        ...(sharedSchema ? [] : [new RegExp(`\\b${schema}\\.`, 'i')]),
      ];
      if (refs.some((re) => re.test(dumpText)))
        throw new Blocked(
          `O backup referencia diretamente a extensão ${name}, que não existe no PostgreSQL de teste: a restauração dependeria dela. Nada foi aplicado.`,
        );
      report.line(
        `- ℹ️ A extensão ${name} (instalada na origem) não existe na imagem do PostgreSQL de teste. Não há referência direta a ela (nome${sharedSchema ? '' : ` ou esquema ${schema}`}) no backup; objetos de extensões ficam fora do catálogo. Isto NÃO prova que a extensão funcione depois da restauração: o funcionamento dela não é recuperado nem verificado.`,
      );
    }

    // O banco descartável já nasce com o esquema `public` (com as permissões padrão do PostgreSQL): o dump não o recria.
    for (const dump of dumps) {
      const toc = await scratch.exec('pg_restore', ['-l', `/work/${dump}`]);
      if (toc.code !== 0)
        throw new Blocked(`Não foi possível listar o conteúdo de ${dump}.`);
      const list = toc.stdout
        .split('\n')
        .filter((line) => !/^\d+; \d+ \d+ SCHEMA - public\b/.test(line));
      await writeFile(join(plainDir, `${dump}.lista`), `${list.join('\n')}\n`);
      const restored = await scratch.exec('pg_restore', [
        '-L',
        `/work/${dump}.lista`,
        '--exit-on-error',
        '-U',
        'postgres',
        '-d',
        'postgres',
        `/work/${dump}`,
      ]);
      if (restored.code !== 0)
        throw new Blocked(
          `A restauração de ${dump} falhou: ${diagnose(restored.stderr)}`,
        );
    }
    report.line(
      '- ✅ Restauração concluída sem erros (contas primeiro, depois o aplicativo).',
    );

    // Contagens por tabela: restaurado = snapshot de origem (que é o mesmo do dump).
    const expected = new Map(Object.entries(counts.contagens));
    const actual = new Map();
    for (const { schema, table } of counts.tabelas) {
      const [[n]] = await scratch.query(
        `select count(*) from ${quote(schema)}.${quote(table)}`,
      );
      actual.set(`${schema}.${table}`, Number(n));
    }
    const diffCounts = compareCounts(expected, actual);
    if (diffCounts.length)
      throw new Blocked(
        `Contagem de linhas diferente da origem em ${diffCounts.length} tabela(s): ${diffCounts.slice(0, 5).join(', ')}.`,
      );
    report.line(
      `- ✅ Contagem de linhas igual à origem em ${expected.size} tabelas.`,
    );

    // Catálogo: RLS, políticas, funções, privilégios, restrições (chaves estrangeiras), índices, gatilhos, visões.
    const restoredCatalog = await readCatalog(
      (sql) => scratch.query(sql),
      catalog.esquemas,
    );
    const structural = diffCatalogs(catalog.catalogo, restoredCatalog);
    const rewritten = await resolveRewrittenChecks(scratch, structural, {
      catalog: catalog.catalogo,
      evidence: await readCheckEvidence(ctx),
      restored: restoredCatalog,
    });
    if (rewritten.length)
      report.line(
        `- ℹ️ ${rewritten.length} restrição(ões) CHECK foram reescritas pelo PostgreSQL ao restaurar (mesma lógica, agrupamento de AND/OR diferente no texto impresso). Equivalência provada reanalisando o texto de origem no PostgreSQL de teste: ${rewritten.slice(0, 5).join('; ')}${rewritten.length > 5 ? ` (+${rewritten.length - 5})` : ''}.`,
      );
    const diffs = describeDiffs(structural);
    if (diffs.length)
      throw new Blocked(
        `O banco restaurado difere da origem: ${diffs.join(' | ')}`,
      );
    const objects = Object.values(catalog.catalogo).reduce(
      (n, group) => n + Object.keys(group).length,
      0,
    );
    const invalid = Object.entries(restoredCatalog.restricoes ?? {}).filter(
      ([, value]) => value.split(',')[1] === 'false',
    );
    if (invalid.length)
      throw new Blocked(
        `Há ${invalid.length} restrição(ões) não validada(s) no banco restaurado: integridade referencial não comprovada.`,
      );
    report.line(
      `- ✅ Catálogo equivalente à origem: ${objects} objetos (RLS, políticas, funções, privilégios, restrições e chaves estrangeiras validadas, índices, gatilhos, visões).`,
    );
    report.line(
      '- **Ensaio concluído.** O backup restaura num PostgreSQL descartável equivalente à origem. Isto NÃO prova a recuperação de um projeto Supabase inteiro (configuração, chaves, Storage, Vault, provedores e papéis não fazem parte do backup). Nenhuma migração foi aplicada e o banco hospedado só foi lido.',
    );
  } finally {
    await rm(plainDir, { recursive: true, force: true });
    // Os textos das CHECKs (evidência local) saem do disco ao fim da restauração, com ou sem sucesso.
    await rm(join(ctx.backupDir, CHECK_TEXTS), { force: true });
    if (scratch) await scratch.stop();
  }
}

async function readCheckEvidence(ctx) {
  try {
    return JSON.parse(await readFile(join(ctx.backupDir, CHECK_TEXTS), 'utf8'));
  } catch {
    return null; // sem evidência: nenhuma diferença de CHECK pode ser aceita (falha fechada)
  }
}

const md5 = (text) =>
  createHash('md5').update(String(text), 'utf8').digest('hex');
const SEARCH_PATH_OK = /^[A-Za-z0-9_",.$\\ -]{1,200}$/;

// Uma restrição CHECK pode ser impressa de outro jeito depois do dump/restore sem mudar de lógica: o parser do
// PostgreSQL junta `(a AND b) AND c` em `a AND b AND c`, enquanto a origem guarda a árvore aninhada que o
// `BETWEEN ... AND ...` produz. Para NÃO enfraquecer a comparação, a equivalência é PROVADA, nunca presumida:
//  1. a evidência da restrição (texto de origem) é do mesmo objeto: chave, esquema, tabela e nome coerentes, e o
//     md5 do texto é exatamente o que o catálogo de origem registrou para ela;
//  2. numa transação descartada (rollback), com o MESMO search_path da origem, o texto é reanalisado como
//     restrição temporária da própria tabela restaurada;
//  3. a impressão da temporária é idêntica à da restaurada, E as duas resolveram os mesmos objetos (funções,
//     operadores, tipos, colunas) que a origem registrou; a restaurada é a restrição CHECK do mesmo objeto.
// Qualquer evidência ausente, inconsistente ou de outro objeto deixa a diferença como está (bloqueia). Sem
// normalizador textual. Só CHECK de tabela; nunca imprime texto.
async function resolveRewrittenChecks(
  scratch,
  structural,
  { catalog, evidence, restored },
) {
  const group = structural.find((d) => d.category === 'restricoes');
  if (!group) return [];
  const searchPath = String(evidence?.search_path ?? '');
  if (!SEARCH_PATH_OK.test(searchPath)) return [];
  const equivalent = [];
  for (const key of [...group.changed]) {
    let entry;
    try {
      entry = JSON.parse(evidence.checks?.[key]);
    } catch {
      continue;
    }
    const source = String(catalog.restricoes[key]).split(',');
    const actual = String(restored.restricoes[key]).split(',');
    const text = String(entry?.d);
    if (
      source[0] !== 'c' ||
      actual[0] !== 'c' ||
      source[1] !== actual[1] ||
      !/^CHECK \(/.test(text) ||
      entry.k !== key || // a evidência é da restrição com esta chave
      !entry.s ||
      !entry.t ||
      !entry.n ||
      entry.h !== source[2] || // o md5 do texto é o registrado no catálogo de origem
      md5(text) !== entry.h || // e o texto guardado produz esse md5
      !/^[0-9a-f]{32}$/.test(String(entry.r))
    )
      continue;
    const table = `${quote(entry.s)}.${quote(entry.t)}`;
    const tmp = `__ensaio_prova_${randomBytes(6).toString('hex')}`;
    const rel = `${literal(table)}::regclass`;
    const own = `where conrelid = ${rel} and conname = ${literal(entry.n)} and contype = 'c'`;
    let rows;
    try {
      rows = await scratch.query(
        `begin;
         select set_config('search_path', ${literal(searchPath)}, true);
         alter table ${table} add constraint ${quote(tmp)} ${text};
         select (select md5(pg_get_constraintdef(oid)) from pg_constraint where conrelid = ${rel} and conname = ${literal(tmp)}),
                (select md5(pg_get_constraintdef(oid)) from pg_constraint ${own}),
                (select ${DEPS_MD5('oid')} from pg_constraint where conrelid = ${rel} and conname = ${literal(tmp)}),
                (select ${DEPS_MD5('oid')} from pg_constraint ${own}),
                (select conrelid::regclass::text || '.' || conname from pg_constraint ${own}),
                (select count(*) from pg_constraint ${own});
         rollback;`,
      );
    } catch {
      continue; // o texto não é reanalisado como CHECK desta tabela: continua bloqueando
    }
    const [tmpDef, restoredDef, tmpDeps, restoredDeps, restoredKey, count] =
      rows.at(-1) ?? [];
    if (
      count === '1' &&
      restoredKey === key && // mesma identidade (resolvida no mesmo search_path da origem)
      tmpDef &&
      tmpDef === restoredDef && // mesma expressão depois de reanalisada
      tmpDeps === restoredDeps &&
      restoredDeps === entry.r // e as mesmas funções/operadores/tipos/colunas da origem
    ) {
      group.changed.splice(group.changed.indexOf(key), 1);
      equivalent.push(key);
    }
  }
  return equivalent;
}

function quote(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}
function literal(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

export const ENSAIO_MODES = {
  'ensaio-backup': ensaioBackup,
  'ensaio-conferir': ensaioConferir,
  'ensaio-restaurar': ensaioRestaurar,
};
// Etapas do ensaio que nunca recebem a conexão do banco hospedado.
export const ENSAIO_SEM_BANCO = ['ensaio-conferir', 'ensaio-restaurar'];

// (usado nos testes) mesma consulta de extensões do backup
export { EXTENSIONS_SQL };
