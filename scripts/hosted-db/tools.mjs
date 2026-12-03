// D-081: execução das ferramentas externas (CLI do Supabase, cliente do Postgres em contêiner fixado por
// digest, gpg). Nunca usa shell; a senha do banco vai por variável de ambiente PG* para o contêiner, não
// pela linha de comando (a CLI do Supabase é exceção: recebe a URL, e o valor é mascarado no log).
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { setTimeout } from 'node:timers';
import { pipeline } from 'node:stream/promises';
import { createHash, randomBytes } from 'node:crypto';
import {
  CopyCounter,
  PG_CLIENT_IMAGE,
  Safe,
  diagnose,
  libpqEnv,
  parseCliJson,
} from './lib.mjs';

export function run(cmd, args, { env = {}, input, cwd, stdoutFile } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['pipe', stdoutFile ? 'pipe' : 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const done = [];
    if (stdoutFile)
      done.push(pipeline(child.stdout, createWriteStream(stdoutFile)));
    else {
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (d) => (stdout += d));
    }
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', async (code) => {
      try {
        await Promise.all(done);
      } catch (error) {
        reject(error);
        return;
      }
      resolve({ code, stdout, stderr });
    });
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
}

function uidGid() {
  return typeof process.getuid === 'function'
    ? [`--user`, `${process.getuid()}:${process.getgid()}`]
    : [];
}

// Variáveis e montagens do contêiner do cliente Postgres para uma conexão (senha por variável, nunca na
// linha de comando; certificado público da autoridade só para leitura).
function clientEnv(dbUrl) {
  const env = {};
  const passEnv = [];
  const caMount = [];
  if (dbUrl) {
    const { env: parts, caFile } = libpqEnv(dbUrl);
    Object.assign(env, parts);
    for (const key of Object.keys(parts)) passEnv.push('-e', key);
    if (caFile) {
      caMount.push(
        '-v',
        `${caFile}:/tls/ca.crt:ro`,
        '-e',
        'PGSSLROOTCERT=/tls/ca.crt',
      );
    }
  }
  return { env, passEnv, caMount };
}

// Ferramenta do cliente Postgres (psql, pg_dump, pg_restore) dentro da imagem fixada. `workDir`, quando
// informado, é montado em /work para arquivos de backup.
export async function pg(tool, args, { dbUrl, workDir, stdoutFile } = {}) {
  const image = process.env.HOSTED_DB_PG_IMAGE || PG_CLIENT_IMAGE;
  const { env, passEnv, caMount } = clientEnv(dbUrl);
  const mount = workDir ? ['-v', `${workDir}:/work`, '-w', '/work'] : [];
  return run(
    'docker',
    [
      'run',
      '--rm',
      '-i',
      '--network',
      'host',
      ...uidGid(),
      ...passEnv,
      ...caMount,
      ...mount,
      image,
      tool,
      ...args,
    ],
    { env, stdoutFile },
  );
}

// Consulta de leitura com saída tabulada; cada linha vira um array de colunas. Com `readOnly`, a sessão
// é aberta com default_transaction_read_only = on (o servidor recusa qualquer escrita).
export async function query(dbUrl, sql, { readOnly = false } = {}) {
  const result = await pg(
    'psql',
    [
      '-X',
      '-A',
      '-t',
      '-q',
      '-F',
      '\t',
      '-v',
      'ON_ERROR_STOP=1',
      ...(readOnly ? ['-c', 'set default_transaction_read_only = on'] : []),
      '-c',
      sql,
    ],
    { dbUrl },
  );
  if (result.code !== 0) {
    throw new Safe(diagnose(result.stderr || `psql saiu com ${result.code}`));
  }
  return result.stdout
    .split('\n')
    .filter((line) => line.length)
    .map((line) => line.split('\t'));
}

// Sessão única, somente leitura, com snapshot exportado: tudo que for lido por ela e tudo que o pg_dump ler
// com `--snapshot=<id>` vem do MESMO instante, então contagens e dump não divergem por concorrência.
export async function openSnapshot(dbUrl) {
  const image = process.env.HOSTED_DB_PG_IMAGE || PG_CLIENT_IMAGE;
  const { env, passEnv, caMount } = clientEnv(dbUrl);
  const child = spawn(
    'docker',
    [
      'run',
      '--rm',
      '-i',
      '--network',
      'host',
      ...uidGid(),
      ...passEnv,
      ...caMount,
      image,
      'psql',
      '-X',
      '-A',
      '-t',
      '-q',
      '-F',
      '\t',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  let buffer = '';
  let stderr = '';
  let exited = null;
  let waiter = null;
  const wake = () => waiter?.();
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buffer += d;
    wake();
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => (stderr += d));
  child.on('error', (e) => {
    exited = { error: e };
    wake();
  });
  child.on('close', (code) => {
    exited = { code };
    wake();
  });
  let counter = 0;
  async function exec(sql) {
    const marker = `@@fim${++counter}@@`;
    child.stdin.write(`${sql};\n\\echo ${marker}\n`);
    for (;;) {
      const at = buffer.indexOf(`${marker}\n`);
      if (at >= 0) {
        const text = buffer.slice(0, at);
        buffer = buffer.slice(at + marker.length + 1);
        return text
          .split('\n')
          .filter((line) => line.length)
          .map((line) => line.split('\t'));
      }
      if (exited) {
        throw new Safe(
          diagnose(
            stderr || `psql saiu com ${exited.code ?? exited.error?.message}`,
          ),
        );
      }
      await new Promise((resolve) => {
        waiter = resolve;
      });
      waiter = null;
    }
  }
  try {
    await exec('begin isolation level repeatable read read only');
    const [[id]] = await exec('select pg_export_snapshot()');
    if (!/^[0-9A-F]+(-[0-9A-F]+)*$/i.test(id))
      throw new Safe('O servidor não exportou um snapshot utilizável.');
    return {
      id,
      query: exec,
      async close() {
        if (!exited) {
          child.stdin.write('rollback;\n\\q\n');
          child.stdin.end();
        }
        await new Promise((resolve) => {
          if (exited) resolve();
          else child.on('close', resolve);
        });
      },
    };
  } catch (error) {
    child.kill();
    throw error;
  }
}

// CLI do Supabase do checkout CONFIÁVEL (main), instalada pelo package-lock com integridade conferida.
export async function supabase(args, { workdir }) {
  const bin = process.env.HOSTED_DB_SUPABASE_BIN || 'supabase';
  if (args.includes('--include-all'))
    throw new Safe('Este fluxo nunca usa --include-all.');
  const result = await run(
    bin,
    ['--workdir', workdir, '--agent', 'no', '--output-format', 'json', ...args],
    {
      env: { SUPABASE_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1' },
    },
  );
  return { ...result, json: parseCliJson(result.stdout) };
}

// gpg simétrico (AES256) com a senha pelo stdin, num GNUPGHOME descartável.
export async function encryptFile(source, target, passphrase) {
  const home = await mkdtemp(join(tmpdir(), 'gnupg-'));
  try {
    const result = await run(
      'gpg',
      [
        '--homedir',
        home,
        '--batch',
        '--yes',
        '--quiet',
        '--pinentry-mode',
        'loopback',
        '--passphrase-fd',
        '0',
        '--symmetric',
        '--cipher-algo',
        'AES256',
        '--s2k-digest-algo',
        'SHA512',
        '--s2k-count',
        '65011712',
        '--output',
        target,
        source,
      ],
      { input: passphrase },
    );
    if (result.code !== 0) throw new Safe('Falha ao criptografar o backup.');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

// Decifra para conferir: devolve o sha256 do conteúdo decifrado, sem gravá-lo em disco.
export async function decryptedSha256(source, passphrase) {
  const home = await mkdtemp(join(tmpdir(), 'gnupg-'));
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(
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
          '--decrypt',
          source,
        ],
        { stdio: ['pipe', 'pipe', 'pipe'] },
      );
      const hash = createHash('sha256');
      child.stdout.on('data', (d) => hash.update(d));
      child.on('error', reject);
      child.on('close', (code) =>
        code === 0
          ? resolve(hash.digest('hex'))
          : reject(new Safe('Falha ao decifrar o backup para conferência.')),
      );
      child.stdin.end(passphrase);
    });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

export async function fileSha256(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

// Conta as linhas de cada tabela dentro de um arquivo de pg_dump (formato custom), via pg_restore para o
// stdout; o SQL passa só pela memória do contador.
export async function countRowsInDump(workDir, fileName) {
  const image = process.env.HOSTED_DB_PG_IMAGE || PG_CLIENT_IMAGE;
  return new Promise((resolve, reject) => {
    const child = spawn(
      'docker',
      [
        'run',
        '--rm',
        '-i',
        '--network',
        'none',
        ...uidGid(),
        '-v',
        `${workDir}:/work:ro`,
        image,
        'pg_restore',
        '--data-only',
        '--file',
        '-',
        `/work/${fileName}`,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const counter = new CopyCounter();
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => counter.push(d));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0
        ? resolve(counter.end())
        : reject(new Safe(`pg_restore não leu o backup: ${diagnose(stderr)}`)),
    );
  });
}

// Sumário (TOC) do dump: linhas de `pg_restore --list`. Falha se o arquivo não for um dump legível.
export async function listDump(workDir, fileName) {
  const image = process.env.HOSTED_DB_PG_IMAGE || PG_CLIENT_IMAGE;
  const result = await run('docker', [
    'run',
    '--rm',
    '--network',
    'none',
    ...uidGid(),
    '-v',
    `${workDir}:/work:ro`,
    image,
    'pg_restore',
    '--list',
    `/work/${fileName}`,
  ]);
  if (result.code !== 0)
    throw new Safe(`pg_restore --list falhou: ${diagnose(result.stderr)}`);
  return result.stdout.split('\n');
}

// Extrai um .zip (artefato baixado) e devolve nome -> sha256 de cada arquivo; recusa caminhos suspeitos.
export async function zipHashes(zipBuffer) {
  const dir = await mkdtemp(join(tmpdir(), 'artefato-'));
  try {
    const zipPath = join(dir, 'a.zip');
    const out = join(dir, 'x');
    await writeFile(zipPath, zipBuffer);
    const result = await run('unzip', ['-q', '-d', out, zipPath]);
    if (result.code !== 0)
      throw new Safe('O artefato baixado não é um .zip válido.');
    const hashes = new Map();
    for (const name of await readdir(out)) {
      if (name.includes('/') || name.startsWith('.'))
        throw new Safe('Caminho inesperado no artefato.');
      hashes.set(name, await fileSha256(join(out, name)));
    }
    return hashes;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Decifra um .gpg para um arquivo (só na restauração do ensaio, dentro de uma pasta descartável).
export async function decryptToFile(source, target, passphrase) {
  const home = await mkdtemp(join(tmpdir(), 'gnupg-'));
  try {
    const result = await run(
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
        target,
        '--decrypt',
        source,
      ],
      { input: passphrase },
    );
    if (result.code !== 0)
      throw new Safe('Falha ao decifrar o backup para a restauração.');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

// PostgreSQL DESCARTÁVEL no executor, para o ensaio de restauração: imagem fixada por digest, SEM rede
// (`--network none`: não alcança o banco hospedado nem nada), pasta de trabalho só para leitura e removido
// no fim. Os comandos rodam dentro dele por `docker exec`.
export async function startScratch({ workDir }) {
  const image = process.env.HOSTED_DB_PG_IMAGE || PG_CLIENT_IMAGE;
  const name = `ensaio-restauracao-${randomBytes(6).toString('hex')}`;
  const started = await run('docker', [
    'run',
    '-d',
    '--rm',
    '--name',
    name,
    '--network',
    'none',
    '-e',
    'POSTGRES_HOST_AUTH_METHOD=trust',
    '-v',
    `${workDir}:/work:ro`,
    image,
  ]);
  if (started.code !== 0)
    throw new Safe(
      `Não foi possível iniciar o PostgreSQL descartável: ${diagnose(started.stderr)}`,
    );
  const scratch = {
    name,
    exec: (tool, args, { input } = {}) =>
      run('docker', ['exec', '-i', name, tool, ...args], { input }),
    async query(sql) {
      const result = await run('docker', [
        'exec',
        '-i',
        name,
        'psql',
        '-U',
        'postgres',
        '-d',
        'postgres',
        '-X',
        '-A',
        '-t',
        '-q',
        '-F',
        '\t',
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        sql,
      ]);
      if (result.code !== 0)
        throw new Safe(
          diagnose(result.stderr || `psql saiu com ${result.code}`),
        );
      return result.stdout
        .split('\n')
        .filter((l) => l.length)
        .map((l) => l.split('\t'));
    },
    async stop() {
      await run('docker', ['rm', '-f', name]).catch(() => {});
    },
  };
  try {
    for (let i = 0; i < 90; i++) {
      const logs = await run('docker', ['logs', name]);
      const text = logs.stdout + logs.stderr;
      // O servidor temporário da inicialização e o definitivo anunciam "ready to accept connections".
      if ((text.match(/ready to accept connections/g) ?? []).length >= 2) {
        const probe = await run('docker', [
          'exec',
          name,
          'pg_isready',
          '-U',
          'postgres',
        ]);
        if (probe.code === 0) return scratch;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Safe('O PostgreSQL descartável não ficou pronto a tempo.');
  } catch (error) {
    await scratch.stop();
    throw error;
  }
}
