// D-081: impressão digital do código que o workflow executa (workflow, scripts e trava da CLI do Supabase).
// Aparece no resumo de cada execução e serve para quem libera uma tag conferir o que está aprovando.
// Uso: node scripts/hosted-db/fingerprint.mjs   (não acessa banco nem rede)
import { Buffer } from 'node:buffer';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { sha256Hex } from './lib.mjs';

const FILES = [
  '.github/workflows/migracoes-hospedado.yml',
  '.github/CODEOWNERS',
  'package-lock.json',
];
const DIRS = ['scripts/hosted-db'];

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

export async function codeFingerprint(root) {
  const paths = [...FILES.map((f) => join(root, f))];
  for (const dir of DIRS) paths.push(...(await walk(join(root, dir))));
  const lines = [];
  for (const path of paths.sort()) {
    const content = await readFile(path);
    lines.push(`${relative(root, path)}\n${sha256Hex(content)}\n`);
  }
  return sha256Hex(Buffer.from(lines.join(''), 'utf8'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.stdout.write(`${await codeFingerprint(process.cwd())}\n`);
}
