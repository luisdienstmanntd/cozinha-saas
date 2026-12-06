import { expect, test } from '@playwright/test';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import { areaLink, openArea } from './areas.mjs';

// D-084: Regras de validade (só proprietário), cadastro sem efeito nos fluxos. Dados sintéticos.
async function signIn(page, user) {
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Senha').fill(user.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

test('proprietário: abre a área e cria uma regra por categoria', async ({
  page,
}) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await withCatalogFixture(async ({ users }) => {
    await page.goto('/');
    await signIn(page, users[0]);
    await page.getByRole('button', { name: 'Abrir Cozinha principal' }).click();
    await openArea(page, 'Regras de validade');
    await expect(
      page.getByRole('heading', { name: 'Regras de validade', level: 2 }),
    ).toBeVisible();
    await expect(page.getByText(/Nenhuma regra cadastrada/)).toBeVisible();
    await page.getByRole('button', { name: 'Nova regra' }).click();
    await page.getByLabel('Vale para').selectOption('category');
    await page
      .getByRole('combobox', { name: /^Categoria/ })
      .selectOption('pastosos_doces');
    await page
      .getByRole('combobox', { name: /^Evento/ })
      .selectOption('opening');
    await page.getByRole('button', { name: 'Criar regra' }).click();
    await expect(page.getByRole('status')).toContainText('Regra criada');
    await expect(page.getByText(/Categoria Pastosos e doces/)).toBeVisible();
  });
});

test('colaborador: sem a área Regras de validade, e o endereço direto abre a Visão geral', async ({
  page,
}) => {
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await withCatalogFixture(async ({ users, scopeA }) => {
    await page.goto('/');
    await signIn(page, users[2]);
    await page.getByRole('button', { name: 'Abrir Cozinha principal' }).click();
    await expect(areaLink(page, 'Visão geral')).toBeVisible();
    await expect(areaLink(page, 'Regras de validade')).toHaveCount(0);
    await page.goto(`/?unidade=${scopeA.establishment_id}&area=config-regras`);
    await expect(
      page.getByRole('heading', { name: 'Visão geral', level: 2 }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Regras de validade', level: 2 }),
    ).toHaveCount(0);
  });
});
