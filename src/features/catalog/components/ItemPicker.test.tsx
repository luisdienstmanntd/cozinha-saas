// D-082: cartões de categoria e escolha em duas etapas (Recebimentos, Produção e Produtos).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import type { CatalogItem } from '../domain/catalog';
import { CategoryCards } from './CategoryCards';
import { ItemPicker } from './ItemPicker';

const items: CatalogItem[] = [
  {
    id: 'a',
    name: 'Filé de tilápia',
    unit: 'kg',
    category: 'peixes',
    storage_condition: 'frozen',
  },
  { id: 'b', name: 'Camarão', unit: 'kg', category: 'peixes' },
  {
    id: 'c',
    name: 'Leite integral',
    unit: 'l',
    category: 'laticinios',
    storage_condition: 'refrigerated',
  },
  { id: 'd', name: 'Azeite', unit: 'l' },
];
const noun = { singular: 'produto', plural: 'produtos' };

function Harness({
  list = items,
  searching = false,
  onChange = () => {},
}: {
  list?: CatalogItem[];
  searching?: boolean;
  onChange?: (id: string) => void;
}) {
  const [value, setValue] = useState('');
  return (
    <ItemPicker
      items={list}
      value={value}
      searching={searching}
      noun={noun}
      onChange={(id) => {
        setValue(id);
        onChange(id);
      }}
    />
  );
}

it('mostra um cartão por categoria com nome e contagem, e "Sem categoria" ao fim', () => {
  render(<Harness />);
  const group = screen.getByRole('list', { name: 'Categorias de produtos' });
  const cards = within(group).getAllByRole('button');
  expect(cards.map((card) => card.textContent)).toEqual([
    'Peixes e frutos do mar2 produtos',
    'Laticínios1 produto',
    'Sem categoria1 produto',
  ]);
  // O ícone é decorativo: o nome acessível vem do texto.
  expect(group.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3);
});

it('escolhe categoria, depois o produto, e permite voltar', async () => {
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<Harness onChange={onChange} />);
  await user.click(
    screen.getByRole('button', { name: /Peixes e frutos do mar/ }),
  );
  expect(
    screen.queryByRole('list', { name: 'Categorias de produtos' }),
  ).toBeNull();
  const products = screen.getByRole('list', { name: 'produtos para escolher' });
  expect(within(products).getAllByRole('button')).toHaveLength(2);
  expect(screen.queryByText('Leite integral')).toBeNull();
  await user.click(
    within(products).getByRole('button', { name: /Filé de tilápia/ }),
  );
  expect(onChange).toHaveBeenCalledWith('a');
  expect(
    screen.getByRole('button', { name: /Filé de tilápia/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Escolhido: Filé de tilápia (Peixes e frutos do mar)',
  );
  await user.click(
    screen.getByRole('button', { name: 'Voltar às categorias' }),
  );
  expect(
    screen.getByRole('list', { name: 'Categorias de produtos' }),
  ).toBeVisible();
});

it('com busca ativa mostra direto os itens encontrados, sem passar pelas categorias', () => {
  render(<Harness searching list={[items[0]!, items[1]!]} />);
  expect(screen.getByRole('button', { name: /Filé de tilápia/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /Camarão/ })).toBeVisible();
  expect(
    screen.queryByRole('list', { name: 'Categorias de produtos' }),
  ).toBeNull();
});

it('com uma categoria só, pula direto para os itens', () => {
  render(<Harness list={[items[2]!]} />);
  expect(
    screen.queryByRole('list', { name: 'Categorias de produtos' }),
  ).toBeNull();
  expect(screen.getByRole('button', { name: /Leite integral/ })).toBeVisible();
  expect(
    screen.queryByRole('button', { name: 'Voltar às categorias' }),
  ).toBeNull();
});

it('não mostra nada quando não há itens', () => {
  const { container } = render(<Harness list={[]} />);
  expect(container).toBeEmptyDOMElement();
});

it('cartões de categoria são botões de alternância e avisam a escolha', async () => {
  const onSelect = vi.fn();
  const user = userEvent.setup();
  render(
    <CategoryCards
      label="Categorias"
      counts={[
        { category: 'frutas', count: 3 },
        { category: null, count: 1 },
      ]}
      selected={null}
      onSelect={onSelect}
    />,
  );
  expect(screen.getByRole('button', { name: /Sem categoria/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('button', { name: /Frutas/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await user.click(screen.getByRole('button', { name: /Frutas/ }));
  expect(onSelect).toHaveBeenCalledWith('frutas');
});
