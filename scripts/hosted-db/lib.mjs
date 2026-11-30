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
export const MIN_PASSPHRASE_LENGTH = 32;
export const BACKUP_MAX_AGE_MS = 60 * 60 * 1000;
export const RELEASE_TAG_PATTERN = 'migracoes-*';
export const RELEASE_REF_RE =
  /^refs\/tags\/migracoes-[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const TLS_MODES = ['verify-full', 'verify-ca'];

export class Blocked extends Error {
  constructor(reasons) {
    const list = Array.isArray(reasons) ? reasons : [reasons];
    super(list.join('\n'));
    this.name = 'Blocked';
    this.reasons = list;
  }
}

// Retenção do artefato do backup (dias) por operação: precisa ser igual ao `retention-days` do workflow (teste estático).
export const RETENTION_DAYS = { aplicacao: 14, ensaio: 3 };

// Erro cuja mensagem foi escrita por este código (texto controlado, sem eco de saída de ferramentas).
export class Safe extends Error {
  constructor(message) {
    super(message);
    this.name = 'Safe';
  }
}

// Diagnóstico controlado de uma saída de erro (psql, pg_dump, pg_restore, CLI, Postgres). O log do GitHub é público:
// a saída bruta NUNCA é publicada, porque mensagens de erro do PostgreSQL carregam conteúdo de registros em
// DETAIL, CONTEXT (linhas de COPY), LINE (trechos de SQL), mensagens de funções (RAISE) e valores citados.
// Só sai uma classificação escolhida por esta tabela (texto nosso) e, se houver, o código SQLSTATE.
const DIAGNOSES = [
  [
    /password authentication failed|authentication failed|no pg_hba|role .* does not exist/i,
    'autenticação ou papel recusado (authentication failed)',
  ],
  [
    /permission denied|must be owner|insufficient privilege/i,
    'permissão negada (permission denied)',
  ],
  [
    /read-only transaction/i,
    'a sessão somente leitura recusou uma escrita (read-only transaction)',
  ],
  [
    /ssl|tls|certificate|verify/i,
    'falha de TLS ou de certificado (certificate verify failed)',
  ],
  [
    /could not (connect|translate)|connection (refused|reset|to server)|timeout|timed out|no route|server closed|terminating connection|network/i,
    'falha de conexão com o servidor',
  ],
  [/snapshot/i, 'falha ao usar o snapshot exportado'],
  [/out of memory|no space left|disk full/i, 'falta de memória ou de espaço'],
  [
    /violates .*constraint|duplicate key|null value in column|foreign key/i,
    'violação de restrição de dados',
  ],
  [
    /invalid input|invalid byte|out of range|division by zero|cannot cast|malformed/i,
    'valor de dado inválido para o tipo da coluna',
  ],
  [/already exists/i, 'objeto que já existe'],
  [
    /does not exist|undefined (table|column|function|object)|unrecognized/i,
    'objeto ou opção inexistente',
  ],
  [/syntax error/i, 'erro de sintaxe SQL'],
  [
    /COPY failed|could not execute query|pg_restore: error|pg_dump: error|ERROR:/i,
    'comando SQL recusado pelo banco',
  ],
  [
    /not a valid archive|unsupported version|input file/i,
    'arquivo de backup ilegível',
  ],
];

export function diagnose(text) {
  const raw = String(text ?? '');
  const labels = [];
  for (const [pattern, label] of DIAGNOSES)
    if (pattern.test(raw) && !labels.includes(label)) labels.push(label);
  const state = /\bSQLSTATE[ :(]+([0-9A-Z]{5})\b/.exec(raw)?.[1];
  const text2 = labels.length
    ? labels.slice(0, 3).join('; ')
    : 'erro não classificado';
  return `${text2}${state ? ` (SQLSTATE ${state})` : ''}. Detalhes omitidos de propósito: o log é público e a saída do banco pode conter dados`;
}

// Mensagem publicável de qualquer erro: texto controlado (Safe/Blocked) passa; o resto vira diagnóstico.
export function describeError(error, extraSecrets = []) {
  if (error instanceof Safe || error instanceof Blocked)
    return sanitize(error.message, extraSecrets);
  return diagnose(error?.message);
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
    !sameList(names, [`tag:${RELEASE_TAG_PATTERN}`])
  )
    errors.push(
      `Ambiente de escrita precisa aceitar só tags ${RELEASE_TAG_PATTERN} ("Selected branches and tags" com uma única regra do tipo tag).`,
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
    PGSSLMODE: url.searchParams.get('sslmode') || 'verify-full',
    PGCONNECT_TIMEOUT: '15',
    PGAPPNAME: 'cozzigo-migracoes-controladas',
  };
  const secrets = [dbUrl, password, url.password].filter(
    (v) => v && v.length >= 4,
  );
  return { env, secrets, caFile: url.searchParams.get('sslrootcert') || null };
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

// ---------------------------------------------------------------------------------------------------
// Revisão técnica de 29/11/2026 (parecer em docs/MIGRACOES_CONTROLADAS.md, seção 10)
// ---------------------------------------------------------------------------------------------------

// Ponto 5: o workflow só roda a partir de uma TAG `migracoes-*` criada por luis sobre um commit já na main.
// A tag é o ato humano e independente que aprova o código do workflow e dos scripts (a main exige CI, mas
// não aprovação). `compareStatus` vem de GET /compare/{sha}...main: "ahead"/"identical" = o commit da tag é
// ancestral da main.
export function checkRelease({ ref, refType, compareStatus }) {
  const errors = [];
  if (refType !== 'tag' || !RELEASE_REF_RE.test(String(ref ?? '')))
    errors.push(
      `O workflow só roda a partir de uma tag ${RELEASE_TAG_PATTERN} (recebido: ${sanitize(ref ?? '', [])}). Veja "Como liberar uma nova versão do fluxo" no documento.`,
    );
  if (compareStatus !== 'ahead' && compareStatus !== 'identical')
    errors.push(
      'O commit da tag de liberação não está na main (o código do fluxo precisa ter passado por PR e CI).',
    );
  return errors;
}

// Regra de tags que impede criar, mover ou apagar tags migracoes-* por quem não é administrador.
// `rulesets` = objetos completos (GET /rulesets/{id}). Bypass só para o papel de administrador; qualquer
// outro bypass bloqueia. Devolve também avisos que aparecem no resumo.
export function checkTagRuleset(rulesets) {
  const errors = [];
  const warnings = [];
  const wanted = `refs/tags/${RELEASE_TAG_PATTERN}`;
  const candidate = (rulesets ?? []).find(
    (r) =>
      r.target === 'tag' &&
      r.enforcement === 'active' &&
      (r.conditions?.ref_name?.include ?? []).includes(wanted) &&
      (r.conditions?.ref_name?.exclude ?? []).length === 0,
  );
  if (!candidate) {
    errors.push(
      `Não há regra (ruleset) de tags ativa para ${wanted}. Crie-a antes de usar o fluxo (seção 5.5 do documento).`,
    );
    return { errors, warnings };
  }
  const types = new Set((candidate.rules ?? []).map((r) => r.type));
  const missing = ['creation', 'update', 'deletion'].filter(
    (t) => !types.has(t),
  );
  if (missing.length)
    errors.push(
      `A regra de tags não restringe: ${missing.join(', ')}. Precisa restringir criação, atualização e exclusão.`,
    );
  const bypass = candidate.bypass_actors ?? [];
  const foreign = bypass.filter(
    (b) => !(b.actor_type === 'RepositoryRole' && b.actor_id === 5),
  );
  if (foreign.length)
    errors.push(
      'A regra de tags permite exceção para quem não é administrador do repositório.',
    );
  else if (bypass.length)
    warnings.push(
      'A regra de tags tem exceção para o papel de administrador (luis). Se alguma sessão de IA usar credencial de administrador, ela alcança essa exceção: a aprovação final no ambiente continua sendo a barreira.',
    );
  return { errors, warnings };
}

// Ponto 4: TLS com verificação da identidade do servidor.
export function tlsFromEnv({ mode, ca }) {
  const errors = [];
  const chosen = String(mode ?? '').trim() || 'verify-full';
  if (!TLS_MODES.includes(chosen))
    errors.push(
      `SSL_MODE inválido (${sanitize(chosen, [])}): use ${TLS_MODES.join(' ou ')}. Não há modo sem verificação.`,
    );
  const pem = String(ca ?? '').trim();
  if (
    !/^-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----$/.test(pem)
  )
    errors.push(
      'A variável SUPABASE_SSL_CA precisa conter o certificado da autoridade do Supabase (PEM). Sem ele a identidade do servidor não é verificada, e o fluxo não segue.',
    );
  return { errors, mode: chosen, pem };
}

export function withTls(dbUrl, { mode, caFile }) {
  const url = new URL(dbUrl);
  for (const key of [...url.searchParams.keys()])
    if (key.toLowerCase().startsWith('ssl')) url.searchParams.delete(key);
  url.searchParams.set('sslmode', mode);
  if (caFile) url.searchParams.set('sslrootcert', caFile);
  return url.toString();
}

export function checkTlsUrl(dbUrl) {
  let url;
  try {
    url = new URL(dbUrl);
  } catch {
    return ['Conexão inválida.'];
  }
  const mode = url.searchParams.get('sslmode');
  if (!TLS_MODES.includes(mode) || !url.searchParams.get('sslrootcert'))
    return [
      `A conexão não verifica a identidade do servidor (sslmode=${mode ?? 'ausente'}). Exigido: ${TLS_MODES.join(' ou ')} com o certificado da autoridade.`,
    ];
  return [];
}

// Ponto 6: o que o banco já aplicou tem de ser o que este commit contém (mesma versão, mesmo nome e mesmo
// conteúdo). Evita que duas branches com a mesma versão e SQL diferente passem como "já aplicada".
export function normalizeSql(text, { stripComments = false } = {}) {
  const body = stripComments
    ? String(text).replace(/--[^\n]*/g, '')
    : String(text);
  return body.replace(/\s+/g, '').replace(/;/g, '');
}

export function checkAppliedMatchesCommit({ remote, local }) {
  const errors = [];
  const warnings = [];
  const byVersion = new Map(local.map((f) => [versionOf(f.name), f]));
  for (const row of remote) {
    const file = byVersion.get(row.version);
    if (!file) continue;
    const fileLabel = String(file.name)
      .replace(/^\d{14}_/, '')
      .replace(/\.sql$/, '');
    if (row.name && row.name !== fileLabel) {
      errors.push(
        `A versão ${row.version} já está no banco com o nome "${sanitize(row.name, [])}", mas o commit a chama de "${fileLabel}".`,
      );
      continue;
    }
    const statements = Array.isArray(row.statements) ? row.statements : [];
    if (!statements.length) {
      warnings.push(
        `A versão ${row.version} está no banco sem o texto aplicado; o conteúdo não pôde ser comparado.`,
      );
      continue;
    }
    const applied = normalizeSql(statements.join(''));
    const content = String(file.content);
    if (
      applied !== normalizeSql(content) &&
      applied !== normalizeSql(content, { stripComments: true })
    )
      errors.push(
        `A migração ${file.name} aplicada no banco tem conteúdo diferente do arquivo deste commit. O histórico não é o mesmo desta branch: pare e investigue.`,
      );
  }
  return { errors, warnings };
}

// Ponto 3: o backup só vale se estiver completo, íntegro, fresco e do mesmo commit.
export function checkManifest({ manifest, actual, commit, now, required }) {
  const errors = [];
  if (!manifest || !Array.isArray(manifest.arquivos))
    return ['O manifesto do backup está ausente ou ilegível.'];
  if (manifest.commit !== commit) errors.push('O backup é de outro commit.');
  const created = Date.parse(manifest.criado_em ?? '');
  if (
    !Number.isFinite(created) ||
    now - created > BACKUP_MAX_AGE_MS ||
    created > now + 60_000
  )
    errors.push(
      'O backup é antigo demais (limite de 1 hora) ou tem data inválida.',
    );
  for (const name of required)
    if (!manifest.arquivos.some((e) => e.arquivo === name))
      errors.push(`O manifesto não lista o arquivo obrigatório ${name}.`);
  for (const entry of manifest.arquivos) {
    const found = actual.get(entry.arquivo);
    if (!found) errors.push(`Arquivo do backup ausente: ${entry.arquivo}.`);
    else if (found !== entry.sha256_cifrado)
      errors.push(
        `Arquivo do backup alterado ou corrompido: ${entry.arquivo}.`,
      );
  }
  if (actual.size !== manifest.arquivos.length)
    errors.push('Há arquivos no backup que o manifesto não lista.');
  return errors;
}

// O repositório é PÚBLICO e o manifesto vai no artefato: só chaves conhecidas, nomes simples de arquivo e de
// esquema, hashes, tamanhos, data e commit. Nada de endereço, usuário, e-mail, token, caminho ou dado de linha.
export function checkManifestPublic(manifest) {
  const errors = [];
  const keys = [
    'criado_em',
    'commit',
    'operacao',
    'esquemas_do_aplicativo',
    'esquemas_fora_do_backup',
    'arquivos',
  ];
  const fileKeys = [
    'arquivo',
    'conteudo',
    'sha256_decifrado',
    'sha256_cifrado',
    'bytes',
  ];
  if (!manifest || typeof manifest !== 'object')
    return ['Manifesto do backup inválido.'];
  for (const key of Object.keys(manifest))
    if (!keys.includes(key))
      errors.push(`O manifesto tem um campo não previsto: ${key}.`);
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(String(manifest.criado_em)))
    errors.push('Data do manifesto fora do formato esperado.');
  if (!/^[0-9a-f]{40}$/.test(String(manifest.commit)))
    errors.push('Commit do manifesto fora do formato esperado.');
  if (!['ensaio', 'aplicacao'].includes(manifest.operacao))
    errors.push('Operação do manifesto desconhecida.');
  for (const key of ['esquemas_do_aplicativo', 'esquemas_fora_do_backup'])
    for (const name of manifest[key] ?? [])
      if (!/^[a-z_][a-z0-9_]{0,62}$/.test(String(name)))
        errors.push(`Nome de esquema fora do padrão simples em ${key}.`);
  for (const file of manifest.arquivos ?? []) {
    for (const key of Object.keys(file))
      if (!fileKeys.includes(key))
        errors.push(
          `Um arquivo do manifesto tem um campo não previsto: ${key}.`,
        );
    if (!/^[a-z0-9-]+\.dump\.gpg$/.test(String(file.arquivo)))
      errors.push('Nome de arquivo do manifesto fora do padrão.');
    for (const key of ['sha256_decifrado', 'sha256_cifrado'])
      if (!/^[0-9a-f]{64}$/.test(String(file[key])))
        errors.push(`${key} do manifesto não é um sha256.`);
    if (!Number.isInteger(file.bytes) || file.bytes <= 0)
      errors.push('Tamanho do arquivo no manifesto inválido.');
    if (!/^[\p{L}\p{N} ():,.-]{1,80}$/u.test(String(file.conteudo)))
      errors.push('Descrição do arquivo no manifesto fora do padrão.');
  }
  const text = JSON.stringify(manifest);
  if (
    /postgres(ql)?:\/\/|@[\w.-]+\.[a-z]{2,}|supabase\.(co|com)|https?:|password|senha|token|secret|BEGIN [A-Z ]+/i.test(
      text,
    )
  )
    errors.push(
      'O manifesto contém algo que parece endereço, e-mail, credencial ou chave: não pode ir para um artefato público.',
    );
  return errors;
}

// Ponto 2: esquemas administrados pelo Supabase (não entram no pg_dump do aplicativo). Todo o resto, exceto
// os internos do Postgres, é tratado como do aplicativo e entra no backup.
export const MANAGED_SCHEMAS = [
  'auth',
  'storage',
  'realtime',
  'extensions',
  'graphql',
  'graphql_public',
  'vault',
  'pgsodium',
  'pgsodium_masks',
  'pgbouncer',
  'net',
  'supabase_functions',
  'cron',
  '_realtime',
  '_analytics',
  '_supabase',
  'supavisor',
  'information_schema',
];

export function splitSchemas(all) {
  const visible = all.filter(
    (s) => !s.startsWith('pg_') && s !== 'information_schema',
  );
  const app = visible.filter(
    (s) => !MANAGED_SCHEMAS.includes(s) || s === 'supabase_migrations',
  );
  const managed = visible.filter((s) => MANAGED_SCHEMAS.includes(s));
  return { app: [...new Set(app)], managed };
}

// pg_restore --list: confere que cada tabela esperada aparece no sumário do dump.
export function tablesInToc(lines) {
  const found = new Set();
  for (const line of lines) {
    const match = /^\d+; \d+ \d+ TABLE (?!DATA )(\S+) (\S+) /.exec(line);
    if (match) found.add(`${match[1]}.${match[2]}`);
  }
  return found;
}
