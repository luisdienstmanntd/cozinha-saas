import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout, clearTimeout } from 'node:timers';
import { withCatalogFixture } from '../../scripts/catalog-fixture.mjs';
import { checked } from '../../scripts/local-supabase.mjs';

test('recebimento concorrente preserva nome histórico do fornecedor', async () => {
  const names = execFileSync(
    'docker',
    ['ps', '--format', '{{.Names}}', '--filter', 'name=supabase_db_'],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')
    .filter(Boolean);
  assert.equal(names.length, 1, 'esperado exatamente um banco Supabase local');
  await withCatalogFixture(async ({ client, users, scopeA }) => {
    const owner = client();
    checked(
      await owner.auth.signInWithPassword({
        email: users[0].email,
        password: users[0].password,
      }),
    );
    const supplier = checked(
      await owner
        .from('suppliers')
        .insert({ ...scopeA, name: 'Origem fictícia' })
        .select('id')
        .single(),
    );
    const product = checked(
      await owner
        .from('products')
        .insert({ ...scopeA, name: 'Produto fictício', unit: 'kg' })
        .select('id')
        .single(),
    );
    checked(
      await owner.rpc('set_product_storage_condition', {
        p_organization_id: scopeA.organization_id,
        p_establishment_id: scopeA.establishment_id,
        p_product_id: product.id,
        p_storage_condition: 'ambient',
      }),
    );
    const args = [
      'exec',
      '-i',
      names[0],
      'psql',
      '-U',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-X',
      '-q',
      '-t',
      '-A',
    ];
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let errors = '';
    child.stderr.on('data', (chunk) => {
      errors += chunk;
    });
    const closed = new Promise((resolve) => child.on('close', resolve));
    const ready = new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(
        () =>
          reject(new Error('Recebimento concorrente não sinalizou início.')),
        10000,
      );
      child.stdout.on('data', (chunk) => {
        output += chunk;
        if (output.includes('RECEBIMENTO_PRONTO')) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) {
          clearTimeout(timer);
          reject(new Error('Recebimento concorrente falhou.'));
        }
      });
    });
    const scope = {
      p_organization_id: scopeA.organization_id,
      p_establishment_id: scopeA.establishment_id,
      p_supplier_id: supplier.id,
    };
    child.stdin.end(
      `begin; select set_config('request.jwt.claims','{"sub":"${users[0].id}","role":"authenticated"}',false); set role authenticated; select public.receive_batch('${scopeA.organization_id}','${scopeA.establishment_id}','${product.id}','${supplier.id}','LOTE-FICTICIO',1,'2030-01-01','original','2030-01-01','ambient','not_required',null,null,'${randomUUID()}'); select 'RECEBIMENTO_PRONTO'; select pg_sleep(3); commit;`,
    );
    await ready;
    const started = Date.now();
    const result = await owner.rpc('edit_supplier', {
      ...scope,
      p_name: 'Nome alterado',
      p_email: null,
      p_contact: null,
    });
    assert.equal(await closed, 0, errors);
    assert.equal(result.error?.code, '22023');
    assert.ok(
      Date.now() - started > 1000,
      'edição deve esperar o recebimento confirmar',
    );
    assert.equal(
      checked(
        await owner
          .from('suppliers')
          .select('name')
          .eq('id', supplier.id)
          .single(),
      ).name,
      'Origem fictícia',
    );
    assert.equal(
      checked(
        await owner
          .from('batch_receipts')
          .select('id')
          .eq('supplier_id', supplier.id),
      ).length,
      1,
    );
  });
});
