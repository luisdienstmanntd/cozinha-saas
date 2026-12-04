import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import { checked } from '../../scripts/local-supabase.mjs';
import { openArea } from './areas.mjs';

// D-082: o Histórico mostra categoria e fornecedor em palavras, com os eventos reais de auditoria.
// Dados sintéticos.
test('proprietário: categoria e fornecedor legíveis no Histórico', async ({
  page,
}, testInfo) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await withCatalogFixture(async ({ users, client, scopeA }) => {
    const owner = client();
    checked(
      await owner.auth.signInWithPassword({
        email: users[0].email,
        password: users[0].password,
      }),
    );
    const ids = {
      p_organization_id: scopeA.organization_id,
      p_establishment_id: scopeA.establishment_id,
    };
    const product = checked(
      await owner
        .from('products')
        .insert({ ...scopeA, name: 'Arroz', unit: 'kg' })
        .select('id')
        .single(),
    );
    checked(
      await owner.rpc('set_product_category', {
        ...ids,
        p_product_id: product.id,
        p_category: 'graos',
      }),
    );
    const supplier = checked(
      await owner
        .from('suppliers')
        .insert({ ...scopeA, name: 'Horta Um' })
        .select('id')
        .single(),
    );
    checked(
      await owner.rpc('edit_supplier', {
        ...ids,
        p_supplier_id: supplier.id,
        p_name: 'Horta Dois',
        p_email: 'contato@exemplo.test',
        p_contact: '(00) 00000-0000',
      }),
    );
    checked(
      await owner.rpc('delete_supplier', {
        ...ids,
        p_supplier_id: supplier.id,
      }),
    );

    // Privacidade: a auditoria (com e-mail e contato) é lida só pelo proprietário; colaborador não vê.
    const member = client();
    checked(
      await member.auth.signInWithPassword({
        email: users[2].email,
        password: users[2].password,
      }),
    );
    expect(
      checked(
        await member
          .from('entity_changes')
          .select('id')
          .eq('entity', 'supplier'),
      ),
    ).toEqual([]);

    await page.goto('/');
    await page.getByLabel('E-mail').fill(users[0].email);
    await page.getByLabel('Senha').fill(users[0].password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.getByRole('button', { name: 'Abrir Cozinha principal' }).click();
    await openArea(page, 'Histórico');
    const items = page
      .getByRole('list', { name: 'Registros do histórico' })
      .getByRole('listitem');
    await expect(
      items.filter({ hasText: 'Alteração do produto: categoria' }),
    ).toContainText('Sem categoria → Grãos e massas');
    await expect(
      items.filter({ hasText: 'Alteração do fornecedor: nome' }),
    ).toContainText('Horta Um → Horta Dois');
    await expect(
      items.filter({ hasText: 'Fornecedor excluído' }),
    ).toContainText(
      'Fornecedor: Horta Dois · E-mail: contato@exemplo.test · Contato: (00) 00000-0000',
    );
    await expect(items.filter({ hasText: '{' })).toHaveCount(0);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Exportar CSV' }).click(),
    ]);
    const csv = await readFile(await download.path(), 'utf8');
    expect(csv).toContain('Fornecedor excluído');
    expect(csv).toContain('Sem categoria → Grãos e massas');
    expect(csv).not.toContain('{');
    await page.screenshot({
      path: testInfo.outputPath('historico-d082.png'),
      fullPage: true,
    });
  });
});
