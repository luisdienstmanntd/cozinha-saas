-- Validade automática, primeira fatia (D-084): cadastro e gerenciamento de REGRAS de validade.
-- Só cadastro: nenhuma função de recebimento, abertura, produção, porcionamento, local, etiqueta ou consumo
-- lê estas tabelas, e nenhuma coluna é acrescentada a containers ou batch_receipts. O motor de cálculo e a
-- reavaliação NÃO fazem parte desta fatia.
--   * expiry_rules          identidade estável da regra (alvo + evento + conservação); só a aposentadoria muda a linha;
--   * expiry_rule_versions  conteúdo imutável (append-only);
--   * expiry_rule_releases  liberação técnica, uma por versão (append-only), declaração do proprietário.
-- Nenhum prazo, regra ou categoria é inserido por esta migração (as três tabelas nascem vazias).
-- Só o proprietário ativo grava e lê, por funções; nenhuma tabela tem leitura nem escrita direta.
-- Reversível antes de uso: ver o bloco "Reversão" no fim.

-- 1) Regras ----------------------------------------------------------------------------------------------
create table public.expiry_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  -- Reservada para particularidade por unidade (P1). Nesta fatia é obrigatoriamente nula.
  establishment_id uuid,
  scope text not null check (scope in ('general', 'category', 'product')),
  category text,
  product_id uuid,
  event text not null check (event in ('opening', 'production', 'freezing', 'thawing')),
  storage_condition text not null check (storage_condition in ('ambient', 'refrigerated', 'frozen')),
  intent_id uuid not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  retired_by uuid references auth.users(id),
  retired_reason text,
  constraint expiry_rules_org_id_key unique (organization_id, id),
  constraint expiry_rules_intent_key unique (organization_id, intent_id),
  constraint expiry_rules_establishment_reserved_check check (establishment_id is null),
  constraint expiry_rules_scope_shape_check check (
    (scope = 'general' and category is null and product_id is null) or
    (scope = 'category' and product_id is null and category in (
      'carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos',
      'paes', 'bebidas', 'temperos', 'molhos', 'pastosos_doces', 'outros')) or
    (scope = 'product' and category is null and product_id is not null)),
  -- Combinações de evento e conservação resultante: congelar resulta em congelado; descongelar, nunca em congelado.
  constraint expiry_rules_event_storage_check check (
    (event in ('opening', 'production')) or
    (event = 'freezing' and storage_condition = 'frozen') or
    (event = 'thawing' and storage_condition in ('refrigerated', 'ambient'))),
  constraint expiry_rules_retired_shape_check check (
    (retired_at is null and retired_by is null and retired_reason is null) or
    (retired_at is not null and retired_by is not null and retired_reason is not null
      and length(retired_reason) between 1 and 300
      and retired_reason = btrim(retired_reason, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))),
  constraint expiry_rules_product_fk foreign key (product_id) references public.products(id)
);
-- Unicidade entre as regras ativas COM campos nulos: category e product_id entram por coalesce, de modo que
-- duas regras gerais (ambos nulos) também colidam. Nenhum valor válido de category é a cadeia vazia.
create unique index expiry_rules_active_target_key on public.expiry_rules (
  organization_id, scope, event, storage_condition, coalesce(category, ''),
  coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where retired_at is null;
create index expiry_rules_product_idx on public.expiry_rules (product_id) where product_id is not null;
create index expiry_rules_created_by_idx on public.expiry_rules (created_by);
create index expiry_rules_retired_by_idx on public.expiry_rules (retired_by) where retired_by is not null;

-- Só a aposentadoria (uma vez) altera a linha; nada apaga nem trunca.
create function private.guard_expiry_rules()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'UPDATE' then
    raise exception 'Regra de validade não pode ser apagada.' using errcode = '55000';
  end if;
  if old.retired_at is not null
     or (to_jsonb(new) - 'retired_at' - 'retired_by' - 'retired_reason')
        is distinct from (to_jsonb(old) - 'retired_at' - 'retired_by' - 'retired_reason') then
    raise exception 'Regra de validade só pode ser aposentada, uma vez.' using errcode = '55000';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_expiry_rules() from public, anon, authenticated, service_role;
create trigger expiry_rules_guard_row before update on public.expiry_rules
  for each row execute function private.guard_expiry_rules();
create trigger expiry_rules_guard_stmt before delete or truncate on public.expiry_rules
  for each statement execute function private.guard_expiry_rules();
alter table public.expiry_rules enable always trigger expiry_rules_guard_row;
alter table public.expiry_rules enable always trigger expiry_rules_guard_stmt;

-- Defesa em profundidade (isolamento): o produto da regra precisa ser da mesma empresa, mesmo que algum
-- caminho futuro insira sem passar pela função (products não tem chave única por empresa para uma FK composta).
create function private.check_expiry_rule_product()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.product_id is not null and not exists (
      select 1 from public.products p where p.id = new.product_id and p.organization_id = new.organization_id) then
    raise exception 'Produto de outra empresa.' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke all on function private.check_expiry_rule_product() from public, anon, authenticated, service_role;
create trigger expiry_rules_check_product before insert on public.expiry_rules
  for each row execute function private.check_expiry_rule_product();
alter table public.expiry_rules enable always trigger expiry_rules_check_product;

-- 2) Versões (imutáveis) ---------------------------------------------------------------------------------
create table public.expiry_rule_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  rule_id uuid not null,
  version integer not null check (version >= 1),
  kind text not null check (kind in ('fixed_duration', 'follow_manufacturer')),
  duration_value integer,
  duration_unit text check (duration_unit in ('hours', 'days')),
  day_counting text check (day_counting = 'elapsed'),
  -- Mesma grandeza nas duas unidades: o limite vale sobre horas (1 a 8760 = 365 dias), então 24 h e 1 dia
  -- são equivalentes e nenhuma unidade aceita mais do que a outra. Só recusa erro de digitação; não é prazo sanitário.
  duration_hours integer generated always as (
    case duration_unit when 'hours' then duration_value when 'days' then duration_value * 24 end) stored,
  mode text not null check (mode in ('manual_reference', 'confirm', 'mandatory')),
  technical_source_kind text not null check (technical_source_kind in
    ('technical_procedure', 'manufacturer_instruction', 'internal_manual', 'other')),
  technical_source_reference text not null check (length(technical_source_reference) between 1 and 300
    and technical_source_reference = btrim(technical_source_reference, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')),
  note text check (note is null or (length(note) between 1 and 500
    and note = btrim(note, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))),
  intent_id uuid not null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint expiry_rule_versions_rule_version_key unique (rule_id, version),
  constraint expiry_rule_versions_rule_id_key unique (rule_id, id),
  constraint expiry_rule_versions_org_id_key unique (organization_id, id),
  constraint expiry_rule_versions_intent_key unique (organization_id, intent_id),
  constraint expiry_rule_versions_rule_fk foreign key (organization_id, rule_id)
    references public.expiry_rules (organization_id, id),
  constraint expiry_rule_versions_kind_shape_check check (
    (kind = 'fixed_duration' and duration_value is not null and duration_unit is not null
      and duration_value >= 1 and duration_hours between 1 and 8760
      and ((duration_unit = 'days' and day_counting = 'elapsed') or (duration_unit = 'hours' and day_counting is null)))
    or
    (kind = 'follow_manufacturer' and duration_value is null and duration_unit is null and day_counting is null
      and mode in ('manual_reference', 'confirm')))
);
create index expiry_rule_versions_created_by_idx on public.expiry_rule_versions (created_by);

-- 3) Liberações técnicas (append-only) -------------------------------------------------------------------
create table public.expiry_rule_releases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  rule_id uuid not null,
  rule_version_id uuid not null,
  technical_responsible_name text not null check (length(technical_responsible_name) between 1 and 120
    and technical_responsible_name = btrim(technical_responsible_name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')),
  technical_reference text not null check (length(technical_reference) between 1 and 300
    and technical_reference = btrim(technical_reference, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')),
  -- Opcional; dado pessoal. Só o proprietário lê (função), service_role não lê esta tabela.
  professional_registration text check (professional_registration is null or (length(professional_registration) between 1 and 60
    and professional_registration = btrim(professional_registration, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'))),
  -- A liberação é a declaração do proprietário com o nome e a referência informados; não é assinatura da
  -- responsável técnica. Outro valor só por decisão própria.
  declaration_kind text not null default 'owner_declaration' check (declaration_kind = 'owner_declaration'),
  released_by uuid not null,
  released_by_name text not null check (length(released_by_name) between 1 and 40),
  released_at timestamptz not null default now(),
  effective_from timestamptz not null,
  -- Pedido de vigência imediata (sem data) ou com data explícita: faz parte do contrato da idempotência, mesmo que a
  -- data explícita coincida com o instante da liberação.
  effective_immediate boolean not null default false,
  intent_id uuid not null,
  constraint expiry_rule_releases_version_key unique (rule_version_id),
  -- Um instante de vigência por regra: a ordem das liberações é total e a vigente é determinística.
  constraint expiry_rule_releases_rule_effective_key unique (rule_id, effective_from),
  constraint expiry_rule_releases_intent_key unique (organization_id, intent_id),
  constraint expiry_rule_releases_effective_check check (effective_from >= released_at and isfinite(effective_from)),
  constraint expiry_rule_releases_immediate_check check (not effective_immediate or effective_from = released_at),
  constraint expiry_rule_releases_version_fk foreign key (rule_id, rule_version_id)
    references public.expiry_rule_versions (rule_id, id),
  constraint expiry_rule_releases_rule_fk foreign key (organization_id, rule_id)
    references public.expiry_rules (organization_id, id),
  constraint expiry_rule_releases_released_by_fk foreign key (organization_id, released_by)
    references public.memberships (organization_id, user_id)
);
create index expiry_rule_releases_released_by_idx on public.expiry_rule_releases (organization_id, released_by);

-- 4) Permissões, RLS e proteção do histórico ------------------------------------------------------------
alter table public.expiry_rules enable row level security;
alter table public.expiry_rule_versions enable row level security;
alter table public.expiry_rule_releases enable row level security;
-- Sem leitura nem escrita direta para a aplicação: tudo por funções do proprietário (privacidade dos dados
-- técnicos). Nem o service_role lê as três tabelas: nenhum fluxo de suporte precisa delas, e as referências técnicas
-- e observações são dados da empresa (privilégio mínimo).
revoke all on public.expiry_rules, public.expiry_rule_versions, public.expiry_rule_releases
  from public, anon, authenticated, service_role;

create trigger expiry_rule_versions_append_only before update or delete or truncate on public.expiry_rule_versions
  for each statement execute function private.reject_history_change();
alter table public.expiry_rule_versions enable always trigger expiry_rule_versions_append_only;
create trigger expiry_rule_releases_append_only before update or delete or truncate on public.expiry_rule_releases
  for each statement execute function private.reject_history_change();
alter table public.expiry_rule_releases enable always trigger expiry_rule_releases_append_only;

do $$
declare v_def text;
begin
  select pg_get_functiondef('private.assert_history_protected()'::regprocedure) into v_def;
  v_def := regexp_replace(v_def, '(array\[[^\]]*''production_temperatures''[^\]]*)\]',
    '\1, ''expiry_rule_versions'', ''expiry_rule_releases'']', 'g');
  if v_def not like '%expiry_rule_releases%' then
    raise exception 'Não foi possível incluir as tabelas de regras na proteção do histórico.' using errcode = '55000';
  end if;
  execute v_def;
end;
$$;
revoke all on function private.assert_history_protected() from public, anon, authenticated, service_role;

-- O reset do ambiente de TESTES hospedado exige que toda tabela de public esteja classificada (teste
-- hosted_provisioning). As regras são configuração do estabelecimento: entram na lista de configuração.
do $$
declare v_def text;
begin
  select pg_get_functiondef('private.reset_test_environment(text,text)'::regprocedure) into v_def;
  v_def := replace(v_def, $q$'storage_locations', 'suppliers']$q$,
    $q$'storage_locations', 'suppliers', 'expiry_rules', 'expiry_rule_versions', 'expiry_rule_releases']$q$);
  if v_def not like '%expiry_rule_releases%' then
    raise exception 'Não foi possível classificar as tabelas de regras no reset de testes.' using errcode = '55000';
  end if;
  execute v_def;
end;
$$;
revoke all on function private.reset_test_environment(text, text) from public, anon, authenticated, service_role;

-- 5) Vigência determinística -----------------------------------------------------------------------------
-- Versão vigente da regra no instante p_at: a liberação de maior effective_from já alcançado (empate
-- impossível pela unicidade (rule_id, effective_from); id só como segunda chave). Regra aposentada não tem
-- versão vigente depois de retired_at.
create function private.expiry_rule_current_version(p_rule_id uuid, p_at timestamptz)
returns uuid language sql stable security definer set search_path = '' as $$
  select r.rule_version_id
    from public.expiry_rule_releases r
    join public.expiry_rules e on e.id = r.rule_id
   where r.rule_id = p_rule_id
     and r.effective_from <= p_at
     and (e.retired_at is null or p_at < e.retired_at)
   order by r.effective_from desc, r.id desc
   limit 1;
$$;
revoke all on function private.expiry_rule_current_version(uuid, timestamptz) from public, anon, authenticated, service_role;

-- 6) Escritas (proprietário ativo; tudo idempotente por intent_id) ----------------------------------------
create function private.create_expiry_rule(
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
revoke all on function private.create_expiry_rule(uuid, uuid, text, text, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function private.create_expiry_rule(uuid, uuid, text, text, uuid, text, text) to authenticated;
create function public.create_expiry_rule(
  p_organization_id uuid, p_intent_id uuid, p_scope text, p_category text, p_product_id uuid,
  p_event text, p_storage text)
returns uuid language sql security invoker set search_path = '' as $$
  select private.create_expiry_rule(p_organization_id, p_intent_id, p_scope, p_category, p_product_id, p_event, p_storage);
$$;
revoke all on function public.create_expiry_rule(uuid, uuid, text, text, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.create_expiry_rule(uuid, uuid, text, text, uuid, text, text) to authenticated;

create function private.add_expiry_rule_version(
  p_organization_id uuid, p_intent_id uuid, p_rule_id uuid, p_kind text, p_duration_value integer,
  p_duration_unit text, p_mode text, p_source_kind text, p_source_reference text, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_rule public.expiry_rules; v_existing public.expiry_rule_versions;
  v_ref text := nullif(btrim(p_source_reference, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
  v_note text := nullif(btrim(p_note, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
  v_next integer; v_id uuid;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_intent_id is null or p_rule_id is null or p_kind is null or p_mode is null or p_source_kind is null or v_ref is null
     or p_kind not in ('fixed_duration', 'follow_manufacturer')
     or p_mode not in ('manual_reference', 'confirm', 'mandatory')
     or p_source_kind not in ('technical_procedure', 'manufacturer_instruction', 'internal_manual', 'other')
     or length(v_ref) > 300 or (v_note is not null and length(v_note) > 500) then
    raise exception 'Dados da versão inválidos.' using errcode = '22023';
  end if;
  if p_kind = 'fixed_duration' then
    if p_duration_value is null or p_duration_unit is null or p_duration_unit not in ('hours', 'days')
       or p_duration_value < 1
       or (case p_duration_unit when 'hours' then p_duration_value else p_duration_value::bigint * 24 end) > 8760 then
      raise exception 'Duração inválida.' using errcode = '22023';
    end if;
  elsif p_duration_value is not null or p_duration_unit is not null or p_mode = 'mandatory' then
    raise exception 'Regra que segue o fabricante não tem duração nem modo obrigatório.' using errcode = '22023';
  end if;
  -- Trava a regra: numeração, idempotência e conferências ficam serializadas por regra.
  select * into v_rule from public.expiry_rules
   where id = p_rule_id and organization_id = p_organization_id for update;
  if not found then
    raise exception 'Regra não encontrada.' using errcode = '23503';
  end if;
  select * into v_existing from public.expiry_rule_versions
   where organization_id = p_organization_id and intent_id = p_intent_id;
  if found then
    if v_existing.rule_id is distinct from p_rule_id or v_existing.created_by is distinct from v_user
       or v_existing.kind is distinct from p_kind or v_existing.duration_value is distinct from p_duration_value
       or v_existing.duration_unit is distinct from p_duration_unit or v_existing.mode is distinct from p_mode
       or v_existing.technical_source_kind is distinct from p_source_kind
       or v_existing.technical_source_reference is distinct from v_ref or v_existing.note is distinct from v_note then
      raise exception 'Identificador já utilizado com outros dados.' using errcode = '23505';
    end if;
    return v_existing.id;
  end if;
  if v_rule.retired_at is not null then
    raise exception 'Regra aposentada não recebe versão nova.' using errcode = '22023';
  end if;
  if p_kind = 'follow_manufacturer' and v_rule.event <> 'opening' then
    raise exception 'Só a abertura pode seguir a validade do fabricante.' using errcode = '22023';
  end if;
  select coalesce(max(version), 0) + 1 into v_next from public.expiry_rule_versions where rule_id = p_rule_id;
  insert into public.expiry_rule_versions(organization_id, rule_id, version, kind, duration_value, duration_unit,
      day_counting, mode, technical_source_kind, technical_source_reference, note, intent_id, created_by)
  values (p_organization_id, p_rule_id, v_next, p_kind, p_duration_value, p_duration_unit,
      case when p_duration_unit = 'days' then 'elapsed' end, p_mode, p_source_kind, v_ref, v_note, p_intent_id, v_user)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.add_expiry_rule_version(uuid, uuid, uuid, text, integer, text, text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function private.add_expiry_rule_version(uuid, uuid, uuid, text, integer, text, text, text, text, text) to authenticated;
create function public.add_expiry_rule_version(
  p_organization_id uuid, p_intent_id uuid, p_rule_id uuid, p_kind text, p_duration_value integer,
  p_duration_unit text, p_mode text, p_source_kind text, p_source_reference text, p_note text)
returns uuid language sql security invoker set search_path = '' as $$
  select private.add_expiry_rule_version(p_organization_id, p_intent_id, p_rule_id, p_kind, p_duration_value,
    p_duration_unit, p_mode, p_source_kind, p_source_reference, p_note);
$$;
revoke all on function public.add_expiry_rule_version(uuid, uuid, uuid, text, integer, text, text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.add_expiry_rule_version(uuid, uuid, uuid, text, integer, text, text, text, text, text) to authenticated;

create function private.release_expiry_rule_version(
  p_organization_id uuid, p_intent_id uuid, p_version_id uuid, p_responsible_name text,
  p_reference text, p_registration text, p_effective_from timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_ver public.expiry_rule_versions; v_rule public.expiry_rules;
  v_existing public.expiry_rule_releases; v_member public.memberships; v_now timestamptz := now();
  v_name text := nullif(btrim(p_responsible_name, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
  v_ref text := nullif(btrim(p_reference, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
  v_reg text := nullif(btrim(p_registration, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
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
revoke all on function private.release_expiry_rule_version(uuid, uuid, uuid, text, text, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function private.release_expiry_rule_version(uuid, uuid, uuid, text, text, text, timestamptz) to authenticated;
create function public.release_expiry_rule_version(
  p_organization_id uuid, p_intent_id uuid, p_version_id uuid, p_responsible_name text,
  p_reference text, p_registration text, p_effective_from timestamptz)
returns uuid language sql security invoker set search_path = '' as $$
  select private.release_expiry_rule_version(p_organization_id, p_intent_id, p_version_id, p_responsible_name,
    p_reference, p_registration, p_effective_from);
$$;
revoke all on function public.release_expiry_rule_version(uuid, uuid, uuid, text, text, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.release_expiry_rule_version(uuid, uuid, uuid, text, text, text, timestamptz) to authenticated;

create function private.retire_expiry_rule(p_organization_id uuid, p_rule_id uuid, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_rule public.expiry_rules;
  v_reason text := nullif(btrim(p_reason, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '');
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_rule_id is null or v_reason is null or length(v_reason) > 300 then
    raise exception 'O motivo da aposentadoria é obrigatório.' using errcode = '22023';
  end if;
  select * into v_rule from public.expiry_rules
   where id = p_rule_id and organization_id = p_organization_id for update;
  if not found then
    raise exception 'Regra não encontrada.' using errcode = '23503';
  end if;
  -- Repetir é inofensivo: a regra já aposentada mantém o motivo e a autoria originais.
  if v_rule.retired_at is null then
    update public.expiry_rules
       set retired_at = now(), retired_by = v_user, retired_reason = v_reason
     where id = p_rule_id;
  end if;
  return p_rule_id;
end;
$$;
revoke all on function private.retire_expiry_rule(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.retire_expiry_rule(uuid, uuid, text) to authenticated;
create function public.retire_expiry_rule(p_organization_id uuid, p_rule_id uuid, p_reason text)
returns uuid language sql security invoker set search_path = '' as $$
  select private.retire_expiry_rule(p_organization_id, p_rule_id, p_reason);
$$;
revoke all on function public.retire_expiry_rule(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.retire_expiry_rule(uuid, uuid, text) to authenticated;

-- 7) Leitura (só o proprietário ativo) ------------------------------------------------------------------
create function private.list_expiry_rules(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_result jsonb; v_now timestamptz := now();
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(rule_json order by created_at desc, id), '[]'::jsonb) into v_result
  from (
    select e.id, e.created_at, jsonb_build_object(
      'id', e.id, 'scope', e.scope, 'category', e.category, 'productId', e.product_id,
      'productName', p.name, 'event', e.event, 'storageCondition', e.storage_condition,
      'createdAt', e.created_at, 'retiredAt', e.retired_at, 'retiredReason', e.retired_reason,
      'currentVersionId', private.expiry_rule_current_version(e.id, v_now),
      'versions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', v.id, 'version', v.version, 'kind', v.kind, 'durationValue', v.duration_value,
          'durationUnit', v.duration_unit, 'durationHours', v.duration_hours, 'mode', v.mode,
          'technicalSourceKind', v.technical_source_kind, 'technicalSourceReference', v.technical_source_reference,
          'note', v.note, 'createdAt', v.created_at,
          'release', case when r.id is null then null else jsonb_build_object(
            'id', r.id, 'technicalResponsibleName', r.technical_responsible_name,
            'technicalReference', r.technical_reference, 'professionalRegistration', r.professional_registration,
            'declarationKind', r.declaration_kind, 'releasedByName', r.released_by_name,
            'releasedAt', r.released_at, 'effectiveFrom', r.effective_from) end)
          order by v.version desc)
        from public.expiry_rule_versions v
        left join public.expiry_rule_releases r on r.rule_version_id = v.id
        where v.rule_id = e.id), '[]'::jsonb)) as rule_json
    from public.expiry_rules e
    left join public.products p on p.id = e.product_id
    where e.organization_id = p_organization_id
  ) q(id, created_at, rule_json);
  return v_result;
end;
$$;
revoke all on function private.list_expiry_rules(uuid) from public, anon, authenticated, service_role;
grant execute on function private.list_expiry_rules(uuid) to authenticated;
create function public.list_expiry_rules(p_organization_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.list_expiry_rules(p_organization_id);
$$;
revoke all on function public.list_expiry_rules(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_expiry_rules(uuid) to authenticated;

do $$
begin
  perform private.assert_history_protected();
end;
$$;

-- Reversão (antes de uso real, sem linhas): drop das funções public/private create_expiry_rule,
-- add_expiry_rule_version, release_expiry_rule_version, retire_expiry_rule, list_expiry_rules,
-- private.expiry_rule_current_version, private.guard_expiry_rules e private.check_expiry_rule_product; drop das tabelas expiry_rule_releases,
-- expiry_rule_versions e expiry_rules (nessa ordem). Recriar private.assert_history_protected sem as duas
-- tabelas de regras. Depois de uso, exportar as regras antes de reverter; o histórico não deve ser apagado.
