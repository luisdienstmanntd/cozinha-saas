import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { setImmediate } from 'node:timers';
import { test } from 'node:test';
import { PassThrough, Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  countRowsInDump,
  openSnapshot,
  run,
} from '../../scripts/hosted-db/tools.mjs';
import {
  checkAppliedMatchesCommit,
  diagnose,
} from '../../scripts/hosted-db/lib.mjs';

// Split raw bytes before the stream decoder. No OS scheduling or sleeps are required.
async function splitEveryByte(action) {
  const originalPush = Readable.prototype.push;
  let splits = 0;
  Readable.prototype.push = function (chunk, encoding) {
    if (
      Buffer.isBuffer(chunk) &&
      chunk.length > 1 &&
      this.constructor.name === 'Socket'
    ) {
      splits++;
      let result = true;
      for (const byte of chunk)
        result = originalPush.call(this, Buffer.from([byte]), encoding);
      return result;
    }
    return originalPush.call(this, chunk, encoding);
  };
  try {
    const result = await action();
    assert.ok(splits > 0, 'o teste efetivamente fragmentou bytes');
    return result;
  } finally {
    Readable.prototype.push = originalPush;
  }
}

const execute = (script, options) =>
  run(process.execPath, ['-e', script], options);

test('UTF-8 fragmentado em todas as fronteiras: stdout e stderr, com EOF', async () => {
  const expected = 'á漢😀á漢😀';
  const result = await splitEveryByte(() =>
    execute(
      `const b=Buffer.from(${JSON.stringify(expected)});process.stdout.write(b);process.stderr.write(b);`,
    ),
  );
  assert.equal(result.code, 0);
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, expected);
});

test('UTF-8 inválido ou incompleto segue a decodificação padrão, sem remover substituições', async () => {
  const bytes = [0x61, 0xff, 0xc3, 0x62, 0xe2, 0x82];
  const expected = Buffer.from(bytes).toString('utf8');
  const result = await splitEveryByte(() =>
    execute(
      `const b=Buffer.from(${JSON.stringify(bytes)});process.stdout.write(b);process.stderr.write(b);`,
    ),
  );
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, expected);
});

test('JSON de histórico fragmentado preserva dados e divergência verdadeira continua bloqueada', async () => {
  const name = '20300101000000_ficticia.sql';
  const content = "select 'Ação 漢 😀';";
  const result = await splitEveryByte(() =>
    execute(
      `process.stdout.write(${JSON.stringify(JSON.stringify([content]))});`,
    ),
  );
  const statements = JSON.parse(result.stdout);
  const check = (text) =>
    checkAppliedMatchesCommit({
      remote: [{ version: '20300101000000', name: 'ficticia', statements }],
      local: [{ name, content: text }],
    });
  assert.deepEqual(check(content).errors, []);
  assert.equal(check("select 'Ação 漢 😁';").errors.length, 1);
});

test('stdoutFile conserva bytes binários; stdin e saída diferente de zero não mudam', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'utf8-d081-'));
  const path = join(dir, 'dump.bin');
  try {
    const bytes = [0, 255, 195, 40, 128, 10];
    const result = await splitEveryByte(() =>
      execute(
        `process.stdin.on('data',b=>process.stderr.write(b));process.stdin.on('end',()=>{process.stdout.write(Buffer.from(${JSON.stringify(bytes)}));process.exitCode=7;});`,
        { input: 'entrada-fictícia', stdoutFile: path },
      ),
    );
    assert.equal(result.code, 7);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'entrada-fictícia');
    assert.deepEqual(await readFile(path), Buffer.from(bytes));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('diagnóstico não publica dados ou credenciais de stderr', async () => {
  const result = await splitEveryByte(() =>
    execute(
      `process.stderr.write('permission denied; segredo-fictício; linha-dado-fictício');process.exitCode=3;`,
    ),
  );
  assert.equal(result.code, 3);
  const output = diagnose(result.stderr);
  assert.match(output, /permissão negada/);
  assert.ok(!output.includes('segredo-fictício'));
  assert.ok(!output.includes('linha-dado-fictício'));
});

// Substitute only the subprocess boundary: exercise real public functions with controlled byte delivery.
test('snapshot e contagem tratam stderr fragmentado sem expor dados', async () => {
  const original = childProcess.spawn;
  let spawned;
  childProcess.spawn = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => {};
    spawned = child;
    process.nextTick(() => {
      const bytes = Buffer.from(
        'permission denied; dado-fictício; senha-fictícia',
      );
      for (const byte of bytes) child.stderr.write(Buffer.from([byte]));
      child.stderr.end();
      setImmediate(() => child.emit('close', 1));
    });
    return child;
  };
  syncBuiltinESMExports();
  try {
    await assert.rejects(
      openSnapshot(
        'postgresql://postgres:postgres@localhost:55432/ficticio?sslmode=disable',
      ),
      (error) => {
        assert.equal(spawned.stderr.readableEncoding, 'utf8');
        assert.match(error.message, /permissão negada/);
        assert.doesNotMatch(error.message, /dado-fictício|senha-fictícia/);
        return true;
      },
    );
    await assert.rejects(
      countRowsInDump('diretorio-ficticio', 'dump-ficticio'),
      (error) => {
        assert.equal(spawned.stderr.readableEncoding, 'utf8');
        assert.match(error.message, /permissão negada/);
        assert.doesNotMatch(error.message, /dado-fictício|senha-fictícia/);
        return true;
      },
    );
  } finally {
    childProcess.spawn = original;
    syncBuiltinESMExports();
  }
});
