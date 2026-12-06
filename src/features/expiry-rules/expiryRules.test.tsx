import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ExpiryRulesPanel } from './components/ExpiryRulesPanel';
import {
  ExpiryRulesRejected,
  type ExpiryRulesGateway,
} from './application/expiryRulesGateway';
import { createExpiryRulesGateway } from './data/supabaseExpiryRules';
import {
  ACCESS_DENIED,
  GENERIC_FAILURE,
  MAX_DURATION_HOURS,
  categoriesWithoutRule,
  durationHours,
  durationText,
  ruleErrorMessage,
  ruleListSchema,
  ruleStatus,
  storagesFor,
  type ExpiryRule,
} from './domain/expiryRules';
import type { CatalogGateway } from '../catalog/application/catalogGateway';

const ORG = '11111111-1111-4111-8111-111111111111';
const RULE = '22222222-2222-4222-8222-222222222222';
const VER = '33333333-3333-4333-8333-333333333333';
const PRODUCT = '44444444-4444-4444-8444-444444444444';
const SCOPE = {
  organizationId: ORG,
  establishmentId: '55555555-5555-4555-8555-555555555555',
};

const draftRule: ExpiryRule = {
  id: RULE,
  scope: 'category',
  category: 'pastosos_doces',
  productId: null,
  productName: null,
  event: 'opening',
  storageCondition: 'refrigerated',
  createdAt: '2026-12-06T10:00:00Z',
  retiredAt: null,
  retiredReason: null,
  currentVersionId: null,
  versions: [
    {
      id: VER,
      version: 1,
      kind: 'follow_manufacturer',
      durationValue: null,
      durationUnit: null,
      durationHours: null,
      mode: 'confirm',
      technicalSourceKind: 'manufacturer_instruction',
      technicalSourceReference: 'Rótulo do fabricante',
      note: null,
      createdAt: '2026-12-06T10:05:00Z',
      release: null,
    },
  ],
};
const currentRule: ExpiryRule = {
  ...draftRule,
  currentVersionId: VER,
  versions: [
    {
      ...draftRule.versions[0]!,
      release: {
        id: '66666666-6666-4666-8666-666666666666',
        technicalResponsibleName: 'Dra. Teste',
        technicalReference: 'Manual técnico rev. 3',
        professionalRegistration: null,
        declarationKind: 'owner_declaration',
        releasedByName: 'Dona Maria',
        releasedAt: '2026-12-06T11:00:00Z',
        effectiveFrom: '2026-12-06T11:00:00Z',
      },
    },
  ],
};

function fakeGateway(initial: ExpiryRule[]) {
  let rows = [...initial];
  const gateway = {
    list: vi.fn(async () => rows),
    createRule: vi.fn(async () => RULE),
    addVersion: vi.fn(async () => VER),
    release: vi.fn(async () => '66666666-6666-4666-8666-666666666666'),
    retire: vi.fn(async () => RULE),
  } satisfies ExpiryRulesGateway;
  return {
    gateway,
    set: (next: ExpiryRule[]) => {
      rows = next;
    },
  };
}
const catalog = {
  list: vi.fn(async (kind: string) =>
    kind === 'products'
      ? [{ id: PRODUCT, name: 'Creme de avelã', archived_at: null }]
      : [],
  ),
} as unknown as CatalogGateway;

function renderPanel(gateway: ExpiryRulesGateway) {
  return render(
    <ExpiryRulesPanel
      organizationId={ORG}
      timezone="America/Sao_Paulo"
      gateway={gateway}
      catalog={catalog}
      scope={SCOPE}
    />,
  );
}

describe('domínio das regras de validade', () => {
  it('48 horas e 2 dias são a mesma duração, e o teto é o mesmo nas duas unidades', () => {
    expect(durationHours(2, 'days')).toBe(durationHours(48, 'hours'));
    expect(durationHours(365, 'days')).toBe(MAX_DURATION_HOURS);
    expect(durationHours(366, 'days')).toBeGreaterThan(MAX_DURATION_HOURS);
    expect(durationText(1, 'days')).toBe('1 dia');
    expect(durationText(3, 'hours')).toBe('3 horas');
    expect(durationText(null, null)).toBe('');
  });
  it('congelar resulta em congelado e descongelar nunca em congelado', () => {
    expect(storagesFor('freezing')).toEqual(['frozen']);
    expect(storagesFor('thawing')).not.toContain('frozen');
    expect(storagesFor('opening')).toHaveLength(3);
  });
  it('situação da regra e categorias sem regra', () => {
    expect(ruleStatus(draftRule)).toBe('draft');
    expect(ruleStatus(currentRule)).toBe('current');
    expect(ruleStatus({ ...currentRule, currentVersionId: null })).toBe(
      'scheduled',
    );
    expect(
      ruleStatus({ ...currentRule, retiredAt: '2026-12-07T00:00:00Z' }),
    ).toBe('retired');
    expect(categoriesWithoutRule([draftRule])).not.toContain('pastosos_doces');
    expect(categoriesWithoutRule([])).toContain('pastosos_doces');
  });
  it('mensagens do banco conhecidas aparecem; as demais viram a genérica', () => {
    expect(ruleErrorMessage({ code: '42501', message: 'Acesso negado.' })).toBe(
      ACCESS_DENIED,
    );
    expect(ruleErrorMessage({ message: 'Duração inválida.' })).toBe(
      'Duração inválida.',
    );
    expect(ruleErrorMessage({ message: 'qualquer detalhe interno' })).toBe(
      GENERIC_FAILURE,
    );
  });
  it('a leitura recusa categoria fora da lista e declaração que não é do proprietário', () => {
    expect(
      ruleListSchema.safeParse([{ ...draftRule, category: 'doces' }]).success,
    ).toBe(false);
    const bad = structuredClone(currentRule);
    (bad.versions[0]!.release as { declarationKind: string }).declarationKind =
      'rt_signature';
    expect(ruleListSchema.safeParse([bad]).success).toBe(false);
    expect(ruleListSchema.safeParse([draftRule, currentRule]).success).toBe(
      true,
    );
  });
});

describe('gateway Supabase das regras', () => {
  function fakeClient(result: { data: unknown; error: unknown }) {
    const rpc = vi.fn(async () => result);
    return { client: { rpc } as unknown as SupabaseClient, rpc };
  }
  it('cria regra de categoria enviando só os campos do alvo', async () => {
    const { client, rpc } = fakeClient({ data: RULE, error: null });
    const intent = '77777777-7777-4777-8777-777777777777';
    await createExpiryRulesGateway(client).createRule(ORG, intent, {
      scope: 'category',
      category: 'pastosos_doces',
      productId: PRODUCT,
      event: 'opening',
      storageCondition: 'refrigerated',
    });
    expect(rpc).toHaveBeenCalledWith('create_expiry_rule', {
      p_organization_id: ORG,
      p_intent_id: intent,
      p_scope: 'category',
      p_category: 'pastosos_doces',
      p_product_id: null,
      p_event: 'opening',
      p_storage: 'refrigerated',
    });
  });
  it('recusa localmente duração acima do teto, igual em horas e dias, sem chamar o banco', async () => {
    const { client, rpc } = fakeClient({ data: VER, error: null });
    const gateway = createExpiryRulesGateway(client);
    const base = {
      kind: 'fixed_duration' as const,
      mode: 'manual_reference' as const,
      sourceKind: 'technical_procedure' as const,
      sourceReference: 'POP',
      note: null,
    };
    const intent = '88888888-8888-4888-8888-888888888888';
    await expect(
      gateway.addVersion(ORG, intent, RULE, {
        ...base,
        durationValue: 366,
        durationUnit: 'days',
      }),
    ).rejects.toBeInstanceOf(ExpiryRulesRejected);
    await expect(
      gateway.addVersion(ORG, intent, RULE, {
        ...base,
        durationValue: 8761,
        durationUnit: 'hours',
      }),
    ).rejects.toBeInstanceOf(ExpiryRulesRejected);
    expect(rpc).not.toHaveBeenCalled();
    await gateway.addVersion(ORG, intent, RULE, {
      ...base,
      durationValue: 365,
      durationUnit: 'days',
    });
    await gateway.addVersion(ORG, intent, RULE, {
      ...base,
      durationValue: 8760,
      durationUnit: 'hours',
    });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it('seguir o fabricante não envia duração', async () => {
    const { client, rpc } = fakeClient({ data: VER, error: null });
    await createExpiryRulesGateway(client).addVersion(
      ORG,
      '99999999-9999-4999-8999-999999999999',
      RULE,
      {
        kind: 'follow_manufacturer',
        durationValue: 5,
        durationUnit: 'days',
        mode: 'confirm',
        sourceKind: 'manufacturer_instruction',
        sourceReference: 'Rótulo',
        note: null,
      },
    );
    expect(rpc).toHaveBeenCalledWith(
      'add_expiry_rule_version',
      expect.objectContaining({
        p_duration_value: null,
        p_duration_unit: null,
      }),
    );
  });
  it('liberação exige nome e referência e converte a recusa do banco em mensagem da tela', async () => {
    const { client } = fakeClient({
      data: null,
      error: {
        code: '22023',
        message: 'O início da vigência não pode estar no passado.',
      },
    });
    const gateway = createExpiryRulesGateway(client);
    const intent = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await expect(
      gateway.release(ORG, intent, VER, {
        responsibleName: ' ',
        reference: 'x',
        registration: null,
        effectiveFrom: null,
      }),
    ).rejects.toThrow();
    await expect(
      gateway.release(ORG, intent, VER, {
        responsibleName: 'Dra.',
        reference: 'Manual',
        registration: null,
        effectiveFrom: null,
      }),
    ).rejects.toThrow('O início da vigência não pode estar no passado.');
  });
  it('a lista usa a função do banco e valida o retorno', async () => {
    const { client, rpc } = fakeClient({ data: [draftRule], error: null });
    expect(await createExpiryRulesGateway(client).list(ORG)).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith('list_expiry_rules', {
      p_organization_id: ORG,
    });
  });
});

describe('tela de regras de validade', () => {
  it('avisa que as regras ainda não alteram nada e que o sistema não traz prazos', async () => {
    const { gateway } = fakeGateway([]);
    renderPanel(gateway);
    expect(
      await screen.findByText(/Nenhuma regra cadastrada/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/não alteram recebimento, abertura, produção/),
    ).toBeInTheDocument();
    expect(screen.getByText(/o sistema não traz nenhum/)).toBeInTheDocument();
  });

  it('mostra a regra vigente com a liberação técnica e a declaração do proprietário', async () => {
    const { gateway } = fakeGateway([currentRule]);
    renderPanel(gateway);
    expect(
      await screen.findByText(/Categoria Pastosos e doces/),
    ).toBeInTheDocument();
    expect(screen.getByText('Vigente')).toBeInTheDocument();
    expect(
      screen.getByText(/liberação técnica de Dra\. Teste/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Seguir a validade do fabricante após aberto/)[0],
    ).toBeInTheDocument();
  });

  it('cria uma regra por categoria, só com conservações válidas para o evento', async () => {
    const user = userEvent.setup();
    const { gateway } = fakeGateway([]);
    renderPanel(gateway);
    await screen.findByText(/Nenhuma regra cadastrada/);
    await user.click(screen.getByRole('button', { name: 'Nova regra' }));
    const form = screen.getByRole('form', { name: 'Nova regra' });
    expect(form).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar regra' })).toBeEnabled();
    await user.selectOptions(screen.getByLabelText('Vale para'), 'category');
    expect(screen.getByRole('button', { name: 'Criar regra' })).toBeDisabled();
    await user.selectOptions(
      screen.getByLabelText('Categoria'),
      'pastosos_doces',
    );
    await user.selectOptions(screen.getByLabelText('Evento'), 'freezing');
    expect(screen.getByLabelText(/Conservação depois do evento/)).toHaveValue(
      'frozen',
    );
    expect(screen.queryByRole('option', { name: 'Refrigerado' })).toBeNull();
    await user.selectOptions(screen.getByLabelText('Evento'), 'opening');
    await user.click(screen.getByRole('button', { name: 'Criar regra' }));
    await waitFor(() => expect(gateway.createRule).toHaveBeenCalledTimes(1));
    expect(gateway.createRule).toHaveBeenCalledWith(
      ORG,
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      {
        scope: 'category',
        category: 'pastosos_doces',
        productId: null,
        event: 'opening',
        storageCondition: 'frozen',
      },
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Regra criada');
  });

  it('regra por produto lista só produtos e preparações ativos', async () => {
    const user = userEvent.setup();
    const { gateway } = fakeGateway([]);
    renderPanel(gateway);
    await screen.findByText(/Nenhuma regra cadastrada/);
    await user.click(screen.getByRole('button', { name: 'Nova regra' }));
    await user.selectOptions(screen.getByLabelText('Vale para'), 'product');
    expect(
      await screen.findByRole('option', { name: 'Creme de avelã' }),
    ).toBeInTheDocument();
  });

  it('libera uma versão exigindo nome do responsável técnico e referência, e declara que não é assinatura', async () => {
    const user = userEvent.setup();
    const { gateway, set } = fakeGateway([draftRule]);
    renderPanel(gateway);
    await screen.findByText(/Categoria Pastosos e doces/);
    await user.click(screen.getByText(/Versões \(1\)/));
    await user.click(screen.getByRole('button', { name: 'Liberar para uso' }));
    const form = screen.getByRole('form', { name: 'Liberação técnica' });
    expect(form).toHaveTextContent('Não é a assinatura da responsável técnica');
    const submit = screen
      .getAllByRole('button', { name: 'Liberar para uso' })
      .at(-1)!;
    expect(submit).toBeDisabled();
    await user.type(
      screen.getByLabelText('Nome do responsável técnico'),
      'Dra. Teste',
    );
    expect(submit).toBeDisabled();
    await user.type(
      screen.getByLabelText('Referência do documento técnico'),
      'Manual técnico rev. 3',
    );
    expect(submit).toBeEnabled();
    set([currentRule]);
    await user.click(submit);
    await waitFor(() => expect(gateway.release).toHaveBeenCalledTimes(1));
    expect(gateway.release).toHaveBeenCalledWith(ORG, expect.any(String), VER, {
      responsibleName: 'Dra. Teste',
      reference: 'Manual técnico rev. 3',
      registration: null,
      effectiveFrom: null,
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Nenhum registro existente foi alterado',
    );
  });

  it('mostra a recusa do banco e não perde a tela', async () => {
    const user = userEvent.setup();
    const { gateway } = fakeGateway([draftRule]);
    gateway.retire.mockRejectedValueOnce(
      new ExpiryRulesRejected(ACCESS_DENIED),
    );
    renderPanel(gateway);
    await screen.findByText(/Categoria Pastosos e doces/);
    await user.click(screen.getByRole('button', { name: 'Aposentar regra' }));
    await user.type(screen.getByLabelText(/^Motivo/), 'Procedimento revisado');
    await user.click(screen.getByRole('button', { name: 'Aposentar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(ACCESS_DENIED);
    expect(screen.getByText(/Categoria Pastosos e doces/)).toBeInTheDocument();
  });

  it('versão que segue o fabricante só é oferecida para a abertura e sem modo obrigatório', async () => {
    const user = userEvent.setup();
    const production: ExpiryRule = {
      ...draftRule,
      scope: 'general',
      category: null,
      event: 'production',
    };
    const { gateway } = fakeGateway([production]);
    renderPanel(gateway);
    await screen.findByText('Produção própria · resulta em Refrigerado');
    await user.click(screen.getByRole('button', { name: 'Nova versão' }));
    expect(
      screen.queryByRole('option', { name: /Seguir a validade do fabricante/ }),
    ).toBeNull();
    expect(
      screen.getByRole('option', { name: 'Automático, obrigatório' }),
    ).toBeInTheDocument();
  });

  it('falha ao carregar permite tentar de novo', async () => {
    const user = userEvent.setup();
    const { gateway } = fakeGateway([]);
    gateway.list.mockRejectedValueOnce(new Error('x'));
    renderPanel(gateway);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as regras.',
    );
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(
      await screen.findByText(/Nenhuma regra cadastrada/),
    ).toBeInTheDocument();
  });
});
