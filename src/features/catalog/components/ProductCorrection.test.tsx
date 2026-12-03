// Fatia D (D-080): corrigir o nome e arquivar/reativar produto e preparação própria.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import type { CatalogGateway } from '../application/catalogGateway';
import type { CatalogItem, CatalogKind } from '../domain/catalog';
import { CatalogPanel } from './CatalogPanel';

const scope = { organizationId: 'org', establishmentId: 'unit' };
const arroz: CatalogItem = {
  id: 'p1',
  name: 'Arros',
  unit: 'kg',
  storage_condition: 'ambient',
  archived_at: null,
};
const feijao: CatalogItem = {
  id: 'p2',
  name: 'Feijão',
  unit: 'kg',
  storage_condition: 'ambient',
  archived_at: '2026-11-29T12:00:00Z',
};
const caldo: CatalogItem = {
  id: 'p3',
  name: 'Caldo',
  unit: 'l',
  storage_condition: 'refrigerated',
  archived_at: null,
};

function gatewayWith(
  items: Partial<Record<CatalogKind, CatalogItem[]>>,
): CatalogGateway & {
  rename: ReturnType<typeof vi.fn>;
  setArchived: ReturnType<typeof vi.fn>;
} {
  return {
    list: vi.fn((kind: CatalogKind) => Promise.resolve(items[kind] ?? [])),
    create: vi.fn(),
    setStorageCondition: vi.fn(),
    rename: vi.fn((_scope, _id, name: string) => Promise.resolve(name)),
    setArchived: vi.fn((_scope, _id, archived: boolean) =>
      Promise.resolve(archived ? '2026-11-29T13:00:00Z' : null),
    ),
  };
}

it('corrige o nome do produto pelo banco e avisa onde o anterior fica', async () => {
  const gateway = gatewayWith({ products: [arroz] });
  const onCreated = vi.fn();
  const user = userEvent.setup();
  render(
    <CatalogPanel
      scope={scope}
      gateway={gateway}
      canCreate
      onCreated={onCreated}
    />,
  );
  const products = within(screen.getByRole('region', { name: 'Produtos' }));
  await user.click(
    await products.findByRole('button', { name: 'Corrigir nome de Arros' }),
  );
  const form = within(
    products.getByRole('form', { name: 'Corrigir nome de Arros' }),
  );
  expect(
    form.getByText(/nome anterior fica guardado no Histórico/),
  ).toBeVisible();
  const input = form.getByLabelText('Novo nome de Arros');
  await user.clear(input);
  await user.type(input, '  Arroz  ');
  await user.click(form.getByRole('button', { name: 'Salvar nome' }));
  expect(await products.findByText('Arroz — kg — Ambiente')).toBeVisible();
  expect(gateway.rename).toHaveBeenCalledWith(scope, 'p1', 'Arroz');
  expect(screen.getByText('Nome corrigido para Arroz.')).toBeVisible();
  expect(onCreated).toHaveBeenCalled();
});

it('não envia nome vazio e mostra a recusa do banco sem perder o que foi digitado', async () => {
  const gateway = gatewayWith({ products: [arroz] });
  gateway.rename.mockRejectedValueOnce(
    new Error(
      'Já existe um cadastro com esse nome nesta unidade (inclusive entre os arquivados).',
    ),
  );
  const user = userEvent.setup();
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate />);
  const products = within(screen.getByRole('region', { name: 'Produtos' }));
  await user.click(
    await products.findByRole('button', { name: 'Corrigir nome de Arros' }),
  );
  const form = within(
    products.getByRole('form', { name: 'Corrigir nome de Arros' }),
  );
  const input = form.getByLabelText('Novo nome de Arros');
  await user.clear(input);
  await user.type(input, '   ');
  await user.click(form.getByRole('button', { name: 'Salvar nome' }));
  expect(await form.findByRole('alert')).toHaveTextContent(
    'Informe um nome de 1 a 120 caracteres.',
  );
  expect(gateway.rename).not.toHaveBeenCalled();
  await user.clear(input);
  await user.type(input, 'Feijão');
  await user.click(form.getByRole('button', { name: 'Salvar nome' }));
  expect(await form.findByRole('alert')).toHaveTextContent(
    'inclusive entre os arquivados',
  );
  expect(input).toHaveValue('Feijão');
  expect(products.getByText('Arros — kg — Ambiente')).toBeVisible();
});

it('arquiva só depois de confirmar, explica o que continua e esconde o arquivado', async () => {
  const gateway = gatewayWith({ products: [arroz] });
  const user = userEvent.setup();
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate />);
  const products = within(screen.getByRole('region', { name: 'Produtos' }));
  await user.click(
    await products.findByRole('button', { name: 'Arquivar Arros' }),
  );
  expect(gateway.setArchived).not.toHaveBeenCalled();
  expect(
    products.getByText(/saldo, etiquetas, QR e histórico não mudam/),
  ).toBeVisible();
  expect(products.getByText(/sai da lista de recebimento/)).toBeVisible();
  await user.click(products.getByRole('button', { name: 'Cancelar' }));
  expect(gateway.setArchived).not.toHaveBeenCalled();
  await user.click(products.getByRole('button', { name: 'Arquivar Arros' }));
  await user.click(
    products.getByRole('button', { name: 'Confirmar arquivamento de Arros' }),
  );
  expect(await screen.findByText('Arros arquivado.')).toBeVisible();
  expect(gateway.setArchived).toHaveBeenCalledWith(scope, 'p1', true);
  expect(products.queryByText(/Arros — kg/)).toBeNull();
  await user.click(products.getByLabelText('Mostrar arquivados (1)'));
  expect(products.getByText('Arros — kg — Ambiente — arquivado')).toBeVisible();
});

it('lista arquivados só quando pedido e reativa sem confirmação extra', async () => {
  const gateway = gatewayWith({ products: [arroz, feijao] });
  const user = userEvent.setup();
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate />);
  const products = within(screen.getByRole('region', { name: 'Produtos' }));
  await products.findByText('Arros — kg — Ambiente');
  expect(products.queryByText(/Feijão/)).toBeNull();
  await user.click(products.getByLabelText('Mostrar arquivados (1)'));
  expect(
    products.getByText('Feijão — kg — Ambiente — arquivado'),
  ).toBeVisible();
  expect(
    products.queryByRole('button', { name: 'Arquivar Feijão' }),
  ).toBeNull();
  await user.click(products.getByRole('button', { name: 'Reativar Feijão' }));
  expect(await screen.findByText('Feijão reativado.')).toBeVisible();
  expect(gateway.setArchived).toHaveBeenCalledWith(scope, 'p2', false);
  expect(products.getByText('Feijão — kg — Ambiente')).toBeVisible();
  // Sem arquivados, a opção some.
  expect(products.queryByLabelText(/Mostrar arquivados/)).toBeNull();
});

it('mostra a falha ao arquivar e mantém o item ativo', async () => {
  const gateway = gatewayWith({ products: [arroz] });
  gateway.setArchived.mockRejectedValueOnce(
    new Error('Não foi possível arquivar. Atualize a lista e confira.'),
  );
  const user = userEvent.setup();
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate />);
  const products = within(screen.getByRole('region', { name: 'Produtos' }));
  await user.click(
    await products.findByRole('button', { name: 'Arquivar Arros' }),
  );
  await user.click(
    products.getByRole('button', { name: 'Confirmar arquivamento de Arros' }),
  );
  expect(await products.findByRole('alert')).toHaveTextContent(
    'Não foi possível arquivar.',
  );
  expect(products.getByText('Arros — kg — Ambiente')).toBeVisible();
});

it('preparação própria também é corrigida e arquivada, com o texto da produção', async () => {
  const gateway = gatewayWith({ preparations: [caldo] });
  const user = userEvent.setup();
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate />);
  const preparations = within(
    screen.getByRole('region', { name: 'Preparações próprias' }),
  );
  await user.click(
    await preparations.findByRole('button', { name: 'Arquivar Caldo' }),
  );
  expect(
    preparations.getByText(/A preparação sai da lista de produção/),
  ).toBeVisible();
  await user.click(
    preparations.getByRole('button', {
      name: 'Confirmar arquivamento de Caldo',
    }),
  );
  expect(await screen.findByText('Caldo arquivada.')).toBeVisible();
  expect(gateway.setArchived).toHaveBeenCalledWith(scope, 'p3', true);
  await user.click(preparations.getByLabelText('Mostrar arquivadas (1)'));
  expect(
    preparations.getByText(/Caldo — l — Refrigerado — arquivada/),
  ).toBeVisible();
});

it('colaborador vê a situação, mas não corrige nem arquiva', async () => {
  const gateway = gatewayWith({ products: [arroz, feijao] });
  const user = userEvent.setup();
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate={false} />);
  const products = within(screen.getByRole('region', { name: 'Produtos' }));
  await products.findByText('Arros — kg — Ambiente');
  expect(products.queryByRole('button', { name: /Corrigir nome/ })).toBeNull();
  expect(products.queryByRole('button', { name: /Arquivar/ })).toBeNull();
  await user.click(products.getByLabelText('Mostrar arquivados (1)'));
  expect(
    products.getByText('Feijão — kg — Ambiente — arquivado'),
  ).toBeVisible();
  expect(products.queryByRole('button', { name: /Reativar/ })).toBeNull();
});

it('fornecedor não ganha correção nesta fatia', async () => {
  const gateway = gatewayWith({ suppliers: [{ id: 's1', name: 'FA' }] });
  render(<CatalogPanel scope={scope} gateway={gateway} canCreate />);
  const suppliers = within(
    screen.getByRole('region', { name: 'Fornecedores' }),
  );
  await suppliers.findByText('FA');
  expect(
    suppliers.queryByRole('button', { name: /Corrigir nome|Arquivar/ }),
  ).toBeNull();
});
