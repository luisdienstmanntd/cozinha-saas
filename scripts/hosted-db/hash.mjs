// D-081: calcula o sha256 que o formulário do workflow pede, a partir dos arquivos de migração.
// Uso: node scripts/hosted-db/hash.mjs supabase/migrations/20261129000000_x.sql [outros, em ordem]
// Imprime a lista (campo "migracoes") e o sha256 (campo "sha256"). Não acessa banco nem rede.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import process from 'node:process';
import { bundleHash, parseInputs } from './lib.mjs';

const paths = process.argv.slice(2);
const files = [];
for (const path of paths)
  files.push({ name: basename(path), content: await readFile(path) });
const hash = bundleHash(files);
parseInputs({
  projectRef: 'a'.repeat(20),
  commitSha: '0'.repeat(40),
  migrations: files.map((f) => f.name).join(','),
  bundleSha256: hash,
});
process.stdout.write(
  `migracoes: ${files.map((f) => f.name).join(',')}\nsha256: ${hash}\n`,
);
