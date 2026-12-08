// D-085 / M0: guarda do inventário de validade na interface. Se um arquivo novo de src/ passar a ler a
// validade do legado (ou um deixar de ler), este teste falha até docs/INVENTARIO_VALIDADE_M0.md ser revisto.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { URL } from 'node:url';

const root = new URL('../../', import.meta.url).pathname;
const inventario = readFileSync(
  join(root, 'docs/INVENTARIO_VALIDADE_M0.md'),
  'utf8',
);

const esperados = [
  'batches/components/BatchPanel.tsx',
  'batches/data/supabaseBatches.ts',
  'batches/data/supabaseContainers.ts',
  'batches/domain/batch.ts',
  'batches/domain/container.ts',
  'batches/domain/expiryFilter.ts',
  'batches/domain/expiryStatus.ts',
  'handling/components/HandlingForm.tsx',
  'handling/data/supabaseHandling.ts',
  'handling/domain/family.ts',
  'handling/domain/handling.ts',
  'history/data/supabaseHistory.ts',
  'labels/application/labelContent.ts',
  'labels/components/LabelDirectory.tsx',
  'labels/components/LabelView.tsx',
  'labels/data/supabaseLabels.ts',
  'labels/domain/label.ts',
  'overview/components/OperationsOverview.tsx',
  'pending/application/trackGateways.ts',
  'production/components/ProductionPanel.tsx',
  'production/data/supabaseProduction.ts',
  'production/domain/production.ts',
];

function arquivos(dir) {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

test('arquivos de src/features que leem a validade coincidem com o inventário', () => {
  const lidos = arquivos(join(root, 'src/features'))
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f))
    .filter((f) =>
      /expiryDate|expiry_date|expiresAt/.test(readFileSync(f, 'utf8')),
    )
    .map((f) => relative(join(root, 'src/features'), f).split(sep).join('/'))
    .sort();
  assert.deepEqual(lidos, esperados);
});

test('cada arquivo inventariado aparece no documento de inventário', () => {
  for (const arquivo of esperados) {
    assert.ok(inventario.includes(arquivo), `faltou no inventário: ${arquivo}`);
  }
});

test('cada função inventariada de banco aparece no documento de inventário', () => {
  for (const nome of [
    'receive_batch_core',
    'register_production',
    'handle_container',
    'apply_stock_exit',
    'prepare_container',
    'init_container_balance',
    'container_balance_problems',
    'stock_conservation_problems',
    'list_containers',
    'container_expiry_summary',
    'pilot_metrics',
  ]) {
    assert.ok(inventario.includes(nome), `faltou no inventário: ${nome}`);
  }
});
