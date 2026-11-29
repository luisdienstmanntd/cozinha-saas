// D-081: regras puras do workflow de migrações controladas do banco hospedado.
// Nada aqui abre conexão, chama a CLI ou a API do GitHub: tudo é decisão sobre dados já obtidos, para ser
// testado sem rede (tests/ci/hosted-db-lib.test.mjs). Cada função devolve a lista de BLOQUEIOS em português;
// lista vazia = pode seguir. Quem chama decide parar (sempre para no primeiro conjunto não vazio).
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';

// Cliente do Postgres usado no executor: imagem oficial fixada por digest (17.9, compatível com servidor 17).
export const PG_CLIENT_IMAGE =
  'postgres:17.9-bookworm@sha256:47f917f7409eacd22fc5dfb1dee634e1b55cf0c01d1a7eb701be2227a03e0641';
// Checks da CI exigidos no commit e o aplicativo que tem de tê-los criado (GitHub Actions). Um check com o
// mesmo nome criado por outro aplicativo não vale.
export const REQUIRED_CHECKS = ['quality', 'banco-api-e2e'];
export const GITHUB_ACTIONS_APP_ID = 15368;
export const MIGRATION_FILE_RE = /^(\d{14})_[a-z0-9_]+\.sql$/;
export const MIN_PASSPHRASE_LENGTH = 24;

export class Blocked extends Error {
  constructor(reasons) {
    const list = Array.isArray(reasons) ? reasons : [reasons];
    super(list.join('\n'));
    this.name = 'Blocked';
    this.reasons = list;
  }
}

export function versionOf(fileName) {
  const match = MIGRATION_FILE_RE.exec(fileName);
  return match ? match[1] : null;
}

// Entradas digitadas no formulário do GitHub. Nada é corrigido em silêncio: lista fora de ordem, nome
// repetido ou formato errado bloqueia.
export function parseInputs(raw) {
  const errors = [];
  const projectRef = String(raw.projectRef ?? '').trim();
  const commitSha = String(raw.commitSha ?? '')
    .trim()
    .toLowerCase();
  const bundleSha256 = String(raw.bundleSha256 ?? '')
    .trim()
    .toLowerCase();
  const migrations = String(raw.migrations ?? '')
    .split(/[\s,]+/)
    .filter(Boolean);

  if (!/^[a-z0-9]{20}$/.test(projectRef))
    errors.push(
      'Identificador do projeto inválido: são 20 letras minúsculas/números.',
    );
  if (!/^[0-9a-f]{40}$/.test(commitSha))
    errors.push('Commit inválido: informe o SHA completo (40 caracteres).');
  if (!/^[0-9a-f]{64}$/.test(bundleSha256))
    errors.push('sha256 inválido: são 64 caracteres hexadecimais.');
  if (migrations.length === 0)
    errors.push('Informe ao menos um arquivo de migração.');
  for (const name of migrations)
    if (!MIGRATION_FILE_RE.test(name))
      errors.push(
        `Nome de migração inválido: "${name.slice(0, 80)}" (esperado AAAAMMDDHHMMSS_nome.sql).`,
      );
  if (new Set(migrations).size !== migrations.length)
    errors.push('A lista de migrações tem nome repetido.');
  const sorted = [...migrations].sort();
  if (sorted.join() !== migrations.join())
    errors.push(
      'A lista de migrações está fora de ordem: informe em ordem crescente de versão.',
    );
  if (errors.length) throw new Blocked(errors);
  return { projectRef, commitSha, bundleSha256, migrations };
}

export function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

// Impressão digital do conjunto aprovado: para cada arquivo, na ordem, "nome\nsha256(conteúdo)\n".
// Muda se qualquer byte, nome ou a ordem mudar.
export function bundleHash(files) {
  const lines = files.map(
    ({ name, content }) => `${name}\n${sha256Hex(content)}\n`,
  );
  return sha256Hex(Buffer.from(lines.join(''), 'utf8'));
}

// Compara o que existe no commit (arquivos) com o histórico remoto (versões) e com o que foi aprovado.
export function planMigrations({ localFiles, remoteVersions, expected }) {
  const errors = [];
  const invalid = localFiles.filter((name) => !MIGRATION_FILE_RE.test(name));
  if (invalid.length)
    errors.push(
      `O commit tem arquivos fora do padrão em supabase/migrations: ${invalid.slice(0, 5).join(', ')}.`,
    );
  const local = localFiles
    .filter((name) => MIGRATION_FILE_RE.test(name))
    .sort();
  const localVersions = new Set(local.map(versionOf));
  const dup = local.length - localVersions.size;
  if (dup > 0) errors.push('O commit tem duas migrações com a mesma versão.');
  const remote = [...new Set(remoteVersions)].sort();
  const remoteSet = new Set(remote);

  const unknownRemote = remote.filter((v) => !localVersions.has(v));
  if (unknownRemote.length)
    errors.push(
      `O banco tem migrações que não existem neste commit (${unknownRemote.join(', ')}). O histórico divergiu: pare e investigue.`,
    );

  const pending = local.filter((name) => !remoteSet.has(versionOf(name)));
  const lastRemote = remote.at(-1) ?? '';
  const outOfOrder = pending.filter((name) => versionOf(name) <= lastRemote);
  if (outOfOrder.length)
    errors.push(
      `Migrações pendentes anteriores à última aplicada (${lastRemote}): ${outOfOrder.join(', ')}. Aplicá-las exigiria --include-all, que este fluxo não usa. Renomeie para uma versão nova em um PR.`,
    );

  const missing = expected.filter((name) => !local.includes(name));
  if (missing.length)
    errors.push(
      `Arquivos aprovados que não existem no commit: ${missing.join(', ')}.`,
    );
  const alreadyApplied = expected.filter((name) =>
    remoteSet.has(versionOf(name)),
  );
  if (alreadyApplied.length)
    errors.push(
      `Arquivos aprovados que o banco já tem: ${alreadyApplied.join(', ')}.`,
    );
  const unexpected = pending.filter((name) => !expected.includes(name));
  if (unexpected.length)
    errors.push(
      `Migrações pendentes que NÃO foram aprovadas: ${unexpected.join(', ')}. Só passa exatamente a lista aprovada.`,
    );
  return { pending, lastRemote, errors };
}

export function sameList(a, b) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

// A CLI 3.x escreve um objeto JSON na última linha não vazia do stdout.
export function parseCliJson(stdout) {
  const lines = String(stdout)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('{') && l.endsWith('}'));
  if (!lines.length) return null;
  try {
    return JSON.parse(lines.at(-1));
  } catch {
    return null;
  }
}

export function checkDryRun(result, expected) {
  if (!result) return ['A simulação (dry-run) não devolveu resultado legível.'];
  if (result._tag === 'Error')
    return [
      `A simulação (dry-run) falhou: ${sanitize(result.error?.code ?? '')} ${sanitize(result.error?.message ?? '')}`.trim(),
    ];
  if (result.dryRun !== true)
    return ['A CLI não confirmou o modo de simulação.'];
  const listed = (result.migrations ?? []).map((m) =>
    String(m).split('/').pop(),
  );
  if (!sameList(listed, expected))
    return [
      `A simulação listou [${listed.join(', ') || 'nenhuma'}], diferente do aprovado [${expected.join(', ')}].`,
    ];
  if ((result.seeds ?? []).length || (result.roles ?? []).length)
    return [
      'A simulação incluiu seeds ou papéis; este fluxo só aplica migrações.',
    ];
  return [];
}

// Check-runs do commit (GET /commits/{sha}/check-runs). Para cada nome exigido vale a execução mais recente
// criada pelo GitHub Actions; ela precisa ter terminado com sucesso.
export function checkCiRuns(payload, sha) {
  const errors = [];
  const runs = (payload?.check_runs ?? []).filter(
    (run) => run.app?.id === GITHUB_ACTIONS_APP_ID && run.head_sha === sha,
  );
  for (const name of REQUIRED_CHECKS) {
    const latest = runs
      .filter((run) => run.name === name)
      .sort((a, b) =>
        String(b.started_at ?? '').localeCompare(String(a.started_at ?? '')),
      )[0];
    if (!latest)
      errors.push(`CI: o check "${name}" não existe para este commit.`);
    else if (latest.status !== 'completed')
      errors.push(`CI: o check "${name}" ainda não terminou.`);
    else if (latest.conclusion !== 'success')
      errors.push(
        `CI: o check "${name}" terminou como "${latest.conclusion}".`,
      );
  }
  return errors;
}

// O commit precisa ser código revisado do próprio repositório: já estar na main, ou ser a ponta de um PR
// aberto para a main vindo de branch DESTE repositório (nunca de fork).
export function checkProvenance({ compareStatus, pulls, sha, repository }) {
  if (compareStatus === 'ahead' || compareStatus === 'identical') return [];
  const ok = (pulls ?? []).some(
    (pr) =>
      pr.state === 'open' &&
      pr.base?.ref === 'main' &&
      pr.head?.sha === sha &&
      pr.head?.repo?.full_name === repository,
  );
  return ok
    ? []
    : [
        'O commit não está na main nem é a ponta de um PR aberto para a main a partir deste repositório.',
      ];
}

// Configuração do ambiente com escrita (GET /environments/{nome} e .../deployment-branch-policies).
// Sem revisor obrigatório, com exceção para administradores ou com outra branch permitida, não segue.
export function checkEnvironmentProtection({ environment, branchPolicies }) {
  const errors = [];
  const rules = environment?.protection_rules ?? [];
  const reviewers = rules
    .filter((rule) => rule.type === 'required_reviewers')
    .flatMap((rule) => rule.reviewers ?? []);
  if (!reviewers.length)
    errors.push('Ambiente de escrita sem revisor obrigatório.');
  if (environment?.can_admins_bypass !== false)
    errors.push(
      'Ambiente de escrita permite que administradores pulem a aprovação (desligue "Allow administrators to bypass").',
    );
  const policy = environment?.deployment_branch_policy;
  const names = (branchPolicies?.branch_policies ?? []).map(
    (p) => `${p.type ?? 'branch'}:${p.name}`,
  );
  if (
    !policy ||
    policy.custom_branch_policies !== true ||
    !sameList(names, ['branch:main'])
  )
    errors.push(
      'Ambiente de escrita precisa aceitar só a branch main ("Selected branches and tags" = main).',
    );
  const preventSelf = rules.some(
    (rule) => rule.type === 'required_reviewers' && rule.prevent_self_review,
  );
  return {
    errors,
    reviewers: reviewers.map(
      (r) => r.reviewer?.login ?? r.reviewer?.name ?? '?',
    ),
    preventSelf,
  };
}

// Conexão aprovada tem de ser do projeto informado: pooler (usuário "papel.<ref>") ou conexão direta
// (host db.<ref>.supabase.co). Qualquer outro destino bloqueia.
export function checkTargetIdentity(dbUrl, projectRef) {
  let url;
  try {
    url = new URL(dbUrl);
  } catch {
    return {
      errors: ['A conexão guardada no segredo não é um endereço válido.'],
    };
  }
  if (!/^postgres(ql)?:$/.test(url.protocol))
    return { errors: ['A conexão guardada no segredo não é do Postgres.'] };
  const user = decodeURIComponent(url.username);
  const host = url.hostname.toLowerCase();
  let ref = null;
  let role = user;
  if (host.endsWith('.pooler.supabase.com')) {
    const dot = user.lastIndexOf('.');
    if (dot > 0) {
      role = user.slice(0, dot);
      ref = user.slice(dot + 1);
    }
  } else {
    const match = /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(host);
    if (match) ref = match[1];
  }
  if (!ref)
    return {
      errors: ['A conexão guardada não é de um projeto Supabase reconhecível.'],
    };
  if (ref !== projectRef)
    return {
      errors: [
        'A conexão guardada é de OUTRO projeto Supabase, não do autorizado.',
      ],
    };
  return { errors: [], role };
}

// Partes da conexão para o libpq (variáveis PG*), sem precisar de shell nem expor a senha na linha de
// comando. `secrets` são os valores a mascarar no log.
export function libpqEnv(dbUrl) {
  const url = new URL(dbUrl);
  const password = decodeURIComponent(url.password);
  const env = {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: password,
    PGDATABASE:
      decodeURIComponent(url.pathname.replace(/^\//, '')) || 'postgres',
    PGSSLMODE: url.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '15',
    PGAPPNAME: 'cozzigo-migracoes-controladas',
  };
  const secrets = [dbUrl, password, url.password].filter(
    (v) => v && v.length >= 4,
  );
  return { env, secrets };
}

// Logs de repositório público: tira credenciais, detalhes de linhas (DETAIL/Key (...)=(...)), e-mails e
// tokens; corta mensagens longas.
export function sanitize(text, extraSecrets = []) {
  let out = String(text ?? '');
  for (const secret of extraSecrets)
    if (secret) out = out.split(secret).join('***');
  out = out
    .replace(/(postgres(ql)?:\/\/)[^\s"'@]*@/gi, '$1***@')
    .replace(/^\s*DETAIL:.*$/gim, 'DETAIL: [omitido]')
    .replace(/Key \(([^)]*)\)=\([^)]*\)/g, 'Key ($1)=([omitido])')
    .replace(/\([^)]*\)=\([^)]*\)/g, '(...)=([omitido])')
    .replace(
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
      '[e-mail omitido]',
    )
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]+/g, '[token omitido]')
    .replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+/g, 'sb_$1_***');
  return out.length > 600 ? `${out.slice(0, 600)}…` : out;
}

export function checkPassphrase(passphrase) {
  return String(passphrase ?? '').length >= MIN_PASSPHRASE_LENGTH
    ? []
    : [
        `A senha do backup (BACKUP_PASSPHRASE) precisa ter ao menos ${MIN_PASSPHRASE_LENGTH} caracteres.`,
      ];
}

// Conta linhas por tabela num SQL de pg_restore (blocos "COPY esquema.tabela (...) FROM stdin;" até "\.").
// Usado para provar que o backup contém os dados: o conteúdo nunca é guardado nem impresso.
export class CopyCounter {
  constructor() {
    this.counts = new Map();
    this.current = null;
    this.rest = '';
  }
  push(chunk) {
    const text = this.rest + chunk;
    const lines = text.split('\n');
    this.rest = lines.pop();
    for (const line of lines) this.#line(line);
  }
  end() {
    if (this.rest) this.#line(this.rest);
    this.rest = '';
    return this.counts;
  }
  #line(line) {
    if (this.current) {
      if (line === '\\.') this.current = null;
      else this.counts.set(this.current, this.counts.get(this.current) + 1);
      return;
    }
    const match = /^COPY ([^\s(]+) .*FROM stdin;$/.exec(line);
    if (match) {
      this.current = match[1].replace(/"/g, '');
      if (!this.counts.has(this.current)) this.counts.set(this.current, 0);
    }
  }
}

export function compareCounts(expected, actual) {
  const changed = [];
  const keys = new Set([...expected.keys(), ...actual.keys()]);
  for (const key of [...keys].sort())
    if ((expected.get(key) ?? -1) !== (actual.get(key) ?? -1))
      changed.push(key);
  return changed;
}

export function newAdvisorIssues(before, after) {
  const known = new Set(
    before.map((r) => r.cacheKey ?? `${r.name}:${r.detail}`),
  );
  return after.filter((r) => !known.has(r.cacheKey ?? `${r.name}:${r.detail}`));
}
