import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { createHistoryGateway } from './data/supabaseHistory';
import {
  HISTORY_GROUPS,
  filterEvents,
  registryDetail,
  registryTitle,
  registryValue,
  toCsv,
} from './domain/history';

// D-082: categoria do produto e fornecedor (nome, e-mail, contato, exclusão) em palavras no Histórico.
const uuid = (n: number) =>
  `12345678-1234-4234-8234-${String(n).padStart(12, '0')}`;
const scope = { organizationId: uuid(1), establishmentId: uuid(2) };
const period = {
  from: new Date('2026-12-01T00:00:00Z'),
  to: new Date('2026-12-04T00:00:00Z'),
};
const product = uuid(11);
const kept = uuid(20);
const removed = uuid(21);
const owner = uuid(13);

function change(
  n: number,
  entity: string,
  entityId: string,
  field: string,
  oldValue: string | null,
  newValue: string | null,
) {
  return {
    id: uuid(100 + n),
    entity,
    entity_id: entityId,
    field,
    old_value: oldValue,
    new_value: newValue,
    changed_by: owner,
    changed_at: `2026-12-03T12:0${n}:00+00:00`,
  };
}

const tables: Record<string, unknown[]> = {
  entity_changes: [
    change(1, 'product', product, 'category', null, 'graos'),
    change(2, 'product', product, 'category', 'graos', null),
    change(3, 'supplier', kept, 'name', 'Frios Alfa', 'Frios Beta'),
    change(4, 'supplier', kept, 'email', null, 'contato@exemplo.test'),
    change(5, 'supplier', kept, 'contact', '(00) 00000-0000', null),
    change(6, 'supplier', removed, 'email', null, 'a@exemplo.test'),
    change(
      7,
      'supplier',
      removed,
      'deleted',
      '{"name": "=Horta Um", "email": "a@exemplo.test", "contact": null}',
      null,
    ),
  ],
  products: [{ id: product, name: 'Arroz' }],
  suppliers: [{ id: kept, name: 'Frios Beta' }],
  memberships: [{ user_id: owner, display_name: 'Ana' }],
};

function fakeClient(rows = tables, removals: unknown[] = []) {
  const asked: { table: string; ids: unknown }[] = [];
  const lookups: unknown[][] = [];
  const client = {
    from(table: string) {
      const chain: Record<string, unknown> = {};
      const filters: unknown[] = [];
      let removal = false;
      for (const name of ['select', 'or', 'gte', 'lt', 'order', 'limit'])
        chain[name] = () => chain;
      chain.eq = (column: string, value: unknown) => {
        filters.push([column, value]);
        return chain;
      };
      chain.in = (column: string, values: unknown) => {
        if (column === 'id') asked.push({ table, ids: values });
        if (column === 'entity_id') {
          removal = true;
          lookups.push([...filters, [column, values]]);
        }
        return chain;
      };
      chain.then = (resolve: (value: unknown) => unknown) =>
        resolve({
          data: removal ? removals : (rows[table] ?? []),
          error: null,
        });
      return chain;
    },
  };
  return { client: client as unknown as SupabaseClient, asked, lookups };
}

async function read() {
  const fake = fakeClient();
  const { events } = await createHistoryGateway(fake.client).read(
    scope,
    period,
  );
  const byId = (n: number) =>
    events.find((e) => e.id === `registry:${uuid(100 + n)}`)!;
  return { events, byId, asked: fake.asked };
}

describe('histórico da D-082', () => {
  it('categoria anterior e nova, pelo nome em português', async () => {
    const { byId } = await read();
    expect(byId(1)).toMatchObject({
      title: 'Alteração do produto: categoria',
      product: 'Arroz',
      detail: 'Sem categoria → Grãos e massas',
      actor: 'Ana',
      at: '2026-12-03T12:01:00+00:00',
    });
    expect(byId(2).detail).toBe('Grãos e massas → Sem categoria');
  });

  it('fornecedor identificado em nome, e-mail e contato', async () => {
    const { byId, asked } = await read();
    expect(byId(3)).toMatchObject({
      title: 'Alteração do fornecedor: nome',
      product: null,
      detail: 'Fornecedor: Frios Beta · Frios Alfa → Frios Beta',
    });
    expect(byId(4)).toMatchObject({
      title: 'Alteração do fornecedor: e-mail',
      detail: 'Fornecedor: Frios Beta · — → contato@exemplo.test',
    });
    expect(byId(5)).toMatchObject({
      title: 'Alteração do fornecedor: contato',
      detail: 'Fornecedor: Frios Beta · (00) 00000-0000 → —',
    });
    expect(asked.find((q) => q.table === 'suppliers')!.ids).toEqual([
      kept,
      removed,
    ]);
  });

  it('exclusão legível, sem JSON, e o excluído continua identificado', async () => {
    const { byId, events } = await read();
    expect(byId(7)).toMatchObject({
      title: 'Fornecedor excluído',
      detail: 'Fornecedor: =Horta Um · E-mail: a@exemplo.test · Contato: —',
      actor: 'Ana',
    });
    expect(byId(6).detail).toBe('Fornecedor: =Horta Um · — → a@exemplo.test');
    for (const e of events) expect(e.detail).not.toMatch(/[{}]|"name"/);
  });

  it('excluído continua identificado quando a exclusão está fora do período', async () => {
    const fake = fakeClient(
      {
        ...tables,
        entity_changes: [
          change(6, 'supplier', removed, 'email', null, 'a@exemplo.test'),
        ],
      },
      [{ entity_id: removed, old_value: '{"name": "Horta Um"}' }],
    );
    const { events } = await createHistoryGateway(fake.client).read(
      scope,
      period,
    );
    expect(events.map((e) => e.detail)).toEqual([
      'Fornecedor: Horta Um · — → a@exemplo.test',
    ]);
    // Só a exclusão dos que faltam, no escopo da organização e da unidade.
    expect(fake.lookups).toEqual([
      [
        ['organization_id', scope.organizationId],
        ['establishment_id', scope.establishmentId],
        ['entity', 'supplier'],
        ['field', 'deleted'],
        ['entity_id', [removed]],
      ],
    ]);
  });

  it('sem fornecedor faltando, não há consulta extra', async () => {
    const fake = fakeClient();
    await createHistoryGateway(fake.client).read(scope, period);
    expect(fake.lookups).toEqual([]);
  });

  it('filtro, busca e CSV usam o mesmo texto da tela', async () => {
    const { events } = await read();
    const all = new Set(HISTORY_GROUPS);
    expect(filterEvents(events, all, 'horta')).toHaveLength(2);
    expect(filterEvents(events, all, 'grãos e massas')).toHaveLength(2);
    expect(filterEvents(events, new Set(['receipts']), '')).toEqual([]);
    const csv = toCsv(filterEvents(events, all, 'excluído'), 'UTC');
    expect(csv).toContain(
      'Cadastro e acesso;Fornecedor excluído;;;;Fornecedor: =Horta Um · E-mail: a@exemplo.test · Contato: —;;Ana',
    );
  });

  it('valores antigos ou desconhecidos voltam como vieram', () => {
    expect(registryValue('category', 'novidade')).toBe('novidade');
    expect(registryTitle('algo', 'deleted')).toBe(
      'Alteração do cadastro: deleted',
    );
    const odd = { entity: 'supplier', field: 'deleted', new_value: null };
    expect(registryDetail({ ...odd, old_value: 'texto antigo' }, null)).toBe(
      'Fornecedor: nome não disponível · texto antigo → —',
    );
    expect(
      registryDetail(
        { entity: 'product', field: 'name', old_value: 'A', new_value: 'B' },
        null,
      ),
    ).toBe('A → B');
  });
});
