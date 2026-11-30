// D-081: ponto de entrada do workflow `.github/workflows/migracoes-hospedado.yml`.
// Uso (só no workflow): node scripts/hosted-db/run.mjs prevalidar|backup|conferir-backup|aplicar
// Lê tudo de variáveis de ambiente definidas pelo workflow; nunca recebe entrada pela linha de comando.
// Saída: resumo em português no log e em $GITHUB_STEP_SUMMARY, sem dados de linhas nem credenciais.
// Código de saída: 0 = ok; 2 = BLOQUEADO (nada foi alterado); 1 = FALHOU (ver recuperação no documento).
import { appendFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { copyFile, cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import {
  Blocked,
  describeError,
  sanitize,
  tlsFromEnv,
  withTls,
} from './lib.mjs';
import {
  applyPhase,
  backupPhase,
  createReporter,
  prevalidate,
  secretsOf,
  verifyPreserved,
} from './flow.mjs';
import { ENSAIO_MODES, ENSAIO_SEM_BANCO } from './ensaio.mjs';
import { codeFingerprint } from './fingerprint.mjs';
import { githubClient } from './github.mjs';

export async function prepareWorkdir({ trustedRoot, commitMigrationsDir }) {
  // A CLI lê supabase/config.toml da main (confiável) e as migrações do commit pedido (dado).
  const workdir = await mkdtemp(join(tmpdir(), 'migracoes-'));
  await mkdir(join(workdir, 'supabase', 'migrations'), { recursive: true });
  await copyFile(
    join(trustedRoot, 'supabase', 'config.toml'),
    join(workdir, 'supabase', 'config.toml'),
  );
  await cp(commitMigrationsDir, join(workdir, 'supabase', 'migrations'), {
    recursive: true,
  });
  return workdir;
}

const MODES = [
  'prevalidar',
  'backup',
  'conferir-backup',
  'aplicar',
  ...Object.keys(ENSAIO_MODES),
];

export async function main(
  mode,
  env = process.env,
  out = (t) => process.stdout.write(`${t}\n`),
) {
  const semBanco = ENSAIO_SEM_BANCO.includes(mode);
  const secrets = secretsOf(env.DB_URL, env.BACKUP_PASSPHRASE);
  for (const value of secrets) out(`::add-mask::${value}`);
  const summary = (text) => {
    out(sanitize(text, secrets));
    if (env.GITHUB_STEP_SUMMARY)
      appendFileSync(env.GITHUB_STEP_SUMMARY, `${sanitize(text, secrets)}\n`);
  };
  const report = createReporter(summary);
  let workdir;
  try {
    if (!MODES.includes(mode)) throw new Blocked('Etapa desconhecida.');
    if (!env.DB_URL && !semBanco)
      throw new Blocked(
        'O ambiente não tem o segredo da conexão do banco configurado.',
      );
    if (mode !== 'prevalidar' && !env.BACKUP_DIR)
      throw new Blocked('Pasta do backup não informada.');
    // As etapas do ensaio sem banco não recebem a conexão nem o certificado: não há como alcançar o hospedado.
    const tls = semBanco
      ? { mode: null, pem: '', errors: [] }
      : tlsFromEnv({ mode: env.SSL_MODE, ca: env.SUPABASE_SSL_CA });
    if (tls.errors.length) throw new Blocked(tls.errors);
    workdir = await prepareWorkdir({
      trustedRoot: env.TRUSTED_ROOT,
      commitMigrationsDir: env.COMMIT_MIGRATIONS_DIR,
    });
    // Certificado público da autoridade do Supabase (variável do ambiente), gravado só para esta execução.
    const caFile = join(workdir, 'supabase-ca.crt');
    if (!semBanco) await writeFile(caFile, `${tls.pem}\n`);
    const ctx = {
      inputs: {
        projectRef: env.INPUT_PROJETO,
        commitSha: env.INPUT_COMMIT,
        migrations: env.INPUT_MIGRACOES,
        bundleSha256: env.INPUT_SHA256,
      },
      configuredRef: env.CONFIG_PROJECT_REF,
      expectedKind: env.CONFIG_AMBIENTE || 'testes',
      writeEnvironment: env.WRITE_ENVIRONMENT,
      dbUrl: semBanco ? null : withTls(env.DB_URL, { mode: tls.mode, caFile }),
      passphrase: env.BACKUP_PASSPHRASE,
      migrationsDir: join(workdir, 'supabase', 'migrations'),
      workdir,
      backupDir: env.BACKUP_DIR,
      artifactId: env.ARTIFACT_ID,
      tempRoot: env.RUNNER_TEMP,
      release: {
        ref: env.GITHUB_REF,
        refType: env.GITHUB_REF_TYPE,
        sha: env.GITHUB_SHA,
      },
      fingerprint: await codeFingerprint(env.TRUSTED_ROOT).catch(() => null),
      tagsConfirmed: env.TAGS_PROTEGIDAS_CONFIRMADO === 'sim',
      secrets,
      report,
      deps: {
        github: githubClient({
          token: env.GITHUB_TOKEN,
          repository: env.GITHUB_REPOSITORY,
          apiUrl: env.GITHUB_API_URL || 'https://api.github.com',
        }),
      },
    };
    if (!ctx.writeEnvironment)
      throw new Blocked('Nome do ambiente de escrita não informado.');
    if (ENSAIO_MODES[mode]) await ENSAIO_MODES[mode](ctx);
    else if (mode === 'prevalidar') await prevalidate(ctx);
    else if (mode === 'backup') await backupPhase(ctx);
    else if (mode === 'conferir-backup') await verifyPreserved(ctx);
    else await applyPhase(ctx);
    return 0;
  } catch (error) {
    if (error instanceof Blocked) {
      summary('- ⛔ **BLOQUEADO. Nada foi alterado no banco.**');
      for (const reason of error.reasons) summary(`  - ${reason}`);
      return 2;
    }
    summary(`- ❌ **FALHOU.** ${describeError(error, secrets)}`);
    summary(
      '  - Recuperação: docs/MIGRACOES_CONTROLADAS.md, seção "Se algo falhar".',
    );
    return 1;
  } finally {
    if (workdir) await rm(workdir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv[2]);
}
