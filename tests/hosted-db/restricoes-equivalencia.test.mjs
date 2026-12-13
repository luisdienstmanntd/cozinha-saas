// D-081, primeiro ensaio real (30/11/2026): 14 restrições CHECK apareceram "diferentes" depois da restauração.
// Causa: `length(x) between 1 and 40 and x = btrim(...)` fica guardado na origem como AND aninhado
// (AND(AND(>=,<=), =)); o dump imprime o texto e o restore o reanalisa, e o parser do PostgreSQL junta o AND
// (a AND b AND c). Mesma lógica, texto impresso diferente. A correção PROVA a equivalência reanalisando o texto
// de origem no banco descartável; mudança real continua bloqueando. Dados exclusivamente fictícios.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  ensaioBackup,
  ensaioConferir,
  ensaioRestaurar,
} from '../../scripts/hosted-db/ensaio.mjs';
import { backupPhase } from '../../scripts/hosted-db/flow.mjs';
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

const EVIDENCE = 'estado-textos-check.json';
const md5 = (text) => createHash('md5').update(text, 'utf8').digest('hex');

test('divergência real e prova inválida continuam bloqueando (estados coerentes e incoerentes)', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await conferido(env);
  const catalogFile = join(ctx.backupDir, 'estado-catalogo.json');
  const evidenceFile = join(ctx.backupDir, EVIDENCE);
  const catalog0 = await readFile(catalogFile, 'utf8');
  const evidence0 = await readFile(evidenceFile, 'utf8');
  const keys = Object.keys(JSON.parse(catalog0).catalogo.restricoes);
  const key = keys.find((k) => k.endsWith('pessoa_ficticia_nome_check'));
  const other = keys.find((k) => k.endsWith('pessoa_ficticia_nota_check'));
  assert.ok(key && other);
  const entryOf = (evidence, k) => JSON.parse(evidence.checks[k]);
  const put = (evidence, k, entry) => {
    evidence.checks[k] = JSON.stringify(entry);
  };
  // `mutate(catalog, evidence)` recebe o estado verdadeiro e o deixa como a hipótese testada.
  const attempt = async (label, mutate, count = 1) => {
    const catalog = JSON.parse(catalog0);
    const evidence = JSON.parse(evidence0);
    mutate(catalog, evidence);
    await writeFile(catalogFile, JSON.stringify(catalog));
    await writeFile(evidenceFile, JSON.stringify(evidence));
    await expectBlocked(
      ensaioRestaurar(ctx),
      new RegExp(
        `restricoes: ${count} objeto\\(s\\) com definição ou privilégio diferente: .*pessoa_ficticia_nome_check`,
      ),
      label,
    );
    assert.ok(!existsSync(evidenceFile), `${label}: evidência removida`);
  };
  // Estado COERENTE de uma mudança semântica: texto, md5 do texto e catálogo de origem combinam entre si;
  // só a prova no PostgreSQL pode (e deve) recusar.
  const coherent = (change) => (catalog, evidence) => {
    const entry = entryOf(evidence, key);
    entry.d = change(entry.d);
    entry.h = md5(entry.d);
    put(evidence, key, entry);
    catalog.catalogo.restricoes[key] = `c,true,${entry.h}`;
  };
  await attempt(
    'número',
    coherent((d) => d.replace('<= 40', '<= 41')),
  );
  await attempt(
    'literal',
    coherent((d) => d.replace('﻿', '')),
  );
  await attempt(
    'coluna',
    coherent((d) => d.replaceAll('nome', 'nota')),
  );
  await attempt(
    'operador',
    coherent((d) => d.replace('>= 1', '> 1')),
  );
  // Evidência incoerente (a prova nem chega ao PostgreSQL):
  await attempt('texto trocado sem o md5', (c, e) => {
    const entry = entryOf(e, key);
    entry.d = entry.d.replace('<= 40', '<= 41');
    put(e, key, entry);
  });
  await attempt('md5 do texto diferente do catálogo de origem', (c, e) => {
    const entry = entryOf(e, key);
    entry.d = entry.d.replace('<= 40', '<= 41');
    entry.h = md5(entry.d);
    put(e, key, entry);
  });
  await attempt('texto de OUTRA restrição na mesma chave', (c, e) => {
    e.checks[key] = e.checks[other];
  });
  await attempt('chave da evidência diferente', (c, e) => {
    const entry = entryOf(e, key);
    entry.k = other;
    put(e, key, entry);
  });
  await attempt('nome da restrição de outro objeto', (c, e) => {
    const entry = entryOf(e, key);
    entry.n = 'pessoa_ficticia_nota_check';
    put(e, key, entry);
  });
  await attempt('nome inexistente', (c, e) => {
    const entry = entryOf(e, key);
    entry.n = 'nao_existe';
    put(e, key, entry);
  });
  await attempt('tabela de outro esquema/objeto', (c, e) => {
    const entry = entryOf(e, key);
    entry.t = 'outra_tabela';
    put(e, key, entry);
  });
  await attempt('dependências (funções/operadores) diferentes', (c, e) => {
    const entry = entryOf(e, key);
    entry.r = md5('outra funcao');
    put(e, key, entry);
  });
  await attempt('dependências ausentes', (c, e) => {
    const entry = entryOf(e, key);
    delete entry.r;
    put(e, key, entry);
  });
  await attempt(
    'search_path ausente',
    (c, e) => {
      delete e.search_path;
    },
    2,
  );
  await attempt(
    'search_path com conteúdo inválido',
    (c, e) => {
      e.search_path = "public'; drop table x; --";
    },
    2,
  );
  await attempt(
    'search_path diferente (a chave resolvida mudaria)',
    (c, e) => {
      e.search_path = 'pg_temp, pg_catalog';
    },
    2,
  );
  await attempt('sem texto de origem', (c, e) => {
    delete e.checks[key];
  });
  await attempt('validação diferente', (c) => {
    c.catalogo.restricoes[key] = c.catalogo.restricoes[key].replace(
      'c,true',
      'c,false',
    );
  });
  await attempt('não é CHECK', (c) => {
    c.catalogo.restricoes[key] = c.catalogo.restricoes[key].replace(
      /^c,/,
      'f,',
    );
  });
  // O estado verdadeiro volta a passar.
  await writeFile(catalogFile, catalog0);
  await writeFile(evidenceFile, evidence0);
  await ensaioRestaurar(ctx);
  assert.match(ctx.report.lines.join('\n'), /Catálogo equivalente/);
  assert.ok(!existsSync(evidenceFile), 'evidência removida no sucesso');
  assert.deepEqual(await readdir(ctx.tempRoot), []);
});

test('sem o arquivo de evidência a diferença continua bloqueando', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await conferido(env);
  await rm(join(ctx.backupDir, EVIDENCE));
  await expectBlocked(
    ensaioRestaurar(ctx),
    /restricoes: \d+ objeto\(s\) com definição ou privilégio diferente/,
  );
});

test('proteção da evidência local: modo 0600, fora do artefato e do manifesto, ausente na aplicação, sem texto nos logs', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  const file = join(ctx.backupDir, EVIDENCE);
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  const names = await readdir(ctx.backupDir);
  const upload = names.filter(
    (n) => n.endsWith('.gpg') || n === 'manifesto.json',
  );
  assert.ok(!upload.some((n) => n.startsWith('estado-')));
  const manifest = await readFile(
    join(ctx.backupDir, 'manifesto.json'),
    'utf8',
  );
  for (const secret of ['btrim', 'length(', 'U&', 'Fulano', EVIDENCE])
    assert.ok(!manifest.includes(secret), `manifesto: ${secret}`);
  assert.ok(!ctx.report.lines.join('\n').includes('btrim'), 'relatório');
  // o catálogo (que também segue só no executor) não guarda definições completas
  assert.ok(
    !(
      await readFile(join(ctx.backupDir, 'estado-catalogo.json'), 'utf8')
    ).includes('btrim'),
  );
  // falha no meio do caminho: a evidência não sobra (a limpeza do restaurar roda sempre)
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);
  await writeFile(join(ctx.backupDir, 'estado-catalogo.json'), '{}');
  await expectBlocked(ensaioRestaurar(ctx), /./);
  assert.ok(!existsSync(file), 'removida também na falha');
  // a aplicação não coleta os textos
  const appEnv = await scratch({ files: SQL, afterSql: FIXTURE });
  const appCtx = await context(appEnv);
  await backupPhase(appCtx);
  assert.ok(
    !existsSync(join(appCtx.backupDir, EVIDENCE)),
    'aplicação sem textos',
  );
});

test('extensões: indisponível é informativo e sem afirmar recuperação; referência direta ou falha de criação bloqueiam', async () => {
  // extensão indisponível na imagem de teste, sem referência no backup
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  let ctx = await conferido(env);
  const file = join(ctx.backupDir, 'estado-catalogo.json');
  const state = JSON.parse(await readFile(file, 'utf8'));
  state.extensoes = [
    ...state.extensoes,
    { name: 'extensao_inexistente_xyz', schema: 'xyzsch' },
  ];
  await writeFile(file, JSON.stringify(state));
  await ensaioRestaurar(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(
    text,
    /extensao_inexistente_xyz.*não existe na imagem.*NÃO prova que a extensão funcione/s,
  );
  assert.match(text, /Catálogo equivalente/);
  // referência direta no backup: bloqueia
  const env2 = await scratch({
    files: SQL,
    afterSql: `${FIXTURE} create function public.usa_xyz() returns int language sql as $$ select 1 /* extensao_inexistente_xyz */ $$;`,
  });
  ctx = await conferido(env2);
  const f2 = join(ctx.backupDir, 'estado-catalogo.json');
  const s2 = JSON.parse(await readFile(f2, 'utf8'));
  s2.extensoes = [
    ...s2.extensoes,
    { name: 'extensao_inexistente_xyz', schema: 'xyzsch' },
  ];
  await writeFile(f2, JSON.stringify(s2));
  await expectBlocked(
    ensaioRestaurar(ctx),
    /referencia diretamente a extensão extensao_inexistente_xyz/,
  );
  // extensão disponível cuja criação falha: erro inesperado bloqueia (não é "indisponível")
  const env3 = await scratch({ files: SQL, afterSql: FIXTURE });
  ctx = await conferido(env3);
  const f3 = join(ctx.backupDir, 'estado-catalogo.json');
  const s3 = JSON.parse(await readFile(f3, 'utf8'));
  s3.extensoes = [...s3.extensoes, { name: 'pgcrypto', schema: 'pg_proibido' }];
  await writeFile(f3, JSON.stringify(s3));
  await expectBlocked(
    ensaioRestaurar(ctx),
    /está disponível no PostgreSQL de teste, mas não pôde ser criada/,
  );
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
  // D-084 em diante ajustam private.reset_test_environment, que nasce na migração de provisionamento (excluída acima
  // por criar o marcador). A função real é extraída dessa migração e entra no banco descartável antes das demais.
  const provisioning = await readFile(
    join(
      dir,
      (await readdir(dir)).find((n) => n.includes('hosted_provisioning')),
    ),
    'utf8',
  );
  const resetFn =
    /create function private\.reset_test_environment[\s\S]*?\n\$\$;/.exec(
      provisioning,
    )?.[0];
  assert.ok(
    resetFn,
    'função de reset não encontrada na migração de provisionamento',
  );
  const env = await scratch({
    files,
    applied: names.slice(0, -1),
    authSql,
    extraSql: resetFn,
  });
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
