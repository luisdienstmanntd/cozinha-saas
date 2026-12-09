// D-085 / M0: guarda do inventário de validade em todo src/. Se um arquivo novo de src/ passar a ler a
// validade do legado (ou um deixar de ler), este teste falha até docs/INVENTARIO_VALIDADE_M0.md ser revisto.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { URL, fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const inventario = readFileSync(
  join(root, 'docs/INVENTARIO_VALIDADE_M0.md'),
  'utf8',
);

const esperados = [
  'features/batches/components/BatchPanel.tsx',
  'features/batches/data/supabaseBatches.ts',
  'features/batches/data/supabaseContainers.ts',
  'features/batches/domain/batch.ts',
  'features/batches/domain/container.ts',
  'features/batches/domain/expiryFilter.ts',
  'features/batches/domain/expiryStatus.ts',
  'features/handling/components/HandlingForm.tsx',
  'features/handling/data/supabaseHandling.ts',
  'features/handling/domain/family.ts',
  'features/handling/domain/handling.ts',
  'features/history/data/supabaseHistory.ts',
  'features/labels/application/labelContent.ts',
  'features/labels/components/LabelDirectory.tsx',
  'features/labels/components/LabelView.tsx',
  'features/labels/data/supabaseLabels.ts',
  'features/labels/domain/label.ts',
  'features/overview/components/OperationsOverview.tsx',
  'features/pending/application/trackGateways.ts',
  'features/production/components/ProductionPanel.tsx',
  'features/production/data/supabaseProduction.ts',
  'features/production/domain/production.ts',
  'test/fakeContainers.ts',
];

function arquivos(dir) {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

test('arquivos de src/ que leem a validade coincidem com o inventário', () => {
  const lidos = arquivos(join(root, 'src'))
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f))
    .filter((f) =>
      /expiryDate|expiry_date|expiresAt/.test(readFileSync(f, 'utf8')),
    )
    .map((f) => relative(join(root, 'src'), f).split(sep).join('/'))
    .sort();
  assert.deepEqual(lidos, esperados);
});

test('cada arquivo inventariado aparece no documento de inventário', () => {
  for (const arquivo of esperados) {
    assert.ok(
      inventario.includes(arquivo.replace(/^features\//, '')),
      `faltou no inventário: ${arquivo}`,
    );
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
