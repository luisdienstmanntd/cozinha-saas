// D-081: ponto de entrada do workflow `.github/workflows/migracoes-hospedado.yml`.
// Uso (só no workflow): node scripts/hosted-db/run.mjs prevalidar|aplicar
// Lê tudo de variáveis de ambiente definidas pelo workflow; nunca recebe entrada pela linha de comando.
// Saída: resumo em português no log e em $GITHUB_STEP_SUMMARY, sem dados de linhas nem credenciais.
// Código de saída: 0 = ok; 2 = BLOQUEADO (nada foi alterado); 1 = FALHOU (ver recuperação no documento).
import { appendFileSync } from 'node:fs';
import { copyFile, cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { Blocked, sanitize } from './lib.mjs';
import { apply, createReporter, prevalidate, secretsOf } from './flow.mjs';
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

export async function main(
  mode,
  env = process.env,
  out = (t) => process.stdout.write(`${t}\n`),
) {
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
    if (!['prevalidar', 'aplicar'].includes(mode))
      throw new Blocked('Etapa desconhecida.');
    if (!env.DB_URL)
      throw new Blocked(
        'O ambiente não tem o segredo da conexão do banco configurado.',
      );
    workdir = await prepareWorkdir({
      trustedRoot: env.TRUSTED_ROOT,
      commitMigrationsDir: env.COMMIT_MIGRATIONS_DIR,
    });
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
      dbUrl: env.DB_URL,
      passphrase: env.BACKUP_PASSPHRASE,
      migrationsDir: join(workdir, 'supabase', 'migrations'),
      workdir,
      backupDir: env.BACKUP_DIR,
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
    if (mode === 'prevalidar') await prevalidate(ctx);
    else await apply(ctx);
    return 0;
  } catch (error) {
    if (error instanceof Blocked) {
      summary('- ⛔ **BLOQUEADO. Nada foi alterado no banco.**');
      for (const reason of error.reasons) summary(`  - ${reason}`);
      return 2;
    }
    summary(`- ❌ **FALHOU.** ${error.message}`);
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
