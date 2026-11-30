// D-081: ensaio de backup e restauração (operação `ensaio-backup` do workflow).
// Prova, SEM aplicar nenhuma migração e SEM escrever no banco hospedado, que: a conexão administrativa e o TLS
// funcionam; o backup é gerado de um snapshot consistente, criptografado, enviado, baixado e conferido; e o
// backup restaura num PostgreSQL DESCARTÁVEL (sem rede) equivalente à origem.
// Este módulo é o único caminho do ensaio. Ele NÃO importa a etapa de aplicação nem usa a CLI do Supabase.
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
  EXTENSIONS_SQL,
  describeDiffs,
  diffCatalogs,
  readCatalog,
  rolesInDumpSql,
} from './catalog.mjs';
import { backupPhase, verifyPreserved } from './flow.mjs';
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
      for (const role of rolesInDumpSql(sql.stdout)) roles.add(role);
    }
    for (const role of roles)
      await scratch.query(
        `do $$ begin if not exists (select 1 from pg_roles where rolname = ${literal(role)}) then create role ${quote(role)} nologin; end if; end $$`,
      );
    for (const { name, schema } of catalog.extensoes ?? []) {
      try {
        await scratch.query(
          `create schema if not exists ${quote(schema)}; create extension if not exists ${quote(name)} schema ${quote(schema)}`,
        );
      } catch {
        report.line(
          `- ℹ️ A extensão ${name} (instalada na origem) não existe na imagem do PostgreSQL de teste. Objetos pertencentes a extensões ficam fora do backup e do catálogo; se o backup dependesse dela, a restauração acusaria erro (o que não ocorre se esta etapa terminar sem erro).`,
        );
      }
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
    const rewritten = await resolveRewrittenChecks(
      scratch,
      structural,
      catalog,
      restoredCatalog,
    );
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
    if (scratch) await scratch.stop();
  }
}

// Uma restrição CHECK pode ser impressa de outro jeito depois do dump/restore sem mudar de lógica: o parser do
// PostgreSQL junta `(a AND b) AND c` em `a AND b AND c`, enquanto a origem guarda a árvore aninhada que o
// `BETWEEN ... AND ...` produz. Para NÃO enfraquecer a comparação, a equivalência é PROVADA: o texto de origem
// (guardado só no estado local do executor) é reanalisado no PostgreSQL de teste, numa restrição temporária
// da própria tabela restaurada, e a impressão resultante precisa ser IDÊNTICA à da restrição restaurada.
// Mudança real (número, texto, operador, coluna, validação) continua bloqueando. Só CHECK de tabela; nunca imprime texto.
async function resolveRewrittenChecks(scratch, structural, catalog, restored) {
  const group = structural.find((d) => d.category === 'restricoes');
  if (!group) return [];
  const texts = catalog.textos_check ?? {};
  const equivalent = [];
  for (const key of [...group.changed]) {
    let entry;
    try {
      entry = JSON.parse(texts[key]);
    } catch {
      continue;
    }
    const source = String(catalog.catalogo.restricoes[key]).split(',');
    const actual = String(restored.restricoes[key]).split(',');
    if (
      source[0] !== 'c' ||
      actual[0] !== 'c' ||
      source[1] !== actual[1] ||
      !/^CHECK \(/.test(String(entry.d))
    )
      continue;
    const table = `${quote(entry.s)}.${quote(entry.t)}`;
    const tmp = '__ensaio_normaliza';
    await scratch.query(
      `alter table ${table} add constraint ${tmp} ${entry.d}`,
    );
    let normalized;
    try {
      [[normalized]] = await scratch.query(
        `select md5(pg_get_constraintdef(oid)) from pg_constraint where conname = ${literal(tmp)} and conrelid = ${literal(`${quote(entry.s)}.${quote(entry.t)}`)}::regclass`,
      );
    } finally {
      await scratch.query(`alter table ${table} drop constraint ${tmp}`);
    }
    if (normalized === actual[2]) {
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
