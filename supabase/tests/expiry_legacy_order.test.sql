-- D-085 / M0: caracteriza a ORDEM e a paginação atuais por validade (date, container_id), inclusive com datas
-- iguais, e os baldes de container_expiry_summary. A M1b só pode trocar o predicado se isto continuar valendo
-- para o legado. Datas relativas à data de hoje no fuso da unidade. Dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users(id) values ('f1000000-0000-4000-8000-000000000001');
insert into organizations(id,name) values ('f2000000-0000-4000-8000-00000000000a','A');
insert into establishments(id,organization_id,name,timezone) values
 ('f3000000-0000-4000-8000-0000000000a1','f2000000-0000-4000-8000-00000000000a','SP','America/Sao_Paulo');
insert into memberships(organization_id,user_id,role,display_name) values
 ('f2000000-0000-4000-8000-00000000000a','f1000000-0000-4000-8000-000000000001','owner','Dona');
insert into products(id,organization_id,establishment_id,name,unit,storage_condition) values
 ('f4000000-0000-4000-8000-0000000000a1','f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1','Arroz','kg','ambient');
insert into suppliers(id,organization_id,establishment_id,name) values
 ('f5000000-0000-4000-8000-0000000000a1','f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1','F');

select (now() at time zone 'America/Sao_Paulo')::date as sp \gset

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f1000000-0000-4000-8000-000000000001","role":"authenticated"}',true);

create function pg_temp.receive(p_code text, p_expiry date, p_intent uuid) returns uuid language sql as $$
  select public.ensure_container('f2000000-0000-4000-8000-00000000000a', 'f3000000-0000-4000-8000-0000000000a1',
    public.receive_batch('f2000000-0000-4000-8000-00000000000a', 'f3000000-0000-4000-8000-0000000000a1',
      'f4000000-0000-4000-8000-0000000000a1', 'f5000000-0000-4000-8000-0000000000a1', p_code, 10, p_expiry, 'original', p_expiry,
      'ambient', 'not_required', null, null, p_intent))
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- Vencido ontem; três no mesmo dia (hoje); amanhã; depois de amanhã; daqui a uma semana.
select pg_temp.receive('O-1', :'sp'::date - 1, 'f7000000-0000-4000-8000-000000000001') as c_ontem \gset
select pg_temp.receive('H-1', :'sp'::date,     'f7000000-0000-4000-8000-000000000002') as c_h1 \gset
select pg_temp.receive('H-2', :'sp'::date,     'f7000000-0000-4000-8000-000000000003') as c_h2 \gset
select pg_temp.receive('H-3', :'sp'::date,     'f7000000-0000-4000-8000-000000000004') as c_h3 \gset
select pg_temp.receive('A-1', :'sp'::date + 1, 'f7000000-0000-4000-8000-000000000005') as c_am \gset
select pg_temp.receive('D-1', :'sp'::date + 2, 'f7000000-0000-4000-8000-000000000006') as c_dep \gset
select pg_temp.receive('S-1', :'sp'::date + 7, 'f7000000-0000-4000-8000-000000000007') as c_sem \gset

-- Ordem total por (expiry_date, container_id): datas iguais desempatam por id.
select is(
  (select array_agg(container_id order by ord) from (
     select container_id, row_number() over () as ord
       from list_containers('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1','all',null,null,null,null,50)) s),
  (select array_agg(id order by expiry_date, id) from containers where organization_id = 'f2000000-0000-4000-8000-00000000000a'),
  'ordem de list_containers = (expiry_date, id), inclusive com três recipientes na mesma data');

-- Paginação por cursor (after_expiry, after_id): páginas de 2 não repetem nem pulam nenhum recipiente.
create function pg_temp.walk() returns uuid[] language plpgsql as $$
declare v_all uuid[] := '{}'; v_page record; v_exp date; v_id uuid; v_n int;
begin
  loop
    v_n := 0;
    for v_page in select * from public.list_containers('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1','all',null,null,v_exp,v_id,2) loop
      v_all := v_all || v_page.container_id; v_exp := v_page.expiry_date; v_id := v_page.container_id; v_n := v_n + 1;
    end loop;
    exit when v_n < 2;
  end loop;
  return v_all;
end $$;
grant execute on function pg_temp.walk() to authenticated;
select is(pg_temp.walk(),
  (select array_agg(id order by expiry_date, id) from containers where organization_id = 'f2000000-0000-4000-8000-00000000000a'),
  'paginação de 2 em 2 percorre os 7 recipientes na mesma ordem, sem repetir nem pular (empate de data incluído)');

-- Baldes de container_expiry_summary com a data de referência: vencidos (<), hoje (=), amanhã (=+1), depois (>+1).
select results_eq(
  format($$select overdue, due_today, due_tomorrow, later from container_expiry_summary('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1', %L::date)$$, :'sp'),
  $$values (1::bigint, 3::bigint, 1::bigint, 2::bigint)$$,
  'resumo: 1 vencido, 3 vencem hoje, 1 amanhã, 2 depois');
select results_eq(
  format($$select overdue, due_today, due_tomorrow, later from container_expiry_summary('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1', %L::date)$$, (:'sp'::date + 1)::text),
  $$values (4::bigint, 1::bigint, 1::bigint, 1::bigint)$$,
  'resumo com referência de amanhã: os três de hoje passam a vencidos');

-- Quem vence hoje ainda aceita consumo; quem venceu ontem recusa (a regra de data local, caracterizada).
select lives_ok(format($$select public.record_container_movement('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1', %L, 'consumption', 1, null, 'f7000000-0000-4000-8000-000000000101')$$, :'c_h1'),
  'consumo no dia da validade é aceito (vence ao fim do dia)');
select throws_ok(format($$select public.record_container_movement('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1', %L, 'consumption', 1, null, 'f7000000-0000-4000-8000-000000000102')$$, :'c_ontem'),
  '22023', null, 'consumo no dia seguinte à validade é recusado');
select lives_ok(format($$select public.record_container_movement('f2000000-0000-4000-8000-00000000000a','f3000000-0000-4000-8000-0000000000a1', %L, 'discard', 1, 'Vencido', 'f7000000-0000-4000-8000-000000000103')$$, :'c_ontem'),
  'descarte do vencido continua permitido');

select * from finish();
rollback;
