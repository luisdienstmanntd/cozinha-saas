import { expect, test } from '@playwright/test';
import { openArea, newCatalogItem } from './areas.mjs';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';

// D-082: categoria do produto e escolha por cartões com ícone (Produtos, Recebimentos e Produção), no
// desktop, no tablet e no celular. Dados sintéticos.
async function signIn(page, user) {
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill(user.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Abrir Cozinha principal' }),
  ).toBeVisible();
}

async function createProduct(page, name, unit, storage, categoryName) {
  await newCatalogItem(page, 'Produtos');
  await page.getByLabel('Nome do produto').fill(name);
  await page.getByLabel('Unidade de medida').selectOption(unit);
  await page
    .getByRole('combobox', { name: 'Conservação', exact: true })
    .selectOption(storage);
  if (categoryName)
    await page
      .getByRole('list', { name: 'Categoria do cadastro' })
      .getByRole('button', { name: new RegExp(categoryName) })
      .click();
  await page.getByRole('button', { name: 'Cadastrar produto' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

for (const [label, size] of [
  ['desktop', { width: 1366, height: 900 }],
  ['tablet', { width: 820, height: 1180 }],
  ['celular', { width: 390, height: 844 }],
]) {
  test(`categoria no cadastro, filtro e recebimento por cartões (${label})`, async ({
    page,
  }) => {
    page.setDefaultTimeout(8000);
    await page.setViewportSize(size);
    await withCatalogFixture(async ({ users }) => {
      await page.goto('/');
      await signIn(page, users[0]);
      await page
        .getByRole('button', { name: 'Abrir Cozinha principal' })
        .click();
      await createProduct(page, 'Filé de tilápia', 'kg', 'frozen', 'Peixes');
      await createProduct(
        page,
        'Leite integral',
        'l',
        'refrigerated',
        'Laticínios',
      );
      await createProduct(page, 'Azeite', 'l', 'ambient', null);
      await newCatalogItem(page, 'Fornecedores');
      await page
        .getByLabel('Nome do fornecedor')
        .fill('Distribuidora de teste');
      await page.getByRole('button', { name: 'Cadastrar fornecedor' }).click();
      await expect(page.getByRole('dialog')).toBeHidden();

      // Produtos: cartões de categoria filtram a lista; a troca fica na linha do produto.
      await openArea(page, 'Produtos');
      const products = page.getByRole('region', {
        name: 'Produtos',
        exact: true,
      });
      const filter = products.getByRole('list', {
        name: 'Filtrar por categoria',
      });
      await expect(filter.getByRole('button')).toHaveCount(3);
      await filter.getByRole('button', { name: /Laticínios/ }).click();
      await expect(products.getByText(/Leite integral — l/)).toBeVisible();
      await expect(products.getByText(/Filé de tilápia/)).toHaveCount(0);
      await products
        .getByRole('button', { name: 'Ver todas as categorias' })
        .click();
      await products.getByLabel('Categoria de Azeite').selectOption('temperos');
      await expect(
        products.getByText('Categoria de Azeite salva.'),
      ).toBeVisible();

      // Recebimentos (almoxarifado): categoria, depois produto; o campo "Produto" acompanha.
      await openArea(page, 'Receber');
      const groups = page.getByRole('list', { name: 'Categorias de produtos' });
      await expect(groups.getByRole('button')).toHaveCount(3);
      await groups.getByRole('button', { name: /Temperos/ }).click();
      await page.getByRole('button', { name: /Azeite/ }).click();
      await expect(
        page.getByRole('combobox', { name: 'Produto', exact: true }),
      ).toHaveValue(/.+/);
      await expect(page.getByText('Escolhido: Azeite')).toBeVisible();
      await page
        .getByRole('combobox', { name: 'Fornecedor', exact: true })
        .selectOption({ label: 'Distribuidora de teste' });
      await page.getByLabel('Lote de origem').fill('L-001');
      await page.getByLabel('Quantidade recebida').fill('3');
      await page.getByLabel('Data de validade').fill('2030-01-01');
      await page.getByRole('button', { name: 'Registrar recebimento' }).click();
      await expect(page.getByText('Recebimento registrado.')).toBeVisible();
    });
  });
}
