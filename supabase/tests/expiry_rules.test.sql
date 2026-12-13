-- Validade automática, primeira fatia (D-084): cadastro de regras, versões e liberações técnicas.
-- Garante: tabelas vazias (sem prazo padrão), sem efeito nos fluxos existentes, só o proprietário ativo, isolamento
-- entre empresas, unicidade com campos nulos, limites iguais em horas e dias, ordem e vigência determinísticas,
-- imutabilidade do histórico, idempotência e privacidade dos dados técnicos. Dados sintéticos.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- 1) Nenhum prazo, regra ou valor padrão (T-SEM-PADRAO) ---------------------------------------------------
select is((select count(*)::int from public.expiry_rules), 0, 'sem regra pré-cadastrada');
select is((select count(*)::int from public.expiry_rule_versions), 0, 'sem versão pré-cadastrada');
select is((select count(*)::int from public.expiry_rule_releases), 0, 'sem liberação pré-cadastrada');

-- 2) Sem efeito nos fluxos existentes (T-NAO-EFEITO) ------------------------------------------------------
select is(
  (select coalesce(string_agg(n.nspname || '.' || p.proname, ',' order by 1), '') from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     and p.prokind = 'f' and p.proname not in ('assert_history_protected', 'reset_test_environment', 'create_expiry_rule', 'add_expiry_rule_version', 'release_expiry_rule_version',
       'retire_expiry_rule', 'list_expiry_rules', 'expiry_rule_current_version', 'guard_expiry_rules',
       'check_expiry_rule_product',
       -- D-085 M1a (aditiva): só estas funções NOVAS do motor leem as regras; nenhuma função de fluxo ou de leitura.
       'compute_expiry', 'set_expiry_engine_activation')
     and pg_get_functiondef(p.oid) ~* 'expiry_rules|expiry_rule_versions|expiry_rule_releases'),
  '', 'nenhuma função existente de fluxo ou de leitura lê ou grava as tabelas de regras (só as novas do motor aditivo, M1a)');
select is(
  (select coalesce(string_agg(c.relname || '.' || a.attname, ',' order by 1), '')
     from pg_attribute a join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relname in ('containers', 'batch_receipts', 'container_handlings')
      and a.attnum > 0 and not a.attisdropped and a.attname ~* '(expiry_rule|expires_at|review)'),
  'containers.expires_at', 'lotes e manipulações não ganharam coluna de regra, validade com hora ou revisão; recipientes só ganharam expires_at (M1a, aditiva e anulável)');
select is(
  (select coalesce(string_agg(t.tgname, ',' order by 1), '') from pg_trigger t
    where not t.tgisinternal and t.tgrelid in ('public.containers'::regclass, 'public.batch_receipts'::regclass,
      'public.stock_movements'::regclass) and pg_get_triggerdef(t.oid) ~* 'expiry_rules|expiry_rule_versions|expiry_rule_releases'),
  '', 'nenhum gatilho de recebimento, recipiente ou movimento usa as regras');

-- 3) Permissões e RLS ----------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.expiry_rules'::regclass), 'RLS em expiry_rules');
select ok((select relrowsecurity from pg_class where oid = 'public.expiry_rule_versions'::regclass), 'RLS em expiry_rule_versions');
select ok((select relrowsecurity from pg_class where oid = 'public.expiry_rule_releases'::regclass), 'RLS em expiry_rule_releases');
select is(
  (select coalesce(string_agg(t || ':' || r.role || ':' || p.priv, ',' order by 1), '')
     from unnest(array['public.expiry_rules', 'public.expiry_rule_versions', 'public.expiry_rule_releases']) t
     cross join unnest(array['anon', 'authenticated']) r(role)
     cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p(priv)
    where has_table_privilege(r.role, t::regclass, p.priv)),
  '', 'a aplicação não lê nem escreve as tabelas diretamente (só por funções do proprietário)');
select is(
  (select coalesce(string_agg(t || ':' || p.priv, ',' order by 1), '')
     from unnest(array['public.expiry_rules', 'public.expiry_rule_versions', 'public.expiry_rule_releases']) t
     cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p(priv)
    where has_table_privilege('service_role', t::regclass, p.priv)),
  '', 'nem o service_role lê ou escreve as regras, versões e liberações (referências técnicas, observações e nomes são dados da empresa)');
select is(
  (select coalesce(string_agg(p.proname, ',' order by 1), '') from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('create_expiry_rule', 'add_expiry_rule_version',
      'release_expiry_rule_version', 'retire_expiry_rule', 'list_expiry_rules') and (p.prosecdef
      or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute'))),
  '', 'funções públicas são SECURITY INVOKER, fechadas para anon e abertas para authenticated');
select lives_ok($$select private.assert_history_protected()$$, 'proteção do histórico inclui as novas tabelas');
select is(
  (select count(*)::int from unnest(array['batch_receipts', 'containers', 'stock_movements', 'entity_changes', 'container_handlings',
      'handling_voids', 'occurrences', 'occurrence_decisions', 'location_moves', 'batch_productions', 'production_voids',
      'production_label_downloads', 'production_temperatures', 'expiry_rule_versions', 'expiry_rule_releases']) t(name)
    where (length(pg_get_functiondef('private.assert_history_protected()'::regprocedure))
         - length(replace(pg_get_functiondef('private.assert_history_protected()'::regprocedure), chr(39) || t.name || chr(39), ''))) / (length(t.name) + 2) = 2),
  15, 'a proteção do histórico confere as 13 tabelas anteriores e as 2 novas, cada uma nas duas listas (nada foi retirado)');
select is(
  (select count(*)::int from pg_trigger g where g.tgrelid in ('public.expiry_rule_versions'::regclass, 'public.expiry_rule_releases'::regclass)
    and g.tgname like '%append_only' and g.tgenabled = 'A'), 2, 'versões e liberações têm o gatilho append-only habilitado');

-- 4) Fixtures ---------------------------------------------------------------------------------------------
insert into auth.users(id) values
 ('e1000000-0000-4000-8000-000000000001'),('e1000000-0000-4000-8000-000000000002'),
 ('e1000000-0000-4000-8000-000000000003'),('e1000000-0000-4000-8000-000000000004');
insert into organizations(id,name) values
 ('e2000000-0000-4000-8000-00000000000a','A'),('e2000000-0000-4000-8000-00000000000b','B');
insert into establishments(id,organization_id,name,timezone) values
 ('e3000000-0000-4000-8000-0000000000a1','e2000000-0000-4000-8000-00000000000a','Cozinha','America/Sao_Paulo'),
 ('e3000000-0000-4000-8000-0000000000b1','e2000000-0000-4000-8000-00000000000b','UB','America/Sao_Paulo');
insert into memberships(organization_id,user_id,role,display_name,revoked_at) values
 ('e2000000-0000-4000-8000-00000000000a','e1000000-0000-4000-8000-000000000001','owner','Dona Maria',null),
 ('e2000000-0000-4000-8000-00000000000a','e1000000-0000-4000-8000-000000000002','member','Ana Souza',null),
 ('e2000000-0000-4000-8000-00000000000b','e1000000-0000-4000-8000-000000000003','owner','Outra',null),
 ('e2000000-0000-4000-8000-00000000000a','e1000000-0000-4000-8000-000000000004','owner','Revogada',now());
insert into products(id,organization_id,establishment_id,name,unit,storage_condition,kind) values
 ('e4000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','Filé de tilápia','kg','frozen','product'),
 ('e4000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','Molho de tomate','l','refrigerated','preparation'),
 ('e4000000-0000-4000-8000-000000000003','e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','Produto antigo','kg','ambient','product'),
 ('e4000000-0000-4000-8000-0000000000b1','e2000000-0000-4000-8000-00000000000b','e3000000-0000-4000-8000-0000000000b1','Manteiga','kg','refrigerated','product');

-- Inserção direta por quem tem privilégio (defesa em profundidade): campos nulos, unidade reservada e produto de outra empresa.
insert into expiry_rules(id,organization_id,scope,event,storage_condition,intent_id,created_by) values
 ('e5000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-00000000000a','general','opening','refrigerated','e6000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001');
select throws_ok($$insert into expiry_rules(organization_id,scope,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','general','opening','refrigerated','e6000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000001')$$,
  '23505', null, 'duas regras gerais ativas iguais (campos nulos) colidem no banco');
select lives_ok($$insert into expiry_rules(organization_id,scope,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','general','opening','ambient','e6000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000001')$$,
  'outra conservação é outra regra');
select throws_ok($$insert into expiry_rules(organization_id,establishment_id,scope,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','e3000000-0000-4000-8000-0000000000a1','general','production','ambient','e6000000-0000-4000-8000-000000000004','e1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'a unidade da regra está reservada (nula) nesta fatia');
select throws_ok($$insert into expiry_rules(organization_id,scope,product_id,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','product','e4000000-0000-4000-8000-0000000000b1','opening','ambient','e6000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000001')$$,
  '23503', 'Produto de outra empresa.', 'o banco recusa produto de outra empresa mesmo sem passar pela função');
select throws_ok($$insert into expiry_rules(organization_id,scope,category,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','category','doces','opening','ambient','e6000000-0000-4000-8000-000000000006','e1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'categoria fora da lista da D-082 é recusada');
select throws_ok($$insert into expiry_rules(organization_id,scope,category,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','general','molhos','opening','ambient','e6000000-0000-4000-8000-000000000007','e1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'regra geral não pode ter categoria');
select throws_ok($$insert into expiry_rules(organization_id,scope,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','general','freezing','refrigerated','e6000000-0000-4000-8000-000000000008','e1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'congelar só resulta em congelado');
select throws_ok($$insert into expiry_rules(organization_id,scope,event,storage_condition,intent_id,created_by) values
  ('e2000000-0000-4000-8000-00000000000a','general','thawing','frozen','e6000000-0000-4000-8000-000000000009','e1000000-0000-4000-8000-000000000001')$$,
  '23514', null, 'descongelar nunca resulta em congelado');
select throws_ok($$delete from public.expiry_rules$$, '55000', null, 'regra não é apagada');
select throws_ok($$truncate public.expiry_rules cascade$$, '55000', null, 'nem truncada');
select throws_ok($$update public.expiry_rules set scope = 'product' where id = 'e5000000-0000-4000-8000-000000000001'$$,
  '55000', null, 'só a aposentadoria altera a regra');

-- 5) Escritas pelas funções ---------------------------------------------------------------------------------
set local role authenticated;
create function pg_temp.as_user(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.rule(p_n int, p_scope text, p_cat text, p_prod uuid, p_event text, p_storage text,
  p_org uuid default 'e2000000-0000-4000-8000-00000000000a') returns uuid language sql as $$
  select public.create_expiry_rule(p_org, ('e7000000-0000-4000-8000-0000000000' || lpad(p_n::text, 2, '0'))::uuid,
    p_scope, p_cat, p_prod, p_event, p_storage)
$$;
create function pg_temp.ver(p_n int, p_rule uuid, p_kind text, p_val int, p_unit text, p_mode text default 'manual_reference',
  p_ref text default 'POP de armazenamento rev. 2', p_org uuid default 'e2000000-0000-4000-8000-00000000000a') returns uuid language sql as $$
  select public.add_expiry_rule_version(p_org, ('e8000000-0000-4000-8000-0000000000' || lpad(p_n::text, 2, '0'))::uuid,
    p_rule, p_kind, p_val, p_unit, p_mode, 'technical_procedure', p_ref, null)
$$;
create function pg_temp.rel(p_n int, p_version uuid, p_name text default 'Dra. Teste', p_ref text default 'Manual técnico rev. 3',
  p_reg text default null, p_from timestamptz default null) returns uuid language sql as $$
  select public.release_expiry_rule_version('e2000000-0000-4000-8000-00000000000a',
    ('e9000000-0000-4000-8000-0000000000' || lpad(p_n::text, 2, '0'))::uuid, p_version, p_name, p_ref, p_reg, p_from)
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- 5.1) Só o proprietário ativo --------------------------------------------------------------------------------
select pg_temp.as_user('e1000000-0000-4000-8000-000000000002');
select throws_ok($$select pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated')$$, '42501', 'Acesso negado.', 'colaborador não cria regra');
select throws_ok($$select public.list_expiry_rules('e2000000-0000-4000-8000-00000000000a')$$, '42501', 'Acesso negado.', 'colaborador não lê regras nem dados técnicos');
select pg_temp.as_user('e1000000-0000-4000-8000-000000000004');
select throws_ok($$select pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated')$$, '42501', 'Acesso negado.', 'proprietário revogado não cria regra');
select pg_temp.as_user('e1000000-0000-4000-8000-000000000003');
select throws_ok($$select pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated')$$, '42501', 'Acesso negado.', 'proprietário de outra empresa não cria regra aqui');
select throws_ok($$select public.list_expiry_rules('e2000000-0000-4000-8000-00000000000a')$$, '42501', 'Acesso negado.', 'nem lê');
reset role;
select is((select count(*)::int from public.expiry_rules where intent_id::text like 'e7%'), 0, 'recusas não gravam nada');

-- 5.2) Criar regra -----------------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select isnt(pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated'), null, 'regra geral por evento e conservação (P14)');
select isnt(pg_temp.rule(2, 'category', 'pastosos_doces', null, 'opening', 'refrigerated'), null, 'regra por categoria, inclusive a nova Pastosos/doces');
select isnt(pg_temp.rule(3, 'product', null, 'e4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated'), null, 'regra específica por produto');
select is(pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated'), pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated'),
  'repetir a mesma tentativa devolve a mesma regra');
select throws_ok($$select pg_temp.rule(1, 'general', null, null, 'opening', 'ambient')$$, '23505', 'Identificador já utilizado com outros dados.',
  'a mesma tentativa com outros dados é recusada');
select throws_ok($$select pg_temp.rule(10, 'general', null, null, 'production', 'refrigerated')$$, '23505', null,
  'regra geral ativa repetida (campos nulos) é recusada pela função');
select throws_ok($$select pg_temp.rule(11, 'category', 'pastosos_doces', null, 'opening', 'refrigerated')$$, '23505', null, 'categoria repetida é recusada');
select throws_ok($$select pg_temp.rule(12, 'product', null, 'e4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated')$$, '23505', null, 'produto repetido é recusado');
select throws_ok($$select pg_temp.rule(13, 'category', 'doces', null, 'opening', 'refrigerated')$$, '22023', 'Alvo da regra inválido.', 'categoria inventada');
select throws_ok($$select pg_temp.rule(14, 'general', 'molhos', null, 'opening', 'refrigerated')$$, '22023', 'Alvo da regra inválido.', 'geral com categoria');
select throws_ok($$select pg_temp.rule(15, 'product', null, null, 'opening', 'refrigerated')$$, '22023', 'Alvo da regra inválido.', 'produto sem produto');
select throws_ok($$select pg_temp.rule(16, 'general', null, null, 'freezing', 'refrigerated')$$, '22023', 'Combinação de evento e conservação inválida.', 'congelar para refrigerado');
select throws_ok($$select pg_temp.rule(17, 'general', null, null, 'thawing', 'frozen')$$, '22023', 'Combinação de evento e conservação inválida.', 'descongelar para congelado');
select throws_ok($$select pg_temp.rule(18, 'general', null, null, 'cozinhar', 'frozen')$$, '22023', 'Dados da regra inválidos.', 'evento inventado');
select isnt(pg_temp.rule(19, 'general', null, null, 'freezing', 'frozen'), null, 'congelar resulta em congelado');
select isnt(pg_temp.rule(20, 'general', null, null, 'thawing', 'refrigerated'), null, 'descongelar resulta em refrigerado');
select throws_ok($$select pg_temp.rule(21, 'product', null, 'e4000000-0000-4000-8000-0000000000b1', 'opening', 'ambient')$$, '23503', 'Produto não encontrado.',
  'produto de outra empresa é tratado como inexistente');
select throws_ok($$select pg_temp.rule(22, 'product', null, 'e4000000-0000-4000-8000-000000000001', 'production', 'ambient')$$, '22023',
  'Regra de produção só vale para preparação própria.', 'produção só para preparação');
select isnt(pg_temp.rule(23, 'product', null, 'e4000000-0000-4000-8000-000000000002', 'production', 'refrigerated'), null, 'produção de preparação própria');
select public.set_product_archived('e2000000-0000-4000-8000-00000000000a', 'e3000000-0000-4000-8000-0000000000a1', 'e4000000-0000-4000-8000-000000000003', true);
select throws_ok($$select pg_temp.rule(24, 'product', null, 'e4000000-0000-4000-8000-000000000003', 'opening', 'ambient')$$, '22023',
  'Produto arquivado não recebe regra nova.', 'produto arquivado não recebe regra nova');

-- 5.3) Versões: limites iguais em horas e dias ----------------------------------------------------------------
create temp table t_rules as select
  pg_temp.rule(1, 'general', null, null, 'production', 'refrigerated') as general_prod,
  pg_temp.rule(2, 'category', 'pastosos_doces', null, 'opening', 'refrigerated') as cat_open,
  pg_temp.rule(3, 'product', null, 'e4000000-0000-4000-8000-000000000001', 'opening', 'refrigerated') as prod_open,
  pg_temp.rule(19, 'general', null, null, 'freezing', 'frozen') as freezing;
grant select on t_rules to authenticated;
create temp table t_vers(n int primary key, id uuid not null);
grant select on t_vers to authenticated;
create function pg_temp.vid(p_n int) returns uuid language sql stable as $$ select id from t_vers where n = p_n $$;
grant execute on function pg_temp.vid(int) to authenticated;
select isnt(pg_temp.ver(1, (select general_prod from t_rules), 'fixed_duration', 48, 'hours'), null, 'versão 1: 48 horas');
select isnt(pg_temp.ver(2, (select general_prod from t_rules), 'fixed_duration', 2, 'days', 'confirm'), null, 'versão 2: 2 dias');
reset role;
insert into t_vers select right(intent_id::text, 2)::int, id from public.expiry_rule_versions on conflict do nothing;
select is((select duration_hours from public.expiry_rule_versions where intent_id = 'e8000000-0000-4000-8000-000000000001'),
  (select duration_hours from public.expiry_rule_versions where intent_id = 'e8000000-0000-4000-8000-000000000002'),
  '48 horas e 2 dias valem a mesma duração (equivalência entre unidades)');
select is((select array_agg(version order by version) from public.expiry_rule_versions where rule_id = (select general_prod from t_rules)),
  array[1, 2], 'versões numeradas em sequência');
select is((select day_counting from public.expiry_rule_versions where intent_id = 'e8000000-0000-4000-8000-000000000002'), 'elapsed',
  'dias contam em tempo decorrido');
select is((select day_counting from public.expiry_rule_versions where intent_id = 'e8000000-0000-4000-8000-000000000001'), null,
  'horas não têm contagem de dias');
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select isnt(pg_temp.ver(3, (select general_prod from t_rules), 'fixed_duration', 365, 'days'), null, 'o teto é 365 dias');
select isnt(pg_temp.ver(4, (select general_prod from t_rules), 'fixed_duration', 8760, 'hours'), null, 'e 8760 horas, a mesma grandeza');
select throws_ok($$select pg_temp.ver(5, (select general_prod from t_rules), 'fixed_duration', 366, 'days')$$, '22023', 'Duração inválida.', '366 dias é recusado');
select throws_ok($$select pg_temp.ver(6, (select general_prod from t_rules), 'fixed_duration', 8761, 'hours')$$, '22023', 'Duração inválida.', '8761 horas é recusado');
select throws_ok($$select pg_temp.ver(7, (select general_prod from t_rules), 'fixed_duration', 0, 'hours')$$, '22023', 'Duração inválida.', 'zero é recusado');
select throws_ok($$select pg_temp.ver(8, (select general_prod from t_rules), 'fixed_duration', 2147483647, 'days')$$, '22023', 'Duração inválida.', 'valor enorme não estoura a conta');
select throws_ok($$select pg_temp.ver(9, (select general_prod from t_rules), 'fixed_duration', 3, 'weeks')$$, '22023', 'Duração inválida.', 'unidade inventada');
select throws_ok($$select pg_temp.ver(10, (select general_prod from t_rules), 'fixed_duration', null, null)$$, '22023', 'Duração inválida.', 'prazo fixo sem duração');
select throws_ok($$select pg_temp.ver(11, (select general_prod from t_rules), 'fixed_duration', 3, 'days', 'manual_reference', '   ')$$, '22023',
  'Dados da versão inválidos.', 'referência técnica vazia');
select throws_ok($$select pg_temp.ver(12, (select general_prod from t_rules), 'fixed_duration', 3, 'days', 'automatico')$$, '22023',
  'Dados da versão inválidos.', 'modo inventado');
-- Segue o fabricante (P15): só abertura, sem duração, sem modo obrigatório.
select isnt(pg_temp.ver(13, (select cat_open from t_rules), 'follow_manufacturer', null, null, 'confirm'), null, 'abertura pode seguir o fabricante após aberto');
select throws_ok($$select pg_temp.ver(15, (select general_prod from t_rules), 'follow_manufacturer', null, null)$$, '22023',
  'Só a abertura pode seguir a validade do fabricante.', 'produção não segue o fabricante');
select throws_ok($$select pg_temp.ver(16, (select cat_open from t_rules), 'follow_manufacturer', 3, 'days', 'confirm')$$, '22023',
  'Regra que segue o fabricante não tem duração nem modo obrigatório.', 'seguir o fabricante não tem duração');
select throws_ok($$select pg_temp.ver(17, (select cat_open from t_rules), 'follow_manufacturer', null, null, 'mandatory')$$, '22023',
  'Regra que segue o fabricante não tem duração nem modo obrigatório.', 'seguir o fabricante não é obrigatório');
-- Idempotência da versão.
select is(pg_temp.ver(1, (select general_prod from t_rules), 'fixed_duration', 48, 'hours'),
  pg_temp.vid(1),
  'repetir a tentativa devolve a mesma versão');
select throws_ok($$select pg_temp.ver(1, (select general_prod from t_rules), 'fixed_duration', 49, 'hours')$$, '23505',
  'Identificador já utilizado com outros dados.', 'mesma tentativa com outra duração é recusada');
select throws_ok($$select pg_temp.ver(18, '00000000-0000-4000-8000-000000000000', 'fixed_duration', 3, 'days')$$, '23503', 'Regra não encontrada.', 'regra inexistente');

reset role;
insert into t_vers select right(intent_id::text, 2)::int, id from public.expiry_rule_versions on conflict do nothing;
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');

-- 5.4) Liberação técnica, ordem e vigência ----------------------------------------------------------------------
select throws_ok($$select pg_temp.rel(1, pg_temp.vid(1), '', 'Manual')$$,
  '22023', 'Nome do responsável técnico e referência do documento técnico são obrigatórios.', 'nome do responsável é obrigatório');
select throws_ok($$select pg_temp.rel(1, pg_temp.vid(1), 'Dra. Teste', '  ')$$,
  '22023', 'Nome do responsável técnico e referência do documento técnico são obrigatórios.', 'referência do documento é obrigatória');
select throws_ok($$select pg_temp.rel(1, pg_temp.vid(1), 'Dra. Teste', 'Manual', null, now() - interval '1 hour')$$,
  '22023', 'O início da vigência não pode estar no passado.', 'vigência no passado');
select isnt(pg_temp.rel(1, pg_temp.vid(1), 'Dra. Teste', 'Manual técnico rev. 3', 'CRN-0 000'), null,
  'liberação com nome, referência e registro profissional opcional');
select is(pg_temp.rel(1, pg_temp.vid(1), 'Dra. Teste', 'Manual técnico rev. 3', 'CRN-0 000'),
  pg_temp.rel(1, pg_temp.vid(1), 'Dra. Teste', 'Manual técnico rev. 3', 'CRN-0 000'), 'repetir a liberação devolve a mesma');
select throws_ok($$select pg_temp.rel(2, pg_temp.vid(1))$$, '23505',
  'Esta versão já foi liberada.', 'versão não é liberada duas vezes');
select throws_ok($$select pg_temp.rel(3, pg_temp.vid(2))$$, '22023',
  'O início da vigência precisa ser posterior ao da liberação anterior.', 'não há duas liberações no mesmo instante de vigência');
reset role;
select is((select declaration_kind from public.expiry_rule_releases limit 1), 'owner_declaration', 'a liberação é declaração do proprietário, não assinatura da RT');
select is((select released_by_name from public.expiry_rule_releases limit 1), 'Dona Maria', 'guarda o nome de quem liberou');
select ok((select effective_from >= released_at from public.expiry_rule_releases limit 1), 'vigência nunca anterior à liberação');
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select isnt(pg_temp.rel(4, pg_temp.vid(2), 'Dra. Teste', 'Manual técnico rev. 4', null, now() + interval '1 day'), null,
  'versão 2 liberada com vigência futura');
select isnt(pg_temp.rel(5, pg_temp.vid(3), 'Dra. Teste', 'Manual técnico rev. 5', null, now() + interval '3 days'), null,
  'versão 3 liberada com vigência ainda mais futura');
select is(pg_temp.rel(4, pg_temp.vid(2), 'Dra. Teste', 'Manual técnico rev. 4', null, now() + interval '1 day'),
  pg_temp.rel(4, pg_temp.vid(2), 'Dra. Teste', 'Manual técnico rev. 4', null, now() + interval '1 day'),
  'repetir a liberação com a mesma data explícita devolve a mesma');
select throws_ok($$select pg_temp.rel(4, pg_temp.vid(2), 'Dra. Teste', 'Manual técnico rev. 4', null, now() + interval '2 days')$$,
  '23505', 'Identificador já utilizado com outros dados.', 'mesma tentativa com outra data de vigência é recusada');
select throws_ok($$select pg_temp.rel(4, pg_temp.vid(2), 'Dra. Teste', 'Manual técnico rev. 4')$$,
  '23505', 'Identificador já utilizado com outros dados.', 'data explícita repetida como liberação imediata é recusada');
select throws_ok($$select pg_temp.rel(1, pg_temp.vid(1), 'Dra. Teste', 'Manual técnico rev. 3', 'CRN-0 000', now() + interval '9 days')$$,
  '23505', 'Identificador já utilizado com outros dados.', 'liberação imediata repetida com data explícita é recusada');
reset role;
select is(private.expiry_rule_current_version((select general_prod from t_rules), now() - interval '1 minute'), null, 'antes da primeira vigência não há versão vigente');
select is(private.expiry_rule_current_version((select general_prod from t_rules), now() + interval '12 hours'),
  pg_temp.vid(1), 'entre as duas, vale a primeira');
select is(private.expiry_rule_current_version((select general_prod from t_rules), now() + interval '2 days'),
  pg_temp.vid(2), 'depois da segunda vigência, vale a segunda');
select is(private.expiry_rule_current_version((select general_prod from t_rules), now() + interval '2 days'),
  private.expiry_rule_current_version((select general_prod from t_rules), now() + interval '2 days'), 'o resultado é determinístico');
-- Versão antiga não é liberada depois de uma mais nova.
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select throws_ok($$select pg_temp.rel(6, pg_temp.vid(1))$$, '23505', null, 'primeira já liberada');
select isnt(pg_temp.ver(30, (select prod_open from t_rules), 'fixed_duration', 3, 'days'), null, 'regra de produto: versão 1');
select isnt(pg_temp.ver(31, (select prod_open from t_rules), 'fixed_duration', 4, 'days'), null, 'regra de produto: versão 2');
reset role;
insert into t_vers select right(intent_id::text, 2)::int, id from public.expiry_rule_versions on conflict do nothing;
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select isnt(pg_temp.rel(7, pg_temp.vid(31)), null, 'libera a versão 2 primeiro');
select throws_ok($$select pg_temp.rel(8, pg_temp.vid(30))$$, '22023',
  'Já existe liberação de uma versão mais nova desta regra.', 'não se libera a versão 1 depois da 2');

-- 5.5) Aposentar ---------------------------------------------------------------------------------------------------
select throws_ok($$select public.retire_expiry_rule('e2000000-0000-4000-8000-00000000000a', (select freezing from t_rules), '  ')$$, '22023',
  'O motivo da aposentadoria é obrigatório.', 'aposentar exige motivo');
select is(public.retire_expiry_rule('e2000000-0000-4000-8000-00000000000a', (select freezing from t_rules), 'Procedimento revisado'), (select freezing from t_rules), 'aposenta a regra');
select is(public.retire_expiry_rule('e2000000-0000-4000-8000-00000000000a', (select freezing from t_rules), 'Outro motivo'), (select freezing from t_rules), 'repetir é inofensivo');
select throws_ok($$select pg_temp.ver(40, (select freezing from t_rules), 'fixed_duration', 24, 'hours')$$, '22023', 'Regra aposentada não recebe versão nova.', 'regra aposentada não recebe versão');
select isnt(pg_temp.rule(41, 'general', null, null, 'freezing', 'frozen'), (select freezing from t_rules), 'depois de aposentada, o mesmo alvo pode ter regra nova');
reset role;
select is((select retired_reason from public.expiry_rules where id = (select freezing from t_rules)), 'Procedimento revisado', 'o motivo e a autoria originais permanecem');
select is((select retired_by::text from public.expiry_rules where id = (select freezing from t_rules)), 'e1000000-0000-4000-8000-000000000001', 'guarda quem aposentou');

-- 5.6) Caso-limite da idempotência: data explícita igual ao instante da liberação não é liberação imediata ----------------
select isnt(pg_temp.rule(80, 'category', 'molhos', null, 'opening', 'ambient'), null, 'regra para o caso-limite da vigência');
select isnt(pg_temp.ver(81, (select id from public.expiry_rules where intent_id = 'e7000000-0000-4000-8000-000000000080'), 'fixed_duration', 2, 'days'),
  null, 'versão para o caso-limite da vigência');
reset role;
insert into t_vers select right(intent_id::text, 2)::int, id from public.expiry_rule_versions where intent_id = 'e8000000-0000-4000-8000-000000000081' on conflict do nothing;
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select isnt(pg_temp.rel(82, pg_temp.vid(81), 'Dra. Teste', 'Manual técnico rev. 3', null, now()), null,
  'liberação com data explícita igual ao instante da liberação');
select is(pg_temp.rel(82, pg_temp.vid(81), 'Dra. Teste', 'Manual técnico rev. 3', null, now()),
  pg_temp.rel(82, pg_temp.vid(81), 'Dra. Teste', 'Manual técnico rev. 3', null, now()), 'repetir com a mesma data explícita devolve a mesma');
select throws_ok($$select pg_temp.rel(82, pg_temp.vid(81), 'Dra. Teste', 'Manual técnico rev. 3')$$, '23505',
  'Identificador já utilizado com outros dados.', 'a mesma data explícita não vale como pedido de vigência imediata');
reset role;
select is((select effective_immediate from public.expiry_rule_releases where intent_id = 'e9000000-0000-4000-8000-000000000082'), false,
  'a liberação com data explícita fica registrada como não imediata');
select is((select effective_immediate from public.expiry_rule_releases where intent_id = 'e9000000-0000-4000-8000-000000000001'), true,
  'a liberação sem data fica registrada como imediata');
select throws_ok($$update public.expiry_rule_releases set effective_immediate = false$$, '55000', null, 'o pedido registrado não é alterado');
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
reset role;

-- 6) Imutabilidade --------------------------------------------------------------------------------------------------
select throws_ok($$update public.expiry_rule_versions set mode = 'mandatory'$$, '55000', null, 'versão não é alterada');
select throws_ok($$delete from public.expiry_rule_versions$$, '55000', null, 'nem apagada');
select throws_ok($$truncate public.expiry_rule_versions cascade$$, '55000', null, 'nem truncada');
select throws_ok($$update public.expiry_rule_releases set technical_reference = 'outra'$$, '55000', null, 'liberação não é alterada');
select throws_ok($$delete from public.expiry_rule_releases$$, '55000', null, 'nem apagada');
select throws_ok($$update public.expiry_rules set retired_reason = 'trocado' where id = (select freezing from t_rules)$$, '55000', null, 'a aposentadoria não é reescrita');
select throws_ok($$update public.expiry_rules set retired_at = null, retired_by = null, retired_reason = null where id = (select freezing from t_rules)$$,
  '55000', null, 'nem desfeita');

-- 7) Leitura do proprietário e privacidade ------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select is(jsonb_array_length(public.list_expiry_rules('e2000000-0000-4000-8000-00000000000a')) > 0, true, 'proprietário lista as regras');
create function pg_temp.reg(p_version int) returns text language sql stable as $$
  select (select v->'release'->>'professionalRegistration' from jsonb_array_elements(r->'versions') v where (v->>'version')::int = p_version)
    from jsonb_array_elements(public.list_expiry_rules('e2000000-0000-4000-8000-00000000000a')) r
   where r->>'id' = (select general_prod::text from t_rules)
$$;
grant execute on function pg_temp.reg(int) to authenticated;
select is(pg_temp.reg(1), 'CRN-0 000', 'o proprietário vê o registro profissional informado');
select is(pg_temp.reg(2), null, 'sem registro informado, nada aparece');
select is((select r->>'currentVersionId' is not null from jsonb_array_elements(public.list_expiry_rules('e2000000-0000-4000-8000-00000000000a')) r
  where r->>'id' = (select general_prod::text from t_rules)), true, 'a listagem aponta a versão vigente');

-- 8) Isolamento entre empresas --------------------------------------------------------------------------------------------
select pg_temp.as_user('e1000000-0000-4000-8000-000000000003');
select is(public.list_expiry_rules('e2000000-0000-4000-8000-00000000000b'), '[]'::jsonb, 'empresa B não vê regra nenhuma da A');
select throws_ok($$select pg_temp.rule(50, 'general', null, null, 'opening', 'ambient', 'e2000000-0000-4000-8000-00000000000a')$$, '42501', 'Acesso negado.', 'B não cria regra na A');
select throws_ok($$select pg_temp.ver(51, (select general_prod from t_rules), 'fixed_duration', 3, 'days', 'manual_reference', 'POP', 'e2000000-0000-4000-8000-00000000000b')$$,
  '23503', 'Regra não encontrada.', 'B não cria versão em regra da A');
select throws_ok($$select public.release_expiry_rule_version('e2000000-0000-4000-8000-00000000000b', 'e9000000-0000-4000-8000-000000000099',
  pg_temp.vid(1), 'X', 'Y', null, null)$$, '23503', 'Versão não encontrada.', 'B não libera versão da A');
select throws_ok($$select public.retire_expiry_rule('e2000000-0000-4000-8000-00000000000b', (select general_prod from t_rules), 'x')$$, '23503', 'Regra não encontrada.', 'B não aposenta regra da A');
select throws_ok($$select pg_temp.rule(52, 'product', null, 'e4000000-0000-4000-8000-000000000001', 'opening', 'ambient', 'e2000000-0000-4000-8000-00000000000b')$$,
  '23503', 'Produto não encontrado.', 'B não usa produto da A');
select isnt(pg_temp.rule(53, 'general', null, null, 'production', 'refrigerated', 'e2000000-0000-4000-8000-00000000000b'), null,
  'a mesma regra geral existe em empresas diferentes sem colidir');

-- 9) Categoria nova, aditiva ------------------------------------------------------------------------------------------------
select pg_temp.as_user('e1000000-0000-4000-8000-000000000001');
select is(public.set_product_category('e2000000-0000-4000-8000-00000000000a', 'e3000000-0000-4000-8000-0000000000a1', 'e4000000-0000-4000-8000-000000000001', 'pastosos_doces'),
  'pastosos_doces', 'produto pode ser classificado como Pastosos/doces');
select is(public.set_product_category('e2000000-0000-4000-8000-00000000000a', 'e3000000-0000-4000-8000-0000000000a1', 'e4000000-0000-4000-8000-000000000001', 'laticinios'),
  'laticinios', 'as categorias antigas continuam valendo');
select is(
  (select string_agg(public.set_product_category('e2000000-0000-4000-8000-00000000000a', 'e3000000-0000-4000-8000-0000000000a1',
      'e4000000-0000-4000-8000-000000000001', c), ',' order by c)
     from unnest(array['carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos', 'paes', 'bebidas',
       'temperos', 'molhos', 'outros']) c),
  'aves,bebidas,carnes,frutas,graos,hortalicas,laticinios,molhos,outros,ovos,paes,peixes,temperos',
  'as 13 categorias anteriores continuam aceitas, uma a uma');
select throws_ok($$select public.set_product_category('e2000000-0000-4000-8000-00000000000a', 'e3000000-0000-4000-8000-0000000000a1', 'e4000000-0000-4000-8000-000000000001', 'pastosos')$$,
  '22023', 'Categoria inválida.', 'valor fora da lista continua recusado');
reset role;
select is((select count(*)::int from pg_constraint where conname = 'products_category_check'
  and pg_get_constraintdef(oid) ~ 'carnes.*aves.*peixes.*laticinios.*ovos.*hortalicas.*frutas.*graos.*paes.*bebidas.*temperos.*molhos.*pastosos_doces.*outros'), 1,
  'a lista da coluna tem os 13 valores da D-082 mais pastosos_doces');

select * from finish();
rollback;
