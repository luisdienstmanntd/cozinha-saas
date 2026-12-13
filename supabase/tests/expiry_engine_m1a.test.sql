-- D-085 / M1a: motor de validade ADITIVO (container_deadline, compute_expiry, preview_expiry, ativação, cálculos).
-- Garante: prazo efetivo equivalente ao legado em todos os fusos (inclusive meia-noite inexistente e repetida), nunca
-- além da origem nem do fabricante, regra mais específica vence, matriz tipo x modo, prévia sem confiança, motor
-- DESLIGADO e imune a ativação, cálculos append-only, isolamento entre empresas e permissões. Dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- 1) Prazo efetivo do legado: equivalência com a regra de hoje em TODOS os fusos ---------------------------
-- Contrato (M0): vencido no instante t quando (t at time zone fuso)::date > expiry_date. O prazo é o primeiro instante
-- vencido: no prazo já venceu; um microssegundo antes ainda vale.
create function pg_temp.legacy_expired(p_t timestamptz, p_d date, p_tz text) returns boolean language sql as $$
  select (p_t at time zone p_tz)::date > p_d
$$;
-- Dias cujo comprimento não é de 24 h em algum fuso (salto, repetição ou mudança de fuso), 2017 a 2026.
create temp table zone_days on commit drop as
select z.name as tz, g.d::date as d
  from pg_timezone_names z
  cross join generate_series(date '2017-01-01', date '2026-12-31', interval '1 day') g(d)
 where z.name !~ '^(posix|right)/' and z.name !~ '^(Etc|SystemV)/'
   and (((g.d::date + 1)::timestamp at time zone z.name) - (g.d::date::timestamp at time zone z.name)) <> interval '24 hours';
select cmp_ok((select count(*)::int from zone_days), '>', 4000, 'a varredura cobre milhares de dias de transição em centenas de fusos');
select is(
  (select count(*)::int from zone_days z
    where not (pg_temp.legacy_expired(private.local_day_end(z.d, z.tz), z.d, z.tz)
           and not pg_temp.legacy_expired(private.local_day_end(z.d, z.tz) - interval '1 microsecond', z.d, z.tz))),
  0, 'container_deadline: no prazo já venceu e um microssegundo antes ainda vale, em todos os fusos e dias de transição');
select is(
  (select count(*)::int from zone_days z
    where private.container_deadline(z.d, null, z.tz) is distinct from private.local_day_end(z.d, z.tz)),
  0, 'legado (sem hora): o prazo efetivo é o fim do dia local');
-- A fórmula direta do plano falhava quando a meia-noite local se REPETE; a corrigida não falha (fatos registrados).
select is(
  (select count(*)::int from zone_days z where ((z.d + 1)::timestamp at time zone z.tz) is distinct from private.local_day_end(z.d, z.tz)),
  54, 'a fórmula direta do plano diferia do prazo correto em 54 casos (zona, dia) de 2017 a 2026: meia-noite repetida');
-- Casos nomeados pelo plano (revisão de 08/12/2026): meia-noite INEXISTENTE e REPETIDA.
select is(private.local_day_end(date '2018-11-03', 'America/Sao_Paulo'), '2018-11-04 03:00:00+00'::timestamptz,
  'São Paulo 2018-11-03: a meia-noite de 04/11 não existe; o prazo é 01:00 local (primeiro instante da data seguinte)');
select is(private.local_day_end(date '2019-02-16', 'America/Sao_Paulo'), '2019-02-17 03:00:00+00'::timestamptz,
  'São Paulo 2019-02-16: fim do horário de verão à meia-noite (23h repetida); o prazo é 00:00 local do dia 17');
select is(private.local_day_end(date '2024-11-02', 'America/Havana'), '2024-11-03 04:00:00+00'::timestamptz,
  'Havana 2024-11-02: a meia-noite de 03/11 se repete; o prazo é a PRIMEIRA ocorrência (a fórmula direta daria 05:00Z)');
select is(private.local_day_end(date '2024-03-09', 'America/Havana'), '2024-03-10 05:00:00+00'::timestamptz,
  'Havana 2024-03-09: a meia-noite de 10/03 não existe; o prazo é 01:00 local');
select is(private.local_day_end(date '2024-10-05', 'America/Asuncion'), '2024-10-06 04:00:00+00'::timestamptz,
  'Assunção 2024-10-05: a meia-noite de 06/10 não existe; o prazo é 01:00 local');
select is(private.local_day_end(date '2024-03-22', 'America/Asuncion'), '2024-03-23 03:00:00+00'::timestamptz,
  'Assunção 2024-03-22: fim do horário de verão, sem repetição da meia-noite');
select is(private.local_day_end(date '2011-12-29', 'Pacific/Apia'), '2011-12-30 10:00:00+00'::timestamptz,
  'Apia 2011-12-29: o dia 30/12 foi pulado inteiro; o prazo é o primeiro instante de 31/12');
-- Grade de 1 minuto em torno do prazo nos casos nomeados: antes vale, depois venceu, sem exceção.
select is(
  (select count(*)::int from (values
      (date '2018-11-03', 'America/Sao_Paulo'), (date '2019-02-16', 'America/Sao_Paulo'),
      (date '2024-11-02', 'America/Havana'), (date '2024-03-09', 'America/Havana'),
      (date '2024-10-05', 'America/Asuncion'), (date '2024-03-22', 'America/Asuncion'),
      (date '2017-10-28', 'Atlantic/Azores'), (date '2026-12-08', 'Asia/Tokyo')) c(d, tz)
    cross join lateral generate_series(-180, 179) m(i)
   where (m.i < 0) = pg_temp.legacy_expired(private.local_day_end(c.d, c.tz) + make_interval(mins => m.i), c.d, c.tz)
   ),
  0, 'grade de 1 minuto (3 h antes a 3 h depois do prazo): vale antes, vencido do prazo em diante');

-- Projeção para expiry_date e coerência (gatilho): data local do ÚLTIMO instante válido.
select is(private.expiry_date_of('2026-12-08 17:00:00+00', 'America/Sao_Paulo'), date '2026-12-08', 'prazo às 14:00 locais projeta o próprio dia');
select is(private.expiry_date_of('2026-12-09 03:00:00+00', 'America/Sao_Paulo'), date '2026-12-08',
  'prazo exatamente à meia-noite local projeta o dia anterior (o último instante válido é 23:59:59,999999)');
select is(private.expiry_date_of('2026-12-09 03:00:00.000001+00', 'America/Sao_Paulo'), date '2026-12-09',
  'um microssegundo depois da meia-noite já projeta o dia seguinte');
select is(private.expiry_date_of('2026-12-08 02:59:59.999999+00', 'America/Sao_Paulo'), date '2026-12-07', 'limite 23:59:59,999999 local');
select is(private.expiry_date_of('2026-12-09 14:30:00+00', 'Asia/Tokyo'), date '2026-12-09', 'fuso adiante de UTC: 23:30 locais');
select is(private.expiry_date_of('2026-12-09 15:00:00+00', 'Asia/Tokyo'), date '2026-12-09', 'fuso adiante de UTC: meia-noite local do dia 10');
select is(private.expiry_date_of('2026-12-09 15:00:00.000001+00', 'Asia/Tokyo'), date '2026-12-10', 'fuso adiante de UTC: depois da meia-noite');

-- 2) Estrutura, permissões e proteção do histórico ------------------------------------------------------------
select is(
  (select coalesce(string_agg(t || ':' || r.role || ':' || p.priv, ',' order by t, r.role, p.priv), '')
     from unnest(array['public.expiry_calculations', 'public.expiry_calculation_items', 'public.expiry_engine_activations']) t
     cross join unnest(array['anon', 'authenticated', 'service_role']) r(role)
     cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p(priv)
    where has_table_privilege(r.role, t::regclass, p.priv)),
  '', 'ninguém escreve direto nas tabelas do motor (nem service_role)');
select is(
  (select coalesce(string_agg(t || ':' || r.role, ',' order by t, r.role), '')
     from unnest(array['public.expiry_calculations', 'public.expiry_calculation_items', 'public.expiry_engine_activations']) t
     cross join unnest(array['anon', 'authenticated', 'service_role']) r(role)
    where has_table_privilege(r.role, t::regclass, 'SELECT')),
  'public.expiry_calculation_items:authenticated,public.expiry_calculations:authenticated',
  'cálculos e itens são lidos por membros (RLS); ativações só por função; anon e service_role não leem nada');
select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('public.expiry_calculations'::regclass, 'public.expiry_calculation_items'::regclass, 'public.expiry_engine_activations'::regclass)),
  'RLS nas três tabelas novas');
select is(
  (select count(*)::int from pg_trigger g
    where g.tgrelid in ('public.expiry_calculations'::regclass, 'public.expiry_calculation_items'::regclass, 'public.expiry_engine_activations'::regclass)
      and g.tgname like '%append_only' and g.tgenabled = 'A'),
  3, 'os três históricos têm o gatilho append-only habilitado');
select lives_ok($$select private.assert_history_protected()$$, 'proteção do histórico confere as tabelas novas');
select is(
  (select count(*)::int from unnest(array['expiry_calculations', 'expiry_calculation_items', 'expiry_engine_activations']) t(name)
    where (length(pg_get_functiondef('private.assert_history_protected()'::regprocedure))
         - length(replace(pg_get_functiondef('private.assert_history_protected()'::regprocedure), chr(39) || t.name || chr(39), ''))) / (length(t.name) + 2) = 2),
  3, 'as três tabelas novas entram nas duas listas da proteção do histórico');
select is(
  (select coalesce(string_agg(p.proname, ',' order by p.proname), '') from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('preview_expiry', 'set_expiry_engine_activation', 'get_expiry_engine')
      and (p.prosecdef or has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute')
        or not has_function_privilege('authenticated', p.oid, 'execute'))),
  '', 'funções públicas do motor: SECURITY INVOKER, fechadas para anon e service_role, abertas só para authenticated');
select is(
  (select coalesce(string_agg(p.proname, ',' order by p.proname), '') from pg_proc p
    where p.pronamespace = 'private'::regnamespace
      and p.proname in ('local_day_end', 'container_deadline', 'expiry_date_of', 'compute_expiry', 'expiry_proof', 'expiry_proof_matches',
        'expiry_engine_state', 'expiry_engine_operation_status', 'lock_expiry_candidates', 'lock_expiry_target_exclusive',
        'expiry_target_lock_key', 'expiry_refusal', 'expiry_text_trim', 'check_container_expires_at')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
        or has_function_privilege('service_role', p.oid, 'execute'))),
  '', 'o miolo do motor (cálculo, prazo, bloqueios, estado) não é chamável pela aplicação');

-- 3) Fixtures ------------------------------------------------------------------------------------------------------
insert into auth.users(id) values
 ('c1000000-0000-4000-8000-000000000001'),('c1000000-0000-4000-8000-000000000002'),('c1000000-0000-4000-8000-000000000003');
insert into organizations(id,name) values
 ('c2000000-0000-4000-8000-00000000000a','A'),('c2000000-0000-4000-8000-00000000000b','B');
insert into establishments(id,organization_id,name,timezone) values
 ('c3000000-0000-4000-8000-0000000000a1','c2000000-0000-4000-8000-00000000000a','Cozinha','America/Sao_Paulo'),
 ('c3000000-0000-4000-8000-0000000000a2','c2000000-0000-4000-8000-00000000000a','Toquio','Asia/Tokyo'),
 ('c3000000-0000-4000-8000-0000000000a3','c2000000-0000-4000-8000-00000000000a','Kiritimati','Pacific/Kiritimati'),
 ('c3000000-0000-4000-8000-0000000000a4','c2000000-0000-4000-8000-00000000000a','Pago','Pacific/Pago_Pago'),
 ('c3000000-0000-4000-8000-0000000000b1','c2000000-0000-4000-8000-00000000000b','UB','America/Sao_Paulo');
insert into memberships(organization_id,user_id,role,display_name) values
 ('c2000000-0000-4000-8000-00000000000a','c1000000-0000-4000-8000-000000000001','owner','Dona Maria'),
 ('c2000000-0000-4000-8000-00000000000a','c1000000-0000-4000-8000-000000000002','member','Ana Souza'),
 ('c2000000-0000-4000-8000-00000000000b','c1000000-0000-4000-8000-000000000003','owner','Outra');
insert into products(id,organization_id,establishment_id,name,unit,storage_condition,kind,category) values
 ('c4000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Filé','kg','refrigerated','product','carnes'),
 ('c4000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Queijo','kg','refrigerated','product','laticinios'),
 ('c4000000-0000-4000-8000-000000000003','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Molho','l','refrigerated','preparation','molhos'),
 ('c4000000-0000-4000-8000-000000000004','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Sem categoria','kg','refrigerated','product',null),
 ('c4000000-0000-4000-8000-000000000005','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Fruta','kg','refrigerated','product','frutas'),
 ('c4000000-0000-4000-8000-000000000006','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a2','Toquio-produto','kg','ambient','product','outros'),
 ('c4000000-0000-4000-8000-000000000007','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a3','Kiritimati-produto','kg','ambient','product','outros'),
 ('c4000000-0000-4000-8000-000000000008','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a4','Pago-produto','kg','ambient','product','outros'),
 ('c4000000-0000-4000-8000-00000000000a','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Arroz','kg','ambient','product','graos'),
 ('c4000000-0000-4000-8000-0000000000b1','c2000000-0000-4000-8000-00000000000b','c3000000-0000-4000-8000-0000000000b1','Manteiga B','kg','refrigerated','product','laticinios');
insert into suppliers(id,organization_id,establishment_id,name) values
 ('c5000000-0000-4000-8000-0000000000a1','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','F1'),
 ('c5000000-0000-4000-8000-0000000000a2','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a2','F2'),
 ('c5000000-0000-4000-8000-0000000000a3','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a3','F3'),
 ('c5000000-0000-4000-8000-0000000000a4','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a4','F4');

set local role authenticated;
create function pg_temp.as_user(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
grant execute on all functions in schema pg_temp to authenticated;
select pg_temp.as_user('c1000000-0000-4000-8000-000000000001');

-- Recebimentos em quatro fusos, ontem, hoje e amanhã (data local da unidade): base da equivalência com o legado.
do $$
declare
  r record; k int; v_d date;
begin
  for r in select * from (values
      ('c3000000-0000-4000-8000-0000000000a1'::uuid, 'c4000000-0000-4000-8000-00000000000a'::uuid, 'c5000000-0000-4000-8000-0000000000a1'::uuid, 'America/Sao_Paulo', 'SP'),
      ('c3000000-0000-4000-8000-0000000000a2', 'c4000000-0000-4000-8000-000000000006', 'c5000000-0000-4000-8000-0000000000a2', 'Asia/Tokyo', 'TK'),
      ('c3000000-0000-4000-8000-0000000000a3', 'c4000000-0000-4000-8000-000000000007', 'c5000000-0000-4000-8000-0000000000a3', 'Pacific/Kiritimati', 'KI'),
      ('c3000000-0000-4000-8000-0000000000a4', 'c4000000-0000-4000-8000-000000000008', 'c5000000-0000-4000-8000-0000000000a4', 'Pacific/Pago_Pago', 'PG')
    ) v(est, prod, sup, tz, tag) loop
    for k in -1..1 loop
      v_d := (now() at time zone r.tz)::date + k;
      perform public.ensure_container('c2000000-0000-4000-8000-00000000000a', r.est,
        public.receive_batch('c2000000-0000-4000-8000-00000000000a', r.est, r.prod, r.sup, r.tag || '-' || k, 10, v_d, 'original', v_d,
          'ambient', 'not_required', null, null, gen_random_uuid()));
    end loop;
  end loop;
end $$;
reset role;

-- 4) Equivalência com o legado nos dados de teste (sem religar nenhum leitor) -----------------------------------
select is((select count(*)::int from containers where organization_id = 'c2000000-0000-4000-8000-00000000000a'), 12,
  'fixture: 12 recipientes em quatro fusos (ontem, hoje e amanhã locais)');
select is(
  (select count(*)::int from containers c
    where c.expires_at is null
      and (now() >= private.container_deadline(c.id)) is distinct from (c.expiry_date < (now() at time zone c.timezone)::date)),
  0, 'container_deadline(recipiente legado) decide "vencido" exatamente como a regra atual em todos os fusos');
select is(
  (select count(*)::int from containers c
    where private.container_deadline(c.id) is distinct from private.container_deadline(c.expiry_date, c.expires_at, c.timezone)),
  0, 'as duas formas de container_deadline concordam');
select is(
  (select count(*)::int from containers where expires_at is not null or first_opened_at is not null or expiry_calc_id is not null),
  0, 'recebimento e recipientes legados não ganham validade com hora, abertura nem cálculo (sem preenchimento retroativo)');

-- 5) Recipientes com validade com hora (inserção direta; nenhum fluxo grava expires_at na M1a) -----------------
-- O recebimento cria o recipiente integral por gatilho; aqui o gatilho é desligado só dentro desta transação (revertida
-- no fim) para inserir lote e recipiente à mão, com a validade com hora.
alter table public.batch_receipts disable trigger batch_receipts_create_integral;
create function pg_temp.batch_for(p_expires_at timestamptz, p_code text) returns uuid language plpgsql as $$
declare v_d date := private.expiry_date_of(p_expires_at, 'America/Sao_Paulo'); v_id uuid := gen_random_uuid();
begin
  insert into public.batch_receipts(id, organization_id, establishment_id, product_id, supplier_id, intent_id, source_code, quantity, unit,
      expiry_date, expiry_origin, original_expiry_date, timezone, created_by, storage_condition, temperature_status, origin)
  values (v_id, 'c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'c4000000-0000-4000-8000-00000000000a',
      'c5000000-0000-4000-8000-0000000000a1', gen_random_uuid(), p_code, 10, 'kg', v_d, 'original', v_d, 'America/Sao_Paulo',
      'c1000000-0000-4000-8000-000000000001', 'ambient', 'not_required', 'received');
  return v_id;
end $$;
select pg_temp.batch_for(now() + interval '10 hours', 'H-10') as b_10h \gset
select pg_temp.batch_for(now() + interval '100 hours', 'H-100') as b_100h \gset
select pg_temp.batch_for(now() - interval '1 hour', 'H-EXP') as b_exp \gset
select pg_temp.batch_for(now() + interval '5 hours', 'H-BAD') as b_bad \gset

insert into containers(organization_id, establishment_id, batch_id, created_by, expires_at) values
 ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', :'b_10h', 'c1000000-0000-4000-8000-000000000001', now() + interval '10 hours')
 returning id as s_10h \gset
insert into containers(organization_id, establishment_id, batch_id, created_by, expires_at) values
 ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', :'b_100h', 'c1000000-0000-4000-8000-000000000001', now() + interval '100 hours')
 returning id as s_100h \gset
insert into containers(organization_id, establishment_id, batch_id, created_by, expires_at) values
 ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', :'b_exp', 'c1000000-0000-4000-8000-000000000001', now() - interval '1 hour')
 returning id as s_exp \gset
alter table public.batch_receipts enable trigger batch_receipts_create_integral;
select is(private.container_deadline(:'s_10h'::uuid), now() + interval '10 hours', 'com hora, o prazo efetivo é o próprio instante (exclusivo)');
select is((select expiry_date from containers where id = :'s_10h'::uuid), private.expiry_date_of(now() + interval '10 hours', 'America/Sao_Paulo'),
  'a data do recipiente é a projeção do instante');
select throws_ok(format($$insert into containers(organization_id, establishment_id, batch_id, created_by, expires_at) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', %L, 'c1000000-0000-4000-8000-000000000001', now() + interval '5 days')$$, :'b_bad'),
  '23514', 'A validade com hora não confere com a data da validade.', 'validade com hora em data diferente da do lote é recusada pelo banco');
select throws_ok(format($$insert into containers(organization_id, establishment_id, batch_id, created_by, expires_at) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', %L, 'c1000000-0000-4000-8000-000000000001', 'infinity')$$, :'b_bad'),
  '23514', null, 'instante infinito é recusado');
select throws_ok($$update public.containers set expires_at = null where false$$, '55000', null, 'containers segue append-only');
select throws_ok(format($$insert into containers(organization_id, establishment_id, batch_id, created_by, expires_at, expiry_calc_id) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', %L, 'c1000000-0000-4000-8000-000000000001', now() + interval '5 hours', gen_random_uuid())$$, :'b_bad'),
  '23503', null, 'expiry_calc_id exige um cálculo existente da mesma empresa');

-- 6) Regras de teste (pelo proprietário) ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('c1000000-0000-4000-8000-000000000001');
-- Cria regra, versão e liberação (vigência imediata, ou em p_effective).
create function pg_temp.mk(p_n int, p_scope text, p_cat text, p_prod uuid, p_event text, p_storage text,
  p_kind text, p_value int, p_unit text, p_mode text, p_effective timestamptz default null) returns uuid language plpgsql as $$
declare v_rule uuid; v_ver uuid;
begin
  v_rule := public.create_expiry_rule('c2000000-0000-4000-8000-00000000000a',
    ('c7000000-0000-4000-8000-' || lpad((p_n * 10 + 1)::text, 12, '0'))::uuid, p_scope, p_cat, p_prod, p_event, p_storage);
  v_ver := public.add_expiry_rule_version('c2000000-0000-4000-8000-00000000000a',
    ('c7000000-0000-4000-8000-' || lpad((p_n * 10 + 2)::text, 12, '0'))::uuid, v_rule, p_kind, p_value, p_unit, p_mode,
    'technical_procedure', 'POP fictício ' || p_n, null);
  perform public.release_expiry_rule_version('c2000000-0000-4000-8000-00000000000a',
    ('c7000000-0000-4000-8000-' || lpad((p_n * 10 + 3)::text, 12, '0'))::uuid, v_ver, 'Responsável fictício', 'Documento fictício', null, p_effective);
  return v_rule;
end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- Geral (aberto, refrigerado): 3 dias, confirmar. Categoria carnes: 2 dias, obrigatória. Produto queijo: segue o fabricante.
select pg_temp.mk(1, 'general', null, null, 'opening', 'refrigerated', 'fixed_duration', 3, 'days', 'confirm') as r_gen \gset
select pg_temp.mk(2, 'category', 'carnes', null, 'opening', 'refrigerated', 'fixed_duration', 2, 'days', 'mandatory') as r_cat \gset
select pg_temp.mk(3, 'product', null, 'c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated', 'follow_manufacturer', null, null, 'confirm') as r_prod \gset
select pg_temp.mk(4, 'general', null, null, 'opening', 'ambient', 'fixed_duration', 30, 'days', 'manual_reference') as r_amb \gset
select pg_temp.mk(5, 'general', null, null, 'opening', 'frozen', 'fixed_duration', 90, 'days', 'mandatory') as r_fro \gset
select pg_temp.mk(6, 'category', 'molhos', null, 'opening', 'refrigerated', 'fixed_duration', 48, 'hours', 'confirm') as r_hrs \gset
select pg_temp.mk(7, 'category', 'frutas', null, 'opening', 'refrigerated', 'fixed_duration', 2, 'days', 'confirm') as r_days \gset
select pg_temp.mk(8, 'product', null, 'c4000000-0000-4000-8000-000000000003', 'production', 'refrigerated', 'fixed_duration', 5, 'days', 'mandatory') as r_prd \gset
-- Descongelar: v1 vale já (1 dia); v2 (2 dias) passa a valer daqui a 2 horas.
select pg_temp.mk(9, 'general', null, null, 'thawing', 'refrigerated', 'fixed_duration', 1, 'days', 'mandatory') as r_thaw \gset
select public.add_expiry_rule_version('c2000000-0000-4000-8000-00000000000a', 'c7000000-0000-4000-8000-000000009001', :'r_thaw'::uuid,
  'fixed_duration', 2, 'days', 'mandatory', 'technical_procedure', 'POP fictício 9b', null) as v_thaw2 \gset
select public.release_expiry_rule_version('c2000000-0000-4000-8000-00000000000a', 'c7000000-0000-4000-8000-000000009002', :'v_thaw2'::uuid,
  'Responsável fictício', 'Documento fictício', null, now() + interval '2 hours') as rel_thaw2 \gset
-- Regra de produto aposentada (o produto sem categoria volta para a geral).
select pg_temp.mk(10, 'product', null, 'c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', 'fixed_duration', 1, 'days', 'mandatory') as r_ret \gset
select public.retire_expiry_rule('c2000000-0000-4000-8000-00000000000a', :'r_ret'::uuid, 'Substituída pela geral') as retired \gset
-- Regra de categoria só com versão FUTURA (ainda não vigente): ignorada.
select pg_temp.mk(11, 'category', 'peixes', null, 'opening', 'refrigerated', 'fixed_duration', 1, 'days', 'mandatory', now() + interval '1 day') as r_fut \gset
-- Produto de peixes sem regra de produto, para a regra futura.
reset role;
insert into products(id,organization_id,establishment_id,name,unit,storage_condition,kind,category) values
 ('c4000000-0000-4000-8000-000000000009','c2000000-0000-4000-8000-00000000000a','c3000000-0000-4000-8000-0000000000a1','Peixe','kg','refrigerated','product','peixes');

create function pg_temp.calc(p_prod uuid, p_op text, p_storage text, p_src uuid default null, p_mfr int default null,
  p_informed timestamptz default null, p_reason text default null,
  p_basis timestamptz default now() - interval '10 minutes', p_decided timestamptz default now()) returns jsonb language sql as $$
  select private.compute_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', p_op, p_basis, p_decided,
    p_prod, p_storage, p_src, p_mfr, p_informed, p_reason)
$$;
create function pg_temp.basis() returns timestamptz language sql as $$ select now() - interval '10 minutes' $$;

-- 7) Resolução: produto > categoria > geral, com versão vigente ---------------------------------------------------
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated') ->> 'resolved_from', 'general',
  'produto sem categoria: geral (a regra de produto aposentada é ignorada)');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated') ->> 'resolved_from', 'category',
  'a regra de categoria vence a geral');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated', null, 24) ->> 'resolved_from', 'product',
  'a regra de produto vence a de categoria (laticínios não tem regra de categoria) e a geral');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000009', 'opening', 'refrigerated') ->> 'resolved_from', 'general',
  'regra de categoria só com versão futura não vale: cai na geral');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000009', 'opening', 'refrigerated', null, null, null, null, pg_temp.basis(), now() + interval '1 day' + interval '1 second') ->> 'resolved_from',
  'category', 'a mesma regra passa a valer no instante de decisão posterior à vigência');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'frozen') ->> 'resolved_from', 'general',
  'outra conservação, outra regra (a geral congelada)');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'ambient') ->> 'rule_id', :'r_amb', 'a regra do evento e da conservação certos');
select is(pg_temp.calc(null, 'opening', 'refrigerated') ->> 'resolved_from', 'general', 'sem produto: só a geral vale');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'thawing', 'ambient') ->> 'outcome', 'manual_no_rule',
  'sem regra para o evento e a conservação: funcionamento manual (D3)');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'freezing', 'frozen') ->> 'outcome', 'manual_no_rule', 'congelar sem regra: manual');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated'), pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated'),
  'mesma entrada, mesmo resultado (determinístico)');

-- 8) Vigência: versão no instante exato -----------------------------------------------------------------------------
select is(pg_temp.calc(null, 'thawing', 'refrigerated') ->> 'version', '1', 'agora vale a versão 1');
select is(pg_temp.calc(null, 'thawing', 'refrigerated', null, null, null, null, pg_temp.basis(), now() + interval '2 hours' - interval '1 microsecond') ->> 'version',
  '1', 'um microssegundo antes do início da versão 2 ainda vale a 1');
select is(pg_temp.calc(null, 'thawing', 'refrigerated', null, null, null, null, pg_temp.basis(), now() + interval '2 hours') ->> 'version',
  '2', 'no instante exato do início, vale a versão 2');
select is((pg_temp.calc(null, 'thawing', 'refrigerated') ->> 'computed_expires_at')::timestamptz, pg_temp.basis() + interval '24 hours',
  'a versão 1 conta 24 h a partir da hora real da operação');
select is((pg_temp.calc(null, 'thawing', 'refrigerated', null, null, null, null, pg_temp.basis(), now() + interval '3 hours') ->> 'computed_expires_at')::timestamptz,
  pg_temp.basis() + interval '48 hours', 'a versão 2 conta 48 h (o cálculo usa a hora da operação, não a da decisão)');

-- 9) Duração fixa: 48 h = 2 dias, limite do fabricante e teto da origem ---------------------------------------------
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000003', 'opening', 'refrigerated') ->> 'reference_hours')::int, 48, 'regra de 48 horas');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000005', 'opening', 'refrigerated') ->> 'reference_hours')::int, 48, 'regra de 2 dias: as mesmas 48 horas');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000003', 'opening', 'refrigerated') -> 'computed_expires_at',
  pg_temp.calc('c4000000-0000-4000-8000-000000000005', 'opening', 'refrigerated') -> 'computed_expires_at', '48 horas e 2 dias calculam o mesmo instante');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated') ->> 'outcome', 'rule', 'sem teto aplicável: desfecho "regra"');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated') ->> 'computed_expires_at')::timestamptz, pg_temp.basis() + interval '72 hours', '3 dias = 72 h');
-- Limite do fabricante na duração fixa (teste obrigatório 1 da revisão de 08/12): nunca ultrapassado.
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 24) ->> 'computed_expires_at')::timestamptz,
  pg_temp.basis() + interval '24 hours', 'duração fixa de 72 h com limite do fabricante de 24 h: vale 24 h');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 24) ->> 'capped_by', 'manufacturer', 'o limite foi o do fabricante');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 24) ->> 'outcome', 'capped_by_source', 'desfecho limitado');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 200) ->> 'computed_expires_at')::timestamptz,
  pg_temp.basis() + interval '72 hours', 'limite do fabricante maior que a regra: vale a regra (nunca alonga)');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 72) ->> 'outcome'), 'rule', 'limite igual à regra: sem corte');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 0) ->> 'code', 'manufacturer_limit_out_of_range', 'limite do fabricante 0 recusado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 8761) ->> 'code', 'manufacturer_limit_out_of_range', 'limite acima de 365 dias recusado');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, 8760) ->> 'ok')::boolean, true, '365 dias exatos é aceito');
-- Teto da origem (por instante, com hora).
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_10h'::uuid) ->> 'computed_expires_at')::timestamptz,
  now() + interval '10 hours', 'origem vence em 10 h: a validade calculada (72 h) é cortada na origem');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_10h'::uuid) ->> 'capped_by', 'source', 'o limite foi a origem');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_10h'::uuid) ->> 'final_expires_at')::timestamptz,
  now() + interval '10 hours', 'o prazo final no teto é o instante da origem (mesmo instante vale; passou, não)');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_100h'::uuid) ->> 'computed_expires_at')::timestamptz,
  pg_temp.basis() + interval '72 hours', 'origem com folga: vale a regra');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_100h'::uuid) ->> 'outcome', 'rule', 'sem corte: desfecho "regra"');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_exp'::uuid) ->> 'code', 'source_expired',
  'origem já vencida na hora da operação: o cálculo é recusado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_10h'::uuid, 5) ->> 'capped_by', 'manufacturer',
  'fabricante (5 h) e origem (10 h): vale o menor');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_10h'::uuid, 20) ->> 'capped_by', 'source',
  'fabricante (20 h) e origem (10 h): vale a origem');
-- Origem legada (só data): o teto é o fim do dia local.
select id as s_leg from containers where organization_id = 'c2000000-0000-4000-8000-00000000000a' and establishment_id = 'c3000000-0000-4000-8000-0000000000a1'
   and expires_at is null and expiry_date = (now() at time zone 'America/Sao_Paulo')::date \gset
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_leg'::uuid) ->> 'ceiling_expires_at')::timestamptz,
  private.local_day_end((now() at time zone 'America/Sao_Paulo')::date, 'America/Sao_Paulo'), 'origem legada: o teto é o fim do dia local');
select cmp_ok((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', :'s_leg'::uuid) ->> 'final_expires_at')::timestamptz,
  '<=', private.local_day_end((now() at time zone 'America/Sao_Paulo')::date, 'America/Sao_Paulo'), 'nunca além do fim do dia da origem legada');

-- 10) Segue o fabricante: obrigatório, sem alternativa silenciosa --------------------------------------------------
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated') ->> 'code', 'manufacturer_limit_required',
  'segue o fabricante e o prazo não veio: cálculo recusado (não cai na regra geral de 3 dias)');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated') -> 'final_expires_at', 'null'::jsonb, 'nenhum prazo é inventado na recusa');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated', null, 36) ->> 'computed_expires_at')::timestamptz,
  pg_temp.basis() + interval '36 hours', 'com o prazo do fabricante, a validade é a hora da abertura mais o prazo');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated', null, 0) ->> 'code', 'manufacturer_limit_out_of_range', 'prazo do fabricante fora da faixa recusado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated', :'s_10h'::uuid, 36) ->> 'capped_by', 'source', 'segue o fabricante: ainda limitado pela origem');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000002', 'opening', 'refrigerated', :'s_10h'::uuid, 36) ->> 'final_expires_at')::timestamptz,
  now() + interval '10 hours', 'e o prazo final não passa da origem');

-- 11) Matriz tipo x modo ---------------------------------------------------------------------------------------------
-- confirm (geral, produto sem categoria): confirmar ou ENCURTAR com justificativa; nunca alongar.
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated') ->> 'outcome', 'rule', 'confirm sem informado: o calculado');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '72 hours') ->> 'outcome'), 'rule', 'confirm: informado igual ao calculado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '73 hours') ->> 'code', 'cannot_extend', 'confirm: alongar é recusado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '10 hours') ->> 'code', 'shortening_reason_required', 'confirm: encurtar sem justificativa é recusado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '10 hours', '   ') ->> 'code', 'shortening_reason_required', 'justificativa só de espaços não vale');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '10 hours', repeat('x', 301)) ->> 'code', 'shortening_reason_required', 'justificativa acima de 300 caracteres recusada');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '10 hours', ' Cheiro suspeito ') ->> 'outcome', 'shortened', 'confirm: encurtar com justificativa');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '10 hours', ' Cheiro suspeito ') ->> 'shortening_reason'), 'Cheiro suspeito', 'a justificativa é gravada aparada');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, pg_temp.basis() - interval '1 minute', 'x') ->> 'code', 'informed_before_basis', 'informado anterior à operação é recusado');
-- mandatory (carnes): calculado, sem campo de validade.
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated') ->> 'outcome', 'rule', 'mandatory: calculado');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated') ->> 'final_expires_at')::timestamptz, pg_temp.basis() + interval '48 hours', 'mandatory: 2 dias');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated', null, null, pg_temp.basis() + interval '1 hour') ->> 'code', 'informed_not_allowed', 'mandatory: não aceita validade informada');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated', :'s_10h'::uuid) ->> 'outcome', 'capped_by_source', 'mandatory: limitado pela origem');
-- manual_reference (ambiente): nada é calculado.
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'ambient') ->> 'outcome', 'manual_reference', 'manual_reference: a regra é só referência');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'ambient') -> 'computed_expires_at', 'null'::jsonb, 'manual_reference: nada é calculado');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'ambient') ->> 'reference_hours')::int, 720, 'manual_reference: mostra a duração de referência (30 dias)');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'ambient', null, null, pg_temp.basis() + interval '5 days') ->> 'final_expires_at')::timestamptz,
  pg_temp.basis() + interval '5 days', 'manual_reference: vale a validade informada');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'ambient', :'s_10h'::uuid, null, now() + interval '11 hours') ->> 'code', 'exceeds_source',
  'manual_reference: a validade informada nunca passa da origem');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'thawing', 'ambient', :'s_10h'::uuid, null, now() + interval '11 hours') ->> 'code', 'exceeds_source',
  'sem regra: a validade informada nunca passa da origem');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'thawing', 'ambient', null, null, null) ->> 'outcome', 'manual_no_rule', 'sem regra e sem informado: nada é inventado');
select is(pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'thawing', 'ambient', null, null, null) -> 'final_expires_at', 'null'::jsonb, 'sem regra: nenhum prazo padrão');
-- Produção (preparação) e congelado obrigatório.
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000003', 'production', 'refrigerated') ->> 'final_expires_at')::timestamptz, pg_temp.basis() + interval '120 hours', 'produção: 5 dias a partir da hora real');
select is((pg_temp.calc('c4000000-0000-4000-8000-000000000001', 'opening', 'frozen') ->> 'final_expires_at')::timestamptz, pg_temp.basis() + interval '2160 hours', 'congelado: 90 dias');
-- Combinação inválida é recusada já no cadastro (D-084): segue o fabricante não pode ser obrigatória.
set local role authenticated;
select pg_temp.as_user('c1000000-0000-4000-8000-000000000001');
select throws_ok(format($$select public.add_expiry_rule_version('c2000000-0000-4000-8000-00000000000a', 'c7000000-0000-4000-8000-000000000201',
  %L, 'follow_manufacturer', null, null, 'mandatory', 'technical_procedure', 'x', null)$$, :'r_gen'),
  '22023', 'Regra que segue o fabricante não tem duração nem modo obrigatório.', 'segue o fabricante + obrigatória é recusado no cadastro');
reset role;

-- 12) Argumentos e isolamento -------------------------------------------------------------------------------------
select is(pg_temp.calc(null, 'opening', 'refrigerated', null, null, null, null, now() + interval '1 hour', now()) ->> 'code', 'basis_in_future', 'hora da operação no futuro é recusada');
select throws_ok($$select pg_temp.calc(null, 'opening', 'bad')$$, '22023', null, 'conservação inválida levanta erro');
select throws_ok($$select pg_temp.calc(null, 'cooking', 'ambient')$$, '22023', null, 'evento inválido levanta erro');
select throws_ok($$select pg_temp.calc(null, 'freezing', 'refrigerated')$$, '22023', null, 'congelar só resulta em congelado');
select throws_ok($$select pg_temp.calc(null, 'thawing', 'frozen')$$, '22023', null, 'descongelar nunca resulta em congelado');
select throws_ok($$select pg_temp.calc('c4000000-0000-4000-8000-0000000000b1', 'opening', 'refrigerated')$$, '23503', 'Produto não encontrado.', 'produto de outra empresa não resolve regra');
select throws_ok($$select private.compute_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000b1', 'opening', now(), now(), null, 'ambient', null, null, null, null)$$,
  '23503', 'Unidade não encontrada.', 'unidade de outra empresa é recusada');
select throws_ok(format($$select pg_temp.calc(null, 'opening', 'refrigerated', %L::uuid)$$, gen_random_uuid()), '23503', 'Recipiente de origem não encontrado.', 'origem inexistente');
select throws_ok(format($$select private.compute_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a2', 'opening', now() - interval '1 minute', now(), null, 'ambient', %L::uuid, null, null, null)$$, :'s_10h'),
  '23503', 'Recipiente de origem não encontrado.', 'origem de outra unidade é recusada');
select is(
  (select count(*)::int from (values (null::uuid), ('c4000000-0000-4000-8000-000000000001'::uuid), ('c4000000-0000-4000-8000-000000000002'::uuid),
      ('c4000000-0000-4000-8000-000000000003'::uuid), ('c4000000-0000-4000-8000-000000000004'::uuid), ('c4000000-0000-4000-8000-000000000005'::uuid)) p(id)
    cross join (values (null::uuid), (:'s_10h'::uuid), (:'s_100h'::uuid)) s(id)
    cross join (values (null::int), (6), (72), (500)) m(h)
    cross join (values ('opening', 'refrigerated'), ('opening', 'ambient'), ('opening', 'frozen'), ('production', 'refrigerated'), ('thawing', 'refrigerated')) e(op, st)
    where (pg_temp.calc(p.id, e.op, e.st, s.id, m.h) ->> 'ok')::boolean
      and (pg_temp.calc(p.id, e.op, e.st, s.id, m.h) ->> 'final_expires_at') is not null
      and ((pg_temp.calc(p.id, e.op, e.st, s.id, m.h) ->> 'final_expires_at')::timestamptz
             > coalesce((pg_temp.calc(p.id, e.op, e.st, s.id, m.h) ->> 'ceiling_expires_at')::timestamptz, 'infinity')
        or (pg_temp.calc(p.id, e.op, e.st, s.id, m.h) ->> 'final_expires_at')::timestamptz
             > coalesce((pg_temp.calc(p.id, e.op, e.st, s.id, m.h) ->> 'computed_expires_at')::timestamptz, 'infinity'))),
  0, 'em centenas de combinações o prazo final nunca ultrapassa a origem nem o calculado');
-- Outra empresa: regra de A nunca resolve para B.
insert into expiry_rules(id,organization_id,scope,event,storage_condition,intent_id,created_by) values
 ('c5000000-0000-4000-8000-0000000000b9','c2000000-0000-4000-8000-00000000000b','general','opening','refrigerated','c6000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000003');
select is(private.compute_expiry('c2000000-0000-4000-8000-00000000000b', 'c3000000-0000-4000-8000-0000000000b1', 'opening', now() - interval '1 minute', now(),
  'c4000000-0000-4000-8000-0000000000b1', 'refrigerated', null, null, null, null) ->> 'outcome', 'manual_no_rule',
  'a empresa B tem regra sem versão liberada e as regras de A não a alcançam: manual');

-- 13) Prévia com comprovante, sem confiança e sem escrita -------------------------------------------------------------
create function pg_temp.table_counts() returns text language sql as $$
  select (select count(*) from expiry_calculations)::text || ':' || (select count(*) from expiry_calculation_items)::text || ':'
      || (select count(*) from expiry_engine_activations)::text || ':' || (select count(*) from containers)::text || ':'
      || (select count(*) from expiry_rules)::text || ':' || (select count(*) from expiry_rule_versions)::text || ':' || (select count(*) from expiry_rule_releases)::text
$$;
select pg_temp.table_counts() as counts_before \gset
select (pg_temp.calc('c4000000-0000-4000-8000-000000000004', 'opening', 'refrigerated', null, null, null, null, now() - interval '10 minutes') ->> 'final_expires_at') as expected_final \gset
set local role authenticated;
select pg_temp.as_user('c1000000-0000-4000-8000-000000000002');
select lives_ok($$select public.preview_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening',
  now() - interval '1 minute', 'c4000000-0000-4000-8000-000000000004', 'refrigerated', null, null, null, null)$$, 'qualquer membro ativo pode pedir a prévia');
select is(public.preview_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening',
  now() - interval '10 minutes', 'c4000000-0000-4000-8000-000000000004', 'refrigerated', null, null, null, null) ->> 'engine_state', 'off', 'a prévia informa o estado do motor: desligado');
select is(public.preview_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening',
  now() - interval '10 minutes', 'c4000000-0000-4000-8000-000000000004', 'refrigerated', null, null, null, null) -> 'proof' ->> 'final_expires_at',
  :'expected_final', 'o comprovante guarda o instante mostrado');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000003');
select throws_ok($$select public.preview_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening',
  now() - interval '1 minute', null, 'refrigerated', null, null, null, null)$$, '42501', 'Acesso negado.', 'quem é de outra empresa não vê a prévia');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$select public.preview_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening',
  now() - interval '1 minute', null, 'refrigerated', null, null, null, null)$$, '42501', null, 'sem login não há prévia');
reset role;
select is(pg_temp.table_counts(), :'counts_before', 'a prévia é só leitura: nenhuma linha gravada');
-- Comprovante igual enquanto nada muda; diferente quando a regra, a versão, a origem ou a categoria muda.
create function pg_temp.proof(p_prod uuid, p_basis timestamptz default now() - interval '10 minutes') returns jsonb language sql as $$
  select private.expiry_proof(
    private.compute_expiry('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', p_basis, now(), p_prod,
      'refrigerated', null, null, null, null),
    private.expiry_engine_state('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening'),
    (select coalesce(max(seq), 0) from expiry_engine_activations where organization_id = 'c2000000-0000-4000-8000-00000000000a'))
$$;
select ok(private.expiry_proof_matches(pg_temp.proof('c4000000-0000-4000-8000-000000000004'), pg_temp.proof('c4000000-0000-4000-8000-000000000004')),
  'o mesmo cálculo gera o mesmo comprovante');
select ok(not private.expiry_proof_matches(pg_temp.proof('c4000000-0000-4000-8000-000000000004'), pg_temp.proof('c4000000-0000-4000-8000-000000000001')),
  'outro produto (outra regra) gera outro comprovante: prévia desatualizada');
select ok(not private.expiry_proof_matches(pg_temp.proof('c4000000-0000-4000-8000-000000000004'), pg_temp.proof('c4000000-0000-4000-8000-000000000004', now() - interval '9 minutes')),
  'outra hora da operação gera outro comprovante');
select ok(not private.expiry_proof_matches(null, pg_temp.proof('c4000000-0000-4000-8000-000000000004')), 'sem comprovante não confere');
-- Categoria alterada entre a prévia e o registro muda a regra resolvida (e o comprovante).
select pg_temp.proof('c4000000-0000-4000-8000-000000000005') as proof_fruta \gset
update products set category = 'carnes' where id = 'c4000000-0000-4000-8000-000000000005';
select ok(not private.expiry_proof_matches(:'proof_fruta'::jsonb, pg_temp.proof('c4000000-0000-4000-8000-000000000005')),
  'categoria alterada entre a prévia e o registro: o comprovante não confere');
update products set category = 'frutas' where id = 'c4000000-0000-4000-8000-000000000005';

-- 14) Ativação: motor desligado e imune --------------------------------------------------------------------------------
select is(private.expiry_engine_state('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening'), 'off', 'sem ativação: desligado');
select pg_temp.table_counts() as counts_pre_act \gset
select md5(string_agg(c::text, '|' order by c.id)) as containers_hash from containers c \gset
set local role authenticated;
select pg_temp.as_user('c1000000-0000-4000-8000-000000000002');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000001', null, true)$$, '42501', 'Acesso negado.', 'só o proprietário liga o motor');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000003');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000001', null, true)$$, '42501', 'Acesso negado.', 'proprietário de outra empresa não liga o motor');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000001');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000b1',
  'c8000000-0000-4000-8000-000000000001', null, true)$$, '23503', 'Unidade não encontrada.', 'unidade de outra empresa é recusada');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000001', 'opening', true)$$, '55000', 'Esta operação ainda não está pronta para o cálculo automático de validade.',
  'ligar uma operação "not_implemented" é recusado pelo banco');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000001', 'cooking', true)$$, '22023', null, 'operação inexistente é recusada');
select lives_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000002', null, true)$$, 'a chave geral liga (há regra vigente) sem efeito algum: nenhuma operação está pronta');
select is(public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000002', null, true),
  public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000002', null, true), 'mesmo intent_id e mesmos dados: devolve a mesma ativação');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000002', null, false)$$, '23505', 'Identificador já utilizado com outros dados.', 'mesmo intent_id com outros dados: recusado');
select is(public.get_expiry_engine('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1') ->> 'general_enabled', 'true', 'a chave geral aparece ligada');
select is(public.get_expiry_engine('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1') -> 'operations' -> 1 ->> 'state', 'off',
  'com a chave geral ligada o motor segue DESLIGADO: nenhuma operação está pronta');
select is((select count(*)::int from jsonb_array_elements(public.get_expiry_engine('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1') -> 'operations') o
    where o ->> 'status' <> 'not_implemented' or o ->> 'state' <> 'off'), 0, 'todas as operações seguem "not_implemented" e desligadas');
select lives_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000003', null, false)$$, 'desligar sempre é possível');
select lives_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1',
  'c8000000-0000-4000-8000-000000000004', null, true)$$, 'religar');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000003');
select lives_ok($$select public.get_expiry_engine('c2000000-0000-4000-8000-00000000000b', 'c3000000-0000-4000-8000-0000000000b1')$$, 'a outra empresa lê o PRÓPRIO estado');
select throws_ok($$select public.get_expiry_engine('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1')$$, '42501', 'Acesso negado.', 'e não o de outra empresa');
select is(public.get_expiry_engine('c2000000-0000-4000-8000-00000000000b', 'c3000000-0000-4000-8000-0000000000b1') ->> 'general_enabled', 'false', 'a empresa B não herda a ativação de A');
select throws_ok($$select public.set_expiry_engine_activation('c2000000-0000-4000-8000-00000000000b', 'c3000000-0000-4000-8000-0000000000b1',
  'c8000000-0000-4000-8000-000000000010', null, true)$$, '22023', 'Libere antes ao menos uma regra de validade vigente para ligar o cálculo automático.',
  'sem regra liberada e vigente não se liga nem a chave geral');
reset role;
-- T-DESATIVAR (M1a): ligar, desligar e religar não altera nenhum recipiente, cálculo ou regra; só acrescenta ativações.
select is((select md5(string_agg(c::text, '|' order by c.id)) from containers c), :'containers_hash', 'ligar e desligar não altera nenhum recipiente (byte a byte)');
select is((select count(*)::int from expiry_engine_activations where organization_id = 'c2000000-0000-4000-8000-00000000000a'), 3,
  'só as 3 ativações novas foram acrescentadas (ligou, desligou, religou)');
select is((select enabled from expiry_engine_activations where organization_id = 'c2000000-0000-4000-8000-00000000000a' order by seq desc limit 1), true, 'a ordem das ativações é total');
select is(private.container_deadline(:'s_10h'::uuid), now() + interval '10 hours', 'o prazo efetivo não consulta a chave: ligada ou desligada, o mesmo');
select is((select count(*)::int from expiry_calculations), 0, 'nenhum cálculo foi gravado (nenhuma operação usa o motor)');
select throws_ok($$update public.expiry_engine_activations set enabled = false$$, '55000', null, 'ativações são append-only');
select throws_ok($$delete from public.expiry_engine_activations$$, '55000', null, 'ativações não são apagadas');
select throws_ok($$truncate public.expiry_engine_activations$$, '55000', null, 'nem truncadas');

-- 15) Cálculos e itens (append-only; restrições do banco) --------------------------------------------------------------
select r.id as rule_id, v.id as ver_id from expiry_rules r join expiry_rule_versions v on v.rule_id = r.id where r.id = :'r_gen'::uuid \gset
insert into expiry_calculations(id, organization_id, establishment_id, operation_kind, operation_intent_id, rule_id, rule_version_id, resolved_from, rule_kind, mode,
    engine_state, basis_at, decided_at, ceiling_expires_at, computed_expires_at, final_expires_at, outcome, decided_by) values
  ('c9000000-0000-4000-8000-000000000001', 'c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000001',
   :'rule_id', :'ver_id', 'general', 'fixed_duration', 'confirm', 'on', now() - interval '10 minutes', now(), now() + interval '10 hours', now() + interval '10 hours',
   now() + interval '10 hours', 'capped_by_source', 'c1000000-0000-4000-8000-000000000001');
select lives_ok(format($$insert into expiry_calculation_items(organization_id, calculation_id, container_id, position, final_expires_at, role) values
  ('c2000000-0000-4000-8000-00000000000a', 'c9000000-0000-4000-8000-000000000001', %L, 1, now() + interval '10 hours', 'derived')$$, :'s_10h'),
  'um cálculo válido recebe seu item');
select throws_ok(format($$insert into expiry_calculation_items(organization_id, calculation_id, container_id, position, final_expires_at, role) values
  ('c2000000-0000-4000-8000-00000000000a', 'c9000000-0000-4000-8000-000000000001', %L, 2, now() + interval '10 hours', 'derived')$$, :'s_10h'),
  '23505', null, 'um recipiente tem um item por cálculo');
select throws_ok(format($$insert into expiry_calculation_items(organization_id, calculation_id, container_id, position, final_expires_at, role) values
  ('c2000000-0000-4000-8000-00000000000b', 'c9000000-0000-4000-8000-000000000001', %L, 2, now(), 'derived')$$, :'s_100h'),
  '23503', null, 'item de outra empresa não se liga ao cálculo');
select throws_ok(format($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    ceiling_expires_at, computed_expires_at, final_expires_at, outcome, decided_by, rule_id, rule_version_id, resolved_from, rule_kind, mode) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000002', 'on', now() - interval '1 minute', now(),
   now() + interval '5 hours', now() + interval '9 hours', now() + interval '6 hours', 'rule', 'c1000000-0000-4000-8000-000000000001', %L, %L, 'general', 'fixed_duration', 'confirm')$$, :'rule_id', :'ver_id'),
  '23514', null, 'o banco recusa prazo final além da validade da origem');
select throws_ok(format($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    computed_expires_at, final_expires_at, outcome, decided_by, rule_id, rule_version_id, resolved_from, rule_kind, mode) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000003', 'on', now() - interval '1 minute', now(),
   now() + interval '5 hours', now() + interval '6 hours', 'rule', 'c1000000-0000-4000-8000-000000000001', %L, %L, 'general', 'fixed_duration', 'confirm')$$, :'rule_id', :'ver_id'),
  '23514', null, 'o banco recusa prazo final além do calculado (o motor nunca estende)');
select throws_ok($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    final_expires_at, outcome, decided_by) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000004', 'on', now() - interval '1 minute', now(),
   now() + interval '6 hours', 'rule', 'c1000000-0000-4000-8000-000000000001')$$, '23514', null, 'desfecho "regra" sem regra gravada é recusado');
select throws_ok(format($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    computed_expires_at, final_expires_at, outcome, decided_by, rule_id, rule_version_id, resolved_from, rule_kind, mode) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000005', 'on', now() - interval '1 minute', now(),
   now() + interval '6 hours', now() + interval '5 hours', 'shortened', 'c1000000-0000-4000-8000-000000000001', %L, %L, 'general', 'fixed_duration', 'confirm')$$, :'rule_id', :'ver_id'),
  '23514', null, 'encurtar exige justificativa gravada');
select throws_ok(format($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    final_expires_at, outcome, decided_by, rule_id, rule_version_id, resolved_from, rule_kind, mode) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000001', 'on', now() - interval '1 minute', now(),
   now() + interval '5 hours', 'rule', 'c1000000-0000-4000-8000-000000000001', %L, %L, 'general', 'fixed_duration', 'confirm')$$, :'rule_id', :'ver_id'),
  '23505', null, 'uma operação (intent_id) tem um cálculo');
select throws_ok(format($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    final_expires_at, outcome, decided_by, rule_id, rule_version_id, resolved_from, rule_kind, mode) values
  ('c2000000-0000-4000-8000-00000000000b', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000006', 'on', now() - interval '1 minute', now(),
   now() + interval '5 hours', 'rule', 'c1000000-0000-4000-8000-000000000001', %L, %L, 'general', 'fixed_duration', 'confirm')$$, :'rule_id', :'ver_id'),
  '23503', null, 'cálculo de uma empresa não aponta unidade nem regra de outra');
select lives_ok($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    final_expires_at, outcome, decided_by) values
  ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening', 'ca000000-0000-4000-8000-000000000007', 'off', now() - interval '1 minute', now(),
   now() + interval '6 hours', 'manual_no_rule', 'c1000000-0000-4000-8000-000000000001')$$, 'sem regra, o desfecho manual é gravado sem regra');
select throws_ok($$update public.expiry_calculations set outcome = 'rule'$$, '55000', null, 'cálculos são append-only (alteração)');
select throws_ok($$delete from public.expiry_calculation_items$$, '55000', null, 'itens não são apagados');
select throws_ok($$truncate public.expiry_calculations cascade$$, '55000', null, 'cálculos não são truncados');
-- O recipiente aponta o cálculo; nada além disso muda.
select is((select count(*)::int from information_schema.columns where table_name = 'containers' and column_name = 'expiry_calc_id'), 1, 'recipiente tem a coluna do cálculo');
-- RLS: membros leem os cálculos da empresa; outra empresa não vê nada; ninguém escreve direto.
set local role authenticated;
select pg_temp.as_user('c1000000-0000-4000-8000-000000000002');
select is((select count(*)::int from expiry_calculations), 2, 'membro da empresa lê os cálculos dela');
select is((select count(*)::int from expiry_calculation_items), 1, 'e os itens');
select throws_ok($$insert into expiry_calculations(organization_id, establishment_id, operation_kind, operation_intent_id, engine_state, basis_at, decided_at,
    final_expires_at, outcome, decided_by) values ('c2000000-0000-4000-8000-00000000000a', 'c3000000-0000-4000-8000-0000000000a1', 'opening',
    'ca000000-0000-4000-8000-000000000009', 'off', now(), now(), now(), 'manual_no_rule', 'c1000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'a aplicação não grava cálculos direto');
select pg_temp.as_user('c1000000-0000-4000-8000-000000000003');
select is((select count(*)::int from expiry_calculations), 0, 'outra empresa não lê os cálculos de A');
select is((select count(*)::int from expiry_calculation_items), 0, 'nem os itens');
select throws_ok($$select count(*) from public.expiry_engine_activations$$, '42501', null, 'ativações não são lidas direto');
reset role;

-- 16) Bloqueio consultivo: mesma chave para o mesmo alvo e chaves diferentes para alvos diferentes -------------------
select is(private.expiry_target_lock_key('c2000000-0000-4000-8000-00000000000a', 'product', 'p1', 'opening', 'ambient'),
  private.expiry_target_lock_key('c2000000-0000-4000-8000-00000000000a', 'product', 'p1', 'opening', 'ambient'), 'a chave do alvo é determinística');
select isnt(private.expiry_target_lock_key('c2000000-0000-4000-8000-00000000000a', 'product', 'p1', 'opening', 'ambient'),
  private.expiry_target_lock_key('c2000000-0000-4000-8000-00000000000b', 'product', 'p1', 'opening', 'ambient'), 'empresas diferentes não compartilham a chave');
select isnt(private.expiry_target_lock_key('c2000000-0000-4000-8000-00000000000a', 'product', 'p1', 'opening', 'ambient'),
  private.expiry_target_lock_key('c2000000-0000-4000-8000-00000000000a', 'product', 'p1', 'opening', 'refrigerated'), 'conservações diferentes não compartilham a chave');
select is(private.lock_expiry_candidates('c2000000-0000-4000-8000-00000000000a', 'c4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated'), 'carnes',
  'o bloqueio compartilhado devolve a categoria lida (para o comprovante)');
select is((select count(*)::int from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and mode = 'ShareLock'), 3,
  'o registro toma 3 bloqueios compartilhados (produto, categoria e geral)');

select * from finish();
rollback;
