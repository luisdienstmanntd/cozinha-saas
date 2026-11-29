// Fatia D (D-080): pela API real, o proprietário corrige o nome e arquiva/reativa um produto; colaborador,
// outra empresa e anônimo não conseguem; o arquivado não recebe lote novo; o cliente não muda o produto
// direto na tabela. Dados sintéticos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import { checked } from '../../scripts/local-supabase.mjs';

test('correção de produto pela API: nome, arquivo, permissão e recebimento', async () => {
  await withCatalogFixture(async ({ client, users, scopeA }) => {
    const owner = client(),
      outsider = client(),
      member = client(),
      anon = client();
    for (const [c, u] of [
      [owner, users[0]],
      [outsider, users[1]],
      [member, users[2]],
    ])
      checked(
        await c.auth.signInWithPassword({
          email: u.email,
          password: u.password,
        }),
      );
    const scope = {
      p_organization_id: scopeA.organization_id,
      p_establishment_id: scopeA.establishment_id,
    };
    const product = checked(
      await owner
        .from('products')
        .insert({ ...scopeA, name: 'Arros de teste', unit: 'kg' })
        .select('id')
        .single(),
    ).id;
    const supplier = checked(
      await owner
        .from('suppliers')
        .insert({ ...scopeA, name: 'Fornecedor de teste' })
        .select('id')
        .single(),
    ).id;
    checked(
      await owner.rpc('set_product_storage_condition', {
        ...scope,
        p_product_id: product,
        p_storage_condition: 'ambient',
      }),
    );
    const rename = (c, name) =>
      c.rpc('rename_product', {
        ...scope,
        p_product_id: product,
        p_name: name,
      });
    const archive = (c, archived) =>
      c.rpc('set_product_archived', {
        ...scope,
        p_product_id: product,
        p_archived: archived,
      });
    const receive = () =>
      owner.rpc('receive_batch', {
        ...scope,
        p_product_id: product,
        p_supplier_id: supplier,
        p_source_code: 'L-1',
        p_quantity: 2,
        p_expiry_date: '2027-01-01',
        p_expiry_origin: 'original',
        p_original_expiry_date: '2027-01-01',
        p_storage_condition: 'ambient',
        p_temperature_status: 'not_required',
        p_received_temperature_c: null,
        p_temperature_reason: null,
        p_intent_id: randomUUID(),
      });

    // Quem não é proprietário ativo da empresa não corrige.
    for (const c of [member, outsider]) {
      assert.equal((await rename(c, 'X')).error?.code, '42501');
      assert.equal((await archive(c, true)).error?.code, '42501');
    }
    assert.ok((await rename(anon, 'X')).error, 'anônimo não renomeia');
    assert.ok((await archive(anon, true)).error, 'anônimo não arquiva');
    // A tabela não aceita UPDATE do cliente: a correção só passa pela função auditada.
    const direct = await owner
      .from('products')
      .update({ name: 'Direto', archived_at: new Date().toISOString() })
      .eq('id', product)
      .select('id');
    assert.ok(direct.error, 'UPDATE direto recusado');

    assert.equal(
      checked(await rename(owner, ' Arroz de teste ')),
      'Arroz de teste',
    );
    const archivedAt = checked(await archive(owner, true));
    assert.ok(archivedAt, 'arquivar devolve a data');
    const listed = checked(
      await owner
        .from('products')
        .select('name,archived_at')
        .eq('id', product)
        .single(),
    );
    assert.equal(listed.name, 'Arroz de teste');
    assert.ok(listed.archived_at, 'a lista lê a situação');
    const memberView = checked(
      await member
        .from('products')
        .select('archived_at')
        .eq('id', product)
        .single(),
    );
    assert.ok(memberView.archived_at, 'colaborador vê que está arquivado');
    const refused = await receive();
    assert.equal(refused.error?.code, '22023');
    assert.equal(
      refused.error?.message,
      'Este produto está arquivado e não aceita recebimento nem produção novos. Reative-o em Cadastros.',
    );
    assert.equal(checked(await archive(owner, false)), null);
    assert.ok(checked(await receive()), 'reativado volta a receber');

    const changes = checked(
      await owner
        .from('entity_changes')
        .select('field,old_value,new_value')
        .eq('entity', 'product')
        .eq('entity_id', product)
        .in('field', ['name', 'status'])
        .order('changed_at'),
    );
    assert.deepEqual(
      changes.map((c) => [c.field, c.old_value, c.new_value]),
      [
        ['name', 'Arros de teste', 'Arroz de teste'],
        ['status', 'active', 'archived'],
        ['status', 'archived', 'active'],
      ],
    );
    const outsiderView = checked(
      await outsider
        .from('entity_changes')
        .select('id')
        .eq('entity_id', product),
    );
    assert.equal(outsiderView.length, 0, 'outra empresa não lê a auditoria');
  });
});
