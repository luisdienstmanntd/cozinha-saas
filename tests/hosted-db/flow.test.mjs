// D-081: cenários de SUCESSO, FALHA e BLOQUEIO do fluxo de migrações controladas, contra bancos
// DESCARTÁVEIS criados no Postgres do Supabase local (um banco novo por cenário, apagado no fim), com
// migrações e dados FICTÍCIOS. Usa a CLI do Supabase, o cliente Postgres em contêiner e o gpg reais;
// só o GitHub e a identidade do projeto são simulados (não há projeto hospedado nos testes).
// Rodar: Supabase local no ar (npm run db:start) e `npm run test:hosted-db`.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { URL } from 'node:url';
import { Blocked, bundleHash } from '../../scripts/hosted-db/lib.mjs';
import {
  apply,
  createReporter,
  prevalidate,
} from '../../scripts/hosted-db/flow.mjs';
import { prepareWorkdir } from '../../scripts/hosted-db/run.mjs';
import { decryptedSha256, query, run } from '../../scripts/hosted-db/tools.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const ADMIN =
  process.env.HOSTED_DB_TEST_ADMIN_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable';
const REF = 'ficticioficticio0000';
const SHA = 'f'.repeat(40);
const PASS = 'frase-ficticia-de-teste-com-mais-de-24-caracteres';
const RO_ROLE = 'migtest_leitura';
const RO_PASS = randomBytes(12).toString('hex');
process.env.HOSTED_DB_SUPABASE_BIN ??= join(
  ROOT,
  'node_modules',
  '.bin',
  'supabase',
);

const BASE = '20300101000000_base_ficticia.sql';
const NEXT = '20300102000000_coluna_ficticia.sql';
const SQL = {
  [BASE]: `create table public.itens_ficticios (id int primary key, nome text not null);
alter table public.itens_ficticios enable row level security;
insert into public.itens_ficticios values (1, 'Produto Fictício A'), (2, 'Produto Fictício B'), (3, 'Produto Fictício C');
`,
  [NEXT]: `alter table public.itens_ficticios add column arquivado_em timestamptz;
comment on column public.itens_ficticios.arquivado_em is 'fictício';
`,
};

const created = [];
const dirs = [];

function urlFor(db, { user = 'postgres', password = 'postgres' } = {}) {
  const u = new URL(ADMIN);
  u.username = user;
  u.password = password;
  u.pathname = `/${db}`;
  u.searchParams.set('sslmode', 'disable');
  return u.toString();
}

before(async () => {
  await query(ADMIN, `drop role if exists ${RO_ROLE}`).catch(() => {});
  await query(
    ADMIN,
    `create role ${RO_ROLE} login noinherit password '${RO_PASS}'`,
  );
});

after(async () => {
  for (const db of created)
    await query(ADMIN, `drop database if exists ${db} with (force)`).catch(
      () => {},
    );
  await query(ADMIN, `drop role if exists ${RO_ROLE}`).catch(() => {});
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

// Banco descartável com marcador do ambiente, contas fictícias e a migração base já aplicada pela CLI.
async function scratch({
  marker = 'testes',
  files = { [BASE]: SQL[BASE] },
  applied = [BASE],
} = {}) {
  const db = `migtest_${randomBytes(5).toString('hex')}`;
  await query(ADMIN, `create database ${db}`);
  created.push(db);
  const url = urlFor(db);
  await query(
    url,
    `create schema private;
     create table private.environment_marker (singleton boolean primary key default true, kind text not null);
     insert into private.environment_marker (kind) values ('${marker}');
     create schema auth;
     create table auth.users (id uuid primary key, email text);
     insert into auth.users values (gen_random_uuid(), 'pessoa.ficticia@exemplo.invalid');
     grant usage on schema private to ${RO_ROLE};
     grant select on private.environment_marker to ${RO_ROLE};`,
  );
  const migrations = await mkdtemp(join(tmpdir(), 'migtest-arquivos-'));
  dirs.push(migrations);
  for (const name of applied)
    await writeFile(join(migrations, name), files[name]);
  const setup = await prepareWorkdir({
    trustedRoot: ROOT,
    commitMigrationsDir: migrations,
  });
  dirs.push(setup);
  const pushed = await run(process.env.HOSTED_DB_SUPABASE_BIN, [
    '--workdir',
    setup,
    'db',
    'push',
    `--remote=${url}`,
    '--skip-vault',
    '--yes',
  ]);
  assert.equal(pushed.code, 0, pushed.stderr);
  await query(
    url,
    `grant usage on schema supabase_migrations to ${RO_ROLE}; grant select on supabase_migrations.schema_migrations to ${RO_ROLE};`,
  );
  for (const [name, content] of Object.entries(files))
    await writeFile(join(migrations, name), content);
  return {
    db,
    url,
    roUrl: urlFor(db, { user: RO_ROLE, password: RO_PASS }),
    migrations,
  };
}

const okGithub = () => ({
  repositoryIsPublic: async () => [],
  checkCi: async () => [],
  checkProvenance: async () => [],
  checkEnvironment: async () => ({
    errors: [],
    reviewers: ['revisor-ficticio'],
    preventSelf: false,
  }),
});

async function context(
  env,
  {
    dbUrl,
    github = okGithub(),
    configuredRef = REF,
    approved = [NEXT],
    hash,
    passphrase = PASS,
    expectedKind = 'testes',
    checkTarget,
  } = {},
) {
  const workdir = await prepareWorkdir({
    trustedRoot: ROOT,
    commitMigrationsDir: env.migrations,
  });
  const backupDir = await mkdtemp(join(tmpdir(), 'migtest-backup-'));
  dirs.push(workdir, backupDir);
  const files = [];
  for (const name of approved) {
    const path = join(env.migrations, name);
    if (existsSync(path)) files.push({ name, content: await readFile(path) });
  }
  return {
    inputs: {
      projectRef: REF,
      commitSha: SHA,
      migrations: approved.join(','),
      bundleSha256: hash ?? bundleHash(files),
    },
    configuredRef,
    expectedKind,
    writeEnvironment: 'banco-testes-escrita',
    dbUrl: dbUrl ?? env.url,
    passphrase,
    migrationsDir: join(workdir, 'supabase', 'migrations'),
    workdir,
    backupDir,
    secrets: [PASS, RO_PASS],
    report: createReporter(),
    deps: {
      github,
      checkTarget: checkTarget ?? (() => ({ errors: [], role: 'postgres' })),
    },
  };
}

async function history(url) {
  return (
    await query(
      url,
      'select version from supabase_migrations.schema_migrations order by 1',
    )
  ).map((r) => r[0]);
}

async function hasColumn(url) {
  const [[n]] = await query(
    url,
    "select count(*) from information_schema.columns where table_name = 'itens_ficticios' and column_name = 'arquivado_em'",
  );
  return n === '1';
}

async function expectBlocked(promise, pattern) {
  await assert.rejects(promise, (error) => {
    assert.ok(
      error instanceof Blocked,
      `esperava BLOQUEIO, veio: ${error.message}`,
    );
    assert.match(error.message, pattern);
    return true;
  });
}

// ---------- SUCESSO ----------
test('sucesso: pré-validação com papel de leitura e aplicação com backup verificado', async () => {
  const env = await scratch({ files: SQL });
  const pre = await context(env, { dbUrl: env.roUrl });
  await prevalidate(pre);
  assert.match(pre.report.lines.join('\n'), /Pré-validação aprovada/);
  assert.deepEqual(
    await history(env.url),
    ['20300101000000'],
    'pré-validação não altera nada',
  );

  const ctx = await context(env);
  await apply(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /Backup conferido/);
  assert.match(text, /Concluído/);
  assert.deepEqual(await history(env.url), [
    '20300101000000',
    '20300102000000',
  ]);
  assert.ok(await hasColumn(env.url));

  const files = (await readdir(ctx.backupDir)).sort();
  assert.deepEqual(
    files,
    ['app.dump.gpg', 'auth-dados.dump.gpg', 'manifesto.json'],
    'só cifrados e manifesto',
  );
  const manifest = JSON.parse(
    await readFile(join(ctx.backupDir, 'manifesto.json'), 'utf8'),
  );
  for (const entry of manifest.arquivos)
    assert.equal(
      await decryptedSha256(join(ctx.backupDir, entry.arquivo), PASS),
      entry.sha256_decifrado,
    );
  await assert.rejects(
    decryptedSha256(
      join(ctx.backupDir, 'app.dump.gpg'),
      'senha-errada-ficticia-xxxxxxxx',
    ),
  );
  const raw = await readFile(join(ctx.backupDir, 'app.dump.gpg'));
  assert.ok(
    !raw.includes('Produto Fictício'),
    'backup não está em texto aberto',
  );
  assert.ok(
    !text.includes('Produto Fictício') && !text.includes('pessoa.ficticia'),
    'resumo sem dados',
  );
});

test('sucesso: o backup restaura num banco vazio com as mesmas linhas', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await apply(ctx);
  const target = `migtest_${randomBytes(5).toString('hex')}`;
  await query(ADMIN, `create database ${target}`);
  created.push(target);
  const plain = join(ctx.backupDir, 'restaurado.dump');
  const home = await mkdtemp(join(tmpdir(), 'gnupg-'));
  dirs.push(home);
  const dec = await run(
    'gpg',
    [
      '--homedir',
      home,
      '--batch',
      '--quiet',
      '--pinentry-mode',
      'loopback',
      '--passphrase-fd',
      '0',
      '--output',
      plain,
      '--decrypt',
      join(ctx.backupDir, 'app.dump.gpg'),
    ],
    { input: PASS },
  );
  assert.equal(dec.code, 0);
  const { pg } = await import('../../scripts/hosted-db/tools.mjs');
  const restored = await pg(
    'pg_restore',
    [
      '--no-owner',
      '--no-privileges',
      '--clean',
      '--if-exists',
      '--dbname',
      urlFor(target).replace('?sslmode=disable', ''),
      '/work/restaurado.dump',
    ],
    { workDir: ctx.backupDir },
  );
  assert.equal(restored.code, 0, restored.stderr);
  const [[count]] = await query(
    urlFor(target),
    'select count(*) from public.itens_ficticios',
  );
  assert.equal(count, '3');
  assert.deepEqual(
    await history(urlFor(target)),
    ['20300101000000'],
    'backup é do estado ANTES da migração',
  );
});

// ---------- FALHA ----------
test('falha: erro no meio da migração desfaz a transação e mantém o backup', async () => {
  const broken = `${SQL[NEXT]}select 1 / 0;\n`;
  const env = await scratch({ files: { [BASE]: SQL[BASE], [NEXT]: broken } });
  const ctx = await context(env);
  await assert.rejects(apply(ctx), (error) => {
    assert.ok(!(error instanceof Blocked));
    assert.match(error.message, /A aplicação falhou/);
    assert.match(error.message, /caso B/);
    return true;
  });
  assert.deepEqual(await history(env.url), ['20300101000000']);
  assert.equal(await hasColumn(env.url), false, 'nada da migração ficou');
  assert.ok(
    (await readdir(ctx.backupDir)).includes('app.dump.gpg'),
    'backup ficou guardado',
  );
});

test('falha: validação posterior pega tabela nova sem RLS (caso D)', async () => {
  const noRls = '20300102000000_tabela_sem_rls.sql';
  const env = await scratch({
    files: {
      [BASE]: SQL[BASE],
      [noRls]: 'create table public.sem_rls_ficticia (id int);\n',
    },
  });
  const ctx = await context(env, { approved: [noRls] });
  await assert.rejects(apply(ctx), /sem RLS: sem_rls_ficticia[\s\S]*caso D/);
});

test('falha: validação posterior pega migração que apaga dados (caso D)', async () => {
  const del = '20300102000000_apaga_ficticia.sql';
  const env = await scratch({
    files: {
      [BASE]: SQL[BASE],
      [del]: 'delete from public.itens_ficticios where id = 3;\n',
    },
  });
  const ctx = await context(env, { approved: [del] });
  await assert.rejects(
    apply(ctx),
    /contagem de linhas mudou em: public\.itens_ficticios[\s\S]*caso D/,
  );
});

// ---------- BLOQUEIO (nada muda no banco e nenhum backup é feito) ----------
async function assertUntouched(env, ctx) {
  assert.deepEqual(await history(env.url), ['20300101000000']);
  assert.equal(await hasColumn(env.url), false);
  if (ctx) assert.deepEqual(await readdir(ctx.backupDir), []);
}

test('bloqueio: migração pendente não aprovada', async () => {
  const extra = '20300103000000_extra_ficticia.sql';
  const env = await scratch({ files: { ...SQL, [extra]: 'select 1;\n' } });
  const ctx = await context(env);
  await expectBlocked(
    apply(ctx),
    /NÃO foram aprovadas: 20300103000000_extra_ficticia\.sql/,
  );
  await assertUntouched(env, ctx);
});

test('bloqueio: migração fora de ordem (exigiria --include-all)', async () => {
  const old = '20291231000000_antiga_ficticia.sql';
  const env = await scratch({ files: { ...SQL, [old]: 'select 1;\n' } });
  const ctx = await context(env, { approved: [old, NEXT] });
  await expectBlocked(apply(ctx), /--include-all/);
  await assertUntouched(env, ctx);
});

test('bloqueio: sha256 diferente do aprovado', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env, { hash: '0'.repeat(64) });
  await expectBlocked(apply(ctx), /sha256 dos arquivos no commit/);
  await assertUntouched(env, ctx);
});

test('bloqueio: projeto diferente do autorizado e conexão de outro projeto', async () => {
  const env = await scratch({ files: SQL });
  await expectBlocked(
    apply(await context(env, { configuredRef: 'outroprojetoficticio' })),
    /não é o projeto autorizado/,
  );
  await expectBlocked(
    apply(
      await context(env, {
        checkTarget: () => ({
          errors: [
            'A conexão guardada é de OUTRO projeto Supabase, não do autorizado.',
          ],
        }),
      }),
    ),
    /OUTRO projeto/,
  );
  await assertUntouched(env);
});

test('bloqueio: CI vermelha, commit não revisado, ambiente sem revisor e repositório privado', async () => {
  const env = await scratch({ files: SQL });
  const cases = [
    [
      'checkCi',
      ['CI: o check "banco-api-e2e" terminou como "failure".'],
      /failure/,
    ],
    [
      'checkProvenance',
      ['O commit não está na main nem é a ponta de um PR aberto.'],
      /não está na main/,
    ],
    ['repositoryIsPublic', ['O repositório deixou de ser público.'], /público/],
  ];
  for (const [method, errors, pattern] of cases) {
    const github = { ...okGithub(), [method]: async () => errors };
    await expectBlocked(apply(await context(env, { github })), pattern);
  }
  const noReviewer = {
    ...okGithub(),
    checkEnvironment: async () => ({
      errors: ['Ambiente de escrita sem revisor obrigatório.'],
      reviewers: [],
    }),
  };
  await expectBlocked(
    apply(await context(env, { github: noReviewer })),
    /sem revisor/,
  );
  await assertUntouched(env);
});

test('bloqueio: banco marcado como produção quando o ambiente espera testes', async () => {
  const env = await scratch({ marker: 'producao', files: SQL });
  const ctx = await context(env);
  await expectBlocked(apply(ctx), /se declara "producao"/);
  await assertUntouched(env, ctx);
});

test('bloqueio: histórico remoto com migração que não existe no commit', async () => {
  const env = await scratch({ files: SQL });
  await rm(join(env.migrations, BASE));
  const ctx = await context(env);
  await expectBlocked(apply(ctx), /divergiu/);
  await assertUntouched(env, ctx);
});

test('bloqueio: senha do backup fraca, antes de qualquer acesso ao banco', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env, { passphrase: 'curta' });
  await expectBlocked(apply(ctx), /BACKUP_PASSPHRASE/);
  await assertUntouched(env, ctx);
});

test('bloqueio: papel de leitura não consegue aplicar', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env, { dbUrl: env.roUrl });
  await assert.rejects(apply(ctx));
  await assertUntouched(env);
});

test('bloqueio: arquivo aprovado ausente no commit', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env, {
    approved: [NEXT, '20300109000000_inexistente.sql'],
    hash: '1'.repeat(64),
  });
  await expectBlocked(apply(ctx), /não existem no commit/);
  await assertUntouched(env, ctx);
});

test('nada é pendente: aplicar de novo a mesma migração bloqueia', async () => {
  const env = await scratch({ files: SQL });
  await apply(await context(env));
  await expectBlocked(
    apply(await context(env)),
    /o banco já tem: 20300102000000/,
  );
});

test('ponto de entrada: destino fora do Supabase bloqueia com código 2 e não vaza a senha', async () => {
  const { main } = await import('../../scripts/hosted-db/run.mjs');
  const env = await scratch({ files: SQL });
  const out = [];
  const code = await main(
    'aplicar',
    {
      DB_URL: env.url.replace(
        'postgres:postgres@',
        'postgres:senhaficticia123@',
      ),
      BACKUP_PASSPHRASE: PASS,
      INPUT_PROJETO: REF,
      INPUT_COMMIT: SHA,
      INPUT_MIGRACOES: NEXT,
      INPUT_SHA256: 'a'.repeat(64),
      CONFIG_PROJECT_REF: REF,
      WRITE_ENVIRONMENT: 'banco-testes-escrita',
      TRUSTED_ROOT: ROOT,
      COMMIT_MIGRATIONS_DIR: env.migrations,
      BACKUP_DIR: await mkdtemp(join(tmpdir(), 'migtest-backup-')),
      GITHUB_TOKEN: 'token-ficticio',
      GITHUB_REPOSITORY: 'dono/repo',
    },
    (line) => out.push(line),
  );
  assert.equal(code, 2);
  const visible = out.filter((l) => !l.startsWith('::add-mask::')).join('\n');
  assert.match(visible, /BLOQUEADO[\s\S]*reconhecível/);
  assert.ok(!visible.includes('senhaficticia123') && !visible.includes(PASS));
  assert.ok(out.includes('::add-mask::senhaficticia123'));
  await assertUntouched(env);
});

test('ponto de entrada: etapa desconhecida ou sem segredo bloqueia', async () => {
  const { main } = await import('../../scripts/hosted-db/run.mjs');
  const out = [];
  assert.equal(await main('apagar', {}, (l) => out.push(l)), 2);
  assert.equal(await main('aplicar', {}, (l) => out.push(l)), 2);
  assert.match(out.join('\n'), /segredo da conexão/);
});

test('bloqueio: GitHub fora do ar ou sem permissão não deixa seguir', async () => {
  const env = await scratch({ files: SQL });
  const github = {
    ...okGithub(),
    checkEnvironment: async () => {
      throw new Error(
        'GitHub respondeu HTTP 403 para /environments/banco-testes-escrita',
      );
    },
  };
  await expectBlocked(
    apply(await context(env, { github })),
    /Não foi possível conferir no GitHub \(GitHub respondeu HTTP 403/,
  );
  await assertUntouched(env);
});
