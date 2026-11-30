// D-081, primeiro ensaio real (30/11/2026): 14 restrições CHECK apareceram "diferentes" depois da restauração.
// Causa: `length(x) between 1 and 40 and x = btrim(...)` fica guardado na origem como AND aninhado
// (AND(AND(>=,<=), =)); o dump imprime o texto e o restore o reanalisa, e o parser do PostgreSQL junta o AND
// (a AND b AND c). Mesma lógica, texto impresso diferente. A correção PROVA a equivalência reanalisando o texto
// de origem no banco descartável; mudança real continua bloqueando. Dados exclusivamente fictícios.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  ensaioBackup,
  ensaioConferir,
  ensaioRestaurar,
} from '../../scripts/hosted-db/ensaio.mjs';
import * as realTools from '../../scripts/hosted-db/tools.mjs';
import {
  ADMIN,
  ROOT,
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

// Os mesmos caracteres das migrações do projeto (espaços e invisíveis de Unicode) dentro do literal.
const TRIM = String.raw`U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'`;
const FIXTURE = `
  create table public.pessoa_ficticia (
    id int primary key,
    nome text not null check (length(nome) between 1 and 40 and nome = btrim(nome, ${TRIM})),
    nota text check (nota is null or (length(nota) between 1 and 300 and nota = btrim(nota, ${TRIM}))),
    qtd int not null check (qtd > 0),
    codigo text check (codigo = 'A' or (codigo between 'B' and 'D' or codigo = 'Z')));
  insert into public.pessoa_ficticia values (1, 'Fulano Fictício', 'x', 3, 'B');
`;

async function ensaioContext(env) {
  const ctx = await context(env);
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
  return ctx;
}

async function conferido(env) {
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);
  return ctx;
}

test('equivalência: CHECK com BETWEEN e AND/OR aninhados é reescrito pelo restore e a equivalência é provada', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await conferido(env);
  await ensaioRestaurar(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /Catálogo equivalente à origem/);
  assert.match(text, /ℹ️ \d+ restrição\(ões\) CHECK foram reescritas/);
  assert.match(text, /pessoa_ficticia_nome_check/);
  // nenhum texto de definição, literal ou dado chega ao relatório (log público)
  for (const secret of ['btrim', 'length(', 'Fulano', 'U&', 'FEFF'])
    assert.ok(!text.includes(secret), secret);
  // a restrição que o restore NÃO reescreve (qtd > 0) não entra na lista
  assert.ok(!/pessoa_ficticia_qtd_check/.test(text));
  assert.deepEqual(await readdir(ctx.tempRoot), [], 'nada sobra');
});

test('divergência real continua bloqueando: número, literal, validação, tipo e ausência do texto de origem', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await conferido(env);
  const file = join(ctx.backupDir, 'estado-catalogo.json');
  const original = await readFile(file, 'utf8');
  const key = Object.keys(JSON.parse(original).catalogo.restricoes).find((k) =>
    k.endsWith('pessoa_ficticia_nome_check'),
  );
  assert.ok(key);
  const expectDiff = async (change, label) => {
    const state = JSON.parse(original);
    change(state);
    await writeFile(file, JSON.stringify(state));
    await expectBlocked(
      ensaioRestaurar(ctx),
      new RegExp(
        `restricoes: 1 objeto\\(s\\) com definição ou privilégio diferente: ${key.replace(/[.]/g, '\\.')}`,
      ),
      label,
    );
  };
  const edit = (state, fn) => {
    const entry = JSON.parse(state.textos_check[key]);
    entry.d = fn(entry.d);
    state.textos_check[key] = JSON.stringify(entry);
  };
  // 1. a origem tinha OUTRO limite (40 -> 41): lógica diferente, o resumo também difere
  await expectDiff((s) => {
    edit(s, (d) => d.replace('<= 40', '<= 41'));
    s.catalogo.restricoes[key] = 'c,true,' + '0'.repeat(32);
  }, 'número');
  // 2. a origem tinha OUTRO literal (sem U+FEFF no fim da lista de caracteres)
  await expectDiff((s) => {
    edit(s, (d) => d.replace('﻿', ''));
    s.catalogo.restricoes[key] = 'c,true,' + '1'.repeat(32);
  }, 'literal');
  // 3. a origem tinha OUTRA coluna
  await expectDiff((s) => {
    edit(s, (d) => d.replaceAll('nome', 'nota'));
    s.catalogo.restricoes[key] = 'c,true,' + '2'.repeat(32);
  }, 'coluna');
  // 4. a origem estava NÃO validada e a restaurada está validada
  await expectDiff((s) => {
    s.catalogo.restricoes[key] = s.catalogo.restricoes[key].replace(
      'c,true',
      'c,false',
    );
  }, 'validação');
  // 5. sem o texto de origem não há prova: continua bloqueando (falha fechada)
  await expectDiff((s) => {
    delete s.textos_check[key];
    s.catalogo.restricoes[key] = 'c,true,' + '3'.repeat(32);
  }, 'sem texto');
  // 6. não é CHECK (chave estrangeira ou outra): nunca passa por esta prova
  await expectDiff((s) => {
    s.catalogo.restricoes[key] = 'f,true,' + '4'.repeat(32);
  }, 'tipo');
  // estado verdadeiro volta a passar
  await writeFile(file, original);
  await ensaioRestaurar(ctx);
  assert.match(ctx.report.lines.join('\n'), /Catálogo equivalente/);
  assert.deepEqual(await readdir(ctx.tempRoot), []);
});

test('o esquema real das migrações do repositório restaura e é equivalente (inclui as 14 restrições do primeiro ensaio)', async () => {
  const dir = join(ROOT, 'supabase/migrations');
  // a migração de provisionamento cria o marcador do ambiente, que o banco de teste já traz pronto
  const names = (await readdir(dir))
    .filter((n) => n.endsWith('.sql') && !n.includes('hosted_provisioning'))
    .sort();
  const files = {};
  for (const name of names)
    files[name] = await readFile(join(dir, name), 'utf8');
  // estrutura real do auth do Supabase local (só estrutura), como na revisão P3
  const tmp = await mkdtemp(join(tmpdir(), 'auth-real-'));
  dirs.push(tmp);
  const dump = await realTools.pg(
    'pg_dump',
    [
      '--schema-only',
      '--no-owner',
      '--schema',
      'auth',
      '--file',
      '/work/auth.sql',
    ],
    { dbUrl: ADMIN, workDir: tmp },
  );
  assert.equal(dump.code, 0);
  const authSql = (await readFile(join(tmp, 'auth.sql'), 'utf8'))
    .split('\n')
    .filter(
      (l) =>
        !l.startsWith('\\') &&
        !/^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_/.test(l),
    )
    .join('\n');
  const env = await scratch({ files, applied: names.slice(0, -1), authSql });
  const ctx = await context(env, { approved: [names.at(-1)] });
  // Diagnóstico só em falha: mostra onde o texto aplicado difere do arquivo (conteúdo público do repositório, sem dados)
  const diagnose = async () => {
    const rows = await realTools.query(
      env.url,
      "select version, array_to_json(statements)::text from supabase_migrations.schema_migrations where version = '20261114060000'",
    );
    const st = JSON.parse(rows[0][1]).join('');
    const n = (t) => t.replace(/\s+/g, '').replace(/;/g, '');
    const a = n(st);
    const b = n(files['20261114060000_production_portioning.sql']);
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return `DIAG ${a.length} ${b.length} ${i} ${JSON.stringify(a.slice(Math.max(0, i - 60), i + 80))} ${JSON.stringify(b.slice(Math.max(0, i - 60), i + 80))}`;
  };
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
  try {
    await ensaioBackup(ctx);
  } catch (e) {
    throw new Error(`${e.message} ${await diagnose()}`, { cause: e });
  }
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);
  await ensaioRestaurar(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /Contagem de linhas igual à origem/);
  assert.match(text, /Catálogo equivalente à origem/);
  const rewritten = Number(
    /ℹ️ (\d+) restrição\(ões\) CHECK foram reescritas/.exec(text)?.[1],
  );
  assert.ok(
    rewritten >= 14,
    `esperado ao menos as 14 do primeiro ensaio, veio ${rewritten}`,
  );
  assert.match(text, /batch_productions_handled_by_name_check/);
});
