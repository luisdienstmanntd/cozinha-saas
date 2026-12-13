-- Motor de validade, M1a (D-085): parte ADITIVA. Autorizada por luis em 12/12/2026 (ver docs/PLANO_MOTOR_VALIDADE.md §3 e §4).
-- NÃO altera nenhuma função de fluxo (recebimento, produção, manipulação, consumo) nem de leitura compartilhada
-- (list_containers, container_expiry_summary, find_operation, saldo, pilot_metrics): nenhuma delas lê o que esta
-- migração cria. Nenhum prazo, regra, categoria ou ativação é inserido. O motor NÃO está ativo: o catálogo de
-- operações nasce com todas "not_implemented" e só uma migração futura (a que TERMINA a operação) a torna "ready".
--
-- O que entra:
--   1) containers ganha 3 colunas ADITIVAS e anuláveis (expires_at, first_opened_at, expiry_calc_id); nenhuma linha
--      existente é tocada (containers é append-only; sem preenchimento retroativo, P11).
--   2) expiry_calculations e expiry_calculation_items (append-only): um cálculo por OPERAÇÃO, um item por recipiente.
--   3) expiry_engine_activations (append-only): ligar/desligar por unidade (chave geral) e por operação.
--   4) private.local_day_end / container_deadline: a ÚNICA definição de "até quando vale". Para o legado reproduz a
--      regra de hoje (vencido quando expiry_date < data local de hoje). CORREÇÃO sobre a fórmula do plano: ver §1.
--   5) private.compute_expiry (puro, só leitura) e public.preview_expiry (prévia com comprovante).
--   6) bloqueio consultivo (§3.7) nas funções de criar e liberar regras da D-084.
-- DESVIO CONSCIENTE do plano §3.5: a chave geral da unidade NÃO é coluna de establishment_settings; é a última linha
-- (operation_kind nulo) do histórico expiry_engine_activations. Assim não se altera set_establishment_settings,
-- establishment_settings_of nem a auditoria da unidade, que os fluxos usam. A coluna pode vir depois, se luis preferir.
-- Reversível antes de uso: ver o bloco "Reversão" no fim.

-- 0) Texto aparado (mesma lista de espaços das funções da D-084) -----------------------------------------
create function private.expiry_text_trim(p_text text)
returns text language sql immutable set search_path = '' as $$
  select nullif(btrim(p_text, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
$$;
revoke all on function private.expiry_text_trim(text) from public, anon, authenticated, service_role;

-- 1) Fim do dia local e prazo efetivo ---------------------------------------------------------------------
-- "Vale até o fim do dia" no fuso: o prazo é o PRIMEIRO instante cuja data local já é a seguinte. A fórmula do plano
-- (((expiry_date + 1)::timestamp at time zone fuso) sem mais nada) FALHA quando a meia-noite local se repete (fim do
-- horário de verão à meia-noite: America/Havana, Atlantic/Azores, Asia/Amman, Asia/Gaza, Asia/Hebron,
-- America/Scoresbysund; 54 combinações zona/data entre 2017 e 2026): o PostgreSQL devolve a SEGUNDA ocorrência da
-- meia-noite e o recipiente valeria 1 hora a mais que no legado. Meia-noite inexistente (America/Sao_Paulo 2018,
-- America/Asuncion, America/Santiago) e repetida em 23h (America/Sao_Paulo 2019) já saíam certas.
-- Caminho rápido (uma conversão extra) quando a meia-noite não é repetida; busca binária exata só no caso raro.
create function private.local_day_end(p_expiry_date date, p_timezone text)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare
  v_target date := p_expiry_date + 1;
  v_candidate timestamptz := (p_expiry_date + 1)::timestamp at time zone p_timezone;
  v_lo timestamptz; v_hi timestamptz; v_mid timestamptz;
begin
  if ((v_candidate - interval '1 microsecond') at time zone p_timezone)::date < v_target then
    return v_candidate;
  end if;
  v_hi := v_candidate;
  v_lo := v_candidate - interval '26 hours';
  while v_hi - v_lo > interval '1 microsecond' loop
    v_mid := v_lo + (v_hi - v_lo) / 2;
    if (v_mid at time zone p_timezone)::date >= v_target then
      v_hi := v_mid;
    else
      v_lo := v_mid;
    end if;
  end loop;
  return v_hi;
end;
$$;
revoke all on function private.local_day_end(date, text) from public, anon, authenticated, service_role;

-- Prazo efetivo, EXCLUSIVO (vencido = now() >= prazo). Com hora (expires_at) vale o instante; sem hora, o fim do dia
-- local, como hoje. Não consulta a chave de ativação (desativar o motor nunca prolonga nada).
create function private.container_deadline(p_expiry_date date, p_expires_at timestamptz, p_timezone text)
returns timestamptz language sql stable set search_path = '' as $$
  select coalesce(p_expires_at, private.local_day_end(p_expiry_date, p_timezone));
$$;
revoke all on function private.container_deadline(date, timestamptz, text) from public, anon, authenticated, service_role;

-- Projeção para expiry_date (o legado, as FKs e as telas continuam lendo a data): data local do ÚLTIMO instante válido.
create function private.expiry_date_of(p_expires_at timestamptz, p_timezone text)
returns date language sql stable set search_path = '' as $$
  select ((p_expires_at - interval '1 microsecond') at time zone p_timezone)::date;
$$;
revoke all on function private.expiry_date_of(timestamptz, text) from public, anon, authenticated, service_role;

-- 2) containers: colunas aditivas ---------------------------------------------------------------------------
-- ADD COLUMN sem default não reescreve a tabela nem dispara o gatilho append-only (por comando de UPDATE/DELETE).
alter table public.containers add column expires_at timestamptz;
alter table public.containers add column first_opened_at timestamptz;
alter table public.containers add column expiry_calc_id uuid;
alter table public.containers add constraint containers_expires_at_finite_check
  check (expires_at is null or isfinite(expires_at));
alter table public.containers add constraint containers_first_opened_at_finite_check
  check (first_opened_at is null or isfinite(first_opened_at));

-- A coerência expiry_date = projeção(expires_at) precisa do fuso da linha (não é imutável para CHECK): gatilho. O nome
-- ordena DEPOIS de containers_prepare, que preenche expiry_date nos derivados.
create function private.check_container_expires_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.expires_at is not null and new.expiry_date is distinct from private.expiry_date_of(new.expires_at, new.timezone) then
    raise exception 'A validade com hora não confere com a data da validade.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_container_expires_at() from public, anon, authenticated, service_role;
create trigger containers_validate_expiry_at before insert on public.containers
  for each row execute function private.check_container_expires_at();
alter table public.containers enable always trigger containers_validate_expiry_at;

-- Prazo efetivo de um recipiente existente (depois das colunas, que a função lê).
create function private.container_deadline(p_container_id uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select private.container_deadline(c.expiry_date, c.expires_at, c.timezone)
    from public.containers c where c.id = p_container_id;
$$;
revoke all on function private.container_deadline(uuid) from public, anon, authenticated, service_role;

-- 3) Cálculos (append-only; um por OPERAÇÃO) e itens (um por RECIPIENTE) -----------------------------------
create table public.expiry_calculations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  establishment_id uuid not null,
  operation_kind text not null check (operation_kind in ('production', 'opening', 'freezing', 'thawing')),
  operation_intent_id uuid not null,
  rule_id uuid,
  rule_version_id uuid,
  resolved_from text check (resolved_from in ('product', 'category', 'general')),
  rule_kind text check (rule_kind in ('fixed_duration', 'follow_manufacturer')),
  mode text check (mode in ('manual_reference', 'confirm', 'mandatory')),
  engine_state text not null check (engine_state in ('on', 'off')),
  basis_at timestamptz not null check (isfinite(basis_at)),
  decided_at timestamptz not null check (isfinite(decided_at)),
  manufacturer_limit_hours integer check (manufacturer_limit_hours between 1 and 8760),
  ceiling_expires_at timestamptz check (ceiling_expires_at is null or isfinite(ceiling_expires_at)),
  computed_expires_at timestamptz check (computed_expires_at is null or isfinite(computed_expires_at)),
  final_expires_at timestamptz not null check (isfinite(final_expires_at)),
  outcome text not null check (outcome in
    ('rule', 'capped_by_source', 'inherited', 'manual_no_rule', 'shortened', 'manual_reference')),
  shortening_reason text,
  decided_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint expiry_calculations_org_id_key unique (organization_id, id),
  constraint expiry_calculations_intent_key unique (organization_id, operation_intent_id),
  constraint expiry_calculations_establishment_fk foreign key (organization_id, establishment_id)
    references public.establishments (organization_id, id),
  constraint expiry_calculations_rule_fk foreign key (organization_id, rule_id)
    references public.expiry_rules (organization_id, id),
  constraint expiry_calculations_version_fk foreign key (rule_id, rule_version_id)
    references public.expiry_rule_versions (rule_id, id),
  -- Regra e versão andam juntas; sem regra só os desfechos "sem regra" ou "herdado".
  constraint expiry_calculations_rule_shape_check check (
    (rule_id is not null and rule_version_id is not null and resolved_from is not null
       and rule_kind is not null and mode is not null)
    or (rule_id is null and rule_version_id is null and resolved_from is null and rule_kind is null and mode is null
       and outcome in ('manual_no_rule', 'inherited'))),
  constraint expiry_calculations_outcome_rule_check check (
    outcome not in ('rule', 'capped_by_source', 'shortened', 'manual_reference') or rule_id is not null),
  -- NUNCA além do calculado nem da validade da origem (princípios 2 e 7 do plano): o banco recusa.
  constraint expiry_calculations_not_beyond_computed_check check (
    computed_expires_at is null or final_expires_at <= computed_expires_at),
  constraint expiry_calculations_not_beyond_source_check check (
    ceiling_expires_at is null or final_expires_at <= ceiling_expires_at),
  constraint expiry_calculations_shortening_check check (
    (outcome = 'shortened' and shortening_reason is not null and length(shortening_reason) between 1 and 300)
    or (outcome <> 'shortened' and shortening_reason is null))
);
create index expiry_calculations_establishment_idx on public.expiry_calculations (organization_id, establishment_id);
create index expiry_calculations_rule_idx on public.expiry_calculations (rule_id, rule_version_id) where rule_id is not null;
create index expiry_calculations_decided_by_idx on public.expiry_calculations (decided_by);

create table public.expiry_calculation_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  calculation_id uuid not null,
  container_id uuid not null references public.containers(id),
  position smallint check (position is null or position >= 1),
  final_expires_at timestamptz not null check (isfinite(final_expires_at)),
  role text not null check (role in ('derived', 'remainder', 'integral')),
  constraint expiry_calculation_items_unique_key unique (calculation_id, container_id),
  constraint expiry_calculation_items_calc_fk foreign key (organization_id, calculation_id)
    references public.expiry_calculations (organization_id, id)
);
create index expiry_calculation_items_container_idx on public.expiry_calculation_items (container_id);
create index expiry_calculation_items_org_calc_idx on public.expiry_calculation_items (organization_id, calculation_id);

alter table public.containers add constraint containers_expiry_calc_fk foreign key (organization_id, expiry_calc_id)
  references public.expiry_calculations (organization_id, id);
create index containers_expiry_calc_idx on public.containers (organization_id, expiry_calc_id) where expiry_calc_id is not null;

-- 4) Ativação por unidade e por operação (histórico append-only) ----------------------------------------------
create table public.expiry_engine_activations (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  organization_id uuid not null,
  establishment_id uuid not null,
  -- Nulo = chave GERAL da unidade (D4); preenchido = ativação da operação.
  operation_kind text check (operation_kind in ('production', 'opening', 'freezing', 'thawing')),
  enabled boolean not null,
  intent_id uuid not null,
  decided_by uuid not null,
  decided_at timestamptz not null default now(),
  constraint expiry_engine_activations_intent_key unique (organization_id, intent_id),
  constraint expiry_engine_activations_seq_key unique (seq),
  constraint expiry_engine_activations_establishment_fk foreign key (organization_id, establishment_id)
    references public.establishments (organization_id, id),
  constraint expiry_engine_activations_decided_by_fk foreign key (organization_id, decided_by)
    references public.memberships (organization_id, user_id)
);
create index expiry_engine_activations_latest_idx on public.expiry_engine_activations
  (organization_id, establishment_id, operation_kind, seq desc);
create index expiry_engine_activations_decided_by_idx on public.expiry_engine_activations (organization_id, decided_by);

-- 5) RLS, permissões e proteção do histórico ---------------------------------------------------------------
alter table public.expiry_calculations enable row level security;
alter table public.expiry_calculation_items enable row level security;
alter table public.expiry_engine_activations enable row level security;
revoke all on public.expiry_calculations, public.expiry_calculation_items, public.expiry_engine_activations
  from public, anon, authenticated, service_role;
-- Cálculos e itens: leitura para os membros da empresa (a etiqueta e o QR mostram o motivo); nenhuma escrita direta.
grant select on public.expiry_calculations, public.expiry_calculation_items to authenticated;
create policy expiry_calculations_read on public.expiry_calculations for select to authenticated
  using (organization_id in (select private.member_organizations()));
create policy expiry_calculation_items_read on public.expiry_calculation_items for select to authenticated
  using (organization_id in (select private.member_organizations()));
-- Ativações: sem leitura nem escrita direta (só por funções).

create trigger expiry_calculations_append_only before update or delete or truncate on public.expiry_calculations
  for each statement execute function private.reject_history_change();
alter table public.expiry_calculations enable always trigger expiry_calculations_append_only;
create trigger expiry_calculation_items_append_only before update or delete or truncate on public.expiry_calculation_items
  for each statement execute function private.reject_history_change();
alter table public.expiry_calculation_items enable always trigger expiry_calculation_items_append_only;
create trigger expiry_engine_activations_append_only before update or delete or truncate on public.expiry_engine_activations
  for each statement execute function private.reject_history_change();
alter table public.expiry_engine_activations enable always trigger expiry_engine_activations_append_only;

do $$
declare v_def text;
begin
  select pg_get_functiondef('private.assert_history_protected()'::regprocedure) into v_def;
  v_def := regexp_replace(v_def, '(array\[[^\]]*''production_temperatures''[^\]]*)\]',
    '\1, ''expiry_calculations'', ''expiry_calculation_items'', ''expiry_engine_activations'']', 'g');
  if v_def not like '%expiry_engine_activations%' then
    raise exception 'Não foi possível incluir as tabelas do motor na proteção do histórico.' using errcode = '55000';
  end if;
  execute v_def;
end;
$$;
revoke all on function private.assert_history_protected() from public, anon, authenticated, service_role;

-- O reset do ambiente de TESTES exige toda tabela classificada. Cálculos e itens são dados operacionais (referenciam
-- containers e saem juntos no mesmo TRUNCATE); as ativações são configuração da unidade (só referenciam unidade e membro).
do $$
declare v_def text;
begin
  select pg_get_functiondef('private.reset_test_environment(text,text)'::regprocedure) into v_def;
  v_def := replace(v_def, $q$'production_voids', 'stock_movements']$q$,
    $q$'production_voids', 'stock_movements', 'expiry_calculations', 'expiry_calculation_items']$q$);
  v_def := replace(v_def, $q$'expiry_rule_versions', 'expiry_rule_releases']$q$,
    $q$'expiry_rule_versions', 'expiry_rule_releases', 'expiry_engine_activations']$q$);
  if v_def not like '%expiry_calculation_items%' or v_def not like '%expiry_engine_activations%' then
    raise exception 'Não foi possível classificar as tabelas do motor no reset de testes.' using errcode = '55000';
  end if;
  execute v_def;
end;
$$;
revoke all on function private.reset_test_environment(text, text) from public, anon, authenticated, service_role;

-- 6) Catálogo de operações e estado do motor ----------------------------------------------------------------
-- Escrito SÓ por migração (nunca por tela): cada operação vira 'ready' na migração da fatia que a TERMINA (escrita, tela,
-- etiqueta, QR, leitores já religados e testes). Nesta fatia nenhuma operação está pronta.
create function private.expiry_engine_operation_status(p_operation text)
returns text language sql immutable set search_path = '' as $$
  select case p_operation
    when 'production' then 'not_implemented'
    when 'opening' then 'not_implemented'
    when 'freezing' then 'not_implemented'
    when 'thawing' then 'not_implemented'
  end;
$$;
revoke all on function private.expiry_engine_operation_status(text) from public, anon, authenticated, service_role;

-- Estado efetivo: 'on' só se a chave geral da unidade, a ativação da operação e o catálogo 'ready' valem JUNTOS.
create function private.expiry_engine_state(p_organization_id uuid, p_establishment_id uuid, p_operation text)
returns text language sql stable security definer set search_path = '' as $$
  select case when coalesce((select a.enabled from public.expiry_engine_activations a
                              where a.organization_id = p_organization_id and a.establishment_id = p_establishment_id
                                and a.operation_kind is null order by a.seq desc limit 1), false)
               and coalesce((select a.enabled from public.expiry_engine_activations a
                              where a.organization_id = p_organization_id and a.establishment_id = p_establishment_id
                                and a.operation_kind = p_operation order by a.seq desc limit 1), false)
               and private.expiry_engine_operation_status(p_operation) = 'ready'
         then 'on' else 'off' end;
$$;
revoke all on function private.expiry_engine_state(uuid, uuid, text) from public, anon, authenticated, service_role;

-- 7) Bloqueio consultivo por alvo da regra (§3.7) ---------------------------------------------------------
-- for share só protege regras que JÁ existem; uma regra de produto ou categoria criada durante o registro não tem
-- linha para bloquear. Chave por (empresa, escopo, chave, evento, conservação). Criar e liberar tomam o EXCLUSIVO;
-- o registro (fatias futuras) toma o COMPARTILHADO das três chaves candidatas, sempre na mesma ordem.
create function private.expiry_target_lock_key(p_organization_id uuid, p_scope text, p_key text, p_event text, p_storage text)
returns bigint language sql immutable set search_path = '' as $$
  select hashtextextended(concat_ws('|', 'expiry-target', p_organization_id::text, p_scope, coalesce(p_key, ''), p_event, p_storage), 0);
$$;
revoke all on function private.expiry_target_lock_key(uuid, text, text, text, text) from public, anon, authenticated, service_role;

create function private.lock_expiry_target_exclusive(p_organization_id uuid, p_scope text, p_key text, p_event text, p_storage text)
returns void language plpgsql volatile set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(private.expiry_target_lock_key(p_organization_id, p_scope, p_key, p_event, p_storage));
end;
$$;
revoke all on function private.lock_expiry_target_exclusive(uuid, text, text, text, text) from public, anon, authenticated, service_role;

-- Compartilhado das três chaves candidatas (produto, categoria, geral), em ordem fixa. A categoria vem do produto, lida
-- aqui (depois de o chamador ter bloqueado o produto). Devolve a categoria lida, para o comprovante.
create function private.lock_expiry_candidates(p_organization_id uuid, p_product_id uuid, p_event text, p_storage text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_category text;
begin
  if p_product_id is not null then
    select p.category into v_category from public.products p
     where p.id = p_product_id and p.organization_id = p_organization_id;
    perform pg_advisory_xact_lock_shared(
      private.expiry_target_lock_key(p_organization_id, 'product', p_product_id::text, p_event, p_storage));
  end if;
  if v_category is not null then
    perform pg_advisory_xact_lock_shared(
      private.expiry_target_lock_key(p_organization_id, 'category', v_category, p_event, p_storage));
  end if;
  perform pg_advisory_xact_lock_shared(
    private.expiry_target_lock_key(p_organization_id, 'general', null, p_event, p_storage));
  return v_category;
end;
$$;
revoke all on function private.lock_expiry_candidates(uuid, uuid, text, text) from public, anon, authenticated, service_role;

-- create_expiry_rule e release_expiry_rule_version (D-084), recriadas INTEIRAS com o bloqueio exclusivo acrescentado
-- (nunca por substituição de texto). O resto do corpo é idêntico ao da D-084.
create or replace function private.create_expiry_rule(
  p_organization_id uuid, p_intent_id uuid, p_scope text, p_category text, p_product_id uuid,
  p_event text, p_storage text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_existing public.expiry_rules; v_product public.products; v_id uuid;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_intent_id is null or p_scope is null or p_event is null or p_storage is null
     or p_scope not in ('general', 'category', 'product')
     or p_event not in ('opening', 'production', 'freezing', 'thawing')
     or p_storage not in ('ambient', 'refrigerated', 'frozen') then
    raise exception 'Dados da regra inválidos.' using errcode = '22023';
  end if;
  if (p_event = 'freezing' and p_storage <> 'frozen')
     or (p_event = 'thawing' and p_storage not in ('refrigerated', 'ambient')) then
    raise exception 'Combinação de evento e conservação inválida.' using errcode = '22023';
  end if;
  if (p_scope = 'general' and (p_category is not null or p_product_id is not null))
     or (p_scope = 'category' and (p_product_id is not null or p_category is null or p_category not in (
          'carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos',
          'paes', 'bebidas', 'temperos', 'molhos', 'pastosos_doces', 'outros')))
     or (p_scope = 'product' and (p_category is not null or p_product_id is null)) then
    raise exception 'Alvo da regra inválido.' using errcode = '22023';
  end if;
  -- M1a (§3.7): bloqueio consultivo exclusivo do alvo, antes de qualquer leitura. Um registro que já resolveu este alvo
  -- (compartilhado) termina antes; um que começar depois enxerga a regra nova.
  perform private.lock_expiry_target_exclusive(p_organization_id, p_scope,
    case p_scope when 'product' then p_product_id::text when 'category' then p_category end, p_event, p_storage);
  -- Idempotência: mesmo intent_id e mesmos dados devolve a regra já criada; dados diferentes são recusados.
  select * into v_existing from public.expiry_rules
   where organization_id = p_organization_id and intent_id = p_intent_id;
  if found then
    if v_existing.created_by is distinct from v_user or v_existing.scope is distinct from p_scope
       or v_existing.category is distinct from p_category or v_existing.product_id is distinct from p_product_id
       or v_existing.event is distinct from p_event or v_existing.storage_condition is distinct from p_storage then
      raise exception 'Identificador já utilizado com outros dados.' using errcode = '23505';
    end if;
    return v_existing.id;
  end if;
  if p_scope = 'product' then
    select * into v_product from public.products
     where id = p_product_id and organization_id = p_organization_id for share;
    if not found then
      raise exception 'Produto não encontrado.' using errcode = '23503';
    end if;
    if v_product.archived_at is not null then
      raise exception 'Produto arquivado não recebe regra nova.' using errcode = '22023';
    end if;
    if p_event = 'production' and v_product.kind <> 'preparation' then
      raise exception 'Regra de produção só vale para preparação própria.' using errcode = '22023';
    end if;
  end if;
  begin
    insert into public.expiry_rules(organization_id, scope, category, product_id, event, storage_condition, intent_id, created_by)
    values (p_organization_id, p_scope, p_category, p_product_id, p_event, p_storage, p_intent_id, v_user)
    returning id into v_id;
  exception when unique_violation then
    -- Corrida: outra tentativa criou a mesma regra ativa (ou o mesmo intent_id) entre a leitura e a escrita.
    select * into v_existing from public.expiry_rules
     where organization_id = p_organization_id and intent_id = p_intent_id;
    if found then
      -- Mesma conferência de autor e dados do caminho sem corrida.
      if v_existing.created_by is distinct from v_user or v_existing.scope is distinct from p_scope
         or v_existing.category is distinct from p_category or v_existing.product_id is distinct from p_product_id
         or v_existing.event is distinct from p_event or v_existing.storage_condition is distinct from p_storage then
        raise exception 'Identificador já utilizado com outros dados.' using errcode = '23505';
      end if;
      return v_existing.id;
    end if;
    raise exception 'Já existe uma regra ativa para este alvo, evento e conservação.' using errcode = '23505';
  end;
  return v_id;
end;
$$;

create or replace function private.release_expiry_rule_version(
  p_organization_id uuid, p_intent_id uuid, p_version_id uuid, p_responsible_name text,
  p_reference text, p_registration text, p_effective_from timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_ver public.expiry_rule_versions; v_rule public.expiry_rules;
  v_existing public.expiry_rule_releases; v_member public.memberships; v_now timestamptz := now();
  v_name text := private.expiry_text_trim(p_responsible_name);
  v_ref text := private.expiry_text_trim(p_reference);
  v_reg text := private.expiry_text_trim(p_registration);
  v_effective timestamptz; v_id uuid;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_intent_id is null or p_version_id is null or v_name is null or v_ref is null
     or length(v_name) > 120 or length(v_ref) > 300 or (v_reg is not null and length(v_reg) > 60) then
    raise exception 'Nome do responsável técnico e referência do documento técnico são obrigatórios.' using errcode = '22023';
  end if;
  select * into v_ver from public.expiry_rule_versions
   where id = p_version_id and organization_id = p_organization_id;
  if not found then
    raise exception 'Versão não encontrada.' using errcode = '23503';
  end if;
  -- M1a (§3.7): bloqueio consultivo exclusivo do alvo da regra, antes de travar a própria regra (o alvo não muda).
  select * into v_rule from public.expiry_rules
   where id = v_ver.rule_id and organization_id = p_organization_id;
  perform private.lock_expiry_target_exclusive(p_organization_id, v_rule.scope,
    case v_rule.scope when 'product' then v_rule.product_id::text when 'category' then v_rule.category end,
    v_rule.event, v_rule.storage_condition);
  -- Trava a regra antes de qualquer conferência de ordem e vigência.
  select * into v_rule from public.expiry_rules
   where id = v_ver.rule_id and organization_id = p_organization_id for update;
  select * into v_existing from public.expiry_rule_releases
   where organization_id = p_organization_id and intent_id = p_intent_id;
  if found then
    if v_existing.rule_version_id is distinct from p_version_id or v_existing.released_by is distinct from v_user
       or v_existing.technical_responsible_name is distinct from v_name
       or v_existing.technical_reference is distinct from v_ref
       or v_existing.professional_registration is distinct from v_reg
       or v_existing.effective_immediate is distinct from (p_effective_from is null)
       or (not v_existing.effective_immediate and v_existing.effective_from is distinct from p_effective_from) then
      raise exception 'Identificador já utilizado com outros dados.' using errcode = '23505';
    end if;
    return v_existing.id;
  end if;
  if v_rule.retired_at is not null then
    raise exception 'Regra aposentada não recebe liberação.' using errcode = '22023';
  end if;
  if exists (select 1 from public.expiry_rule_releases where rule_version_id = p_version_id) then
    raise exception 'Esta versão já foi liberada.' using errcode = '23505';
  end if;
  -- Ordem: não se libera versão anterior a outra já liberada.
  if exists (select 1 from public.expiry_rule_releases r
               join public.expiry_rule_versions v on v.id = r.rule_version_id
              where r.rule_id = v_rule.id and v.version > v_ver.version) then
    raise exception 'Já existe liberação de uma versão mais nova desta regra.' using errcode = '22023';
  end if;
  v_effective := coalesce(p_effective_from, v_now);
  if v_effective < v_now or not isfinite(v_effective) then
    raise exception 'O início da vigência não pode estar no passado.' using errcode = '22023';
  end if;
  if exists (select 1 from public.expiry_rule_releases where rule_id = v_rule.id and effective_from >= v_effective) then
    raise exception 'O início da vigência precisa ser posterior ao da liberação anterior.' using errcode = '22023';
  end if;
  select * into v_member from public.memberships
   where organization_id = p_organization_id and user_id = v_user and revoked_at is null;
  insert into public.expiry_rule_releases(organization_id, rule_id, rule_version_id, technical_responsible_name,
      technical_reference, professional_registration, released_by, released_by_name, released_at, effective_from, effective_immediate, intent_id)
  values (p_organization_id, v_rule.id, p_version_id, v_name, v_ref, v_reg, v_user,
      coalesce(v_member.display_name, 'Proprietário'), v_now, v_effective, p_effective_from is null, p_intent_id)
  returning id into v_id;
  return v_id;
end;
$$;

-- 8) Cálculo (puro) --------------------------------------------------------------------------------------------
-- Recusas de NEGÓCIO voltam como {"ok": false, "code": ...} (a prévia as mostra); argumento inválido levanta erro.
-- Não escreve, não bloqueia e NÃO consulta a chave de ativação: o estado do motor é informado à parte (a escrita futura
-- só usa o resultado quando private.expiry_engine_state = 'on'). Nenhum prazo é inventado: sem regra liberada, vale a
-- validade informada, com o teto da origem.
create function private.expiry_refusal(p_base jsonb, p_code text, p_message text)
returns jsonb language sql immutable set search_path = '' as $$
  select p_base || jsonb_build_object('ok', false, 'code', p_code, 'message', p_message,
    'final_expires_at', null, 'outcome', null);
$$;
revoke all on function private.expiry_refusal(jsonb, text, text) from public, anon, authenticated, service_role;

create function private.compute_expiry(
  p_organization_id uuid, p_establishment_id uuid, p_operation text, p_basis_at timestamptz,
  p_decided_at timestamptz, p_product_id uuid, p_storage text, p_source_container_id uuid,
  p_manufacturer_hours integer, p_informed_expires_at timestamptz, p_shortening_reason text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_product public.products; v_source public.containers; v_ver public.expiry_rule_versions;
  v_rule_id uuid; v_scope text; v_version_id uuid;
  v_ceiling timestamptz; v_raw timestamptz; v_mfr_at timestamptz; v_computed timestamptz; v_final timestamptz;
  v_outcome text; v_capped_by text; v_mode text; v_kind text;
  v_reason text := private.expiry_text_trim(p_shortening_reason);
  v_base jsonb;
begin
  if p_organization_id is null or p_establishment_id is null or p_operation is null or p_basis_at is null
     or p_decided_at is null or p_storage is null
     or p_operation not in ('opening', 'production', 'freezing', 'thawing')
     or p_storage not in ('ambient', 'refrigerated', 'frozen')
     or (p_operation = 'freezing' and p_storage <> 'frozen')
     or (p_operation = 'thawing' and p_storage not in ('refrigerated', 'ambient'))
     or not isfinite(p_basis_at) or not isfinite(p_decided_at)
     or (p_informed_expires_at is not null and not isfinite(p_informed_expires_at)) then
    raise exception 'Dados do cálculo inválidos.' using errcode = '22023';
  end if;
  perform 1 from public.establishments e where e.id = p_establishment_id and e.organization_id = p_organization_id;
  if not found then
    raise exception 'Unidade não encontrada.' using errcode = '23503';
  end if;
  if p_product_id is not null then
    select * into v_product from public.products p where p.id = p_product_id and p.organization_id = p_organization_id;
    if not found then
      raise exception 'Produto não encontrado.' using errcode = '23503';
    end if;
  end if;
  if p_source_container_id is not null then
    select * into v_source from public.containers c
     where c.id = p_source_container_id and c.organization_id = p_organization_id and c.establishment_id = p_establishment_id;
    if not found then
      raise exception 'Recipiente de origem não encontrado.' using errcode = '23503';
    end if;
    v_ceiling := private.container_deadline(v_source.expiry_date, v_source.expires_at, v_source.timezone);
  end if;
  v_base := jsonb_build_object('ok', true, 'code', null, 'message', null, 'operation', p_operation, 'storage', p_storage,
    'basis_at', p_basis_at, 'decided_at', p_decided_at, 'category', v_product.category,
    'manufacturer_limit_hours', p_manufacturer_hours, 'ceiling_expires_at', v_ceiling,
    'rule_id', null, 'rule_version_id', null, 'version', null, 'resolved_from', null, 'rule_kind', null, 'mode', null,
    'reference_hours', null, 'computed_expires_at', null, 'final_expires_at', null, 'outcome', null, 'capped_by', null);

  if p_basis_at > p_decided_at then
    return private.expiry_refusal(v_base, 'basis_in_future', 'A hora da operação está no futuro.');
  end if;
  if p_manufacturer_hours is not null and p_manufacturer_hours not between 1 and 8760 then
    return private.expiry_refusal(v_base, 'manufacturer_limit_out_of_range',
      'O prazo do fabricante após aberto deve ficar entre 1 hora e 365 dias.');
  end if;
  if v_ceiling is not null and v_ceiling <= p_basis_at then
    return private.expiry_refusal(v_base, 'source_expired', 'A validade da origem já terminou na hora da operação.');
  end if;

  -- Resolução (D1, D2): a regra mais específica COM versão vigente em decided_at vence: produto > categoria > geral.
  select e.id, e.scope, private.expiry_rule_current_version(e.id, p_decided_at)
    into v_rule_id, v_scope, v_version_id
    from public.expiry_rules e
   where e.organization_id = p_organization_id and e.event = p_operation and e.storage_condition = p_storage
     and ((e.scope = 'product' and p_product_id is not null and e.product_id = p_product_id)
       or (e.scope = 'category' and v_product.category is not null and e.category = v_product.category)
       or e.scope = 'general')
     and private.expiry_rule_current_version(e.id, p_decided_at) is not null
   order by case e.scope when 'product' then 1 when 'category' then 2 else 3 end,
            (e.retired_at is null) desc, e.created_at desc, e.id
   limit 1;

  if v_rule_id is null then
    -- D3: sem regra, funcionamento manual como hoje (validade informada), com o teto da origem.
    v_final := p_informed_expires_at;
    if v_final is not null and v_final <= p_basis_at then
      return private.expiry_refusal(v_base, 'informed_before_basis', 'A validade informada é anterior à hora da operação.');
    end if;
    if v_final is not null and v_ceiling is not null and v_final > v_ceiling then
      return private.expiry_refusal(v_base, 'exceeds_source', 'A validade informada ultrapassa a da origem.');
    end if;
    return v_base || jsonb_build_object('final_expires_at', v_final, 'outcome', 'manual_no_rule');
  end if;

  select * into v_ver from public.expiry_rule_versions where id = v_version_id;
  v_kind := v_ver.kind; v_mode := v_ver.mode;
  v_base := v_base || jsonb_build_object('rule_id', v_rule_id, 'rule_version_id', v_version_id, 'version', v_ver.version,
    'resolved_from', v_scope, 'rule_kind', v_kind, 'mode', v_mode, 'reference_hours', v_ver.duration_hours);

  if v_mode = 'manual_reference' then
    -- Nada é calculado: a regra é só referência e a pessoa informa a validade como hoje (com o teto).
    v_final := p_informed_expires_at;
    if v_final is not null and v_final <= p_basis_at then
      return private.expiry_refusal(v_base, 'informed_before_basis', 'A validade informada é anterior à hora da operação.');
    end if;
    if v_final is not null and v_ceiling is not null and v_final > v_ceiling then
      return private.expiry_refusal(v_base, 'exceeds_source', 'A validade informada ultrapassa a da origem.');
    end if;
    return v_base || jsonb_build_object('final_expires_at', v_final, 'outcome', 'manual_reference');
  end if;

  if v_kind = 'follow_manufacturer' then
    -- Ajuste 5: o prazo do fabricante é obrigatório e a falta IMPEDE o cálculo (sem alternativa silenciosa).
    if p_manufacturer_hours is null then
      return private.expiry_refusal(v_base, 'manufacturer_limit_required',
        'Informe o prazo do fabricante após aberto: a regra segue a validade do fabricante.');
    end if;
    v_raw := p_basis_at + make_interval(hours => p_manufacturer_hours);
  else
    v_raw := p_basis_at + make_interval(hours => v_ver.duration_hours);
  end if;
  v_computed := v_raw;
  if v_kind = 'fixed_duration' and p_manufacturer_hours is not null then
    -- O limite do fabricante vale também na duração fixa: a regra nunca o ultrapassa.
    v_mfr_at := p_basis_at + make_interval(hours => p_manufacturer_hours);
    if v_mfr_at < v_computed then
      v_computed := v_mfr_at; v_capped_by := 'manufacturer';
    end if;
  end if;
  if v_ceiling is not null and v_ceiling < v_computed then
    v_computed := v_ceiling; v_capped_by := 'source';
  end if;
  v_outcome := case when v_capped_by is null then 'rule' else 'capped_by_source' end;
  v_base := v_base || jsonb_build_object('computed_expires_at', v_computed, 'capped_by', v_capped_by);

  if v_mode = 'mandatory' then
    if p_informed_expires_at is not null then
      return private.expiry_refusal(v_base, 'informed_not_allowed',
        'Nesta regra a validade é calculada pelo sistema; não há campo para informá-la.');
    end if;
    return v_base || jsonb_build_object('final_expires_at', v_computed, 'outcome', v_outcome);
  end if;

  -- confirm: a pessoa confirma o calculado ou ENCURTA, com justificativa; nunca alonga.
  if p_informed_expires_at is null or p_informed_expires_at = v_computed then
    return v_base || jsonb_build_object('final_expires_at', v_computed, 'outcome', v_outcome);
  end if;
  if p_informed_expires_at > v_computed then
    return private.expiry_refusal(v_base, 'cannot_extend', 'A validade informada ultrapassa a calculada: só é possível encurtar.');
  end if;
  if p_informed_expires_at <= p_basis_at then
    return private.expiry_refusal(v_base, 'informed_before_basis', 'A validade informada é anterior à hora da operação.');
  end if;
  if v_reason is null or length(v_reason) > 300 then
    return private.expiry_refusal(v_base, 'shortening_reason_required', 'Encurtar a validade exige uma justificativa de até 300 caracteres.');
  end if;
  return v_base || jsonb_build_object('final_expires_at', p_informed_expires_at, 'outcome', 'shortened',
    'shortening_reason', v_reason);
end;
$$;
revoke all on function private.compute_expiry(uuid, uuid, text, timestamptz, timestamptz, uuid, text, uuid, integer, timestamptz, text)
  from public, anon, authenticated, service_role;

-- 9) Comprovante e prévia ----------------------------------------------------------------------------------------
-- O comprovante guarda o que a pessoa viu. No registro (fatias futuras) o banco recalcula e compara estes campos; se
-- algum diferir, recusa com expiry_preview_stale. decided_at NÃO entra (varia a cada chamada).
create function private.expiry_proof(p_calc jsonb, p_engine_state text, p_activation_seq bigint)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'rule_id', p_calc -> 'rule_id', 'rule_version_id', p_calc -> 'rule_version_id',
    'resolved_from', p_calc -> 'resolved_from', 'category', p_calc -> 'category',
    'basis_at', p_calc -> 'basis_at', 'final_expires_at', p_calc -> 'final_expires_at',
    'ceiling_expires_at', p_calc -> 'ceiling_expires_at', 'code', p_calc -> 'code',
    'engine_state', p_engine_state, 'activation_seq', p_activation_seq);
$$;
revoke all on function private.expiry_proof(jsonb, text, bigint) from public, anon, authenticated, service_role;

create function private.expiry_proof_matches(p_shown jsonb, p_current jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p_shown is not null and p_current is not null and p_shown = p_current;
$$;
revoke all on function private.expiry_proof_matches(jsonb, jsonb) from public, anon, authenticated, service_role;

create function private.preview_expiry(
  p_organization_id uuid, p_establishment_id uuid, p_operation text, p_basis_at timestamptz, p_product_id uuid,
  p_storage text, p_source_container_id uuid, p_manufacturer_hours integer, p_informed_expires_at timestamptz,
  p_shortening_reason text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_calc jsonb; v_state text; v_seq bigint;
begin
  if auth.uid() is null or not private.has_membership(p_organization_id, false) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  v_calc := private.compute_expiry(p_organization_id, p_establishment_id, p_operation, p_basis_at, now(), p_product_id,
    p_storage, p_source_container_id, p_manufacturer_hours, p_informed_expires_at, p_shortening_reason);
  v_state := private.expiry_engine_state(p_organization_id, p_establishment_id, p_operation);
  select coalesce(max(a.seq), 0) into v_seq from public.expiry_engine_activations a
   where a.organization_id = p_organization_id and a.establishment_id = p_establishment_id;
  -- Só prévia: sem confiança. O registro recalcula tudo no banco.
  return v_calc || jsonb_build_object('engine_state', v_state, 'activation_seq', v_seq,
    'proof', private.expiry_proof(v_calc, v_state, v_seq));
end;
$$;
revoke all on function private.preview_expiry(uuid, uuid, text, timestamptz, uuid, text, uuid, integer, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function private.preview_expiry(uuid, uuid, text, timestamptz, uuid, text, uuid, integer, timestamptz, text) to authenticated;
create function public.preview_expiry(
  p_organization_id uuid, p_establishment_id uuid, p_operation text, p_basis_at timestamptz, p_product_id uuid,
  p_storage text, p_source_container_id uuid, p_manufacturer_hours integer, p_informed_expires_at timestamptz,
  p_shortening_reason text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.preview_expiry(p_organization_id, p_establishment_id, p_operation, p_basis_at, p_product_id,
    p_storage, p_source_container_id, p_manufacturer_hours, p_informed_expires_at, p_shortening_reason);
$$;
revoke all on function public.preview_expiry(uuid, uuid, text, timestamptz, uuid, text, uuid, integer, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.preview_expiry(uuid, uuid, text, timestamptz, uuid, text, uuid, integer, timestamptz, text) to authenticated;

-- 10) Ativação (proprietário) e leitura do estado ----------------------------------------------------------------
-- Ligar exige operação pronta no catálogo (nenhuma, nesta fatia) e regra liberada VIGENTE. Desligar é sempre possível e
-- NUNCA prolonga nem altera o já calculado: container_deadline lê o prazo gravado e não consulta esta chave.
create function private.set_expiry_engine_activation(
  p_organization_id uuid, p_establishment_id uuid, p_intent_id uuid, p_operation_kind text, p_enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_existing public.expiry_engine_activations; v_id uuid;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_intent_id is null or p_establishment_id is null or p_enabled is null
     or (p_operation_kind is not null and p_operation_kind not in ('production', 'opening', 'freezing', 'thawing')) then
    raise exception 'Dados da ativação inválidos.' using errcode = '22023';
  end if;
  -- A unidade fica travada: a ordem das ativações é total e a idempotência, serializada.
  perform 1 from public.establishments e
   where e.id = p_establishment_id and e.organization_id = p_organization_id for update;
  if not found then
    raise exception 'Unidade não encontrada.' using errcode = '23503';
  end if;
  select * into v_existing from public.expiry_engine_activations
   where organization_id = p_organization_id and intent_id = p_intent_id;
  if found then
    if v_existing.establishment_id is distinct from p_establishment_id
       or v_existing.operation_kind is distinct from p_operation_kind
       or v_existing.enabled is distinct from p_enabled or v_existing.decided_by is distinct from v_user then
      raise exception 'Identificador já utilizado com outros dados.' using errcode = '23505';
    end if;
    return v_existing.id;
  end if;
  if p_enabled then
    if p_operation_kind is not null and private.expiry_engine_operation_status(p_operation_kind) is distinct from 'ready' then
      raise exception 'Esta operação ainda não está pronta para o cálculo automático de validade.' using errcode = '55000';
    end if;
    if not exists (
         select 1 from public.expiry_rules e
          where e.organization_id = p_organization_id and (p_operation_kind is null or e.event = p_operation_kind)
            and private.expiry_rule_current_version(e.id, now()) is not null) then
      raise exception 'Libere antes ao menos uma regra de validade vigente para ligar o cálculo automático.' using errcode = '22023';
    end if;
  end if;
  insert into public.expiry_engine_activations(organization_id, establishment_id, operation_kind, enabled, intent_id, decided_by)
  values (p_organization_id, p_establishment_id, p_operation_kind, p_enabled, p_intent_id, v_user)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.set_expiry_engine_activation(uuid, uuid, uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function private.set_expiry_engine_activation(uuid, uuid, uuid, text, boolean) to authenticated;
create function public.set_expiry_engine_activation(
  p_organization_id uuid, p_establishment_id uuid, p_intent_id uuid, p_operation_kind text, p_enabled boolean)
returns uuid language sql security invoker set search_path = '' as $$
  select private.set_expiry_engine_activation(p_organization_id, p_establishment_id, p_intent_id, p_operation_kind, p_enabled);
$$;
revoke all on function public.set_expiry_engine_activation(uuid, uuid, uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_expiry_engine_activation(uuid, uuid, uuid, text, boolean) to authenticated;

create function private.get_expiry_engine(p_organization_id uuid, p_establishment_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.has_membership(p_organization_id, false) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  perform 1 from public.establishments e where e.id = p_establishment_id and e.organization_id = p_organization_id;
  if not found then
    raise exception 'Unidade não encontrada.' using errcode = '23503';
  end if;
  return jsonb_build_object(
    'general_enabled', coalesce((select a.enabled from public.expiry_engine_activations a
        where a.organization_id = p_organization_id and a.establishment_id = p_establishment_id
          and a.operation_kind is null order by a.seq desc limit 1), false),
    'operations', (select jsonb_agg(jsonb_build_object(
        'kind', o.kind, 'status', private.expiry_engine_operation_status(o.kind),
        'enabled', coalesce((select a.enabled from public.expiry_engine_activations a
          where a.organization_id = p_organization_id and a.establishment_id = p_establishment_id
            and a.operation_kind = o.kind order by a.seq desc limit 1), false),
        'state', private.expiry_engine_state(p_organization_id, p_establishment_id, o.kind)) order by o.ord)
      from (values ('production', 1), ('opening', 2), ('freezing', 3), ('thawing', 4)) as o(kind, ord)));
end;
$$;
revoke all on function private.get_expiry_engine(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.get_expiry_engine(uuid, uuid) to authenticated;
create function public.get_expiry_engine(p_organization_id uuid, p_establishment_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.get_expiry_engine(p_organization_id, p_establishment_id);
$$;
revoke all on function public.get_expiry_engine(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_expiry_engine(uuid, uuid) to authenticated;

do $$
begin
  perform private.assert_history_protected();
end;
$$;

-- Reversão (antes de uso real, sem linhas): drop das funções public.get_expiry_engine, public.set_expiry_engine_activation,
-- public.preview_expiry e das privadas correspondentes, private.expiry_proof_matches, private.expiry_proof,
-- private.compute_expiry, private.expiry_refusal, private.lock_expiry_candidates, private.lock_expiry_target_exclusive,
-- private.expiry_target_lock_key, private.expiry_engine_state, private.expiry_engine_operation_status,
-- private.container_deadline (as duas), private.local_day_end, private.expiry_date_of e private.expiry_text_trim; drop do
-- gatilho containers_validate_expiry_at e de private.check_container_expires_at; drop das tabelas expiry_calculation_items,
-- expiry_engine_activations e, depois de remover a FK e as colunas de containers (expires_at, first_opened_at,
-- expiry_calc_id), expiry_calculations. Recriar create_expiry_rule e release_expiry_rule_version da D-084 sem o bloqueio
-- consultivo e private.assert_history_protected / reset_test_environment sem as tabelas novas. Depois de uso, exportar
-- os cálculos antes de reverter; o histórico não deve ser apagado.
