// D-081, revisão P1: o log do GitHub é PÚBLICO. Mensagens de erro do PostgreSQL carregam conteúdo de registros
// (DETAIL, CONTEXT, COPY, LINE, RAISE, valores citados). Nada disso pode aparecer no log nem no Step Summary.
// Dados exclusivamente fictícios; marcadores "SEGREDO-*" provam o vazamento se aparecerem.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  ensaioBackup,
  ensaioConferir,
} from '../../scripts/hosted-db/ensaio.mjs';
import { diagnose, describeError, Safe } from '../../scripts/hosted-db/lib.mjs';
import { main } from '../../scripts/hosted-db/run.mjs';
import * as realTools from '../../scripts/hosted-db/tools.mjs';
import {
  PASS,
  REF,
  ROOT,
  SHA,
  SQL,
  cleanup,
  context,
  dirs,
  expectBlocked,
  prepareRole,
  scratch,
  uploadSet,
} from './support.mjs';

before(prepareRole);
after(cleanup);

const MARKERS = [
  'SEGREDO-LINHA',
  'SEGREDO-MSG',
  'SEGREDO-DETAIL',
  'SEGREDO-HINT',
  'SEGREDO-CONTEXT',
  'SEGREDO-COPY',
  'SEGREDO-LINE',
  'SEGREDO-FN',
  'SEGREDO-CPF',
  'SEGREDO-VALOR',
  'segredo@exemplo.com',
];

function assertNoLeak(text, label = '') {
  for (const marker of MARKERS)
    assert.ok(!text.includes(marker), `${label} vazou ${marker}:\n${text}`);
}

// Formatos reais de erro do PostgreSQL, pg_dump, pg_restore e CLI, todos com dados fictícios.
const SAMPLES = [
  'ERROR:  invalid input syntax for type integer: "SEGREDO-VALOR"\nLINE 1: select \'SEGREDO-LINE\'::int\n               ^',
  'ERROR:  duplicate key value violates unique constraint "t_pkey"\nDETAIL:  Key (cpf)=(SEGREDO-CPF) already exists.',
  'ERROR:  null value in column "nome" of relation "clientes" violates not-null constraint\nDETAIL:  Failing row contains (1, SEGREDO-LINHA, segredo@exemplo.com).',
  'pg_restore: error: COPY failed for table "clientes": ERROR:  value too long\nCONTEXT:  COPY clientes, line 1: "1\tSEGREDO-COPY\tsegredo@exemplo.com"',
  'ERROR:  FALHA SEGREDO-MSG fn\nCONTEXT:  PL/pgSQL function public.vaza(text) line 3 at RAISE\nSQL function "SEGREDO-FN" during inlining',
  'ERROR:  SEGREDO-MSG\nDETAIL:  SEGREDO-DETAIL\nHINT:  SEGREDO-HINT\nCONTEXT:  SEGREDO-CONTEXT',
  'pg_dump: error: query failed: ERROR:  permission denied for table "SEGREDO-FN"\npg_dump: detail: Query was: SELECT * FROM public.t WHERE nome = \'SEGREDO-LINHA\'',
  '{"_tag":"Error","error":{"message":"ERROR: SEGREDO-MSG (SQLSTATE P0001)","detail":"SEGREDO-DETAIL"}}',
  'psql: error: connection to server at "db.exemplo.invalid" failed: FATAL:  password authentication failed for user "SEGREDO-CPF"',
  'Error: SEGREDO-VALOR\n    at Object.<anonymous> (/runner/x.js:1:1)',
  '',
];

test('diagnóstico controlado: nenhum formato de erro com dados sai na mensagem', () => {
  for (const sample of SAMPLES) {
    const text = diagnose(sample);
    assertNoLeak(text, sample);
    assert.match(text, /Detalhes omitidos de propósito/);
    assert.ok(text.length < 400);
  }
  // classificações úteis e SQLSTATE seguem aparecendo
  assert.match(diagnose(SAMPLES[7]), /SQLSTATE P0001/);
  assert.match(diagnose(SAMPLES[6]), /permission denied/);
  assert.match(diagnose(SAMPLES[8]), /authentication failed/);
  // erro qualquer de código (não escrito por este fluxo) nunca é repassado
  assertNoLeak(describeError(new Error(SAMPLES[5])), 'Error genérico');
  // texto controlado do próprio fluxo passa
  assert.equal(
    describeError(new Safe('Falha ao criptografar o backup.')),
    'Falha ao criptografar o backup.',
  );
});

test('ferramentas reais: erro de consulta com dado no texto não chega à mensagem', async () => {
  const env = await scratch({ files: SQL });
  const cases = [
    "select 'SEGREDO-VALOR'::int",
    "do $$ begin raise exception 'SEGREDO-MSG' using detail='SEGREDO-DETAIL', hint='SEGREDO-HINT'; end $$",
    "insert into public.itens_ficticios values (1, 'SEGREDO-LINHA')",
  ];
  for (const sql of cases) {
    await assert.rejects(realTools.query(env.url, sql), (error) => {
      assertNoLeak(error.message, sql);
      assert.ok(!('stderr' in error), 'o texto bruto não fica no erro');
      return true;
    });
  }
  const snap = await realTools.openSnapshot(env.url);
  try {
    await assert.rejects(snap.query("select 'SEGREDO-VALOR'::int"), (error) => {
      assertNoLeak(error.message, 'snapshot');
      return true;
    });
  } finally {
    await snap.close();
  }
});

// Restauração que falha DE VERDADE com dado no erro: o índice sobre função recalcula os valores ao restaurar.
const LEAK_SQL = `
  create table public.clientes_ficticios (id int primary key, nome text);
  insert into public.clientes_ficticios values (1, 'SEGREDO-LINHA');
  create function public.vaza_ficticia(t text) returns text language plpgsql immutable as $$ begin return t; end $$;
  create index clientes_vaza_idx on public.clientes_ficticios (public.vaza_ficticia(nome));
  create or replace function public.vaza_ficticia(t text) returns text language plpgsql immutable as $$
    begin raise exception 'FALHA SEGREDO-MSG %', t using detail = 'SEGREDO-DETAIL ' || t, hint = 'SEGREDO-HINT'; end $$;
`;

test('restauração que falha de verdade: log e Step Summary não têm dados, mensagens de função nem DETAIL/CONTEXT', async () => {
  const env = await scratch({ files: SQL, afterSql: LEAK_SQL });
  const ctx = await context(env);
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);

  const summaryFile = join(ctx.tempRoot, 'summary.md');
  await writeFile(summaryFile, '');
  const lines = [];
  const code = await main(
    'ensaio-restaurar',
    {
      INPUT_PROJETO: REF,
      INPUT_COMMIT: SHA,
      INPUT_MIGRACOES: ctx.inputs.migrations,
      INPUT_SHA256: ctx.inputs.bundleSha256,
      CONFIG_PROJECT_REF: REF,
      WRITE_ENVIRONMENT: 'banco-testes-escrita',
      TRUSTED_ROOT: ROOT,
      COMMIT_MIGRATIONS_DIR: env.migrations,
      BACKUP_DIR: ctx.backupDir,
      BACKUP_PASSPHRASE: PASS,
      RUNNER_TEMP: ctx.tempRoot,
      GITHUB_STEP_SUMMARY: summaryFile,
      GITHUB_TOKEN: 'token-ficticio',
      GITHUB_REPOSITORY: 'luisdienstmanntd/cozinha-saas',
    },
    (t) => lines.push(t),
  );
  const published = lines.join('\n');
  const summary = await readFile(summaryFile, 'utf8');
  assert.equal(code, 2, published);
  assert.match(published, /restauração de .* falhou/);
  assertNoLeak(published, 'log');
  assertNoLeak(summary, 'Step Summary');
});

test('pg_dump e pg_restore falsos com erro cheio de dados: bloqueio sem eco', async () => {
  const env = await scratch({ files: SQL });
  const tools = {
    ...realTools,
    pg: async (tool, args, options) =>
      tool === 'pg_dump'
        ? { code: 1, stdout: '', stderr: SAMPLES.join('\n') }
        : realTools.pg(tool, args, options),
  };
  const ctx = await context(env, { tools });
  await expectBlocked(
    ensaioBackup(ctx),
    /falhou e nada foi aplicado: .*Detalhes omitidos de propósito/s,
  );
  assertNoLeak(ctx.report.lines.join('\n'), 'relatório');
});
