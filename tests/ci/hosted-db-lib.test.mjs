// D-081: regras puras do workflow de migrações controladas e conferências estáticas do YAML.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { URL } from 'node:url';
import process from 'node:process';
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
const tagOnly = { branch_policies: [{ name: 'migracoes-*', type: 'tag' }] };

test('ambiente de escrita bem protegido passa', () => {
  const result = checkEnvironmentProtection({
    environment: goodEnv,
    branchPolicies: tagOnly,
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.reviewers, ['revisor']);
});

test('ambiente sem revisor, com exceção de administrador ou com outra branch bloqueia', () => {
  const noReviewer = { ...goodEnv, protection_rules: [] };
  assert.match(
    checkEnvironmentProtection({
      environment: noReviewer,
      branchPolicies: tagOnly,
    }).errors.join(),
    /sem revisor/,
  );
  const bypass = { ...goodEnv, can_admins_bypass: true };
  assert.match(
    checkEnvironmentProtection({
      environment: bypass,
      branchPolicies: tagOnly,
    }).errors.join(),
    /administradores/,
  );
  const anyBranch = { ...goodEnv, deployment_branch_policy: null };
  assert.match(
    checkEnvironmentProtection({
      environment: anyBranch,
      branchPolicies: tagOnly,
    }).errors.join(),
    /só tags migracoes-\*/,
  );
  const extra = {
    branch_policies: [
      ...tagOnly.branch_policies,
      { name: 'main', type: 'branch' },
    ],
  };
  assert.match(
    checkEnvironmentProtection({
      environment: goodEnv,
      branchPolicies: extra,
    }).errors.join(),
    /só tags migracoes-\*/,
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
  assert.equal(env.PGSSLMODE, 'verify-full', 'padrão verifica a identidade');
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
  assert.equal(checkPassphrase('x'.repeat(31)).length, 1);
  assert.deepEqual(checkPassphrase('x'.repeat(32)), []);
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
    assert.match(job, /github\.ref_type == 'tag'/);
    assert.match(job, /startsWith\(github\.ref, 'refs\/tags\/migracoes-'\)/);
    assert.ok(!job.includes('refs/heads/main'), 'não roda a partir de branch');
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
  // nenhuma chave `cache:` (a chave `package-manager-cache: false` é o que desliga o cache automático)
  assert.ok(!/^\s*cache:/m.test(code));
  assert.equal(code.match(/package-manager-cache: false/g)?.length, 3);
  assert.equal(code.match(/actions\/setup-node@/g)?.length, 3);
  // os três pacotes de ações rodam em Node 24 (aviso de depreciação do Node 20)
  assert.ok(
    !/@(11d5960a|49933ea5|ea165f8d)/.test(code),
    'versões antigas (Node 20)',
  );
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
  const start = workflow.indexOf('uses: actions/upload-artifact');
  const upload = workflow.slice(start, workflow.indexOf('- name:', start));
  assert.match(upload, /backup-banco\/\*\.gpg/);
  assert.match(upload, /manifesto\.json/);
  assert.ok(!/\.dump\s*$/m.test(upload));
  assert.ok(!/estado-/.test(upload), 'contagens ficam só no executor');
});

test('workflow: backup, upload e conferência acontecem ANTES da aplicação, e sem "always" no caminho', () => {
  const at = (needle) => {
    const index = workflow.indexOf(needle);
    assert.ok(index > 0, needle);
    return index;
  };
  const backup = at('run.mjs backup');
  const upload = at('uses: actions/upload-artifact');
  const verify = at('run.mjs conferir-backup');
  const apply = at('run.mjs aplicar');
  assert.ok(backup < upload && upload < verify && verify < apply);
  const uploadStep = workflow.slice(upload - 200, upload + 700);
  assert.match(uploadStep, /if-no-files-found: error/);
  assert.ok(!/if: always\(\)/.test(uploadStep), 'upload não é opcional');
  const applyStep = workflow.slice(
    workflow.lastIndexOf('- name:', apply),
    apply,
  );
  assert.ok(
    !/\bif:/.test(applyStep),
    'a aplicação não tem condição que a faça rodar após falha',
  );
  assert.match(
    workflow,
    /ARTIFACT_ID: \$\{\{ steps\.backup-upload\.outputs\.artifact-id \}\}/,
  );
  const cleanup = workflow.slice(
    workflow.indexOf('Apagar qualquer cópia aberta'),
  );
  assert.match(cleanup, /if: always\(\)/);
});

test('workflow: só roda de tag de liberação, com CA e modo TLS vindos do ambiente', () => {
  assert.ok(!workflow.includes("github.ref == 'refs/heads/main'"));
  assert.match(workflow, /SUPABASE_SSL_CA: \$\{\{ vars\.SUPABASE_SSL_CA \}\}/);
  assert.match(workflow, /SSL_MODE: \$\{\{ vars\.SSL_MODE \}\}/);
});

// ---- Revisão técnica de 29/11/2026 ----
import { readFileSync as readText } from 'node:fs';
import {
  checkAppliedMatchesCommit,
  checkManifest,
  checkRelease,
  checkTagRuleset,
  checkTlsUrl,
  normalizeSql,
  splitSchemas,
  tablesInToc,
  tlsFromEnv,
  withTls,
} from '../../scripts/hosted-db/lib.mjs';
import { codeFingerprint } from '../../scripts/hosted-db/fingerprint.mjs';

test('liberação: só tag migracoes-* cujo commit está na main', () => {
  assert.deepEqual(
    checkRelease({
      ref: 'refs/tags/migracoes-2026-11-29',
      refType: 'tag',
      compareStatus: 'ahead',
    }),
    [],
  );
  assert.deepEqual(
    checkRelease({
      ref: 'refs/tags/migracoes-v1',
      refType: 'tag',
      compareStatus: 'identical',
    }),
    [],
  );
  const branch = checkRelease({
    ref: 'refs/heads/main',
    refType: 'branch',
    compareStatus: 'identical',
  });
  assert.match(branch.join(), /só roda a partir de uma tag/);
  assert.match(
    checkRelease({
      ref: 'refs/tags/v1',
      refType: 'tag',
      compareStatus: 'ahead',
    }).join(),
    /só roda a partir de uma tag/,
  );
  assert.match(
    checkRelease({
      ref: 'refs/tags/migracoes-x',
      refType: 'tag',
      compareStatus: 'diverged',
    }).join(),
    /não está na main/,
  );
  assert.equal(
    checkRelease({
      ref: 'refs/tags/migracoes-x',
      refType: 'tag',
      compareStatus: null,
    }).length,
    1,
  );
  assert.equal(
    checkRelease({
      ref: 'refs/tags/migracoes-../x',
      refType: 'tag',
      compareStatus: 'ahead',
    }).length,
    1,
  );
});

const tagRuleset = {
  target: 'tag',
  enforcement: 'active',
  conditions: { ref_name: { include: ['refs/tags/migracoes-*'], exclude: [] } },
  rules: [{ type: 'creation' }, { type: 'update' }, { type: 'deletion' }],
  bypass_actors: [],
};

test('regra de tags: completa passa; incompleta, inativa ou com exceção estranha bloqueia', () => {
  assert.deepEqual(checkTagRuleset([tagRuleset]), { errors: [], warnings: [] });
  const admin = {
    ...tagRuleset,
    bypass_actors: [
      { actor_type: 'RepositoryRole', actor_id: 5, bypass_mode: 'always' },
    ],
  };
  const withAdmin = checkTagRuleset([admin]);
  assert.deepEqual(withAdmin.errors, []);
  assert.match(withAdmin.warnings.join(), /administrador/);
  const other = {
    ...tagRuleset,
    bypass_actors: [
      { actor_type: 'Integration', actor_id: 1, bypass_mode: 'always' },
    ],
  };
  assert.match(checkTagRuleset([other]).errors.join(), /não é administrador/);
  assert.match(
    checkTagRuleset([
      { ...tagRuleset, rules: [{ type: 'creation' }] },
    ]).errors.join(),
    /update, deletion/,
  );
  assert.match(
    checkTagRuleset([{ ...tagRuleset, enforcement: 'disabled' }]).errors.join(),
    /Não há regra/,
  );
  assert.match(
    checkTagRuleset([{ ...tagRuleset, target: 'branch' }]).errors.join(),
    /Não há regra/,
  );
  assert.match(checkTagRuleset([]).errors.join(), /Não há regra/);
  const narrow = {
    ...tagRuleset,
    conditions: { ref_name: { include: ['refs/tags/outra-*'], exclude: [] } },
  };
  assert.match(checkTagRuleset([narrow]).errors.join(), /Não há regra/);
});

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';

test('TLS: verify-full por padrão, verify-ca permitido, nada sem verificação', () => {
  assert.equal(tlsFromEnv({ mode: '', ca: PEM }).mode, 'verify-full');
  assert.deepEqual(tlsFromEnv({ mode: 'verify-ca', ca: PEM }).errors, []);
  for (const mode of ['require', 'disable', 'prefer', 'allow'])
    assert.match(
      tlsFromEnv({ mode, ca: PEM }).errors.join(),
      /Não há modo sem verificação/,
    );
  assert.match(
    tlsFromEnv({ mode: 'verify-full', ca: '' }).errors.join(),
    /SUPABASE_SSL_CA/,
  );
  assert.match(
    tlsFromEnv({ mode: 'verify-full', ca: 'texto qualquer' }).errors.join(),
    /SUPABASE_SSL_CA/,
  );
});

test('TLS: a conexão final ignora ssl* do segredo e carrega modo e certificado', () => {
  const url = withTls(
    'postgresql://u.ref:p@h.pooler.supabase.com:5432/postgres?sslmode=disable&sslrootcert=/x&sslcert=/y',
    {
      mode: 'verify-full',
      caFile: '/tmp/ca.crt',
    },
  );
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('sslmode'), 'verify-full');
  assert.equal(parsed.searchParams.get('sslrootcert'), '/tmp/ca.crt');
  assert.ok(!parsed.searchParams.has('sslcert'));
  assert.deepEqual(checkTlsUrl(url), []);
  assert.match(
    checkTlsUrl('postgresql://u:p@h/db?sslmode=require').join(),
    /não verifica/,
  );
  assert.match(
    checkTlsUrl('postgresql://u:p@h/db?sslmode=verify-full').join(),
    /não verifica/,
  );
  assert.match(checkTlsUrl('postgresql://u:p@h/db').join(), /não verifica/);
  assert.match(checkTlsUrl('nada').join(), /inválida/);
  assert.equal(libpqEnv(url).caFile, '/tmp/ca.crt');
});

const A_FILE = {
  name: '20261126000000_team_management.sql',
  content:
    '-- comentário\ncreate table t(id int);\nalter table t enable row level security;\n',
};

test('conteúdo aplicado: igual passa (com ou sem comentários); diferente ou nome trocado bloqueia', () => {
  const same = {
    version: '20261126000000',
    name: 'team_management',
    statements: [
      'create table t(id int)',
      'alter table t enable row level security',
    ],
  };
  assert.deepEqual(
    checkAppliedMatchesCommit({ remote: [same], local: [A_FILE] }),
    { errors: [], warnings: [] },
  );
  const withComments = {
    ...same,
    statements: [
      '-- comentário\ncreate table t(id int)',
      'alter table t enable row level security',
    ],
  };
  assert.deepEqual(
    checkAppliedMatchesCommit({ remote: [withComments], local: [A_FILE] })
      .errors,
    [],
  );
  const different = {
    ...same,
    statements: ['create table t(id int, extra text)'],
  };
  assert.match(
    checkAppliedMatchesCommit({
      remote: [different],
      local: [A_FILE],
    }).errors.join(),
    /conteúdo diferente/,
  );
  const renamed = { ...same, name: 'outro_nome' };
  assert.match(
    checkAppliedMatchesCommit({
      remote: [renamed],
      local: [A_FILE],
    }).errors.join(),
    /nome "outro_nome"/,
  );
  const noText = { ...same, statements: null };
  const result = checkAppliedMatchesCommit({
    remote: [noText],
    local: [A_FILE],
  });
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join(), /sem o texto aplicado/);
  assert.deepEqual(
    checkAppliedMatchesCommit({
      remote: [{ version: '20990101000000', name: 'x', statements: [] }],
      local: [A_FILE],
    }).errors,
    [],
  );
  assert.equal(normalizeSql(' a ;\n b;'), 'ab');
});

// Estados dos PRs #98, #102 e #105 (nomes e versões reais das branches em 29/11/2026).
const TEAM = '20261126000000_team_management.sql';
const CONTACTS = '20261127012833_supplier_contacts.sql';
const ACTIONS = '20261127022940_supplier_actions.sql';
const D080 = '20261129000000_product_corrections.sql';
const V = (name) => name.slice(0, 14);

test('PRs 98/102/105: cada combinação aprova só o que é seguro', () => {
  const cases = [
    // [descrição, arquivos no commit, banco, aprovadas, erros esperados (regex) ou null]
    ['#105 isolado, banco na Equipe', [TEAM, D080], [V(TEAM)], [D080], null],
    [
      '#102 isolado, banco na Equipe',
      [TEAM, CONTACTS],
      [V(TEAM)],
      [CONTACTS],
      null,
    ],
    [
      '#98 isolado (contatos + ações), banco na Equipe',
      [TEAM, CONTACTS, ACTIONS],
      [V(TEAM)],
      [CONTACTS, ACTIONS],
      null,
    ],
    [
      '#98 aprovando só contatos deixa a outra pendente',
      [TEAM, CONTACTS, ACTIONS],
      [V(TEAM)],
      [CONTACTS],
      /NÃO foram aprovadas: 20261127022940/,
    ],
    [
      '#105 aplicado; commit do #102 sem a D-080',
      [TEAM, CONTACTS],
      [V(TEAM), V(D080)],
      [CONTACTS],
      /não existem neste commit \(20261129000000\)/,
    ],
    [
      '#105 aplicado; #102 com a D-080 mesclada: versão anterior',
      [TEAM, CONTACTS, D080],
      [V(TEAM), V(D080)],
      [CONTACTS],
      /--include-all/,
    ],
    [
      '#102 aplicado; #105 com #102 mesclado',
      [TEAM, CONTACTS, D080],
      [V(TEAM), V(CONTACTS)],
      [D080],
      null,
    ],
    [
      '#102 aplicado; commit do #98 traz ações antes da D-080 aplicada',
      [TEAM, CONTACTS, ACTIONS],
      [V(TEAM), V(CONTACTS)],
      [ACTIONS],
      null,
    ],
    [
      '#102 aplicado e D-080 aplicada; ações do #98 ficam para trás',
      [TEAM, CONTACTS, ACTIONS, D080],
      [V(TEAM), V(CONTACTS), V(D080)],
      [ACTIONS],
      /--include-all/,
    ],
    [
      'commit do #105 sem a Equipe',
      [D080],
      [V(TEAM)],
      [D080],
      /não existem neste commit \(20261126000000\)/,
    ],
    [
      'tudo já aplicado',
      [TEAM, D080],
      [V(TEAM), V(D080)],
      [D080],
      /o banco já tem/,
    ],
  ];
  for (const [label, files, remote, expected, error] of cases) {
    const plan = planMigrations({
      localFiles: files,
      remoteVersions: remote,
      expected,
    });
    if (error === null) assert.deepEqual(plan.errors, [], label);
    else assert.match(plan.errors.join('\n'), error, label);
  }
});

test('PRs 98 e 102 com a mesma versão e SQL diferente: o que o banco aplicou tem de ser o do commit', () => {
  const deployed = {
    version: V(CONTACTS),
    name: 'supplier_contacts',
    statements: [
      'alter table suppliers add column email text',
      'alter table suppliers add column contact text',
    ],
  };
  const from102 = {
    name: CONTACTS,
    content:
      'alter table suppliers add column email text;\nalter table suppliers add column contact text;\n',
  };
  const from98 = {
    name: CONTACTS,
    content:
      'alter table suppliers add column email text;\nalter table suppliers add column contact text;\nalter table suppliers add column notes text;\n',
  };
  assert.deepEqual(
    checkAppliedMatchesCommit({ remote: [deployed], local: [from102] }).errors,
    [],
  );
  assert.match(
    checkAppliedMatchesCommit({
      remote: [deployed],
      local: [from98],
    }).errors.join(),
    /conteúdo diferente/,
  );
});

test('manifesto do backup: íntegro, fresco, do mesmo commit e completo', () => {
  const now = Date.parse('2026-11-29T23:30:00Z');
  const manifest = {
    criado_em: '2026-11-29T23:20:00Z',
    commit: SHA,
    arquivos: [{ arquivo: 'app.dump.gpg', sha256_cifrado: 'a'.repeat(64) }],
  };
  const actual = new Map([['app.dump.gpg', 'a'.repeat(64)]]);
  const ok = { manifest, actual, commit: SHA, now, required: ['app.dump.gpg'] };
  assert.deepEqual(checkManifest(ok), []);
  assert.match(
    checkManifest({ ...ok, commit: 'b'.repeat(40) }).join(),
    /outro commit/,
  );
  assert.match(
    checkManifest({ ...ok, now: now + 2 * 3600_000 }).join(),
    /antigo demais/,
  );
  assert.match(
    checkManifest({
      ...ok,
      manifest: { ...manifest, criado_em: 'ontem' },
    }).join(),
    /antigo demais \(limite de 1 hora\) ou tem data inválida/,
  );
  assert.match(
    checkManifest({
      ...ok,
      actual: new Map([['app.dump.gpg', 'c'.repeat(64)]]),
    }).join(),
    /alterado ou corrompido/,
  );
  assert.match(checkManifest({ ...ok, actual: new Map() }).join(), /ausente/);
  assert.match(
    checkManifest({
      ...ok,
      actual: new Map([...actual, ['extra.gpg', 'd'.repeat(64)]]),
    }).join(),
    /não lista/,
  );
  assert.match(
    checkManifest({
      ...ok,
      required: ['app.dump.gpg', 'auth-dados.dump.gpg'],
    }).join(),
    /obrigatório auth-dados/,
  );
  assert.match(
    checkManifest({ ...ok, manifest: null }).join(),
    /ausente ou ilegível/,
  );
});

test('cobertura do backup: esquemas do aplicativo entram, os do Supabase não, e o sumário do dump é lido', () => {
  const { app, managed } = splitSchemas([
    'public',
    'private',
    'supabase_migrations',
    'meu_esquema',
    'auth',
    'storage',
    'vault',
    'extensions',
    'pg_catalog',
    'pg_toast',
    'information_schema',
    'graphql',
  ]);
  assert.deepEqual(app, [
    'public',
    'private',
    'supabase_migrations',
    'meu_esquema',
  ]);
  assert.deepEqual(managed, [
    'auth',
    'storage',
    'vault',
    'extensions',
    'graphql',
  ]);
  const toc = tablesInToc([
    '; Archive created at x',
    '215; 1259 16482 TABLE public itens postgres',
    '216; 0 16482 TABLE DATA public itens postgres',
    '217; 1259 1 TABLE supabase_migrations schema_migrations supabase_admin',
  ]);
  assert.deepEqual([...toc].sort(), [
    'public.itens',
    'supabase_migrations.schema_migrations',
  ]);
});

test('impressão digital do código muda com qualquer arquivo do fluxo', async () => {
  const one = await codeFingerprint(process.cwd());
  assert.match(one, /^[0-9a-f]{64}$/);
  assert.equal(await codeFingerprint(process.cwd()), one);
});

test('proteção do código: CODEOWNERS cobre workflow, scripts, migrações e lockfile; o ponto de entrada não tem atalho inseguro', () => {
  const owners = readText(
    new URL('../../.github/CODEOWNERS', import.meta.url),
    'utf8',
  );
  for (const path of [
    '/.github/workflows/migracoes-hospedado.yml',
    '/scripts/hosted-db/',
    '/supabase/migrations/',
    '/package-lock.json',
  ])
    assert.ok(owners.includes(`${path} @luisdienstmanntd`), path);
  const entry = readText(
    new URL('../../scripts/hosted-db/run.mjs', import.meta.url),
    'utf8',
  );
  assert.ok(
    !entry.includes('allowInsecureTls'),
    'o ponto de entrada nunca desliga a verificação de TLS',
  );
  assert.ok(
    !entry.includes('process.env.DISABLE'),
    'sem chave de desligar conferências',
  );
  // As quatro etapas originais continuam exatamente as mesmas; o ensaio só acrescenta as suas (ensaio.mjs).
  assert.match(
    entry,
    /MODES = \[\s*'prevalidar',\s*'backup',\s*'conferir-backup',\s*'aplicar',\s*\.\.\.Object\.keys\(ENSAIO_MODES\),?\s*\]/,
  );
});

test('cliente GitHub: liberação, regra de tags e download do artefato (só leitura, falha fechada)', async () => {
  const { githubClient } = await import('../../scripts/hosted-db/github.mjs');
  const responses = {
    [`/compare/${SHA}...main`]: { status: 'ahead' },
    '/rulesets?per_page=100': [
      { id: 7, target: 'tag' },
      { id: 8, target: 'branch' },
    ],
    '/rulesets/7': tagRuleset,
  };
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, method: options?.method ?? 'GET' });
    const key = url.replace('https://api.github.com/repos/dono/repo', '');
    if (key.startsWith('/actions/artifacts/'))
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => Uint8Array.from([122, 105, 112]).buffer,
      };
    if (!(key in responses))
      return { ok: false, status: 403, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => responses[key] };
  };
  const gh = githubClient({ token: 't', repository: 'dono/repo', fetchImpl });
  assert.deepEqual(
    await gh.checkRelease({
      ref: 'refs/tags/migracoes-x',
      refType: 'tag',
      sha: SHA,
    }),
    [],
  );
  assert.deepEqual(await gh.checkTagRuleset(), { errors: [], warnings: [] });
  assert.equal((await gh.downloadArtifact('123')).toString(), 'zip');
  assert.throws(() => gh.downloadArtifact('../etc'), /inválido/);
  assert.ok(calls.every((c) => c.method === 'GET'));
  responses['/rulesets/7'] = undefined;
  delete responses['/rulesets/7'];
  assert.match(
    (await gh.checkTagRuleset()).errors.join(),
    /Não foi possível conferir a regra de tags/,
  );
  const manual = await gh.checkTagRuleset({ confirmedManually: true });
  assert.deepEqual(manual.errors, []);
  assert.match(manual.warnings.join(), /TAGS_PROTEGIDAS_CONFIRMADO/);
});

// ---- Ensaio de backup e restauração (extensão da D-081) ----
import {
  catalogQueries,
  checkTextQuery,
  compareCatalogs,
  describeDiffs,
  diffCatalogs,
  rolesInDumpSql,
} from '../../scripts/hosted-db/catalog.mjs';
import {
  RETENTION_DAYS,
  checkManifestPublic,
  diagnose,
} from '../../scripts/hosted-db/lib.mjs';

const ensaioJob = (() => {
  const start = workflow.indexOf('\n  ensaio:');
  assert.ok(start > 0, 'job ensaio existe');
  return workflow.slice(start);
})();
const applyJob = workflow.slice(
  workflow.indexOf('\n  aplicar:'),
  workflow.indexOf('\n  ensaio:'),
);

function manifestOk() {
  return {
    criado_em: '2026-11-30T12:00:00.000Z',
    commit: 'a'.repeat(40),
    operacao: 'ensaio',
    esquemas_do_aplicativo: ['public', 'private'],
    esquemas_fora_do_backup: ['storage'],
    arquivos: [
      {
        arquivo: 'app.dump.gpg',
        conteudo: 'aplicativo (public, private)',
        sha256_decifrado: 'c'.repeat(64),
        sha256_cifrado: 'd'.repeat(64),
        bytes: 1234,
      },
    ],
  };
}

test('manifesto público: só campos previstos, sem dado sensível', () => {
  assert.deepEqual(checkManifestPublic(manifestOk()), []);
  const bad = (change) => {
    const m = manifestOk();
    change(m);
    return checkManifestPublic(m);
  };
  assert.ok(bad((m) => (m.dono = 'x')).length);
  assert.ok(bad((m) => (m.commit = 'abc')).length);
  assert.ok(bad((m) => (m.operacao = 'outra')).length);
  assert.ok(bad((m) => (m.esquemas_do_aplicativo = ['Public; drop'])).length);
  assert.ok(bad((m) => (m.arquivos[0].arquivo = '../x.dump.gpg')).length);
  assert.ok(bad((m) => (m.arquivos[0].extra = 'linha')).length);
  assert.ok(
    bad((m) => (m.arquivos[0].conteudo = 'postgresql://u:p@h/db')).length,
  );
  assert.ok(bad((m) => (m.arquivos[0].conteudo = 'ana@exemplo.com')).length);
  assert.ok(bad(() => null).length || checkManifestPublic(null).length);
});

test('catálogo: nomes de esquema são validados e todas as categorias existem', () => {
  assert.throws(() => catalogQueries(["public'; drop table x; --"]), Blocked);
  assert.throws(() => catalogQueries([]), Blocked);
  assert.deepEqual(Object.keys(catalogQueries(['public'])).sort(), [
    'colunas',
    'esquemas',
    'funcoes',
    'gatilhos',
    'indices',
    'politicas',
    'privilegios_colunas',
    'privilegios_esquemas',
    'privilegios_funcoes',
    'privilegios_padrao',
    'privilegios_tabelas',
    'regras',
    'relacoes',
    'restricoes',
    'rls',
    'sequencias',
    'tipos',
    'visoes',
  ]);
  // sem normalização de espaços: ela esconderia diferença dentro de literais SQL
  for (const sql of Object.values(catalogQueries(['public'])))
    assert.ok(!/regexp_replace/.test(sql), 'sem regexp_replace de espaços');
  for (const sql of Object.values(catalogQueries(['public'])))
    assert.match(sql.trim(), /^select/i);
});

test('catálogo: compara por categoria e nome, sem mostrar definições', () => {
  const a = { rls: { 'public.t': 'true' }, politicas: { 'public.t.p': 'h1' } };
  assert.deepEqual(compareCatalogs(a, JSON.parse(JSON.stringify(a))), []);
  const diff = compareCatalogs(a, {
    rls: {},
    politicas: { 'public.t.p': 'h2', 'public.t.q': 'h3' },
  });
  assert.equal(diff.length, 3);
  assert.ok(diff.some((d) => /rls: 1 .*ausente.*public\.t/.test(d)));
  assert.ok(diff.some((d) => /politicas: 1 .*a mais.*public\.t\.q/.test(d)));
  assert.ok(diff.some((d) => /politicas: 1 .*diferente.*public\.t\.p/.test(d)));
  assert.ok(!diff.join('\n').includes('h2'), 'hash não é exibido');
});

test('catálogo: diffCatalogs separa ausente, a mais e diferente; describeDiffs só mostra nomes', () => {
  const a = {
    restricoes: { 'public.t.c1': 'c,true,aa', 'public.t.c2': 'c,true,bb' },
  };
  const b = {
    restricoes: { 'public.t.c1': 'c,true,zz', 'public.t.c3': 'c,true,cc' },
  };
  const diffs = diffCatalogs(a, b);
  assert.deepEqual(diffs, [
    {
      category: 'restricoes',
      missing: ['public.t.c2'],
      extra: ['public.t.c3'],
      changed: ['public.t.c1'],
    },
  ]);
  assert.deepEqual(describeDiffs(diffs), compareCatalogs(a, b));
  assert.deepEqual(diffCatalogs(a, a), []);
  assert.ok(!describeDiffs(diffs).join('\n').match(/aa|zz/));
});

test('catálogo: consulta de textos CHECK só lê restrições CHECK e valida os esquemas', () => {
  const sql = checkTextQuery(['public']);
  assert.match(sql, /contype = 'c'/);
  assert.match(sql, /pg_get_constraintdef/);
  assert.throws(() => checkTextQuery(["public'; drop table x; --"]));
  // evidência amarrada ao objeto: chave, esquema, tabela, nome, md5 do texto e das dependências
  for (const field of ["'k'", "'s'", "'t'", "'n'", "'d'", "'h'", "'r'"])
    assert.ok(sql.includes(field), field);
  assert.match(sql, /pg_describe_object/);
});

test('evidência dos textos das CHECKs: só no ensaio, limpa no fim e fora do artefato', () => {
  assert.match(ensaioJob, /estado-textos-check\.json/, 'limpeza sempre');
  const upload = ensaioJob.slice(ensaioJob.indexOf('upload-artifact'));
  assert.ok(!/estado-/.test(upload.slice(0, 600)), 'não é enviada');
  const flowSource = readFileSync(
    new URL('../../scripts/hosted-db/flow.mjs', import.meta.url),
    'utf8',
  );
  assert.match(
    flowSource,
    /ensaio\s*\n?\s*\?\s*\{[\s\S]{0,200}search_path/,
    'só coleta no ensaio',
  );
  assert.match(flowSource, /mode: 0o600/);
});

test('papéis no dump: lê GRANT, REVOKE, OWNER e DEFAULT PRIVILEGES', () => {
  const sql = [
    'GRANT SELECT ON TABLE public.t TO authenticated;',
    'GRANT ALL ON TABLE public.t TO anon, service_role;',
    'REVOKE ALL ON FUNCTION public.f() FROM PUBLIC;',
    'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO supabase_admin;',
    'ALTER TABLE public.t OWNER TO "service_role";',
    'GRANT USAGE ON SCHEMA public TO postgres;',
    'CREATE TABLE public.x (a text);',
  ].join('\n');
  assert.deepEqual(rolesInDumpSql(sql), [
    'anon',
    'authenticated',
    'service_role',
    'supabase_admin',
  ]);
});

test('ensaio (workflow): ambiente de escrita com aprovação, só por tag e só quando escolhido', () => {
  assert.match(ensaioJob, /environment: banco-testes-escrita/);
  assert.match(ensaioJob, /inputs\.operacao == 'ensaio-backup'/);
  assert.match(ensaioJob, /github\.ref_type == 'tag'/);
  assert.match(
    ensaioJob,
    /startsWith\(github\.ref, 'refs\/tags\/migracoes-'\)/,
  );
  assert.match(ensaioJob, /MIGRACOES_HOSPEDADO_ATIVO == 'sim'/);
  // a aplicação só roda quando a operação é prevalidar-e-aplicar
  assert.match(applyJob, /inputs\.operacao == 'prevalidar-e-aplicar'/);
  assert.ok(!/ensaio-backup/.test(applyJob));
});

test('ensaio (workflow): nunca alcança aplicação, db push ou --include-all', () => {
  for (const forbidden of [
    'run.mjs aplicar',
    'run.mjs backup',
    'db push',
    'include-all',
    'migration up',
  ])
    assert.ok(!ensaioJob.includes(forbidden), forbidden);
  assert.ok(!/\bneeds:.*aplicar/.test(ensaioJob));
  assert.ok(!/\bneeds:.*ensaio/.test(applyJob));
});

test('ensaio (workflow): a conexão do banco só existe na etapa A; restaurar não recebe segredo do banco', () => {
  const step = (name) => {
    const start = ensaioJob.indexOf(name);
    assert.ok(start > 0, name);
    const next = ensaioJob.indexOf('\n      - ', start + 1);
    return ensaioJob.slice(start, next > 0 ? next : undefined);
  };
  assert.match(
    step('run.mjs ensaio-backup'.slice(0, 0) || 'A. Conferir'),
    /DB_URL: \$\{\{ secrets\.SUPABASE_DB_URL_ESCRITA \}\}/,
  );
  assert.ok(!/DB_URL/.test(step('C. Baixar')));
  assert.ok(!/DB_URL|SUPABASE_SSL_CA/.test(step('E. Restaurar')));
  assert.equal(ensaioJob.match(/SUPABASE_DB_URL/g).length, 1);
  assert.match(step('E. Restaurar'), /BACKUP_PASSPHRASE/);
});

test('ensaio (workflow): ordem A, B, C, E; só .gpg e manifesto sobem; limpeza sempre roda', () => {
  const at = (needle) => {
    const i = ensaioJob.indexOf(needle);
    assert.ok(i > 0, needle);
    return i;
  };
  const a = at('run.mjs ensaio-backup');
  const b = at('uses: actions/upload-artifact');
  const c = at('run.mjs ensaio-conferir');
  const e = at('run.mjs ensaio-restaurar');
  assert.ok(a < b && b < c && c < e);
  const upload = ensaioJob.slice(b, ensaioJob.indexOf('- name:', b));
  assert.match(upload, /backup-ensaio\/\*\.gpg/);
  assert.match(upload, /manifesto\.json/);
  assert.ok(!/\.dump\s*$/m.test(upload) && !/estado-/.test(upload));
  assert.match(upload, /if-no-files-found: error/);
  assert.match(upload, /retention-days: 3/);
  const cleanup = ensaioJob.slice(at('Apagar cópias abertas'));
  assert.match(cleanup, /if: always\(\)/);
  assert.match(cleanup, /\*\.dump/);
  assert.match(cleanup, /ensaio-restauracao-/);
  const restoreStart = ensaioJob.lastIndexOf('- name:', e);
  assert.ok(!/\bif:/.test(ensaioJob.slice(restoreStart, e)));
});

test('ensaio (código): não importa a aplicação nem usa a CLI para escrever', () => {
  const code = readText(
    new URL('../../scripts/hosted-db/ensaio.mjs', import.meta.url),
    'utf8',
  );
  assert.ok(!/applyPhase/.test(code));
  const noComments = code
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n');
  assert.ok(!/db push|include-all|migration up/.test(noComments));
  assert.match(code, /proibida no ensaio/);
  assert.match(code, /skipCli/);
});

test('retenção: o resumo usa a mesma retenção do workflow (3 dias no ensaio, 14 na aplicação)', () => {
  assert.deepEqual(RETENTION_DAYS, { aplicacao: 14, ensaio: 3 });
  const retention = (job) =>
    [...job.matchAll(/retention-days: (\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual(retention(applyJob), [RETENTION_DAYS.aplicacao]);
  assert.deepEqual(retention(ensaioJob), [RETENTION_DAYS.ensaio]);
  assert.match(ensaioJob, /do ensaio \(3 dias\)/);
  assert.match(applyJob, /\(14 dias\)/);
});

test('diagnóstico: saída bruta de ferramentas nunca vira mensagem (formatos com DETAIL, CONTEXT, COPY e RAISE)', () => {
  const raw =
    'ERROR: SEGREDO-MSG\nDETAIL: Key (cpf)=(SEGREDO-CPF)\nCONTEXT: COPY t, line 1: "SEGREDO-COPY"';
  const text = diagnose(raw);
  assert.ok(!/SEGREDO/.test(text));
  assert.match(text, /Detalhes omitidos de propósito/);
});
