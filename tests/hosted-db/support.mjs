// Apoio dos testes do fluxo D-081 que usam bancos descartáveis (copiado de flow.test.mjs para o ensaio de
// backup e restauração, sem alterar aquele arquivo).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';
import { Blocked, bundleHash } from '../../scripts/hosted-db/lib.mjs';
import { createReporter } from '../../scripts/hosted-db/flow.mjs';
import { prepareWorkdir } from '../../scripts/hosted-db/run.mjs';
import { query, run } from '../../scripts/hosted-db/tools.mjs';

export const ROOT = resolve(import.meta.dirname, '../..');
export const ADMIN =
  process.env.HOSTED_DB_TEST_ADMIN_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable';
export const REF = 'ficticioficticio0000';
export const SHA = 'f'.repeat(40);
export const PASS = 'frase-ficticia-de-teste-com-mais-de-32-caracteres';
export const RO_ROLE = 'ci_leitura';
export const ROLE_SCRIPT = readFileSync(
  join(ROOT, 'scripts/hosted-db/papel-leitura.sql'),
  'utf8',
);
process.env.HOSTED_DB_SUPABASE_BIN ??= join(
  ROOT,
  'node_modules',
  '.bin',
  'supabase',
);

export const BASE = '20300101000000_base_ficticia.sql';
export const NEXT = '20300102000000_coluna_ficticia.sql';
export const SQL = {
  [BASE]: `create table public.itens_ficticios (id int primary key, nome text not null);
alter table public.itens_ficticios enable row level security;
insert into public.itens_ficticios values (1, 'Produto Fictício A'), (2, 'Produto Fictício B'), (3, 'Produto Fictício C');
`,
  [NEXT]: `alter table public.itens_ficticios add column arquivado_em timestamptz;
comment on column public.itens_ficticios.arquivado_em is 'fictício';
`,
};

export const created = [];
export const dirs = [];
export const containers = [];

export function urlFor(db, { user = 'postgres', password = 'postgres' } = {}) {
  const u = new URL(ADMIN);
  u.username = user;
  u.password = password;
  u.pathname = `/${db}`;
  u.searchParams.set('sslmode', 'disable');
  return u.toString();
}

// Banco descartável com marcador do ambiente, contas fictícias e a migração base já aplicada pela CLI.
export async function scratch({
  marker = 'testes',
  files = { [BASE]: SQL[BASE] },
  applied = [BASE],
  appliedContent,
  extraSql = '',
  afterSql = '',
  authSql,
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
     ${
       authSql ??
       `create schema auth;
     create table auth.users (id uuid primary key, email text);
     insert into auth.users values (gen_random_uuid(), 'pessoa.ficticia@exemplo.invalid');`
     }
     create schema extensions;
     create extension pgcrypto with schema extensions;
     ${extraSql}`,
  );
  const migrations = await mkdtemp(join(tmpdir(), 'migtest-arquivos-'));
  dirs.push(migrations);
  for (const name of applied)
    await writeFile(join(migrations, name), (appliedContent ?? files)[name]);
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
  if (afterSql) await query(url, afterSql);
  // Papel de leitura pelo script REAL; a senha aparece uma única vez na saída.
  const rows = await query(url, ROLE_SCRIPT);
  const password = rows.at(-1)[1];
  for (const name of applied)
    if (!(name in files)) await rm(join(migrations, name), { force: true });
  for (const [name, content] of Object.entries(files))
    await writeFile(join(migrations, name), content);
  return {
    db,
    url,
    roUrl: urlFor(db, { user: RO_ROLE, password }),
    migrations,
  };
}

export const okGithub = () => ({
  repositoryIsPublic: async () => [],
  checkRelease: async () => [],
  checkTagRuleset: async () => ({ errors: [], warnings: [] }),
  checkCi: async () => [],
  checkProvenance: async () => [],
  checkEnvironment: async () => ({
    errors: [],
    reviewers: ['revisor-ficticio'],
    preventSelf: false,
  }),
});

export async function context(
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
    tools,
    insecure = true,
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
    secrets: [PASS],
    report: createReporter(),
    allowInsecureTls: insecure,
    release: {
      ref: 'refs/tags/migracoes-ficticia',
      refType: 'tag',
      sha: SHA,
    },
    fingerprint: 'f'.repeat(64),
    deps: {
      tools,
      github,
      checkTarget: checkTarget ?? (() => ({ errors: [], role: 'postgres' })),
    },
  };
}

export async function history(url) {
  return (
    await query(
      url,
      'select version from supabase_migrations.schema_migrations order by 1',
    )
  ).map((r) => r[0]);
}

export async function hasColumn(url) {
  const [[n]] = await query(
    url,
    "select count(*) from information_schema.columns where table_name = 'itens_ficticios' and column_name = 'arquivado_em'",
  );
  return n === '1';
}

export async function expectBlocked(promise, pattern, label = '') {
  await assert.rejects(promise, (error) => {
    assert.ok(
      error instanceof Blocked,
      `${label} esperava BLOQUEIO, veio: ${error.message}`,
    );
    assert.match(error.message, pattern);
    return true;
  });
}

export const PEM_FICTICIO =
  '-----BEGIN CERTIFICATE-----\nMIIBficticio\n-----END CERTIFICATE-----';

// Zip do que o workflow envia ao GitHub: só *.gpg e manifesto.json (o que o passo de upload lista).
export async function uploadSet(dir) {
  const names = (await readdir(dir)).filter(
    (n) => n.endsWith('.gpg') || n === 'manifesto.json',
  );
  const out = join(await mkdtemp(join(tmpdir(), 'migtest-zip-')), 'a.zip');
  dirs.push(join(out, '..'));
  const zipped = await run('zip', [
    '-q',
    '-j',
    out,
    ...names.map((n) => join(dir, n)),
  ]);
  assert.equal(zipped.code, 0, zipped.stderr);
  return readFile(out);
}

export async function cleanup() {
  for (const db of created)
    await query(ADMIN, `drop database if exists ${db} with (force)`).catch(
      () => {},
    );
  await query(ADMIN, `drop role if exists ${RO_ROLE}`).catch(() => {});
  for (const container of containers)
    await run('docker', ['rm', '-f', container]).catch(() => {});
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
}

export async function prepareRole() {
  await query(ADMIN, `drop role if exists ${RO_ROLE}`).catch(() => {});
}

process.env.HOSTED_DB_SUPABASE_BIN ??= join(
  ROOT,
  'node_modules',
  '.bin',
  'supabase',
);
