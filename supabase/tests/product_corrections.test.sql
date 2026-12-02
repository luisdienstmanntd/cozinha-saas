-- Fatia D da auditoria do PR #79 (D-080): renomear, arquivar e reativar produto e preparação própria.
-- Só o proprietário ativo da própria empresa; tudo auditado em entity_changes; arquivar não apaga nada e
-- só recusa recebimento e produção NOVOS. Dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Esquema e permissões ------------------------------------------------------------------------------
select has_column('public', 'products', 'archived_at', 'produto tem situação (arquivado em)');
select col_is_null('public', 'products', 'archived_at', 'sem data de arquivamento, o produto está ativo');
select ok(not has_column_privilege('authenticated', 'public.products', 'archived_at', 'INSERT'),
  'o cadastro não nasce arquivado pelo cliente');
select ok(not has_column_privilege('authenticated', 'public.products', 'archived_at', 'UPDATE'),
  'arquivar só pela função autorizada');
select ok(not has_column_privilege('authenticated', 'public.products', 'name', 'UPDATE'),
  'renomear só pela função autorizada');
select ok(not has_column_privilege('service_role', 'public.products', 'name', 'UPDATE'),
  'nem o service_role renomeia direto');
select ok((select not prosecdef from pg_proc where oid = 'public.rename_product(uuid,uuid,uuid,text)'::regprocedure),
  'rename_product público é SECURITY INVOKER');
select ok((select not prosecdef from pg_proc where oid = 'public.set_product_archived(uuid,uuid,uuid,boolean)'::regprocedure),
  'set_product_archived público é SECURITY INVOKER');
select ok(not has_function_privilege('anon', 'public.rename_product(uuid,uuid,uuid,text)', 'execute'), 'anon não renomeia');
select ok(not has_function_privilege('anon', 'public.set_product_archived(uuid,uuid,uuid,boolean)', 'execute'), 'anon não arquiva');

insert into auth.users(id) values
 ('e1000000-0000-4000-8000-000000000001'),('e1000000-0000-4000-8000-000000000002'),
 ('e1000000-0000-4000-8000-000000000003'),('e1000000-0000-4000-8000-000000000004');
insert into organizations(id,name) values
 ('e2000000-0000-4000-8000-00000000000a','A'),('e2000000-0000-4000-8000-00000000000b','B');
insert into establishments(id,organization_id,name,timezone) values
 ('e3000000-0000-4000-8000-0000000000a1','e2000000-0000-4000-8000-00000000000a','Cozinha','America/Sao_Paulo'),
 ('e3000000-0000-4000-8000-0000000000a2','e2000000-0000-4000-8000-00000000000a','Filial','America/Sao_Paulo'),
 ('e3000000-0000-4000-8000-0000000000b1','e2000000-0000-4000-8000-00000000000b','UB','America/Sao_Paulo');
insert into memberships(organization_id,user_id,role,display_name,revoked_at) values
 ('e2000000-0000-4000-8000-00000000000a','e1000000-0000-4000-8000-000000000001','owner','Dona Maria',null),
 ('e2000000-0000-4000-8000-00000000000a','e1000000-0000-4000-8000-000000000002','member','Ana Souza',null),
 ('e2000000-0000-4000-8000-00000000000b','e1000000-0000-4000-8000-000000000003','owner','Outra',null),
 ('e2000000-0000-4000-8000-00000000000a','e1000000-0000-4000-8000-000000000004','owner','Revogada',now());
insert into products(id,organization_id,establishment_id,name,unit,storage_condition,kind) values
 ('e4000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','Arros','kg','ambient','product'),
 ('e4000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','Feijão','kg','ambient','product'),
 ('e4000000-0000-4000-8000-000000000003','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','Caldo de legumes','l','refrigerated','preparation'),
 ('e4000000-0000-4000-8000-0000000000b1','e2000000-0000-4000-8000-00000000000b','e3000000-0000-4000-8000-0000000000b1','Manteiga','kg','refrigerated','product');
insert into suppliers(id,organization_id,establishment_id,name) values
 ('e5000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','FA');

set local role authenticated;
create function pg_temp.as_user(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.ren(p_product uuid, p_name text,
  p_est uuid default 'e3000000-0000-4000-8000-0000000000a1') returns text language sql as $$
  select public.rename_product('e2000000-0000-4000-8000-00000000000a', p_est, p_product, p_name)
$$;
create function pg_temp.arch(p_product uuid, p_archived boolean) returns timestamptz language sql as $$
  select public.set_product_archived('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1', p_product, p_archived)
$$;
create function pg_temp.rcv(p_intent uuid, p_product uuid default 'e4000000-0000-4000-8000-000000000001') returns uuid language sql as $$
  select public.receive_batch('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1', p_product,
    'e5000000-0000-4000-8000-000000000001', 'L-' || left(p_intent::text, 8), 5, current_date + 10, 'original', current_date + 10,
    'ambient', 'not_required', null, null, p_intent)
$$;
create function pg_temp.produce(p_intent uuid) returns uuid language sql as $$
  select public.register_production('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1',
    'e4000000-0000-4000-8000-000000000003', 3, ((now() at time zone 'America/Sao_Paulo')::date + 3), now(),
    'e1000000-0000-4000-8000-000000000001', null, null, p_intent)
$$;
create function pg_temp.changes(p_field text) returns int language sql stable as $$
  select count(*)::int from public.entity_changes where entity = 'product' and field = p_field
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- 1) Quem corrige: só o proprietário ativo da empresa --------------------------------------------------
select pg_temp.as_user('e1000000-0000-4000-8000-000000000002');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'Arroz')$$, '42501', 'Acesso negado.', 'colaborador não renomeia');
select throws_ok($$select pg_temp.arch('e4000000-0000-4000-8000-000000000001', true)$$, '42501', 'Acesso negado.', 'colaborador não arquiva');
select pg_temp.as_user('e1000000-0000-4000-8000-000000000003');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'Arroz')$$, '42501', 'Acesso negado.', 'proprietário de outra empresa não renomeia');
select throws_ok($$select pg_temp.arch('e4000000-0000-4000-8000-000000000001', true)$$, '42501', 'Acesso negado.', 'proprietário de outra empresa não arquiva');
select pg_temp.as_user('e1000000-0000-4000-8000-000000000004');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'Arroz')$$, '42501', 'Acesso negado.', 'proprietário revogado não renomeia');
select throws_ok($$select pg_temp.arch('e4000000-0000-4000-8000-000000000001', true)$$, '42501', 'Acesso negado.', 'proprietário revogado não arquiva');
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
-- O proprietário da empresa A não alcança o produto da empresa B nem pelo identificador.
select throws_ok($$select public.rename_product('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','e4000000-0000-4000-8000-0000000000b1','X')$$,
  '23503', 'Produto não encontrado.', 'produto de outra empresa é tratado como inexistente');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'Arroz', 'e3000000-0000-4000-8000-0000000000a2')$$,
  '23503', 'Produto não encontrado.', 'produto de outra unidade da mesma empresa não é alcançado por esta unidade');
select is((select name from public.products where id = 'e4000000-0000-4000-8000-0000000000b1'), null,
  'o proprietário de A nem enxerga o produto de B (RLS)');
select is(pg_temp.changes('name') + pg_temp.changes('status'), 0, 'recusas não gravam auditoria');

-- 2) Renomear ------------------------------------------------------------------------------------------
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', '   ')$$, '22023', 'Informe um nome de 1 a 120 caracteres.', 'nome vazio');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', null)$$, '22023', 'Informe um nome de 1 a 120 caracteres.', 'nome nulo');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', repeat('a', 121))$$, '22023', 'Informe um nome de 1 a 120 caracteres.', 'nome longo demais');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'FEIJÃO')$$, '23505',
  'Já existe um cadastro com esse nome nesta unidade (inclusive entre os arquivados).', 'nome repetido na unidade, sem diferenciar maiúsculas');
select is(pg_temp.ren('e4000000-0000-4000-8000-000000000001', '  Arroz  '), 'Arroz', 'renomeia e tira espaços das pontas');
select is((select name from public.products where id = 'e4000000-0000-4000-8000-000000000001'), 'Arroz', 'o nome novo vale');
select is(pg_temp.changes('name'), 1, 'a troca de nome é auditada uma vez');
select is((select row(old_value, new_value, changed_by::text, establishment_id::text)::text from public.entity_changes where entity = 'product' and field = 'name'),
  row('Arros', 'Arroz', 'e1000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-0000000000a1')::text,
  'auditoria guarda o nome anterior, o novo, quem e a unidade');
select is(pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'Arroz'), 'Arroz', 'repetir o mesmo nome é idempotente');
select is(pg_temp.changes('name'), 1, 'repetir o mesmo nome não grava auditoria');
select is(pg_temp.ren('e4000000-0000-4000-8000-000000000003', 'Caldo de legumes caseiro'), 'Caldo de legumes caseiro', 'preparação própria também é renomeada');
select is((select row(unit, kind, storage_condition)::text from public.products where id = 'e4000000-0000-4000-8000-000000000003'),
  row('l', 'preparation', 'refrigerated')::text, 'renomear não muda unidade, tipo nem conservação');

-- 3) Arquivar não apaga nada e recusa recebimento e produção novos -------------------------------------
select isnt(pg_temp.rcv('e7000000-0000-4000-8000-000000000001'), null, 'produto ativo recebe');
select isnt(pg_temp.produce('e7000000-0000-4000-8000-000000000002'), null, 'preparação ativa produz');
select isnt(pg_temp.arch('e4000000-0000-4000-8000-000000000001', true), null, 'arquivar devolve a data');
select isnt(pg_temp.arch('e4000000-0000-4000-8000-000000000003', true), null, 'preparação também é arquivada');
select is(pg_temp.changes('status'), 2, 'cada arquivamento é auditado');
select is((select row(old_value, new_value)::text from public.entity_changes where entity = 'product' and field = 'status'
            and entity_id = 'e4000000-0000-4000-8000-000000000001'),
  row('active', 'archived')::text, 'auditoria registra de ativo para arquivado');
select is((select archived_at from public.products where id = 'e4000000-0000-4000-8000-000000000001'),
  pg_temp.arch('e4000000-0000-4000-8000-000000000001', true), 'arquivar de novo mantém a data original');
select is(pg_temp.changes('status'), 2, 'arquivar de novo não grava auditoria');
select throws_ok($$select pg_temp.rcv('e7000000-0000-4000-8000-000000000003')$$, '22023',
  'Este produto está arquivado e não aceita recebimento nem produção novos. Reative-o em Cadastros.', 'arquivado não recebe');
select throws_ok($$select pg_temp.produce('e7000000-0000-4000-8000-000000000004')$$, '22023',
  'Este produto está arquivado e não aceita recebimento nem produção novos. Reative-o em Cadastros.', 'preparação arquivada não produz');
select is(pg_temp.rcv('e7000000-0000-4000-8000-000000000001'),
  (select id from public.batch_receipts where intent_id = 'e7000000-0000-4000-8000-000000000001'),
  'repetir um recebimento já gravado devolve o mesmo lote');
select is(pg_temp.produce('e7000000-0000-4000-8000-000000000002'),
  (select id from public.batch_receipts where intent_id = 'e7000000-0000-4000-8000-000000000002'),
  'repetir uma produção já gravada devolve o mesmo lote');
select is((select count(*)::int from public.batch_receipts where organization_id = 'e2000000-0000-4000-8000-00000000000a'), 2,
  'nenhum lote foi apagado nem criado pelo arquivamento');
select is((select count(*)::int from public.containers c join public.container_balances b on b.container_id = c.id
            where c.establishment_id = 'e3000000-0000-4000-8000-0000000000a1' and b.balance > 0), 2,
  'recipientes e saldos do que já está na cozinha continuam');
select isnt(public.record_container_movement('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1',
    (select c.id from public.containers c join public.batch_receipts r on r.id = c.batch_id
      where r.intent_id = 'e7000000-0000-4000-8000-000000000001' and c.kind = 'integral'),
    'consumption', 1, null, 'e7000000-0000-4000-8000-000000000009'), null,
  'o saldo de um produto arquivado continua podendo ser consumido');
select is(pg_temp.ren('e4000000-0000-4000-8000-000000000001', 'Arroz branco'), 'Arroz branco', 'arquivado também pode ser renomeado');
select throws_ok($$select pg_temp.ren('e4000000-0000-4000-8000-000000000002', 'arroz BRANCO')$$, '23505',
  'Já existe um cadastro com esse nome nesta unidade (inclusive entre os arquivados).', 'o nome do arquivado continua reservado');

-- 4) Reativar -----------------------------------------------------------------------------------------
select is(pg_temp.arch('e4000000-0000-4000-8000-000000000001', false), null, 'reativar devolve nulo');
select is(pg_temp.changes('status'), 3, 'a reativação é auditada');
-- As duas mudanças de situação deste produto saem na mesma transação (mesmo changed_at) e o id é
-- aleatório: não existe "a última" por ordenação. Conferimos o conjunto exato de transições.
select is((select array_agg(row(old_value, new_value)::text order by old_value) from public.entity_changes
            where entity = 'product' and field = 'status' and entity_id = 'e4000000-0000-4000-8000-000000000001'),
  array[row('active', 'archived')::text, row('archived', 'active')::text],
  'auditoria registra de arquivado para ativo');
select is(pg_temp.arch('e4000000-0000-4000-8000-000000000002', false), null, 'reativar um ativo não muda nada');
select is(pg_temp.changes('status'), 3, 'reativar um ativo não grava auditoria');
select isnt(pg_temp.rcv('e7000000-0000-4000-8000-000000000005'), null, 'reativado volta a receber');
select throws_ok($$select public.set_product_archived('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1',
  'e4000000-0000-4000-8000-000000000002', null)$$, '22023', 'Dados inválidos.', 'pedido sem decisão é recusado');
select throws_ok($$select pg_temp.arch(gen_random_uuid(), true)$$, '23503', 'Produto não encontrado.', 'produto inexistente');

-- 5) Auditoria append-only também aqui ------------------------------------------------------------------
select throws_ok($$delete from public.entity_changes where entity = 'product'$$, '42501', null, 'cliente não apaga a auditoria');

-- 6) Caminho direto do banco: o gatilho vale mesmo sem a função -------------------------------------------
reset role;
update public.products set archived_at = now() where id = 'e4000000-0000-4000-8000-000000000002';
select throws_ok($$insert into public.batch_receipts(organization_id,establishment_id,product_id,supplier_id,intent_id,source_code,quantity,unit,
    expiry_date,expiry_origin,original_expiry_date,storage_condition,temperature_status,timezone,created_by)
  values ('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','e4000000-0000-4000-8000-000000000002',
    'e5000000-0000-4000-8000-000000000001','e7000000-0000-4000-8000-000000000006','L-X',1,'kg',current_date+5,'original',current_date+5,
    'ambient','not_required','America/Sao_Paulo','e1000000-0000-4000-8000-000000000001')$$,
  '22023', null, 'nenhum caminho grava lote novo de produto arquivado');
select is((select new_value from public.entity_changes where entity = 'product' and field = 'status'
            and entity_id = 'e4000000-0000-4000-8000-000000000002'), 'archived',
  'arquivar por fora da função também é auditado');

select * from finish();
rollback;
