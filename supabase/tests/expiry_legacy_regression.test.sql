-- D-085 / M0: rede de segurança do motor de validade. SOMENTE caracteriza o comportamento ATUAL (sem motor,
-- sem regras lidas por fluxo) e guarda o inventário. Não altera código funcional. Qualquer fatia futura que
-- mude uma destas listas precisa atualizar este teste E docs/INVENTARIO_VALIDADE_M0.md, de propósito.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- 1) Guarda do inventário: funções que leem as colunas de validade do legado.
--    Surgiu leitor novo, ou um sumiu? Falha até o inventário ser revisto.
select is(
  (select array_agg(n.nspname || '.' || p.proname order by n.nspname, p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prosrc ~ '\m(expiry_date|expires_at|source_expiry_date|original_expiry_date)\M'),
  array[
    'private.apply_stock_exit', 'private.container_balance_problems', 'private.handle_container',
    'private.init_container_balance', 'private.prepare_container', 'private.receive_batch_core',
    'private.register_production', 'private.stock_conservation_problems',
    'public.container_expiry_summary', 'public.list_containers', 'public.pilot_metrics'
  ],
  'inventário M0: funções que leem a validade do legado são exatamente estas 11');

-- 2) Guarda das colunas de validade (fora das tabelas de regras da D-084).
select is(
  (select array_agg(table_name || '.' || column_name order by table_name, column_name)
     from information_schema.columns
    where table_schema = 'public' and column_name ~ 'expir' and table_name not like 'expiry\_rule%'),
  array[
    'batch_receipts.expiry_date', 'batch_receipts.expiry_origin', 'batch_receipts.original_expiry_date',
    'container_balances.expiry_date', 'container_handlings.expiry_date', 'container_handlings.source_expiry_date',
    'containers.expiry_date', 'containers.expiry_origin', 'establishment_settings.portion_expiry_rule'
  ],
  'inventário M0: colunas de validade do legado são exatamente estas 9 (sem expires_at ainda)');

-- 3) Guarda das restrições que prendem a validade por DATA (herança, teto e FK por (id, expiry_date)).
select is(
  (select array_agg(conrelid::regclass::text || '.' || conname order by conrelid::regclass::text, conname)
     from pg_constraint
    where connamespace = 'public'::regnamespace
      and conrelid::regclass::text in ('containers', 'container_handlings')
      and (conname ~ 'expiry')),
  array[
    'container_handlings.container_handlings_expiry_not_after_source_check',
    'container_handlings.container_handlings_id_expiry_key',
    'container_handlings.container_handlings_source_expiry_fk',
    'containers.containers_expiry_date_check',
    'containers.containers_handling_expiry_fk',
    'containers.containers_id_expiry_key'
  ],
  'inventário M0: restrições de validade por data em containers e container_handlings');

-- 4) Nenhum motor: nada do que a D-085 vai criar existe ainda (a M1a é que cria, com autorização).
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.proname in ('container_deadline', 'compute_expiry', 'preview_expiry')),
  0, 'M0: container_deadline, compute_expiry e preview_expiry ainda não existem');
select is(
  (select count(*)::int from information_schema.tables
    where table_schema = 'public'
      and table_name in ('expiry_calculations', 'expiry_calculation_items', 'expiry_engine_operations', 'expiry_engine_activations')),
  0, 'M0: tabelas do motor ainda não existem');
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public' and column_name in ('expires_at', 'first_opened_at', 'expiry_calc_id', 'expiry_engine_enabled')),
  0, 'M0: colunas do motor ainda não existem');

-- 5) Fórmula de referência do legado (executável), em fusos variados, inclusive com salto de horário de verão e
--    fusos ±14h/−11h: "vence no fim do dia da data" == o primeiro instante em que a data local passa de D é
--    ((D + 1)::timestamp at time zone fuso). É o contrato que a M1a deve reproduzir em container_deadline.
create function pg_temp.legacy_boundary_ok(p_tz text, p_d date) returns boolean language sql as $$
  with t as (select ((p_d + 1)::timestamp at time zone p_tz) as at_deadline)
  select ((at_deadline - interval '1 microsecond') at time zone p_tz)::date <= p_d   -- último instante: ainda vale
     and (at_deadline at time zone p_tz)::date > p_d                                 -- no instante: já venceu
  from t
$$;
select ok(pg_temp.legacy_boundary_ok(tz, d), format('limite do dia legado correto em %s para %s', tz, d))
  from (values
    ('America/Sao_Paulo', date '2026-12-08'), ('America/Sao_Paulo', date '2018-11-03'),
    ('America/Sao_Paulo', date '2018-02-17'), ('America/New_York', date '2026-03-07'),
    ('America/New_York', date '2026-03-08'), ('America/New_York', date '2026-11-01'),
    ('Pacific/Kiritimati', date '2026-12-08'), ('Pacific/Pago_Pago', date '2026-12-08'),
    ('Australia/Lord_Howe', date '2026-10-03'), ('America/Havana', date '2026-03-07')
  ) as v(tz, d);

-- 6) Instantes exatos em São Paulo (UTC−3, sem horário de verão hoje): 23:59:59,999999 local ainda é o dia;
--    00:00:00 local já é o dia seguinte. Fixa a semântica de "fim do dia" e do prazo que acaba à meia-noite.
select is(('2026-12-09 02:59:59.999999+00'::timestamptz at time zone 'America/Sao_Paulo')::date, date '2026-12-08',
  '23:59:59,999999 locais ainda pertencem ao dia 08/12');
select is(('2026-12-09 03:00:00+00'::timestamptz at time zone 'America/Sao_Paulo')::date, date '2026-12-09',
  '00:00:00 local já pertence ao dia seguinte');
select is(((('2026-12-09 03:00:00+00'::timestamptz - interval '1 microsecond') at time zone 'America/Sao_Paulo')::date), date '2026-12-08',
  'prazo exatamente à meia-noite local projeta a data do dia anterior (contrato da M1a)');

select * from finish();
rollback;
