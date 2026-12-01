// D-081, revisão P4: backupPhase e verifyPreserved são compartilhados entre o ensaio e a aplicação. Um backup de
// ensaio NUNCA libera a aplicação (nem por adulteração dos arquivos de estado), e o ensaio nunca restaura backup de
// aplicação. Também confere que o procedimento documentado de recuperação continua valendo com o auth completo.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  applyPhase,
  backupPhase,
  verifyPreserved,
} from '../../scripts/hosted-db/flow.mjs';
import {
  ensaioBackup,
  ensaioConferir,
  ensaioRestaurar,
} from '../../scripts/hosted-db/ensaio.mjs';
import * as realTools from '../../scripts/hosted-db/tools.mjs';
import {
  ADMIN,
  NEXT,
  PASS,
  SQL,
  cleanup,
  context,
  created,
  dirs,
  expectBlocked,
  hasColumn,
  history,
  prepareRole,
  scratch,
  uploadSet,
  urlFor,
} from './support.mjs';

before(prepareRole);
after(cleanup);

async function conferido(ctx, backup, verify) {
  await backup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await verify(ctx);
}

async function tempRoot(ctx) {
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
}

test('um backup de ensaio, conferido para o ensaio, não libera a aplicação', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await tempRoot(ctx);
  await conferido(ctx, ensaioBackup, ensaioConferir);
  const manifest = JSON.parse(
    await readFile(join(ctx.backupDir, 'manifesto.json'), 'utf8'),
  );
  assert.equal(manifest.operacao, 'ensaio');
  // o mesmo contexto, agora como APLICAÇÃO (sem o modo ensaio): a aplicação recusa
  const apply = await context(env);
  apply.backupDir = ctx.backupDir;
  await expectBlocked(
    applyPhase(apply),
    /não é de uma aplicação.*"ensaio".*nunca libera a aplicação/s,
  );
  // e a conferência de aplicação também recusa o manifesto de ensaio
  apply.artifactId = '424242';
  apply.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await expectBlocked(
    verifyPreserved(apply),
    /manifesto é de "ensaio".*exige um backup de "aplicacao"/s,
  );
  assert.equal(await hasColumn(env.url), false, 'nada foi aplicado');
  assert.deepEqual(await history(env.url), ['20300101000000']);
});

test('adulterar os arquivos de estado não faz um backup de ensaio valer como aplicação', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await tempRoot(ctx);
  await conferido(ctx, ensaioBackup, ensaioConferir);
  const preservedFile = join(ctx.backupDir, 'estado-preservado.json');
  const preserved = JSON.parse(await readFile(preservedFile, 'utf8'));
  const apply = await context(env);
  apply.backupDir = ctx.backupDir;
  // 1. marcador diz "aplicacao", manifesto continua de ensaio
  await writeFile(
    preservedFile,
    JSON.stringify({ ...preserved, operacao: 'aplicacao' }),
  );
  await expectBlocked(applyPhase(apply), /não é de uma aplicação/);
  // 2. marcador antigo, sem operação
  const { operacao: _removida, ...legacy } = preserved;
  void _removida;
  await writeFile(preservedFile, JSON.stringify(legacy));
  await expectBlocked(applyPhase(apply), /não é de uma aplicação/);
  // 3. trocar o manifesto invalida os hashes (o marcador guarda o hash do manifesto)
  const manifestFile = join(ctx.backupDir, 'manifesto.json');
  const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
  await writeFile(
    preservedFile,
    JSON.stringify({ ...preserved, operacao: 'aplicacao' }),
  );
  await writeFile(
    manifestFile,
    JSON.stringify({ ...manifest, operacao: 'aplicacao' }),
  );
  await expectBlocked(
    applyPhase(apply),
    /conferência do artefato não corresponde|não é de uma aplicação/,
  );
  assert.equal(await hasColumn(env.url), false);
  assert.deepEqual(await history(env.url), ['20300101000000']);
});

test('manifesto sem operação (formato anterior) também é recusado pela aplicação e pela conferência', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await backupPhase(ctx);
  const file = join(ctx.backupDir, 'manifesto.json');
  const manifest = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(
    manifest.operacao,
    'aplicacao',
    'o backup normal declara aplicação',
  );
  delete manifest.operacao;
  await writeFile(file, JSON.stringify(manifest));
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await expectBlocked(verifyPreserved(ctx), /sem operação/);
  assert.equal(await hasColumn(env.url), false);
});

test('o ensaio não restaura um backup de aplicação', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await tempRoot(ctx);
  await conferido(ctx, backupPhase, verifyPreserved);
  const manifest = JSON.parse(
    await readFile(join(ctx.backupDir, 'manifesto.json'), 'utf8'),
  );
  assert.equal(manifest.operacao, 'aplicacao');
  await expectBlocked(ensaioRestaurar(ctx), /não é de um ensaio/);
});

test('regressão: o fluxo de aplicação continua aplicando com o backup completo e conferido', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await conferido(ctx, backupPhase, verifyPreserved);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /Backup preservado por 14 dias/);
  await applyPhase(ctx);
  assert.equal(await hasColumn(env.url), true);
  assert.deepEqual(await history(env.url), [
    '20300101000000',
    '20300102000000',
  ]);
  assert.ok(NEXT);
});

test('procedimento documentado de recuperação: backup de aplicação restaura num banco vazio, auth completo incluído', async () => {
  const env = await scratch({ files: SQL });
  const ctx = await context(env);
  await conferido(ctx, backupPhase, verifyPreserved);
  const plain = await mkdtemp(join(tmpdir(), 'recuperacao-'));
  dirs.push(plain);
  for (const name of ['auth-dados.dump', 'app.dump'])
    await realTools.decryptToFile(
      join(ctx.backupDir, `${name}.gpg`),
      join(plain, name),
      PASS,
    );
  // banco novo e vazio: primeiro as contas (auth, estrutura e dados), depois o aplicativo
  const target = `migtest_rec_${Date.now().toString(36)}`;
  await realTools.query(ADMIN, `create database ${target}`);
  created.push(target);
  for (const name of ['auth-dados.dump', 'app.dump']) {
    const restored = await realTools.pg(
      'pg_restore',
      [
        '--no-owner',
        '--clean',
        '--if-exists',
        '--exit-on-error',
        '--dbname',
        urlFor(target).replace('?sslmode=disable', ''),
        `/work/${name}`,
      ],
      { workDir: plain },
    );
    assert.equal(
      restored.code,
      0,
      'pg_restore de ' + name + ': ' + restored.stderr.slice(0, 300),
    );
  }
  const [[users]] = await realTools.query(
    urlFor(target),
    'select count(*) from auth.users',
  );
  const [[items]] = await realTools.query(
    urlFor(target),
    'select count(*) from public.itens_ficticios',
  );
  assert.equal(users, '1');
  assert.equal(items, '3');
});
