// D-082: categoria do produto: regras do domínio e gateway (set_product_category, lista antes da migração).
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createCatalogGateway } from './supabaseCatalog';
import {
  categoryName,
  countByCategory,
  parseCategory,
  productCategories,
  productRow,
} from '../domain/catalog';

const scope = { organizationId: 'org', establishmentId: 'unit' };
const id = '11111111-1111-4111-8111-111111111111';

describe('regras da categoria', () => {
  it('conta por categoria na ordem fixa e deixa "sem categoria" por último', () => {
    expect(
      countByCategory([
        { category: 'peixes' },
        {},
        { category: 'carnes' },
        { category: 'peixes' },
        { category: null },
      ]),
    ).toEqual([
      { category: 'carnes', count: 1 },
      { category: 'peixes', count: 2 },
      { category: null, count: 2 },
    ]);
    expect(countByCategory([])).toEqual([]);
  });
  it('nomes e validação', () => {
    expect(categoryName('laticinios')).toBe('Laticínios');
    expect(categoryName(null)).toBe('Sem categoria');
    expect(categoryName(undefined)).toBe('Sem categoria');
    expect(parseCategory('')).toBeNull();
    expect(parseCategory(null)).toBeNull();
    expect(parseCategory('frutas')).toBe('frutas');
    expect(() => parseCategory('doces')).toThrow('Categoria inválida.');
    expect(new Set(productCategories).size).toBe(productCategories.length);
  });
  it('a linha do produto aceita categoria, nula ou ausente, e recusa o que não é da lista', () => {
    const base = { id, name: 'Arroz', unit: 'kg', storage_condition: null };
    expect(productRow.parse({ ...base, category: 'graos' }).category).toBe(
      'graos',
    );
    expect(productRow.parse({ ...base, category: null }).category).toBeNull();
    expect(productRow.parse(base).category).toBeUndefined();
    expect(() => productRow.parse({ ...base, category: 'doces' })).toThrow();
  });
});

describe('gateway da categoria', () => {
  it('define pela função do banco', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'peixes', error: null });
    const gateway = createCatalogGateway({ rpc } as unknown as SupabaseClient);
    await expect(gateway.setCategory!(scope, id, 'peixes')).resolves.toBe(
      'peixes',
    );
    expect(rpc).toHaveBeenCalledWith('set_product_category', {
      p_organization_id: 'org',
      p_establishment_id: 'unit',
      p_product_id: id,
      p_category: 'peixes',
    });
  });
  it('limpar envia nulo', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const gateway = createCatalogGateway({ rpc } as unknown as SupabaseClient);
    await expect(gateway.setCategory!(scope, id, null)).resolves.toBeNull();
    expect(rpc.mock.calls[0]![1].p_category).toBeNull();
  });
  it('categoria fora da lista nem chega ao banco', async () => {
    const rpc = vi.fn();
    const gateway = createCatalogGateway({ rpc } as unknown as SupabaseClient);
    await expect(
      gateway.setCategory!(scope, id, 'doces' as never),
    ).rejects.toThrow('Categoria inválida.');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('só o proprietário define; outro erro tem mensagem própria', async () => {
    for (const [code, text] of [
      ['42501', 'Somente o proprietário define a categoria.'],
      ['XX000', 'Não foi possível salvar a categoria.'],
    ] as const) {
      const rpc = vi
        .fn()
        .mockResolvedValue({ data: null, error: { code, message: 'x' } });
      const gateway = createCatalogGateway({
        rpc,
      } as unknown as SupabaseClient);
      await expect(gateway.setCategory!(scope, id, 'ovos')).rejects.toThrow(
        text,
      );
    }
  });
});

describe('lista antes da migração da D-082 no banco', () => {
  function listClient(answers: { data: unknown; error: unknown }[]) {
    const select = vi.fn();
    const chain = { select, eq: vi.fn(), order: vi.fn() };
    select.mockReturnValue(chain);
    chain.eq.mockReturnValue(chain);
    for (const answer of answers) chain.order.mockResolvedValueOnce(answer);
    return {
      select,
      gateway: createCatalogGateway({
        from: vi.fn(() => chain),
      } as unknown as SupabaseClient),
    };
  }
  const row = {
    id,
    name: 'Arroz',
    unit: 'kg',
    storage_condition: 'ambient',
    archived_at: null,
  };
  it('sem a coluna de categoria, repete a consulta mantendo a situação (D-080)', async () => {
    const { select, gateway } = listClient([
      {
        data: null,
        error: {
          code: '42703',
          message: 'column products.category does not exist',
        },
      },
      { data: [row], error: null },
    ]);
    const items = await gateway.list('products', scope);
    expect(items).toHaveLength(1);
    expect(items[0]!.category).toBeUndefined();
    expect(select.mock.calls[0]![0]).toContain('category');
    expect(select.mock.calls[1]![0]).toContain('archived_at');
    expect(select.mock.calls[1]![0]).not.toContain('category');
  });
});

describe('lista de fornecedores antes da migração de contatos', () => {
  function listClient(answers: { data: unknown; error: unknown }[]) {
    const select = vi.fn();
    const chain = { select, eq: vi.fn(), order: vi.fn() };
    select.mockReturnValue(chain);
    chain.eq.mockReturnValue(chain);
    for (const answer of answers) chain.order.mockResolvedValueOnce(answer);
    return {
      select,
      gateway: createCatalogGateway({
        from: vi.fn(() => chain),
      } as unknown as SupabaseClient),
    };
  }
  it('sem as colunas de e-mail e contato, repete só com o nome (Recebimento continua)', async () => {
    const { select, gateway } = listClient([
      {
        data: null,
        error: {
          code: '42703',
          message: 'column suppliers.email does not exist',
        },
      },
      { data: [{ id, name: 'Horta' }], error: null },
    ]);
    const items = await gateway.list('suppliers', scope);
    expect(items).toEqual([{ id, name: 'Horta' }]);
    expect(select.mock.calls[0]![0]).toContain('email');
    expect(select.mock.calls[1]![0]).toBe('id,name');
  });
  it('outro erro continua sendo erro, sem nova tentativa', async () => {
    const { select, gateway } = listClient([
      { data: null, error: { code: '42501', message: 'x' } },
    ]);
    await expect(gateway.list('suppliers', scope)).rejects.toThrow(
      'Não foi possível consultar o catálogo.',
    );
    expect(select).toHaveBeenCalledTimes(1);
  });
});
