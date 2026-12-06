import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { checked, localSupabase } from './local-supabase.mjs';

export async function withCatalogFixture(run) {
  const { admin, client } = localSupabase();
  const orgA = randomUUID();
  const orgB = randomUUID();
  const orgIds = [orgA, orgB];
  const scopeA = { organization_id: orgA, establishment_id: randomUUID() };
  const scopeA2 = { organization_id: orgA, establishment_id: randomUUID() };
  const scopeB = { organization_id: orgB, establishment_id: randomUUID() };
  const users = [];
  try {
    checked(
      await admin.from('organizations').insert([
        { id: orgA, name: 'Empresa de teste A' },
        { id: orgB, name: 'Empresa de teste B' },
      ]),
    );
    checked(
      await admin.from('establishments').insert([
        {
          id: scopeA.establishment_id,
          organization_id: orgA,
          name: 'Cozinha principal',
          timezone: 'America/Sao_Paulo',
        },
        {
          id: scopeA2.establishment_id,
          organization_id: orgA,
          name: 'Cozinha auxiliar',
          timezone: 'America/Sao_Paulo',
        },
        {
          id: scopeB.establishment_id,
          organization_id: orgB,
          name: 'Cozinha de outra empresa',
          timezone: 'UTC',
        },
      ]),
    );
    for (const [organization_id, role] of [
      [orgA, 'owner'],
      [orgB, 'owner'],
      [orgA, 'member'],
    ]) {
      const email = `catalog-${randomUUID()}@example.test`;
      const password = randomUUID();
      const { user } = checked(
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        }),
      );
      users.push({ id: user.id, email, password });
      checked(
        await admin
          .from('memberships')
          .insert({ organization_id, user_id: user.id, role }),
      );
    }
    await run({ admin, client, users, scopeA, scopeA2, scopeB });
  } finally {
    await cleanupCatalogFixture(admin, orgIds, users);
  }
}

// Recebimentos, recipientes e movimentos são append-only para todos os papéis (Fase 6.0a, P5), e
// a auditoria de cadastros também (Fase 6.0c): a limpeza não apaga histórico nem os usuários e
// cadastros que ele referencia. Cada execução usa
// organizações, unidades e e-mails aleatórios, então dados deixados por um teste não aparecem em
// outro. Para começar de um banco vazio localmente: npm run db:reset (a CI parte de banco novo).
// Regras de validade (D-084): nem o service_role as lê (privilégio mínimo) e o histórico delas é append-only,
// então a limpeza consulta pelo banco local descartável. Sem conseguir consultar, deixa tudo como está.
function expiryRulesExist(orgIds) {
  try {
    const names = execFileSync(
      'docker',
      ['ps', '--format', '{{.Names}}', '--filter', 'name=supabase_db_'],
      { encoding: 'utf8' },
    )
      .trim()
      .split('\n')
      .filter(Boolean);
    if (names.length !== 1) return true;
    const list = orgIds.map((id) => `'${id}'`).join(',');
    const out = execFileSync(
      'docker',
      [
        'exec',
        names[0],
        'psql',
        '-U',
        'postgres',
        '-X',
        '-q',
        '-t',
        '-A',
        '-c',
        `select count(*) from public.expiry_rules where organization_id in (${list})`,
      ],
      { encoding: 'utf8' },
    );
    return out.trim() !== '0';
  } catch {
    return true;
  }
}

async function cleanupCatalogFixture(admin, orgIds, users) {
  if (expiryRulesExist(orgIds)) return;
  for (const table of [
    'batch_receipts',
    'containers',
    'stock_movements',
    'entity_changes',
    // Locais (6.9): service_role só lê; locais e eventos de local ficam, como o histórico.
    'storage_locations',
    'location_moves',
  ]) {
    const result = await admin
      .from(table)
      .select('id', { count: 'exact', head: true })
      .in('organization_id', orgIds);
    checked(result);
    if (result.count !== 0) return;
  }
  for (const table of [
    'products',
    'suppliers',
    'memberships',
    'establishments',
  ]) {
    checked(await admin.from(table).delete().in('organization_id', orgIds));
    // A exclusão de fornecedor pode criar auditoria append-only após a primeira verificação.
    if (table === 'suppliers') {
      const audit = await admin
        .from('entity_changes')
        .select('id', { count: 'exact', head: true })
        .in('organization_id', orgIds);
      checked(audit);
      if (audit.count !== 0) return;
    }
  }
  checked(await admin.from('organizations').delete().in('id', orgIds));
  for (const { id } of users) checked(await admin.auth.admin.deleteUser(id));
}
