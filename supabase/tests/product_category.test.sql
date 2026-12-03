-- D-082: categoria do produto e da preparação própria. Só o proprietário ativo da própria empresa define
-- ou troca; lista fechada; toda troca é auditada em entity_changes. Dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Esquema e permissões ------------------------------------------------------------------------------
select has_column('public', 'products', 'category', 'produto tem categoria');
select col_is_null('public', 'products', 'category', 'sem categoria é permitido (cadastros antigos)');
select col_hasnt_default('public', 'products', 'category', 'categoria não tem valor padrão');
select ok(not has_column_privilege('authenticated', 'public.products', 'category', 'INSERT'),
  'o cliente não grava a categoria direto no cadastro');
select ok(not has_column_privilege('authenticated', 'public.products', 'category', 'UPDATE'),
  'trocar a categoria só pela função autorizada');
select ok(has_column_privilege('authenticated', 'public.products', 'category', 'SELECT'),
  'a categoria é lida com o produto');
select ok((select not prosecdef from pg_proc where oid = 'public.set_product_category(uuid,uuid,uuid,text)'::regprocedure),
  'set_product_category público é SECURITY INVOKER');
select ok(not has_function_privilege('anon', 'public.set_product_category(uuid,uuid,uuid,text)', 'execute'),
  'anon não define categoria');
select ok(not has_function_privilege('anon', 'private.log_product_category()', 'execute'),
  'a função do gatilho não é chamável');

insert into auth.users(id) values
 ('c1000000-0000-4000-8000-000000000001'),('c1000000-0000-4000-8000-000000000002'),
 ('c1000000-0000-4000-8000-000000000003'),('c1000000-0000-4000-8000-000000000004');
insert into organizations(id,name) values
 ('c2000000-0000-4000-8000-00000000000a','A'),('c2000000-0000-4000-8000-00000000000b','B');
insert into establishments(id,organization_id,name,timezone) values
 ('c3000000-0000-4000-8000-0000000000a1','c2000000-0000-4000-8000-00000000000a','Cozinha','America/Sao_Paulo'),
 ('c3000000-0000-4000-8000-0000000000a2','c2000000-0000-4000-8000-00000000000a','Filial','America/Sao_Paulo'),
 ('c3000000-0000-4000-8000-0000000000b1','c2000000-0000-4000-8000-00000000000b','UB','America/Sao_Paulo');
insert into memberships(organization_id,user_id,role,display_name,revoked_at) values
 ('c2000000-0000-4000-8000-00000000000a','c1000000-0000-4000-8000-000000000001','owner','Dona Maria',null),
 ('c2000000-0000-4000-8000-00000000000a','c1000000-0000-4000-8000-000000000002','member','Ana Souza',null),
 ('c2000000-0000-4000-8000-00000000000b','c1000000-0000-4000-8000-000000000003','owner','Outra',null),
 ('c2000000-0000-4000-8000-00000000000a','c1000000-0000-4000-8000-000000000004','owner','Revogada',now());
insert into products(id,organization_id,establishment_id,name,unit,storage_condition,kind) values
 ('c4000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Filé de tilápia','kg','frozen','product'),
 ('c4000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Molho de tomate','l','refrigerated','preparation'),
 ('c4000000-0000-4000-8000-0000000000b1','c2000000-0000-4000-8000-00000000000b','c3000000-0000-4000-8000-0000000000b1','Manteiga','kg','refrigerated','product');

select throws_ok($$insert into products(organization_id,establishment_id,name,unit,category)
  values ('c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','X','kg','doces')$$,
  '23514', null, 'categoria fora da lista é recusada pelo banco');

set local role authenticated;
create function pg_temp.as_user(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.cat(p_product uuid, p_category text,
  p_est uuid default 'c3000000-0000-4000-8000-0000000000a1') returns text language sql as $$
  select public.set_product_category('c2000000-0000-4000-8000-00000000000a', p_est, p_product, p_category)
$$;
create function pg_temp.changes() returns int language sql stable as $$
  select count(*)::int from public.entity_changes where entity = 'product' and field = 'category'
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- 1) Quem define: só o proprietário ativo da empresa ---------------------------------------------------
select pg_temp.as_user('c1000000-0000-4000-8000-000000000002');
select throws_ok($$select pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'peixes')$$, '42501', 'Acesso negado.', 'colaborador não define categoria');
select throws_ok($$update public.products set category = 'peixes' where id = 'c4000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'nem por UPDATE direto');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000003');
select throws_ok($$select pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'peixes')$$, '42501', 'Acesso negado.', 'proprietário de outra empresa não define');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000004');
select throws_ok($$select pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'peixes')$$, '42501', 'Acesso negado.', 'proprietário revogado não define');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000001');
select throws_ok($$select public.set_product_category('c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','c4000000-0000-4000-8000-0000000000b1','outros')$$,
  '23503', 'Produto não encontrado.', 'produto de outra empresa é tratado como inexistente');
select throws_ok($$select pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'peixes', 'c3000000-0000-4000-8000-0000000000a2')$$,
  '23503', 'Produto não encontrado.', 'produto de outra unidade da mesma empresa não é alcançado');
select throws_ok($$select pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'doces')$$, '22023', 'Categoria inválida.', 'categoria fora da lista');
select throws_ok($$select pg_temp.cat(null, 'peixes')$$, '22023', 'Categoria inválida.', 'produto nulo');
select is(pg_temp.changes(), 0, 'recusas não gravam auditoria');

-- 2) Definir, trocar e limpar -----------------------------------------------------------------------------
select is(pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'peixes'), 'peixes', 'proprietário define a categoria');
select is((select category from public.products where id = 'c4000000-0000-4000-8000-000000000001'), 'peixes', 'a categoria vale');
select is(pg_temp.changes(), 1, 'a definição é auditada');
select is((select row(old_value, new_value, changed_by::text, establishment_id::text)::text from public.entity_changes
            where entity = 'product' and field = 'category'),
  row(null, 'peixes', 'c1000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-0000000000a1')::text,
  'auditoria guarda o valor anterior (vazio), o novo, quem e a unidade');
select is(pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'peixes'), 'peixes', 'repetir é idempotente');
select is(pg_temp.changes(), 1, 'repetir não grava auditoria');
select is(pg_temp.cat('c4000000-0000-4000-8000-000000000001', 'outros'), 'outros', 'a categoria pode ser trocada');
select is(pg_temp.cat('c4000000-0000-4000-8000-000000000001', null), null, 'e pode voltar a "sem categoria"');
select is(pg_temp.changes(), 3, 'cada troca é auditada');
select is(pg_temp.cat('c4000000-0000-4000-8000-000000000002', 'molhos'), 'molhos', 'preparação própria também tem categoria');
select is((select row(name, unit, kind, storage_condition, archived_at)::text from public.products where id = 'c4000000-0000-4000-8000-000000000002'),
  row('Molho de tomate', 'l', 'preparation', 'refrigerated', null::timestamptz)::text,
  'categoria não muda nome, unidade, tipo, conservação nem situação');

-- 3) Auditoria por qualquer caminho de escrita --------------------------------------------------------------
reset role;
update public.products set category = 'carnes' where id = 'c4000000-0000-4000-8000-0000000000b1';
select is((select new_value from public.entity_changes where entity = 'product' and field = 'category'
            and entity_id = 'c4000000-0000-4000-8000-0000000000b1'), 'carnes',
  'trocar por fora da função também é auditado');

select * from finish();
rollback;
