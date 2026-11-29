// Fatia D (D-080): gateway de correção de produto (rename_product, set_product_archived).
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createCatalogGateway } from './supabaseCatalog';
import { isActive, parseProductName, productRow } from '../domain/catalog';

const scope = { organizationId: 'org', establishmentId: 'unit' };
const id = '11111111-1111-4111-8111-111111111111';

function rpcAnswer(answer: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(answer);
  return {
    rpc,
    gateway: createCatalogGateway({ rpc } as unknown as SupabaseClient),
  };
}

describe('regras de correção do produto', () => {
  it('ativo é o que não tem data de arquivamento; dublê sem o campo conta como ativo', () => {
    expect(isActive({ archived_at: null })).toBe(true);
    expect(isActive({})).toBe(true);
    expect(isActive({ archived_at: '2026-11-29T12:00:00Z' })).toBe(false);
  });
  it('nome corrigido segue a regra do cadastro', () => {
    expect(parseProductName('  Arroz ')).toBe('Arroz');
    expect(() => parseProductName('   ')).toThrow(
      'Informe um nome de 1 a 120 caracteres.',
    );
    expect(() => parseProductName('a'.repeat(121))).toThrow('Informe um nome');
    expect(() => parseProductName(null)).toThrow('Informe um nome');
  });
  it('a linha do produto aceita a situação vinda do banco', () => {
    expect(
      productRow.parse({
        id,
        name: 'Arroz',
        unit: 'kg',
        storage_condition: null,
        archived_at: '2026-11-29T12:00:00+00:00',
      }).archived_at,
    ).toBe('2026-11-29T12:00:00+00:00');
    expect(
      productRow.parse({
        id,
        name: 'Arroz',
        unit: 'kg',
        storage_condition: null,
      }).archived_at,
    ).toBeUndefined();
  });
});

describe('gateway de correção', () => {
  it('renomeia pela função do banco com o nome já sem espaços', async () => {
    const { rpc, gateway } = rpcAnswer({ data: 'Arroz', error: null });
    await expect(gateway.rename!(scope, id, '  Arroz ')).resolves.toBe('Arroz');
    expect(rpc).toHaveBeenCalledWith('rename_product', {
      p_organization_id: 'org',
      p_establishment_id: 'unit',
      p_product_id: id,
      p_name: 'Arroz',
    });
  });
  it('não chama o banco com nome inválido nem identificador inválido', async () => {
    const { rpc, gateway } = rpcAnswer({ data: null, error: null });
    await expect(gateway.rename!(scope, id, ' ')).rejects.toThrow(
      'Informe um nome',
    );
    await expect(gateway.rename!(scope, 'x', 'Arroz')).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([
    ['23505', 'inclusive entre os arquivados'],
    ['22023', 'Informe um nome de 1 a 120 caracteres.'],
    ['42501', 'Somente o proprietário corrige o cadastro.'],
    ['23503', 'Atualize a lista e confira.'],
  ])('traduz a recusa %s do rename sem detalhe interno', async (code, text) => {
    const { gateway } = rpcAnswer({
      data: null,
      error: { code, message: 'interno' },
    });
    const error = await gateway.rename!(scope, id, 'Arroz').catch(
      (e: unknown) => e,
    );
    expect((error as Error).message).toContain(text);
    expect((error as Error).message).not.toContain('interno');
  });
  it('arquiva e reativa pela função do banco', async () => {
    const archived = rpcAnswer({
      data: '2026-11-29T12:00:00+00:00',
      error: null,
    });
    await expect(archived.gateway.setArchived!(scope, id, true)).resolves.toBe(
      '2026-11-29T12:00:00+00:00',
    );
    expect(archived.rpc).toHaveBeenCalledWith('set_product_archived', {
      p_organization_id: 'org',
      p_establishment_id: 'unit',
      p_product_id: id,
      p_archived: true,
    });
    const active = rpcAnswer({ data: null, error: null });
    await expect(
      active.gateway.setArchived!(scope, id, false),
    ).resolves.toBeNull();
    expect(active.rpc.mock.calls[0]![1].p_archived).toBe(false);
  });
  it('traduz a recusa de arquivar e de reativar', async () => {
    const owner = rpcAnswer({
      data: null,
      error: { code: '42501', message: 'x' },
    });
    await expect(owner.gateway.setArchived!(scope, id, true)).rejects.toThrow(
      'Somente o proprietário arquiva ou reativa cadastros.',
    );
    const other = rpcAnswer({
      data: null,
      error: { code: '23503', message: 'x' },
    });
    await expect(other.gateway.setArchived!(scope, id, true)).rejects.toThrow(
      'Não foi possível arquivar.',
    );
    await expect(other.gateway.setArchived!(scope, id, false)).rejects.toThrow(
      'Não foi possível reativar.',
    );
  });
});

describe('lista antes da migração da D-080 no banco', () => {
  function listClient(answers: { data: unknown; error: unknown }[]) {
    const select = vi.fn();
    const chain = {
      select,
      eq: vi.fn(),
      order: vi.fn(),
    };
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
  const row = { id, name: 'Arroz', unit: 'kg', storage_condition: 'ambient' };

  it('sem a coluna de situação, repete a consulta sem ela e trata tudo como ativo', async () => {
    const { select, gateway } = listClient([
      {
        data: null,
        error: { code: '42703', message: 'column does not exist' },
      },
      { data: [row], error: null },
    ]);
    const items = await gateway.list('products', scope);
    expect(items).toHaveLength(1);
    expect(isActive(items[0]!)).toBe(true);
    expect(select.mock.calls[0]![0]).toContain('archived_at');
    expect(select.mock.calls[1]![0]).not.toContain('archived_at');
  });
  it('outro erro continua sendo erro, sem nova tentativa', async () => {
    const { select, gateway } = listClient([
      { data: null, error: { code: '42501', message: 'x' } },
    ]);
    await expect(gateway.list('products', scope)).rejects.toThrow(
      'Não foi possível consultar o catálogo.',
    );
    expect(select).toHaveBeenCalledTimes(1);
  });
  it('com a coluna, lê a situação numa consulta só', async () => {
    const { select, gateway } = listClient([
      {
        data: [{ ...row, archived_at: '2026-11-29T12:00:00+00:00' }],
        error: null,
      },
    ]);
    const [item] = await gateway.list('products', scope);
    expect(isActive(item!)).toBe(false);
    expect(select).toHaveBeenCalledTimes(1);
  });
});
