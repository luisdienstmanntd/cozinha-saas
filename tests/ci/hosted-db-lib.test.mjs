// D-081: regras puras do workflow de migrações controladas e conferências estáticas do YAML.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { URL } from 'node:url';
import {
  Blocked,
  CopyCounter,
  GITHUB_ACTIONS_APP_ID,
  PG_CLIENT_IMAGE,
  bundleHash,
  checkCiRuns,
  checkDryRun,
  checkEnvironmentProtection,
  checkPassphrase,
  checkProvenance,
  checkTargetIdentity,
  compareCounts,
  libpqEnv,
  newAdvisorIssues,
  parseCliJson,
  parseInputs,
  planMigrations,
  sanitize,
} from '../../scripts/hosted-db/lib.mjs';
import { secretsOf } from '../../scripts/hosted-db/flow.mjs';

const REF = 'abcdefghijklmnopqrst';
const SHA = 'a'.repeat(40);
const HASH = 'b'.repeat(64);
const A = '20261126000000_team_management.sql';
const B = '20261129000000_product_corrections.sql';
const C = '20261127012833_supplier_contacts.sql';

function blockedReasons(fn) {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof Blocked, `esperava Blocked, veio ${error}`);
    return error.reasons;
  }
  assert.fail('não bloqueou');
}

test('entradas válidas são normalizadas', () => {
  const inputs = parseInputs({
    projectRef: ` ${REF} `,
    commitSha: SHA.toUpperCase(),
    migrations: `${A}, ${B}`,
    bundleSha256: HASH,
  });
  assert.deepEqual(inputs, {
    projectRef: REF,
    commitSha: SHA,
    bundleSha256: HASH,
    migrations: [A, B],
  });
});

test('entradas inválidas bloqueiam com motivo em português', () => {
  const reasons = blockedReasons(() =>
    parseInputs({
      projectRef: 'curto',
      commitSha: 'abc',
      migrations: `${B},${A},${A},x.sql`,
      bundleSha256: 'z',
    }),
  );
  const text = reasons.join('\n');
  for (const part of [
    'Identificador do projeto',
    'SHA completo',
    'sha256 inválido',
    'x.sql',
    'repetido',
    'fora de ordem',
  ])
    assert.match(text, new RegExp(part));
});

test('sha256 do conjunto muda com conteúdo, nome ou ordem', () => {
  const a = { name: A, content: Buffer.from('select 1;') };
  const b = { name: B, content: Buffer.from('select 2;') };
  const base = bundleHash([a, b]);
  assert.match(base, /^[0-9a-f]{64}$/);
  assert.notEqual(bundleHash([b, a]), base);
  assert.notEqual(
    bundleHash([a, { ...b, content: Buffer.from('select 2; ') }]),
    base,
  );
  assert.notEqual(
    bundleHash([a, { ...b, name: '20261129000001_x.sql' }]),
    base,
  );
  assert.equal(bundleHash([a, b]), base);
});

test('plano: pendentes exatamente iguais às aprovadas passa', () => {
  const plan = planMigrations({
    localFiles: [A, B],
    remoteVersions: ['20261126000000'],
    expected: [B],
  });
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.pending, [B]);
});

test('plano: migração pendente não aprovada bloqueia', () => {
  const plan = planMigrations({
    localFiles: [A, B, '20261130000000_extra.sql'],
    remoteVersions: ['20261126000000'],
    expected: [B],
  });
  assert.match(
    plan.errors.join(),
    /NÃO foram aprovadas: 20261130000000_extra.sql/,
  );
});

test('plano: migração anterior à última aplicada (exigiria --include-all) bloqueia', () => {
  const plan = planMigrations({
    localFiles: [A, C, B],
    remoteVersions: ['20261126000000', '20261129000000'],
    expected: [C],
  });
  assert.match(plan.errors.join(), /--include-all/);
});

test('plano: histórico remoto com versão desconhecida bloqueia', () => {
  const plan = planMigrations({
    localFiles: [B],
    remoteVersions: ['20261126000000'],
    expected: [B],
  });
  assert.match(plan.errors.join(), /divergiu/);
});

test('plano: aprovada já aplicada ou ausente bloqueia', () => {
  const plan = planMigrations({
    localFiles: [A],
    remoteVersions: ['20261126000000'],
    expected: [A, B],
  });
  assert.match(plan.errors.join(), /não existem no commit: 20261129000000/);
  assert.match(plan.errors.join(), /o banco já tem: 20261126000000/);
});

test('plano: arquivo fora do padrão no diretório bloqueia', () => {
  const plan = planMigrations({
    localFiles: [A, 'leia-me.txt'],
    remoteVersions: [],
    expected: [A],
  });
  assert.match(plan.errors.join(), /fora do padrão/);
});

test('dry-run: só passa a lista idêntica, sem seeds nem papéis', () => {
  const ok = { dryRun: true, migrations: [B], seeds: [], roles: [] };
  assert.deepEqual(checkDryRun(ok, [B]), []);
  assert.match(
    checkDryRun({ ...ok, migrations: [A, B] }, [B]).join(),
    /diferente do aprovado/,
  );
  assert.match(checkDryRun({ ...ok, dryRun: false }, [B]).join(), /simulação/);
  assert.match(
    checkDryRun({ ...ok, seeds: ['seed.sql'] }, [B]).join(),
    /seeds/,
  );
  assert.match(
    checkDryRun(
      {
        _tag: 'Error',
        error: { code: 'X', message: 'postgres://u:senha@h/db' },
      },
      [B],
    ).join(),
    /\*\*\*@/,
  );
  assert.match(checkDryRun(null, [B]).join(), /legível/);
});

test('saída JSON da CLI é lida da última linha', () => {
  assert.deepEqual(
    parseCliJson('Target: x\n• a\n{"dryRun":true,"migrations":[]}\n'),
    { dryRun: true, migrations: [] },
  );
  assert.equal(parseCliJson('sem json'), null);
});

function run(name, conclusion, extra = {}) {
  return {
    name,
    status: 'completed',
    conclusion,
    head_sha: SHA,
    app: { id: GITHUB_ACTIONS_APP_ID },
    started_at: '2026-11-29T10:00:00Z',
    ...extra,
  };
}

test('CI: os dois checks verdes no commit exato passam', () => {
  assert.deepEqual(
    checkCiRuns(
      {
        check_runs: [
          run('quality', 'success'),
          run('banco-api-e2e', 'success'),
        ],
      },
      SHA,
    ),
    [],
  );
});

test('CI: check vermelho, ausente, em andamento, de outro app ou de outro commit bloqueia', () => {
  assert.match(
    checkCiRuns(
      {
        check_runs: [
          run('quality', 'failure'),
          run('banco-api-e2e', 'success'),
        ],
      },
      SHA,
    ).join(),
    /failure/,
  );
  assert.match(
    checkCiRuns({ check_runs: [run('quality', 'success')] }, SHA).join(),
    /banco-api-e2e" não existe/,
  );
  assert.match(
    checkCiRuns(
      {
        check_runs: [
          run('quality', 'success'),
          run('banco-api-e2e', null, { status: 'in_progress' }),
        ],
      },
      SHA,
    ).join(),
    /não terminou/,
  );
  const fake = [
    run('quality', 'success', { app: { id: 1 } }),
    run('banco-api-e2e', 'success', { app: { id: 1 } }),
  ];
  assert.equal(checkCiRuns({ check_runs: fake }, SHA).length, 2);
  const other = [
    run('quality', 'success', { head_sha: 'c'.repeat(40) }),
    run('banco-api-e2e', 'success'),
  ];
  assert.equal(checkCiRuns({ check_runs: other }, SHA).length, 1);
});

test('CI: vale a execução mais recente de cada check', () => {
  const runs = [
    run('quality', 'success', { started_at: '2026-11-29T09:00:00Z' }),
    run('quality', 'failure', { started_at: '2026-11-29T11:00:00Z' }),
    run('banco-api-e2e', 'success'),
  ];
  assert.match(checkCiRuns({ check_runs: runs }, SHA).join(), /failure/);
});

test('origem: na main, ou PR aberto para a main da mesma repo; fork bloqueia', () => {
  const repository = 'dono/repo';
  assert.deepEqual(
    checkProvenance({
      compareStatus: 'ahead',
      pulls: [],
      sha: SHA,
      repository,
    }),
    [],
  );
  assert.deepEqual(
    checkProvenance({
      compareStatus: 'identical',
      pulls: [],
      sha: SHA,
      repository,
    }),
    [],
  );
  const pr = {
    state: 'open',
    base: { ref: 'main' },
    head: { sha: SHA, repo: { full_name: repository } },
  };
  assert.deepEqual(
    checkProvenance({
      compareStatus: 'diverged',
      pulls: [pr],
      sha: SHA,
      repository,
    }),
    [],
  );
  const fork = { ...pr, head: { sha: SHA, repo: { full_name: 'outro/repo' } } };
  assert.equal(
    checkProvenance({
      compareStatus: 'diverged',
      pulls: [fork],
      sha: SHA,
      repository,
    }).length,
    1,
  );
  const closed = { ...pr, state: 'closed' };
  assert.equal(
    checkProvenance({
      compareStatus: null,
      pulls: [closed],
      sha: SHA,
      repository,
    }).length,
    1,
  );
  const old = { ...pr, head: { ...pr.head, sha: 'd'.repeat(40) } };
  assert.equal(
    checkProvenance({
      compareStatus: 'diverged',
      pulls: [old],
      sha: SHA,
      repository,
    }).length,
    1,
  );
});

const goodEnv = {
  can_admins_bypass: false,
  protection_rules: [
    {
      type: 'required_reviewers',
      prevent_self_review: false,
      reviewers: [{ type: 'User', reviewer: { login: 'revisor' } }],
    },
  ],
  deployment_branch_policy: {
    protected_branches: false,
    custom_branch_policies: true,
  },
};
const mainOnly = { branch_policies: [{ name: 'main', type: 'branch' }] };

test('ambiente de escrita bem protegido passa', () => {
  const result = checkEnvironmentProtection({
    environment: goodEnv,
    branchPolicies: mainOnly,
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.reviewers, ['revisor']);
});

test('ambiente sem revisor, com exceção de administrador ou com outra branch bloqueia', () => {
  const noReviewer = { ...goodEnv, protection_rules: [] };
  assert.match(
    checkEnvironmentProtection({
      environment: noReviewer,
      branchPolicies: mainOnly,
    }).errors.join(),
    /sem revisor/,
  );
  const bypass = { ...goodEnv, can_admins_bypass: true };
  assert.match(
    checkEnvironmentProtection({
      environment: bypass,
      branchPolicies: mainOnly,
    }).errors.join(),
    /administradores/,
  );
  const anyBranch = { ...goodEnv, deployment_branch_policy: null };
  assert.match(
    checkEnvironmentProtection({
      environment: anyBranch,
      branchPolicies: mainOnly,
    }).errors.join(),
    /só a branch main/,
  );
  const extra = {
    branch_policies: [
      ...mainOnly.branch_policies,
      { name: 'claude/*', type: 'branch' },
    ],
  };
  assert.match(
    checkEnvironmentProtection({
      environment: goodEnv,
      branchPolicies: extra,
    }).errors.join(),
    /só a branch main/,
  );
  assert.equal(
    checkEnvironmentProtection({
      environment: undefined,
      branchPolicies: undefined,
    }).errors.length,
    3,
  );
});

test('destino: pooler ou conexão direta do projeto autorizado', () => {
  assert.deepEqual(
    checkTargetIdentity(
      `postgresql://postgres.${REF}:x@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`,
      REF,
    ),
    {
      errors: [],
      role: 'postgres',
    },
  );
  assert.equal(
    checkTargetIdentity(
      `postgresql://ci_leitura.${REF}:x@aws-1-sa-east-1.pooler.supabase.com:5432/postgres`,
      REF,
    ).role,
    'ci_leitura',
  );
  assert.deepEqual(
    checkTargetIdentity(
      `postgresql://postgres:x@db.${REF}.supabase.co:5432/postgres`,
      REF,
    ).errors,
    [],
  );
});

test('destino: outro projeto, servidor desconhecido ou endereço inválido bloqueia', () => {
  assert.match(
    checkTargetIdentity(
      `postgresql://postgres.zzzzzzzzzzzzzzzzzzzz:x@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`,
      REF,
    ).errors.join(),
    /OUTRO projeto/,
  );
  assert.match(
    checkTargetIdentity(
      'postgresql://postgres:x@127.0.0.1:54322/postgres',
      REF,
    ).errors.join(),
    /reconhecível/,
  );
  assert.match(
    checkTargetIdentity(
      `postgresql://postgres:x@db.${REF}.supabase.co.evil.com/postgres`,
      REF,
    ).errors.join(),
    /reconhecível/,
  );
  assert.match(checkTargetIdentity('nada', REF).errors.join(), /válido/);
  assert.match(
    checkTargetIdentity(`https://db.${REF}.supabase.co`, REF).errors.join(),
    /Postgres/,
  );
});

test('libpq: senha vai por variável e entra na lista de mascaramento', () => {
  const { env, secrets } = libpqEnv(
    'postgresql://u.ref:p%40ss%3Aword@h.example:6543/postgres',
  );
  assert.equal(env.PGPASSWORD, 'p@ss:word');
  assert.equal(env.PGUSER, 'u.ref');
  assert.equal(env.PGPORT, '6543');
  assert.equal(env.PGSSLMODE, 'require');
  assert.ok(secrets.includes('p@ss:word') && secrets.includes('p%40ss%3Aword'));
  assert.ok(
    secretsOf('postgresql://u:segredo123@h/db', 'frase-longa').includes(
      'segredo123',
    ),
  );
});

test('sanitize: tira credenciais, detalhes de linhas, e-mails e tokens', () => {
  const text = sanitize(
    'erro em postgresql://postgres.ref:senha@host/db\nDETAIL: Key (email)=(ana@exemplo.com) already exists.\nfalhou (id)=(42) ana@exemplo.com eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.assinatura sb_secret_abc123 SEGREDO',
    ['SEGREDO'],
  );
  for (const leaked of [
    'senha',
    'ana@exemplo.com',
    '(42)',
    'eyJhbGci',
    'abc123',
    'SEGREDO',
  ])
    assert.ok(!text.includes(leaked), leaked);
  assert.ok(sanitize('x'.repeat(2000)).length < 700);
});

test('senha do backup curta bloqueia', () => {
  assert.equal(checkPassphrase('curta').length, 1);
  assert.equal(checkPassphrase(undefined).length, 1);
  assert.deepEqual(checkPassphrase('x'.repeat(24)), []);
});

test('contador de COPY conta linhas por tabela, inclusive tabela vazia, em pedaços', () => {
  const counter = new CopyCounter();
  const sql =
    'SET x;\nCOPY public.itens (id, nome) FROM stdin;\n1\ta\n2\tb\n\\.\nCOPY "auth"."users" (id) FROM stdin;\n\\.\n';
  for (let i = 0; i < sql.length; i += 7) counter.push(sql.slice(i, i + 7));
  const counts = counter.end();
  assert.equal(counts.get('public.itens'), 2);
  assert.equal(counts.get('auth.users'), 0);
});

test('comparação de contagens e de advisors', () => {
  assert.deepEqual(
    compareCounts(
      new Map([
        ['a', 1],
        ['b', 2],
      ]),
      new Map([
        ['a', 1],
        ['b', 3],
        ['c', 0],
      ]),
    ),
    ['b', 'c'],
  );
  const before = [{ cacheKey: 'x' }];
  assert.deepEqual(
    newAdvisorIssues(before, [{ cacheKey: 'x' }, { cacheKey: 'y' }]),
    [{ cacheKey: 'y' }],
  );
});

// ---- Conferências estáticas do workflow ----
const workflow = readFileSync(
  new URL('../../.github/workflows/migracoes-hospedado.yml', import.meta.url),
  'utf8',
);

test('workflow: só disparo manual', () => {
  const on = workflow.slice(
    workflow.indexOf('\non:'),
    workflow.indexOf('\npermissions:'),
  );
  assert.match(on, /workflow_dispatch:/);
  for (const trigger of [
    'push:',
    'pull_request',
    'schedule:',
    'workflow_run',
    'repository_dispatch',
    'workflow_call',
    'issue_comment',
  ])
    assert.ok(!on.includes(trigger), trigger);
});

test('workflow: permissões mínimas, concorrência sem cancelamento e duas etapas separadas', () => {
  assert.match(workflow, /\npermissions: \{\}\n/);
  assert.match(
    workflow,
    /concurrency:\n\s+# [^\n]*\n\s+group: banco-hospedado\n\s+cancel-in-progress: false/,
  );
  assert.ok(
    !/(contents|pull-requests|checks|actions|id-token|deployments|statuses|issues): write/.test(
      workflow,
    ),
  );
  assert.match(
    workflow,
    /prevalidar:[\s\S]*environment: banco-testes-leitura[\s\S]*aplicar:[\s\S]*needs: prevalidar[\s\S]*environment: banco-testes-escrita/,
  );
  const prevalidar = workflow.slice(
    workflow.indexOf('  prevalidar:'),
    workflow.indexOf('  aplicar:'),
  );
  assert.ok(
    !prevalidar.includes('SUPABASE_DB_URL_ESCRITA') &&
      !prevalidar.includes('BACKUP_PASSPHRASE'),
    'pré-validação não vê segredo de escrita',
  );
  for (const job of [
    prevalidar,
    workflow.slice(workflow.indexOf('  aplicar:')),
  ]) {
    assert.match(job, /github\.ref == 'refs\/heads\/main'/);
    assert.match(job, /vars\.MIGRACOES_HOSPEDADO_ATIVO == 'sim'/);
  }
});

test('workflow: ações fixadas por SHA, cliente Postgres pelo mesmo digest, sem --include-all e sem cache', () => {
  const uses = [...workflow.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length >= 5);
  for (const ref of uses)
    assert.match(ref, /^actions\/[a-z-]+@[0-9a-f]{40}$/, ref);
  assert.ok(workflow.includes(`PG_CLIENT_IMAGE: ${PG_CLIENT_IMAGE}`));
  const code = workflow
    .split('\n')
    .filter((l) => !l.trim().startsWith('#'))
    .join('\n');
  assert.ok(!code.includes('--include-all'));
  assert.ok(!/cache:/.test(code));
  assert.match(workflow, /npm ci --ignore-scripts/);
  assert.match(workflow, /persist-credentials: false/);
});

test('workflow: entradas nunca são interpoladas dentro de comandos do shell', () => {
  const runBlocks = [
    ...workflow.matchAll(/\n(\s+)run: (\|\n(?:\1\s+.*\n)+|.*\n)/g),
  ].map((m) => m[2]);
  assert.ok(runBlocks.length >= 6);
  for (const block of runBlocks) assert.ok(!block.includes('${{'), block);
});

test('workflow: artefato guarda só o backup criptografado e o manifesto', () => {
  const upload = workflow.slice(workflow.indexOf('upload-artifact'));
  assert.match(upload, /backup-banco\/\*\.gpg/);
  assert.match(upload, /manifesto\.json/);
  assert.ok(!/\.dump\s*$/m.test(upload));
});

test('cliente GitHub: só GET no repositório, com app do Actions e falha fechada', async () => {
  const { githubClient } = await import('../../scripts/hosted-db/github.mjs');
  const calls = [];
  const responses = {
    '': { private: false, visibility: 'public' },
    [`/commits/${SHA}/check-runs?app_id=${GITHUB_ACTIONS_APP_ID}&per_page=100`]:
      {
        check_runs: [
          run('quality', 'success'),
          run('banco-api-e2e', 'success'),
        ],
      },
    [`/compare/${SHA}...main`]: { status: 'diverged' },
    [`/commits/${SHA}/pulls`]: [
      {
        state: 'open',
        base: { ref: 'main' },
        head: { sha: SHA, repo: { full_name: 'dono/repo' } },
      },
    ],
    '/environments/banco-testes-escrita': goodEnv,
    '/environments/banco-testes-escrita/deployment-branch-policies': mainOnly,
  };
  const fetchImpl = async (url, options) => {
    calls.push({
      url,
      method: options?.method ?? 'GET',
      auth: options.headers.authorization,
    });
    const key = url.replace('https://api.github.com/repos/dono/repo', '');
    if (!(key in responses))
      return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => responses[key] };
  };
  const gh = githubClient({ token: 't', repository: 'dono/repo', fetchImpl });
  assert.deepEqual(await gh.repositoryIsPublic(), []);
  assert.deepEqual(await gh.checkCi(SHA), []);
  assert.deepEqual(await gh.checkProvenance(SHA), []);
  assert.deepEqual(
    (await gh.checkEnvironment('banco-testes-escrita')).errors,
    [],
  );
  assert.ok(calls.every((c) => c.method === 'GET' && c.auth === 'Bearer t'));
  responses[''] = { private: true, visibility: 'private' };
  assert.equal((await gh.repositoryIsPublic()).length, 1);
  await assert.rejects(gh.checkEnvironment('nao-existe'), /HTTP 404/);
});
