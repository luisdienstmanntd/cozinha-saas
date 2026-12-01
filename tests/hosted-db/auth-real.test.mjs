// D-081, revisão P3: o esquema auth do Supabase tem estrutura própria (tipos, funções, políticas, privilégios,
// gatilhos, índices). Estes testes usam a estrutura REAL do auth do Supabase local, copiada (só estrutura) para um
// banco descartável, com usuários e dados exclusivamente fictícios, e mostram o que a restauração num PostgreSQL
// comum reproduz e o que ela acusa.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  ensaioBackup,
  ensaioConferir,
  ensaioRestaurar,
} from '../../scripts/hosted-db/ensaio.mjs';
import * as realTools from '../../scripts/hosted-db/tools.mjs';
const { query } = realTools;
import {
  ADMIN,
  SQL,
  cleanup,
  context,
  created,
  dirs,
  expectBlocked,
  prepareRole,
  scratch,
  urlFor,
  uploadSet,
} from './support.mjs';

before(async () => {
  await prepareRole();
  await query(ADMIN, 'drop role if exists dono_auth_ficticio').catch(() => {});
  await query(ADMIN, 'create role dono_auth_ficticio nologin');
  await query(ADMIN, 'grant dono_auth_ficticio to postgres');
});
after(async () => {
  await cleanup();
  await query(ADMIN, 'drop role if exists dono_auth_ficticio').catch(() => {});
});

// Estrutura real do auth do Supabase local (pg_dump só do esquema, sem dados).
async function realAuthStructure() {
  const dir = await mkdtemp(join(tmpdir(), 'auth-real-'));
  dirs.push(dir);
  const result = await realTools.pg(
    'pg_dump',
    [
      '--schema-only',
      '--no-owner',
      '--schema',
      'auth',
      '--file',
      '/work/auth.sql',
    ],
    { dbUrl: ADMIN, workDir: dir },
  );
  assert.equal(result.code, 0, 'pg_dump do auth local');
  const sql = await readFile(join(dir, 'auth.sql'), 'utf8');
  // comandos de cliente do psql (\restrict etc.) não valem dentro de -c
  return sql
    .split('\n')
    .filter(
      (line) =>
        !line.startsWith('\\') &&
        // o papel postgres local não é superusuário: não consegue mudar privilégios padrão de papéis do Supabase
        !/^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_/.test(line),
    )
    .join('\n');
}

const FICTIONAL_USERS = `
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated',
          'pessoa.um.ficticia@exemplo.invalid', 'hash-ficticio-1', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
         ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated',
          'pessoa.dois.ficticia@exemplo.invalid', 'hash-ficticio-2', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values ('pessoa.um.ficticia@exemplo.invalid', '11111111-1111-1111-1111-111111111111', '{"sub":"11111111-1111-1111-1111-111111111111"}', 'email', now(), now()),
         ('pessoa.dois.ficticia@exemplo.invalid', '22222222-2222-2222-2222-222222222222', '{"sub":"22222222-2222-2222-2222-222222222222"}', 'email', now(), now());
  create table public.perfis_ficticios (
    id uuid primary key references auth.users (id) on delete cascade, apelido text);
  insert into public.perfis_ficticios values ('11111111-1111-1111-1111-111111111111', 'Fictício Um');
  alter table public.perfis_ficticios enable row level security;
  create policy dono_ficticio on public.perfis_ficticios for select to authenticated using (id = auth.uid());
`;

const c0 = (state) => state.catalogo;

// Donos diferentes de postgres, aplicados depois do papel de leitura (o papel postgres local não é superusuário).
const OWNERS = `
  grant create on schema auth to dono_auth_ficticio;
  alter table auth.users owner to dono_auth_ficticio;
  alter function auth.uid() owner to dono_auth_ficticio;
`;

async function ensaioContext(env) {
  const ctx = await context(env);
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
  return ctx;
}

async function fluxo(ctx) {
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);
  await ensaioRestaurar(ctx);
}

test('auth real do Supabase local: backup, restauração num PostgreSQL comum e comparação do catálogo do auth', async () => {
  const authSql = await realAuthStructure();
  assert.match(authSql, /CREATE TABLE auth\.users/);
  const env = await scratch({
    files: SQL,
    authSql,
    afterSql: FICTIONAL_USERS,
  });
  await query(env.url, OWNERS);
  const ctx = await ensaioContext(env);
  await fluxo(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /Contagem de linhas igual à origem/);
  assert.match(text, /Catálogo equivalente à origem/);

  const state = JSON.parse(
    await readFile(join(ctx.backupDir, 'estado-catalogo.json'), 'utf8'),
  );
  const counts = JSON.parse(
    await readFile(join(ctx.backupDir, 'estado-contagens.json'), 'utf8'),
  );
  assert.ok(state.esquemas.includes('auth'), 'o catálogo cobre o auth');
  assert.match(c0(state).relacoes['auth.users'], /^r,dono_auth_ficticio,/);
  assert.match(c0(state).funcoes['auth.uid()'], /^f,false,dono_auth_ficticio,/);
  assert.equal(counts.contagens['auth.users'], 2);
  assert.equal(counts.contagens['auth.identities'], 2);
  // o auth real tem objetos além de tabelas: tipos, funções, gatilhos, privilégios, políticas, índices
  const c = state.catalogo;
  const authKeys = (category) =>
    Object.keys(c[category]).filter(
      (k) => k.startsWith('auth.') || k.includes('auth.'),
    );
  assert.ok(authKeys('relacoes').length > 5, 'tabelas e sequências do auth');
  assert.ok(
    Object.keys(c.tipos).some((k) => k.startsWith('auth.')),
    'enums do auth',
  );
  assert.ok(
    authKeys('funcoes').length >= 3,
    'funções do auth (uid, jwt, role, email)',
  );
  assert.ok(authKeys('indices').length > 10, 'índices do auth');
  assert.ok(authKeys('privilegios_tabelas').length > 5, 'privilégios do auth');
  // a política do aplicativo que depende de auth.uid() restaura e é comparada
  assert.ok(c.politicas['public.perfis_ficticios.dono_ficticio']);
  assert.ok(
    Object.keys(c.restricoes).some((k) => k.includes('perfis_ficticios')),
    'chave estrangeira do aplicativo para auth.users',
  );
});

test('auth real: divergência no catálogo do auth (política, privilégio ou função) bloqueia, sem enfraquecer a comparação', async () => {
  const authSql = await realAuthStructure();
  const env = await scratch({ files: SQL, authSql, afterSql: FICTIONAL_USERS });
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);
  const file = join(ctx.backupDir, 'estado-catalogo.json');
  const original = await readFile(file, 'utf8');
  const state = JSON.parse(original);
  const key = Object.keys(state.catalogo.funcoes).find((k) =>
    k.startsWith('auth.uid'),
  );
  assert.ok(key, 'auth.uid existe no auth real');
  state.catalogo.funcoes[key] = 'f,false,x,,' + '0'.repeat(32);
  await writeFile(file, JSON.stringify(state));
  await expectBlocked(
    ensaioRestaurar(ctx),
    /funcoes: 1 objeto\(s\) com definição ou privilégio diferente: auth\.uid/,
  );
  const other = JSON.parse(original);
  const grantKey = Object.keys(other.catalogo.privilegios_tabelas).find((k) =>
    k.startsWith('auth.users ->'),
  );
  assert.ok(grantKey, 'privilégios de auth.users');
  other.catalogo.privilegios_tabelas[grantKey] += ',TRUNCATE';
  await writeFile(file, JSON.stringify(other));
  await expectBlocked(
    ensaioRestaurar(ctx),
    /privilegios_tabelas: 1 objeto\(s\) com definição ou privilégio diferente: auth\.users/,
  );
});

test('recuperação em projeto Supabase novo: a estrutura do auth já existe; os dados entram por um dump só de dados reordenado, nunca direto do dump completo', async () => {
  const authSql = await realAuthStructure();
  const env = await scratch({
    files: SQL,
    authSql,
    afterSql: FICTIONAL_USERS,
  });
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  const plain = await mkdtemp(join(tmpdir(), 'recuperacao-auth-'));
  dirs.push(plain);
  await realTools.decryptToFile(
    join(ctx.backupDir, 'auth-dados.dump.gpg'),
    join(plain, 'auth-dados.dump'),
    ctx.passphrase,
  );
  const bare = (url) => url.replace('?sslmode=disable', '');
  // Passo 1: restaurar o dump COMPLETO do auth num banco comum e vazio (as restrições entram depois dos dados).
  const temp = `migtest_tmp_${Date.now().toString(36)}`;
  await query(ADMIN, `create database ${temp}`);
  created.push(temp);
  const first = await realTools.pg(
    'pg_restore',
    [
      '--no-owner',
      '--exit-on-error',
      '--dbname',
      bare(urlFor(temp)),
      '/work/auth-dados.dump',
    ],
    { workDir: plain },
  );
  assert.equal(first.code, 0, first.stderr.slice(0, 300));
  // Passo 2: dump SÓ DE DADOS do auth (o pg_dump ordena por chaves estrangeiras).
  const second = await realTools.pg(
    'pg_dump',
    [
      '--data-only',
      '--format=custom',
      '--schema',
      'auth',
      '--file',
      '/work/auth-somente-dados.dump',
    ],
    { dbUrl: urlFor(temp), workDir: plain },
  );
  assert.equal(second.code, 0, second.stderr.slice(0, 300));
  // Passo 3: "projeto novo": estrutura do auth (obra do Supabase) existe e está vazia; entram só os dados.
  const target = `migtest_novo_${Date.now().toString(36)}`;
  await query(ADMIN, `create database ${target}`);
  created.push(target);
  const url = urlFor(target);
  await query(
    url,
    `create schema extensions; create extension pgcrypto with schema extensions; ${authSql}`,
  );
  const restored = await realTools.pg(
    'pg_restore',
    [
      '--data-only',
      '--no-owner',
      '--exit-on-error',
      '--dbname',
      bare(url),
      '/work/auth-somente-dados.dump',
    ],
    { workDir: plain },
  );
  assert.equal(restored.code, 0, restored.stderr.slice(0, 300));
  const [[users]] = await query(url, 'select count(*) from auth.users');
  const [[identities]] = await query(
    url,
    'select count(*) from auth.identities',
  );
  assert.equal(users, '2');
  assert.equal(identities, '2');
});
