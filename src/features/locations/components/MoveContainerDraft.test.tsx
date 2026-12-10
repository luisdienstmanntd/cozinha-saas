import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnitDrafts } from '../../identity/application/useUnitDrafts';
import { MoveContainer } from './MoveContainer';
import type { LocationGateway } from '../application/locationGateway';

const scope = {
  organizationId: 'empresa-ficticia',
  establishmentId: 'unidade-ficticia',
};
const containerId = 'recipiente-ficticio';
const locationId = 'local-ficticio';
const gateway = {
  list: vi.fn().mockResolvedValue([
    {
      id: locationId,
      name: 'Câmara',
      condition: 'refrigerated',
      active: true,
    },
  ]),
  move: vi.fn().mockResolvedValue('movimento-ficticio'),
} as unknown as LocationGateway;
function Harness() {
  useUnitDrafts();
  const [open, setOpen] = useState(true);
  return (
    <div data-unit-draft-scope={scope.establishmentId}>
      {open && (
        <MoveContainer
          scope={scope}
          containerId={containerId}
          userId="pessoa-ficticia"
          gateway={gateway}
          loadMembers={() =>
            Promise.resolve([
              {
                user_id: 'pessoa-ficticia',
                display_name: 'Pessoa',
                role: 'owner',
              },
            ])
          }
          current={undefined}
          onMoved={() => setOpen(false)}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.restoreAllMocks());
describe('rascunho de mudança de local', () => {
  it('confirma antes de descartar um local selecionado e preserva ao recusar', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Novo local')).toHaveValue(locationId);
    expect(gateway.move).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
  it('fecha sem aviso quando intacto, mesmo após carregar pessoas e locais', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness />);
    await screen.findByRole('option', { name: 'Pessoa' });
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Novo local')).not.toBeInTheDocument();
  });
  it('descarta ao confirmar sem transferir e sem deixar aviso', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText('Novo local')).not.toBeInTheDocument();
    expect(gateway.move).not.toHaveBeenCalled();
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(true);
  });
  it('voltar ao valor inicial permite cancelar sem aviso', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.selectOptions(screen.getByLabelText('Novo local'), '');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).not.toHaveBeenCalled();
  });
  it('sucesso limpa o rastreamento antes de desmontar', async () => {
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Registrar local' }),
    );
    expect(gateway.move).toHaveBeenCalledOnce();
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(true);
  });
  it('desmontagem e outro recipiente não herdam o rascunho anterior', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    function Switch() {
      useUnitDrafts();
      const [current, setCurrent] = useState('recipiente-A');
      return (
        <div data-unit-draft-scope={scope.establishmentId}>
          <button onClick={() => setCurrent('recipiente-B')}>
            Outro recipiente
          </button>
          <MoveContainer
            key={current}
            scope={scope}
            containerId={current}
            userId="pessoa-ficticia"
            gateway={gateway}
            loadMembers={() =>
              Promise.resolve([
                {
                  user_id: 'pessoa-ficticia',
                  display_name: 'Pessoa',
                  role: 'owner',
                },
              ])
            }
            current={undefined}
            onMoved={() => {}}
            onClose={() => {}}
          />
        </div>
      );
    }
    render(<Switch />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Outro recipiente' }),
    );
    await screen.findByRole('option', { name: /Câmara/ });
    expect(screen.getByLabelText('Novo local')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(true);
  });
  it('nome de exibição salvo não deixa aviso de rascunho', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    let named = false;
    function NameHarness() {
      useUnitDrafts();
      const [open, setOpen] = useState(true);
      return (
        <div data-unit-draft-scope={scope.establishmentId}>
          {open && (
            <MoveContainer
              scope={scope}
              containerId={containerId}
              userId="pessoa-ficticia"
              gateway={gateway}
              loadMembers={() =>
                Promise.resolve([
                  {
                    user_id: 'pessoa-ficticia',
                    display_name: named ? 'Pessoa' : null,
                    role: 'owner',
                  },
                ])
              }
              setDisplayName={async () => {
                named = true;
                return 'Pessoa';
              }}
              current={undefined}
              onMoved={() => setOpen(false)}
              onClose={() => setOpen(false)}
            />
          )}
        </div>
      );
    }
    render(<NameHarness />);
    await userEvent.type(
      await screen.findByLabelText(/Seu nome de exibição/),
      'Pessoa',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Definir nome' }));
    await screen.findByRole('option', { name: 'Pessoa' });
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Novo local')).not.toBeInTheDocument();
  });
  it('não permite cancelar enquanto a transferência está pendente', async () => {
    let finish!: (value: string) => void;
    vi.mocked(gateway.move).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Registrar local' }),
    );
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    expect(cancel).toBeDisabled();
    await userEvent.click(cancel);
    expect(screen.getByLabelText('Novo local')).toHaveValue(locationId);
    expect(gateway.move).toHaveBeenCalledOnce();
    await act(async () => finish('movimento-ficticio'));
  });
  it('resposta após desmontagem não limpa rascunho novo nem chama retorno antigo', async () => {
    let finish!: (value: string) => void;
    vi.mocked(gateway.move).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const moved = vi.fn();
    function Switch() {
      useUnitDrafts();
      const [generation, setGeneration] = useState(0);
      return (
        <div data-unit-draft-scope={scope.establishmentId}>
          <button onClick={() => setGeneration((v) => v + 1)}>
            Trocar formulário
          </button>
          <MoveContainer
            key={generation}
            scope={scope}
            containerId={containerId}
            userId="pessoa-ficticia"
            gateway={gateway}
            loadMembers={() =>
              Promise.resolve([
                {
                  user_id: 'pessoa-ficticia',
                  display_name: 'Pessoa',
                  role: 'owner',
                },
              ])
            }
            current={undefined}
            onMoved={moved}
            onClose={() => {}}
          />
        </div>
      );
    }
    render(<Switch />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Registrar local' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Trocar formulário' }),
    );
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await act(async () => finish('movimento-ficticio'));
    expect(moved).not.toHaveBeenCalled();
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(false);
  });
  it('falha mantém dados e reenvia a mesma intenção', async () => {
    vi.mocked(gateway.move)
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce('ok');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(
      screen.getByLabelText('Novo local'),
      locationId,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Registrar local' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('rede');
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Novo local')).toHaveValue(locationId);
    await userEvent.click(
      screen.getByRole('button', { name: 'Registrar local' }),
    );
    expect(vi.mocked(gateway.move).mock.calls[1]![1].intentId).toBe(
      vi.mocked(gateway.move).mock.calls[0]![1].intentId,
    );
  });
});
