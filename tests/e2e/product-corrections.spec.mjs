import { expect, test } from '@playwright/test';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import { checked } from '../../scripts/local-supabase.mjs';
import { openArea } from './areas.mjs';

// Fatia D (D-080): o proprietário corrige o nome e arquiva/reativa produto e preparação em Cadastros. O
// arquivado some do recebimento e da produção e o histórico registra a troca. O colaborador não tem a
// área Cadastros (a tela sem ações está nos testes de componente).
// Dados sintéticos.
async function signIn(page, user) {
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill(user.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Abrir Cozinha principal' }),
  ).toBeVisible();
}

async function seed(client, user, scopeA) {
  const owner = client();
  checked(
    await owner.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    }),
  );
  const ids = {
    p_organization_id: scopeA.organization_id,
    p_establishment_id: scopeA.establishment_id,
  };
  for (const [name, unit, kind, storage] of [
    ['Arros agulhinha', 'kg', 'product', 'ambient'],
    ['Caldo de teste', 'l', 'preparation', 'refrigerated'],
  ]) {
    const row = checked(
      await owner
        .from('products')
        .insert({ ...scopeA, name, unit, kind })
        .select('id')
        .single(),
    );
    checked(
      await owner.rpc('set_product_storage_condition', {
        ...ids,
        p_product_id: row.id,
        p_storage_condition: storage,
      }),
    );
  }
  checked(
    await owner
      .from('suppliers')
      .insert({ ...scopeA, name: 'Fornecedor de teste' })
      .select('id')
      .single(),
  );
}

const productOption = (page, text) =>
  page
    .getByRole('combobox', { name: 'Produto', exact: true })
    .locator('option', { hasText: text });

test('proprietário corrige o nome, arquiva e reativa; o recebimento e a produção acompanham', async ({
  page,
}, testInfo) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await withCatalogFixture(async ({ users, client, scopeA }) => {
    await seed(client, users[0], scopeA);
    await page.goto('/');
    await signIn(page, users[0]);
    await page.getByRole('button', { name: 'Abrir Cozinha principal' }).click();

    await openArea(page, 'Produtos');
    const products = page.getByRole('region', {
      name: 'Produtos',
      exact: true,
    });
    await products
      .getByRole('button', { name: 'Corrigir nome de Arros agulhinha' })
      .click();
    const form = products.getByRole('form', {
      name: 'Corrigir nome de Arros agulhinha',
    });
    await form
      .getByLabel('Novo nome de Arros agulhinha')
      .fill('Arroz agulhinha');
    await page.screenshot({
      path: testInfo.outputPath('01-corrigir-nome-desktop.png'),
    });
    await form.getByRole('button', { name: 'Salvar nome' }).click();
    await expect(
      page.getByText('Nome corrigido para Arroz agulhinha.'),
    ).toBeVisible();
    await expect(products).toContainText('Arroz agulhinha — kg — Ambiente');

    await products
      .getByRole('button', { name: 'Arquivar Arroz agulhinha' })
      .click();
    await expect(products).toContainText(
      'saldo, etiquetas, QR e histórico não mudam',
    );
    await page.screenshot({
      path: testInfo.outputPath('02-confirmar-arquivamento-desktop.png'),
    });
    await products
      .getByRole('button', {
        name: 'Confirmar arquivamento de Arroz agulhinha',
      })
      .click();
    await expect(page.getByText('Arroz agulhinha arquivado.')).toBeVisible();
    await expect(products.getByText(/Arroz agulhinha — kg/)).toHaveCount(0);
    await products.getByLabel('Mostrar arquivados (1)').check();
    await expect(products).toContainText(
      'Arroz agulhinha — kg — Ambiente — arquivado',
    );
    await page.screenshot({
      path: testInfo.outputPath('03-arquivado-na-lista-desktop.png'),
    });

    // O arquivado não aparece para receber.
    await openArea(page, 'Receber');
    await expect(productOption(page, 'Arroz agulhinha')).toHaveCount(0);

    // Preparação arquivada não aparece para produzir.
    await openArea(page, 'Preparações próprias');
    const preparations = page.getByRole('region', {
      name: 'Preparações próprias',
      exact: true,
    });
    await preparations
      .getByRole('button', { name: 'Arquivar Caldo de teste' })
      .click();
    await preparations
      .getByRole('button', { name: 'Confirmar arquivamento de Caldo de teste' })
      .click();
    await expect(page.getByText('Caldo de teste arquivada.')).toBeVisible();
    await openArea(page, 'Produção');
    const production = page.getByRole('region', {
      name: 'Produção da cozinha',
    });
    await expect(production).toContainText('Nenhuma preparação');
    await expect(production.getByText(/Caldo de teste/)).toHaveCount(0);

    // O histórico guarda o nome anterior e as trocas de situação.
    await openArea(page, 'Histórico');
    const history = page.getByRole('list', { name: 'Registros do histórico' });
    await expect(
      history
        .getByRole('listitem')
        .filter({ hasText: 'Alteração do produto: nome' }),
    ).toContainText('Arros agulhinha');
    await expect(
      history
        .getByRole('listitem')
        .filter({ hasText: 'Alteração do produto: situação' })
        .first(),
    ).toContainText('Arquivado');

    // Reativado, volta ao recebimento.
    await openArea(page, 'Produtos');
    await products.getByLabel('Mostrar arquivados (1)').check();
    await products
      .getByRole('button', { name: 'Reativar Arroz agulhinha' })
      .click();
    await expect(page.getByText('Arroz agulhinha reativado.')).toBeVisible();
    await openArea(page, 'Receber');
    await expect(productOption(page, 'Arroz agulhinha')).toHaveCount(1);
  });
});

test('celular: as ações de correção cabem na largura de 390 px', async ({
  page,
}, testInfo) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 390, height: 844 });
  await withCatalogFixture(async ({ users, client, scopeA }) => {
    await seed(client, users[0], scopeA);
    await page.goto('/');
    await signIn(page, users[0]);
    await page.getByRole('button', { name: 'Abrir Cozinha principal' }).click();
    await openArea(page, 'Produtos');
    const products = page.getByRole('region', {
      name: 'Produtos',
      exact: true,
    });
    await expect(
      products.getByRole('button', { name: 'Arquivar Arros agulhinha' }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth - globalThis.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: testInfo.outputPath('04-produtos-celular.png'),
    });
    await products
      .getByRole('button', { name: 'Arquivar Arros agulhinha' })
      .click();
    await products
      .getByRole('button', {
        name: 'Confirmar arquivamento de Arros agulhinha',
      })
      .click();
    await expect(page.getByText('Arros agulhinha arquivado.')).toBeVisible();

    await products.getByLabel('Mostrar arquivados (1)').check();
    await expect(
      products.getByRole('button', { name: 'Reativar Arros agulhinha' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth -
          globalThis.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: testInfo.outputPath('05-arquivado-celular.png'),
    });
  });
});
