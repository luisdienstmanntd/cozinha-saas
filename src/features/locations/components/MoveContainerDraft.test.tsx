import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useUnitDrafts } from '../../identity/application/useUnitDrafts';
import { MoveContainer } from './MoveContainer';
import type { LocationGateway } from '../application/locationGateway';

const scope = { organizationId: 'empresa-ficticia', establishmentId: 'unidade-ficticia' };
const containerId = 'recipiente-ficticio';
const locationId = 'local-ficticio';
const gateway = {
  list: vi.fn().mockResolvedValue([{ id: locationId, name: 'Câmara', condition: 'refrigerated', active: true }]),
  move: vi.fn().mockResolvedValue('movimento-ficticio'),
} as unknown as LocationGateway;
function Harness() {
  useUnitDrafts();
  const [open, setOpen] = useState(true);
  return <div data-unit-draft-scope={scope.establishmentId}>{open && <MoveContainer scope={scope} containerId={containerId} userId="pessoa-ficticia" gateway={gateway} loadMembers={() => Promise.resolve([{ user_id: 'pessoa-ficticia', display_name: 'Pessoa', role: 'owner' }])} current={undefined} onMoved={() => setOpen(false)} onClose={() => setOpen(false)} />}</div>;
}

describe('rascunho de mudança de local', () => {
  it('confirma antes de descartar um local selecionado e preserva ao recusar', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness />);
    await screen.findByRole('option', { name: /Câmara/ });
    await userEvent.selectOptions(screen.getByLabelText('Novo local'), locationId);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Novo local')).toHaveValue(locationId);
    expect(gateway.move).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});
