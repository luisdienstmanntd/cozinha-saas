// D-081: cenários de SUCESSO, FALHA e BLOQUEIO do fluxo de migrações controladas, contra bancos
// DESCARTÁVEIS criados no Postgres do Supabase local (um banco novo por cenário, apagado no fim), com
// migrações e dados FICTÍCIOS. Usa a CLI do Supabase, o cliente Postgres em contêiner e o gpg reais;
// só o GitHub e a identidade do projeto são simulados (não há projeto hospedado nos testes).
// Rodar: Supabase local no ar (npm run db:start) e `npm run test:hosted-db`.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { setTimeout } from 'node:timers';
import { URL } from 'node:url';
import {
  Blocked,
  Safe,
  bundleHash,
  withTls,
} from '../../scripts/hosted-db/lib.mjs';
import {
  applyPhase,
  backupPhase,
  createReporter,
  prevalidate,
  verifyPreserved,
} from '../../scripts/hosted-db/flow.mjs';
import * as realTools from '../../scripts/hosted-db/tools.mjs';
import { prepareWorkdir } from '../../scripts/hosted-db/run.mjs';
import { decryptedSha256, query, run } from '../../scripts/hosted-db/tools.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const ADMIN =
  process.env.HOSTED_DB_TEST_ADMIN_URL ??
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres?sslmode=disable';
const REF = 'ficticioficticio0000';
const SHA = 'f'.repeat(40);
const PASS = 'frase-ficticia-de-teste-com-mais-de-32-caracteres';
const RO_ROLE = 'ci_leitura';
const ROLE_SCRIPT = readFileSync(
  join(ROOT, 'scripts/hosted-db/papel-leitura.sql'),
  'utf8',
);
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
const containers = [];

function urlFor(db, { user = 'postgres', password = 'postgres' } = {}) {
  const u = new URL(ADMIN);
  u.username = user;
  u.password = password;
  u.pathname = `/${db}`;
  u.searchParams.set('sslmode', 'disable');
  return u.toString();
}

before(async () => {
  // O papel de leitura é o do script real (scripts/hosted-db/papel-leitura.sql), recriado em cada banco.
  await query(ADMIN, `drop role if exists ${RO_ROLE}`).catch(() => {});
});

after(async () => {
  for (const db of created)
    await query(ADMIN, `drop database if exists ${db} with (force)`).catch(
      () => {},
    );
  await query(ADMIN, `drop role if exists ${RO_ROLE}`).catch(() => {});
  for (const container of containers)
    await run('docker', ['rm', '-f', container]).catch(() => {});
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

// Banco descartável com marcador do ambiente, contas fictícias e a migração base já aplicada pela CLI.
async function scratch({
  marker = 'testes',
  files = { [BASE]: SQL[BASE] },
  applied = [BASE],
  appliedContent,
  extraSql = '',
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

const okGithub = () => ({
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

async function expectBlocked(promise, pattern, label = '') {
  await assert.rejects(promise, (error) => {
    assert.ok(
      error instanceof Blocked,
      `${label} esperava BLOQUEIO, veio: ${error.message}`,
    );
    assert.match(error.message, pattern);
    return true;
  });
}

const PEM_FICTICIO =
  '-----BEGIN CERTIFICATE-----\nMIIBficticio\n-----END CERTIFICATE-----';

// Zip do que o workflow envia ao GitHub: só *.gpg e manifesto.json (o que o passo de upload lista).
async function uploadSet(dir) {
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

// Etapas A, B, C do workflow: backup, "upload" simulado e conferência baixando de volta.
async function backupAndPreserve(ctx, { download } = {}) {
  await backupPhase(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact =
    download ?? (() => uploadSet(ctx.backupDir));
  await verifyPreserved(ctx);
}

// Etapas A, B, C e D: o mesmo caminho do workflow, na mesma ordem.
async function apply(ctx, options) {
  await backupAndPreserve(ctx, options);
  await applyPhase(ctx);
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

  const files = (await readdir(ctx.backupDir))
    .filter((n) => !n.startsWith('estado-'))
    .sort();
  assert.deepEqual(
    files,
    ['app.dump.gpg', 'auth-dados.dump.gpg', 'manifesto.json'],
    'só cifrados e manifesto (as contagens ficam em arquivos estado-* que não sobem)',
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
    'backup',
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
      SUPABASE_SSL_CA: PEM_FICTICIO,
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
  const semCa = await main(
    'prevalidar',
    { DB_URL: 'postgresql://u:p@h/db', SSL_MODE: 'require' },
    (l) => out.push(l),
  );
  assert.equal(semCa, 2);
  assert.match(out.join('\n'), /Não há modo sem verificação/);
  assert.match(out.join('\n'), /SUPABASE_SSL_CA/);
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

// =====================================================================================================
// Revisão técnica de 29/11/2026: pontos 1 a 6
// =====================================================================================================

// ---------- Ponto 1: o papel de leitura do script real cobre a pré-validação e nada além ----------
test('ponto 1: ci_leitura (script real) faz pré-validação e dry-run da CLI, mas não lê dados nem escreve', async () => {
  const env = await scratch({ files: SQL });
  const pre = await context(env, { dbUrl: env.roUrl });
  await prevalidate(pre);
  const text = pre.report.lines.join('\n');
  assert.match(text, /Simulação \(dry-run, papel de leitura\)/);
  assert.match(text, /Pré-validação aprovada/);
  const denied = [
    'select * from public.itens_ficticios',
    'select * from auth.users',
    "insert into supabase_migrations.schema_migrations (version) values ('20300109000000')",
    'create table public.invasor (id int)',
    "update private.environment_marker set kind = 'producao'",
    'delete from supabase_migrations.schema_migrations',
  ];
  for (const sql of denied)
    await assert.rejects(
      query(env.roUrl, sql),
      /permission denied|read-only|must be owner/i,
      sql,
    );
  assert.deepEqual(await history(env.url), ['20300101000000']);
  // A CLI só precisa ler o histórico: o dry-run e os advisors rodam com este papel.
  const dry = await realTools.supabase(
    [
      'db',
      'push',
      `--remote=${env.roUrl}`,
      '--dry-run',
      '--skip-vault',
      '--yes',
    ],
    { workdir: (await context(env)).workdir },
  );
  assert.equal(dry.json.dryRun, true);
  assert.deepEqual(dry.json.migrations, [NEXT]);
});

// ---------- Pontos 2 e 3: cobertura e ordem backup → upload → conferência → aplicação ----------
test('ponto 2: esquemas do aplicativo entram no backup; Storage, Vault e esquemas do Supabase aparecem como NÃO cobertos', async () => {
  const env = await scratch({
    files: SQL,
    extraSql: `create schema app_extra; create table app_extra.coisas (id int primary key);
      insert into app_extra.coisas values (1), (2);
      create schema storage; create table storage.objects (id int);
      insert into storage.objects values (1);
      create schema vault; create table vault.secrets (id int);`,
  });
  const ctx = await context(env);
  await apply(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /esquemas do aplicativo \(.*app_extra.*\)/);
  assert.match(text, /NÃO entram:.*storage/);
  assert.match(text, /⚠️ 1 arquivo\(s\) no Storage/);
  assert.ok(
    !/Vault \(/.test(text) || !text.includes('⚠️ 0'),
    'vault vazio não gera aviso',
  );
  const manifest = JSON.parse(
    await readFile(join(ctx.backupDir, 'manifesto.json'), 'utf8'),
  );
  assert.ok(manifest.esquemas_do_aplicativo.includes('app_extra'));
  assert.ok(manifest.esquemas_fora_do_backup.includes('storage'));
  assert.ok(!JSON.stringify(manifest).includes('Produto Fictício'));
  const counts = JSON.parse(
    await readFile(join(ctx.backupDir, 'estado-contagens.json'), 'utf8'),
  );
  assert.equal(counts.contagens['app_extra.coisas'], 2);
  assert.equal(counts.contagens['public.itens_ficticios'], 3);
  assert.equal(counts.contagens['auth.users'], 1);
});

test('ponto 3: upload que falha (sem identificador de artefato) impede a aplicação', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await backupPhase(ctx);
  ctx.artifactId = '';
  await expectBlocked(verifyPreserved(ctx), /NÃO foi preservado/);
  await expectBlocked(applyPhase(ctx), /Não há backup verificado e preservado/);
  assert.deepEqual(await history(env.url), ['20300101000000']);
  assert.equal(await hasColumn(env.url), false);
});

test('ponto 3: artefato que não pode ser baixado, vem corrompido ou incompleto impede a aplicação', async () => {
  const cases = [
    [
      'download falha',
      () => Promise.reject(new Error('GitHub respondeu HTTP 404')),
      /Não foi possível baixar o backup preservado/,
    ],
    [
      'não é zip',
      async () => Buffer.from('isto não é um zip'),
      /Não foi possível baixar o backup preservado/,
    ],
  ];
  for (const [label, download, pattern] of cases) {
    const env = await scratch({ files: SQL });
    const ctx = await context(env);
    await expectBlocked(apply(ctx, { download }), pattern, label);
    assert.equal(await hasColumn(env.url), false, label);
  }
  // corrompido: o zip enviado tem um .gpg diferente do manifesto
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  const corrupt = async () => {
    const dir = await mkdtemp(join(tmpdir(), 'migtest-corrompido-'));
    dirs.push(dir);
    for (const name of await readdir(ctx.backupDir))
      if (name.endsWith('.gpg') || name === 'manifesto.json')
        await writeFile(
          join(dir, name),
          (await readFile(join(ctx.backupDir, name))).subarray(0, 40),
        );
    return uploadSet(dir);
  };
  await expectBlocked(
    apply(ctx, { download: corrupt }),
    /alterado ou corrompido/,
  );
  // incompleto: falta o arquivo das contas
  const env2 = await scratch({ files: SQL });
  const ctx2 = await context(env2);
  const partial = async () => {
    const dir = await mkdtemp(join(tmpdir(), 'migtest-parcial-'));
    dirs.push(dir);
    for (const name of ['app.dump.gpg', 'manifesto.json'])
      await writeFile(
        join(dir, name),
        await readFile(join(ctx2.backupDir, name)),
      );
    return uploadSet(dir);
  };
  await expectBlocked(
    apply(ctx2, { download: partial }),
    /Arquivo do backup ausente: auth-dados\.dump\.gpg/,
  );
  for (const e of [env, env2]) assert.equal(await hasColumn(e.url), false);
});

test('ponto 3: a aplicação recusa backup adulterado, manifesto trocado ou etapa C pulada', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await backupAndPreserve(ctx);
  const gpg = join(ctx.backupDir, 'app.dump.gpg');
  const original = await readFile(gpg);
  await writeFile(gpg, Buffer.concat([original, Buffer.from('x')]));
  await expectBlocked(applyPhase(ctx), /alterado ou corrompido/);
  await writeFile(gpg, original);
  const manifestPath = join(ctx.backupDir, 'manifesto.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  await writeFile(
    manifestPath,
    `${JSON.stringify({ ...manifest, criado_em: '2020-01-01T00:00:00Z' })}\n`,
  );
  await expectBlocked(applyPhase(ctx), /não corresponde ao manifesto atual/);
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  await rm(join(ctx.backupDir, 'estado-preservado.json'));
  await expectBlocked(applyPhase(ctx), /Não há backup verificado e preservado/);
  await assertUntouched(env);
});

test('ponto 3: banco muda entre o backup e a aplicação (dados ou histórico): nada é aplicado', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await backupAndPreserve(ctx);
  await query(
    env.url,
    "insert into public.itens_ficticios values (99, 'Produto Fictício Z')",
  );
  await expectBlocked(applyPhase(ctx), /dados mudaram depois do backup/);
  assert.equal(await hasColumn(env.url), false);

  const env2 = await scratch({ files: SQL });
  const ctx2 = await context(env2);
  await backupAndPreserve(ctx2);
  await query(
    env2.url,
    "insert into supabase_migrations.schema_migrations (version, name) values ('20300105000000', 'fora_do_fluxo')",
  );
  await expectBlocked(
    applyPhase(ctx2),
    /divergiu|histórico de migrações mudou/,
  );
  assert.equal(await hasColumn(env2.url), false);
});

test('ponto 3: falha de pg_dump, criptografia, decifragem, sumário ou contagem impede a aplicação e não deixa dump aberto', async () => {
  const wrap = (overrides) => ({ ...realTools, ...overrides });
  const cases = [
    [
      'pg_dump',
      wrap({
        pg: async (tool, args, opts) =>
          tool === 'pg_dump'
            ? { code: 1, stdout: '', stderr: 'falha simulada' }
            : realTools.pg(tool, args, opts),
      }),
      /falhou e nada foi aplicado: .*Detalhes omitidos de propósito/,
    ],
    [
      'criptografia',
      wrap({
        encryptFile: async () => {
          throw new Safe('Falha ao criptografar o backup.');
        },
      }),
      /Falha ao criptografar/,
    ],
    [
      'decifragem',
      wrap({ decryptedSha256: async () => '0'.repeat(64) }),
      /não decifra para o mesmo conteúdo/,
    ],
    [
      'sumário',
      wrap({ listDump: async () => ['; vazio'] }),
      /sumário do backup não lista/,
    ],
    [
      'contagem',
      wrap({
        countRowsInDump: async () => new Map([['public.itens_ficticios', 1]]),
      }),
      /não confere com o banco/,
    ],
  ];
  for (const [label, tools, pattern] of cases) {
    const env = await scratch({ files: SQL });
    const ctx = await context(env, { tools });
    await expectBlocked(apply(ctx), pattern, label);
    assert.equal(await hasColumn(env.url), false, label);
    const left = (await readdir(ctx.backupDir)).filter((n) =>
      n.endsWith('.dump'),
    );
    assert.deepEqual(left, [], `${label}: nenhum dump aberto sobra`);
    assert.ok(
      !(await readdir(ctx.backupDir)).includes('estado-preservado.json'),
      label,
    );
  }
});

// ---------- Ponto 5: tag de liberação e regra de tags bloqueiam a execução ----------
test('ponto 5: execução fora de tag, commit da tag fora da main ou regra de tags ausente bloqueiam', async () => {
  const env = await scratch({ files: SQL });
  const cases = [
    [
      'checkRelease',
      ['O workflow só roda a partir de uma tag migracoes-*.'],
      /só roda a partir de uma tag/,
    ],
    [
      'checkRelease',
      ['O commit da tag de liberação não está na main.'],
      /não está na main/,
    ],
  ];
  for (const [method, errors, pattern] of cases) {
    const github = { ...okGithub(), [method]: async () => errors };
    await expectBlocked(apply(await context(env, { github })), pattern);
  }
  const noRule = {
    ...okGithub(),
    checkTagRuleset: async () => ({
      errors: ['Não há regra (ruleset) de tags ativa.'],
      warnings: [],
    }),
  };
  await expectBlocked(
    apply(await context(env, { github: noRule })),
    /Não há regra/,
  );
  const warned = {
    ...okGithub(),
    checkTagRuleset: async () => ({
      errors: [],
      warnings: ['exceção de administrador'],
    }),
  };
  const ctx = await context(env, { github: warned });
  await apply(ctx);
  assert.match(ctx.report.lines.join('\n'), /⚠️ exceção de administrador/);
});

// ---------- Ponto 6: o que o banco já aplicou tem de ser o que o commit contém ----------
test('ponto 6: mesma versão com conteúdo diferente (o caso dos PRs #98 e #102) bloqueia', async () => {
  const different = `${SQL[BASE]}alter table public.itens_ficticios add column notas text;\n`;
  const env = await scratch({
    files: { [BASE]: different, [NEXT]: SQL[NEXT] },
    applied: [BASE],
    appliedContent: { [BASE]: SQL[BASE] },
  });
  await expectBlocked(
    apply(await context(env)),
    /conteúdo diferente do arquivo deste commit/,
  );
  await assertUntouched(env);
});

test('ponto 6: mesma versão com outro nome bloqueia', async () => {
  const renamed = '20300101000000_outro_nome.sql';
  const env = await scratch({
    files: { [renamed]: SQL[BASE], [NEXT]: SQL[NEXT] },
    applied: [BASE],
    appliedContent: { [BASE]: SQL[BASE] },
  });
  await expectBlocked(
    apply(await context(env)),
    /com o nome "base_ficticia", mas o commit a chama de "outro_nome"/,
  );
  await assertUntouched(env);
});

test('ponto 6: comentários e espaços diferentes não geram falso bloqueio', async () => {
  const spaced = `-- comentário novo\n${SQL[BASE].replace(/;\n/g, ' ;\n\n')}`;
  const env = await scratch({
    files: { [BASE]: spaced, [NEXT]: SQL[NEXT] },
    applied: [BASE],
    appliedContent: { [BASE]: SQL[BASE] },
  });
  const ctx = await context(env);
  await apply(ctx);
  assert.ok(await hasColumn(env.url));
});

// ---------- Ponto 4: TLS com verificação da identidade do servidor ----------
async function tlsServer() {
  const dir = await mkdtemp(join(tmpdir(), 'migtest-tls-'));
  dirs.push(dir);
  const sh = (args) => run('openssl', args, { cwd: dir });
  await sh([
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    'ca.key',
    '-out',
    'ca.crt',
    '-subj',
    '/CN=CA de teste',
    '-days',
    '2',
  ]);
  await sh([
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    'outra.key',
    '-out',
    'outra.crt',
    '-subj',
    '/CN=Outra CA',
    '-days',
    '2',
  ]);
  await sh([
    'req',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    'server.key',
    '-out',
    'server.csr',
    '-subj',
    '/CN=localhost',
  ]);
  await writeFile(join(dir, 'ext.cnf'), 'subjectAltName=DNS:localhost\n');
  const signed = await sh([
    'x509',
    '-req',
    '-in',
    'server.csr',
    '-CA',
    'ca.crt',
    '-CAkey',
    'ca.key',
    '-CAcreateserial',
    '-out',
    'server.crt',
    '-days',
    '2',
    '-extfile',
    'ext.cnf',
  ]);
  assert.equal(signed.code, 0, signed.stderr);
  const { chmod } = await import('node:fs/promises');
  for (const name of await readdir(dir)) await chmod(join(dir, name), 0o644);
  const port = 56000 + Math.floor(Math.random() * 900);
  const name = `migtest-tls-${randomBytes(4).toString('hex')}`;
  containers.push(name);
  const started = await run('docker', [
    'run',
    '-d',
    '--name',
    name,
    '-v',
    `${dir}:/certs:ro`,
    '-p',
    `127.0.0.1:${port}:5432`,
    '-e',
    'POSTGRES_PASSWORD=senha_ficticia',
    '--entrypoint',
    'bash',
    process.env.HOSTED_DB_PG_IMAGE ?? 'postgres:17.9-bookworm',
    '-c',
    'cp /certs/server.crt /certs/server.key /tmp/ && chown postgres:postgres /tmp/server.* && chmod 600 /tmp/server.key && exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key',
  ]);
  assert.equal(started.code, 0, started.stderr);
  const base = (host) =>
    `postgresql://postgres:senha_ficticia@${host}:${port}/postgres`;
  for (let i = 0; i < 40; i++) {
    try {
      await query(`${base('127.0.0.1')}?sslmode=require`, 'select 1');
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return {
    dir,
    base,
    ca: join(dir, 'ca.crt'),
    otherCa: join(dir, 'outra.crt'),
  };
}

test('ponto 4: verify-full aceita só o servidor com certificado da autoridade e nome correto', async () => {
  const tls = await tlsServer();
  const url = (host, mode, caFile) => withTls(tls.base(host), { mode, caFile });
  // libpq (psql em contêiner) e CLI do Supabase: mesmo veredito
  assert.deepEqual(
    await query(url('localhost', 'verify-full', tls.ca), 'select 1'),
    [['1']],
  );
  await assert.rejects(
    query(url('localhost', 'verify-full', tls.otherCa), 'select 1'),
    /certificate verify failed/,
  );
  await assert.rejects(
    query(url('127.0.0.1', 'verify-full', tls.ca), 'select 1'),
    /certificate|verif|does not match/i,
  );
  assert.deepEqual(
    await query(url('127.0.0.1', 'verify-ca', tls.ca), 'select 1'),
    [['1']],
    'verify-ca confere a cadeia, não o nome',
  );
  const workdir = await prepareWorkdir({
    trustedRoot: ROOT,
    commitMigrationsDir: (await scratch({ files: SQL })).migrations,
  });
  dirs.push(workdir);
  const cli = (target) =>
    realTools.supabase(
      [
        'db',
        'push',
        `--remote=${target}`,
        '--dry-run',
        '--skip-vault',
        '--yes',
      ],
      { workdir },
    );
  assert.equal(
    (await cli(url('localhost', 'verify-full', tls.ca))).json.dryRun,
    true,
  );
  assert.equal(
    (await cli(url('localhost', 'verify-full', tls.otherCa))).json._tag,
    'Error',
  );
  assert.equal(
    (await cli(url('127.0.0.1', 'verify-ca', tls.ca))).json.dryRun,
    true,
  );
});

test('ponto 4: o fluxo completo exige TLS verificado; sslmode=require e certificado errado bloqueiam', async () => {
  const tls = await tlsServer();
  const admin = `${tls.base('localhost')}`;
  const good = withTls(admin, { mode: 'verify-full', caFile: tls.ca });
  await query(
    good,
    `create schema private;
    create table private.environment_marker (singleton boolean primary key default true, kind text not null);
    insert into private.environment_marker (kind) values ('testes');`,
  );
  const migrations = await mkdtemp(join(tmpdir(), 'migtest-arquivos-'));
  dirs.push(migrations);
  await writeFile(join(migrations, BASE), SQL[BASE]);
  const setup = await prepareWorkdir({
    trustedRoot: ROOT,
    commitMigrationsDir: migrations,
  });
  dirs.push(setup);
  const pushed = await realTools.supabase(
    ['db', 'push', `--remote=${good}`, '--skip-vault', '--yes'],
    { workdir: setup },
  );
  assert.equal(pushed.code, 0, pushed.stderr);
  await writeFile(join(migrations, NEXT), SQL[NEXT]);
  const env = { migrations, url: good };

  const ok = await context(env, { dbUrl: good, insecure: false });
  await prevalidate(ok);
  assert.match(
    ok.report.lines.join('\n'),
    /TLS com verificação da identidade do servidor/,
  );

  const require = withTls(admin, { mode: 'require' });
  await expectBlocked(
    prevalidate(await context(env, { dbUrl: require, insecure: false })),
    /não verifica a identidade do servidor/,
  );
  const wrongCa = withTls(admin, { mode: 'verify-full', caFile: tls.otherCa });
  await assert.rejects(
    prevalidate(await context(env, { dbUrl: wrongCa, insecure: false })),
    /certificate verify failed/,
  );
  assert.deepEqual(await history(good), ['20300101000000']);
});
