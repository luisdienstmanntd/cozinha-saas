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

// D-084: concorrência real das regras de validade, com duas sessões psql independentes (duas transações
// abertas ao mesmo tempo) no banco Supabase local descartável. A sessão A executa a operação e segura a
// transação aberta; a sessão B começa depois e disputa os mesmos dados. Só a API local 127.0.0.1:54321 é
// aceita (local-supabase.mjs) e o contêiner precisa ser o único banco Supabase local.
const HOLD_SECONDS = 3;

// Abre uma sessão como o usuário autenticado, executa as instruções e devolve saída e erro.
// Com hold, sinaliza SESSAO_PRONTA depois da operação e segura a transação aberta antes de confirmar.
function session(container, userId, statements, { hold = false } = {}) {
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
      `${statements}\n` +
      (hold
        ? `select 'SESSAO_PRONTA'; select pg_sleep(${HOLD_SECONDS});\n`
        : '') +
      'commit;\n',
  );
  return { ready, closed };
}

const createSql = (org, intent, event, storage) =>
  `select 'ID=' || public.create_expiry_rule('${org}','${intent}','general',null,null,'${event}','${storage}');`;
const versionSql = (org, intent, rule, days) =>
  `select 'ID=' || public.add_expiry_rule_version('${org}','${intent}','${rule}','fixed_duration',${days},'days','manual_reference','technical_procedure','POP fictício',null);`;
const releaseSql = (org, intent, version, effective = 'null') =>
  `select 'ID=' || public.release_expiry_rule_version('${org}','${intent}','${version}','Responsável fictício','Documento fictício',null,${effective});`;
const retireSql = (org, rule) =>
  `select 'ID=' || public.retire_expiry_rule('${org}','${rule}','Motivo fictício');`;

// A começa e segura; B começa depois e disputa. Devolve os dois resultados.
async function race(container, userId, a, b) {
  const first = session(container, userId, a, { hold: true });
  await first.ready;
  const started = Date.now();
  const second = await session(container, userId, b).closed;
  const waited = Date.now() - started;
  return { a: await first.closed, b: second, waited };
}

test('regras de validade: disputas reais entre duas sessões', async (t) => {
  const container = localDbContainer();
  await withCatalogFixture(async ({ client, users, scopeA }) => {
    const org = scopeA.organization_id;
    const user = users[0].id;
    const owner = client();
    checked(
      await owner.auth.signInWithPassword({
        email: users[0].email,
        password: users[0].password,
      }),
    );
    const rpc = async (name, args) => checked(await owner.rpc(name, args));
    const newRule = (event, storage) =>
      rpc('create_expiry_rule', {
        p_organization_id: org,
        p_intent_id: randomUUID(),
        p_scope: 'general',
        p_category: null,
        p_product_id: null,
        p_event: event,
        p_storage: storage,
      });
    const newVersion = (rule, days) =>
      rpc('add_expiry_rule_version', {
        p_organization_id: org,
        p_intent_id: randomUUID(),
        p_rule_id: rule,
        p_kind: 'fixed_duration',
        p_duration_value: days,
        p_duration_unit: 'days',
        p_mode: 'manual_reference',
        p_source_kind: 'technical_procedure',
        p_source_reference: 'POP fictício',
        p_note: null,
      });
    assertSameDatabase(container, [org]);
    const psqlOwner = (sql) => localPsql(container, sql);
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

    await t.test(
      'criação simultânea da mesma regra: a segunda espera e é recusada',
      async () => {
        const a = randomUUID();
        const b = randomUUID();
        const r = await race(
          container,
          user,
          createSql(org, a, 'opening', 'refrigerated'),
          createSql(org, b, 'opening', 'refrigerated'),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.notEqual(r.b.code, 0);
        assert.match(r.b.err, /Já existe uma regra ativa/);
        assert.equal(r.b.ids.length, 0);
        assert.equal(
          psqlOwner(
            `select id from public.expiry_rules where intent_id='${a}'`,
          ),
          r.a.ids[0],
        );
        assert.ok(r.waited > 1000, 'B deve esperar A confirmar');
        assert.equal(
          psqlOwner(
            `select count(*) from public.expiry_rules where organization_id='${org}' and event='opening' and storage_condition='refrigerated'`,
          ),
          '1',
        );
      },
    );

    await t.test(
      'mesmo intent e mesmos dados: a segunda devolve a mesma regra',
      async () => {
        const intent = randomUUID();
        const sql = createSql(org, intent, 'production', 'frozen');
        const r = await race(container, user, sql, sql);
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        // IDs efetivamente devolvidos pela operação (linhas ID=), não a saída do set_config da sessão.
        assert.equal(r.a.ids.length, 1);
        assert.equal(r.b.ids.length, 1);
        assert.match(r.a.ids[0], uuid);
        assert.equal(r.a.ids[0], r.b.ids[0]);
        assert.equal(
          psqlOwner(
            `select id from public.expiry_rules where intent_id='${intent}'`,
          ),
          r.a.ids[0],
        );
        assert.equal(
          psqlOwner(
            `select count(*) from public.expiry_rules where intent_id='${intent}'`,
          ),
          '1',
        );
      },
    );

    await t.test(
      'mesmo intent com dados diferentes: a segunda é recusada pela identidade',
      async () => {
        const intent = randomUUID();
        const r = await race(
          container,
          user,
          createSql(org, intent, 'thawing', 'refrigerated'),
          createSql(org, intent, 'thawing', 'ambient'),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.notEqual(r.b.code, 0);
        assert.match(r.b.err, /Identificador já utilizado com outros dados/);
        assert.equal(
          psqlOwner(
            `select count(*) from public.expiry_rules where intent_id='${intent}'`,
          ),
          '1',
        );
      },
    );

    await t.test(
      'versões simultâneas da mesma regra recebem números distintos e seguidos',
      async () => {
        const rule = await newRule('opening', 'ambient');
        const r = await race(
          container,
          user,
          versionSql(org, randomUUID(), rule, 3),
          versionSql(org, randomUUID(), rule, 5),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        assert.ok(r.waited > 1000, 'B deve esperar a trava da regra');
        assert.match(r.a.ids[0], uuid);
        assert.match(r.b.ids[0], uuid);
        assert.notEqual(r.a.ids[0], r.b.ids[0]);
        assert.equal(
          psqlOwner(
            `select count(*) from public.expiry_rule_versions where id in ('${r.a.ids[0]}','${r.b.ids[0]}') and rule_id='${rule}'`,
          ),
          '2',
        );
        assert.equal(
          psqlOwner(
            `select string_agg(version::text, ',' order by version) from public.expiry_rule_versions where rule_id='${rule}'`,
          ),
          '1,2',
        );
      },
    );

    await t.test(
      'liberação concorrente da mesma versão: só uma passa',
      async () => {
        const rule = await newRule('production', 'refrigerated');
        const v1 = await newVersion(rule, 3);
        const r = await race(
          container,
          user,
          releaseSql(org, randomUUID(), v1),
          releaseSql(org, randomUUID(), v1),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.notEqual(r.b.code, 0);
        assert.match(r.b.err, /Esta versão já foi liberada/);
        assert.equal(
          psqlOwner(
            `select count(*) from public.expiry_rule_releases where rule_version_id='${v1}'`,
          ),
          '1',
        );
      },
    );

    await t.test(
      'liberação da mesma versão com a mesma tentativa e data diferente: recusada',
      async () => {
        const rule = await newRule('freezing', 'frozen');
        const v1 = await newVersion(rule, 30);
        const intent = randomUUID();
        const r = await race(
          container,
          user,
          releaseSql(org, intent, v1, `now() + interval '1 day'`),
          releaseSql(org, intent, v1, `now() + interval '2 days'`),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.notEqual(r.b.code, 0);
        assert.match(r.b.err, /Identificador já utilizado com outros dados/);
      },
    );

    await t.test(
      'versão antiga não é liberada depois de a nova ter sido liberada em paralelo',
      async () => {
        const rule = await newRule('thawing', 'ambient');
        const v1 = await newVersion(rule, 2);
        const v2 = await newVersion(rule, 4);
        const r = await race(
          container,
          user,
          releaseSql(org, randomUUID(), v2),
          releaseSql(org, randomUUID(), v1),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.notEqual(r.b.code, 0);
        assert.match(r.b.err, /Já existe liberação de uma versão mais nova/);
      },
    );

    await t.test(
      'aposentar e liberar ao mesmo tempo: aposentada primeiro, a liberação é recusada',
      async () => {
        const rule = await newRule('opening', 'frozen');
        const v1 = await newVersion(rule, 90);
        const r = await race(
          container,
          user,
          retireSql(org, rule),
          releaseSql(org, randomUUID(), v1),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.notEqual(r.b.code, 0);
        assert.match(r.b.err, /Regra aposentada não recebe liberação/);
        assert.equal(
          psqlOwner(
            `select count(*) from public.expiry_rule_releases where rule_id='${rule}'`,
          ),
          '0',
        );
      },
    );

    await t.test(
      'liberar e aposentar ao mesmo tempo: a liberação fica e a regra é aposentada em seguida',
      async () => {
        const rule = await newRule('production', 'ambient');
        const v1 = await newVersion(rule, 7);
        const r = await race(
          container,
          user,
          releaseSql(org, randomUUID(), v1),
          retireSql(org, rule),
        );
        assert.equal(r.a.code, 0, r.a.err);
        assert.equal(r.b.code, 0, r.b.err);
        assert.equal(
          psqlOwner(
            `select (select count(*) from public.expiry_rule_releases where rule_id='${rule}')::text || ':' || (retired_at is not null)::text from public.expiry_rules where id='${rule}'`,
          ),
          '1:true',
        );
      },
    );
  });
});
