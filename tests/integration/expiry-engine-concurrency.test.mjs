import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import {
  assertSameDatabase,
  checked,
  localDbContainer,
  localPsql,
} from '../../scripts/local-supabase.mjs';

// D-085 / M1a (§3.7 do plano): concorrência real entre o REGISTRO (que resolve a regra e toma o bloqueio consultivo
// COMPARTILHADO das chaves candidatas) e a CRIAÇÃO ou LIBERAÇÃO de regra (bloqueio EXCLUSIVO do alvo), com duas sessões
// psql independentes no banco Supabase local descartável. A sessão A executa e segura a transação aberta; a sessão B
// começa depois e disputa. Só a API local 127.0.0.1:54321 é aceita (local-supabase.mjs).
const HOLD_SECONDS = 3;

// Abre uma sessão como o usuário autenticado; `asDatabase` volta ao papel do banco antes dos comandos (as funções do
// registro são privadas, como serão nas fatias futuras: chamadas por funções de fluxo, nunca pela aplicação).
function session(
  container,
  userId,
  statements,
  { hold = false, asDatabase = false } = {},
) {
  const child = spawn(
    'docker',
    [
      'exec',
      '-i',
      container,
      'psql',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-X',
      '-q',
      '-t',
      '-A',
    ],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  );
  let out = '';
  let err = '';
  let markReady;
  const ready = new Promise((resolve) => {
    markReady = resolve;
  });
  child.stdout.on('data', (chunk) => {
    out += chunk;
    if (out.includes('SESSAO_PRONTA')) markReady();
  });
  child.stderr.on('data', (chunk) => {
    err += chunk;
  });
  const closed = new Promise((resolve) =>
    child.on('close', (code) => {
      markReady();
      const ids = out
        .split('\n')
        .filter((line) => line.startsWith('ID='))
        .map((line) => line.slice(3).trim());
      resolve({ code, out, err, ids });
    }),
  );
  child.stdin.end(
    `begin; select set_config('request.jwt.claims','{"sub":"${userId}","role":"authenticated"}',false); set role authenticated;\n` +
      (asDatabase ? 'reset role;\n' : '') +
      `${statements}\n` +
      (hold
        ? `select 'SESSAO_PRONTA'; select pg_sleep(${HOLD_SECONDS});\n`
        : '') +
      'commit;\n',
  );
  return { ready, closed };
}

// A começa e segura; B começa depois e disputa. Devolve os dois resultados e quanto B esperou.
async function race(container, userId, a, b) {
  const first = session(container, userId, a.sql, {
    hold: true,
    asDatabase: a.asDatabase,
  });
  await first.ready;
  const started = Date.now();
  const second = await session(container, userId, b.sql, {
    asDatabase: b.asDatabase,
  }).closed;
  const waited = Date.now() - started;
  return { a: await first.closed, b: second, waited };
}

// O registro das fatias futuras: bloqueio compartilhado dos candidatos, depois a resolução pelo cálculo.
const registerSql = (org, est, product) =>
  `select private.lock_expiry_candidates('${org}','${product}','opening','refrigerated');\n` +
  `select 'ID=' || ((private.compute_expiry('${org}','${est}','opening', now() - interval '1 minute', now(), '${product}', 'refrigerated', null, null, null, null)) ->> 'resolved_from');`;
const createProductRuleSql = (org, intent, product) =>
  `select 'ID=' || public.create_expiry_rule('${org}','${intent}','product',null,'${product}','opening','refrigerated');`;
const releaseSql = (org, intent, version) =>
  `select 'ID=' || public.release_expiry_rule_version('${org}','${intent}','${version}','Responsável fictício','Documento fictício',null,null);`;

test('motor de validade (M1a): registro e regra mais específica, disputas reais entre duas sessões', async (t) => {
  const container = localDbContainer();
  await withCatalogFixture(async ({ client, users, scopeA }) => {
    const org = scopeA.organization_id;
    const est = scopeA.establishment_id;
    const user = users[0].id;
    const owner = client();
    checked(
      await owner.auth.signInWithPassword({
        email: users[0].email,
        password: users[0].password,
      }),
    );
    const rpc = async (name, args) => checked(await owner.rpc(name, args));
    assertSameDatabase(container, [org]);
    const psql = (sql) => localPsql(container, sql);
    const newProduct = () => {
      const id = randomUUID();
      psql(
        `insert into public.products(id, organization_id, establishment_id, name, unit, storage_condition, kind, category) values ('${id}','${org}','${est}','Produto ${id.slice(0, 8)}','kg','refrigerated','product','carnes')`,
      );
      return id;
    };
    const newCategoryRule = async () => {
      const rule = await rpc('create_expiry_rule', {
        p_organization_id: org,
        p_intent_id: randomUUID(),
        p_scope: 'category',
        p_category: 'carnes',
        p_product_id: null,
        p_event: 'opening',
        p_storage: 'refrigerated',
      });
      const version = await rpc('add_expiry_rule_version', {
        p_organization_id: org,
        p_intent_id: randomUUID(),
        p_rule_id: rule,
        p_kind: 'fixed_duration',
        p_duration_value: 2,
        p_duration_unit: 'days',
        p_mode: 'mandatory',
        p_source_kind: 'technical_procedure',
        p_source_reference: 'POP fictício',
        p_note: null,
      });
      await rpc('release_expiry_rule_version', {
        p_organization_id: org,
        p_intent_id: randomUUID(),
        p_version_id: version,
        p_responsible_name: 'Responsável fictício',
        p_reference: 'Documento fictício',
        p_registration: null,
        p_effective_from: null,
      });
      return rule;
    };
    const resolvedNow = (product) =>
      psql(
        `select (private.compute_expiry('${org}','${est}','opening', now() - interval '1 minute', now(), '${product}', 'refrigerated', null, null, null, null)) ->> 'resolved_from'`,
      );

    await newCategoryRule();

    await t.test(
      'registro em andamento: criar regra de produto espera e o registro continua com a de categoria',
      async () => {
        const product = newProduct();
        const r = await race(
          container,
          user,
          { sql: registerSql(org, est, product), asDatabase: true },
          { sql: createProductRuleSql(org, randomUUID(), product) },
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        assert.equal(r.a.ids[0], 'category');
        assert.ok(
          r.waited > 1000,
          `B deve esperar o registro terminar (esperou ${r.waited} ms)`,
        );
        // A regra nova existe, mas sem versão liberada ainda não vale: segue a de categoria.
        assert.equal(resolvedNow(product), 'category');
        assert.equal(
          psql(
            `select count(*) from public.expiry_rules where product_id='${product}'`,
          ),
          '1',
        );
      },
    );

    await t.test(
      'liberação em andamento: o registro espera e, depois, enxerga a regra de produto',
      async () => {
        const product = newProduct();
        const rule = await rpc('create_expiry_rule', {
          p_organization_id: org,
          p_intent_id: randomUUID(),
          p_scope: 'product',
          p_category: null,
          p_product_id: product,
          p_event: 'opening',
          p_storage: 'refrigerated',
        });
        const version = await rpc('add_expiry_rule_version', {
          p_organization_id: org,
          p_intent_id: randomUUID(),
          p_rule_id: rule,
          p_kind: 'fixed_duration',
          p_duration_value: 1,
          p_duration_unit: 'days',
          p_mode: 'mandatory',
          p_source_kind: 'technical_procedure',
          p_source_reference: 'POP fictício',
          p_note: null,
        });
        assert.equal(resolvedNow(product), 'category');
        const r = await race(
          container,
          user,
          { sql: releaseSql(org, randomUUID(), version) },
          { sql: registerSql(org, est, product), asDatabase: true },
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        assert.ok(
          r.waited > 1000,
          `o registro deve esperar a liberação confirmar (esperou ${r.waited} ms)`,
        );
        assert.equal(
          r.b.ids[0],
          'product',
          'confirmada antes, a regra mais específica vale',
        );
      },
    );

    await t.test(
      'dois registros ao mesmo tempo não se bloqueiam (bloqueio compartilhado)',
      async () => {
        const product = newProduct();
        const r = await race(
          container,
          user,
          { sql: registerSql(org, est, product), asDatabase: true },
          { sql: registerSql(org, est, product), asDatabase: true },
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        assert.ok(
          r.waited < 2500,
          `registros simultâneos não devem esperar um ao outro (esperou ${r.waited} ms)`,
        );
        assert.equal(r.a.ids[0], r.b.ids[0]);
      },
    );

    await t.test(
      'criar regra de OUTRO produto durante um registro não espera (alvos diferentes)',
      async () => {
        const productA = newProduct();
        const productB = newProduct();
        const r = await race(
          container,
          user,
          { sql: registerSql(org, est, productA), asDatabase: true },
          { sql: createProductRuleSql(org, randomUUID(), productB) },
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        assert.ok(
          r.waited < 2500,
          `alvos diferentes não competem (esperou ${r.waited} ms)`,
        );
      },
    );
  });
});
