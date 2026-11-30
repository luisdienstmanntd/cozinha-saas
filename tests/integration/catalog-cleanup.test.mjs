import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import { localSupabase, checked } from '../../scripts/local-supabase.mjs';

test('limpeza de catálogo preserva empresa e autoria quando excluir fornecedor gera auditoria', async () => {
  let orgId;
  let supplierId;
  await withCatalogFixture(async ({ admin, scopeA }) => {
    orgId = scopeA.organization_id;
    supplierId = checked(
      await admin
        .from('suppliers')
        .insert({ ...scopeA, name: 'Fornecedor fictício' })
        .select('id')
        .single(),
    ).id;
  });
  const { admin } = localSupabase();
  const events = checked(
    await admin
      .from('entity_changes')
      .select('entity_id,field')
      .eq('organization_id', orgId)
      .eq('entity_id', supplierId),
  );
  assert.ok(events.some((event) => event.field === 'deleted'));
  assert.equal(
    checked(await admin.from('organizations').select('id').eq('id', orgId))
      .length,
    1,
  );
});
