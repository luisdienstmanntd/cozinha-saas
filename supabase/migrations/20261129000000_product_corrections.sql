-- Fatia D da auditoria do PR #79 (D-080): corrigir o cadastro de produto e de preparação própria.
-- Até aqui um produto com nome errado (ou duplicado de grafia) não podia ser corrigido nem tirado de uso:
-- o cliente só tem INSERT em products e nenhuma função mudava o nome.
-- Esta migração dá ao proprietário ativo da empresa:
--   * renomear um produto ou preparação da própria unidade (o nome continua único por unidade, sem
--     diferenciar maiúsculas; o histórico guarda o nome anterior em entity_changes);
--   * arquivar e reativar. Arquivar NÃO apaga nada: lotes, recipientes, saldos, etiquetas, QR e o
--     histórico continuam como estavam, e o que já está na cozinha continua podendo ser usado, baixado,
--     manipulado e descartado. O arquivado só deixa de aceitar recebimento e produção NOVOS (regra no
--     banco, por gatilho em batch_receipts, qualquer que seja a função que grave).
-- Unidade de medida, tipo (produto/preparação) e conservação continuam imutáveis: trocar qualquer um
-- deles mudaria o sentido dos lotes antigos. Fornecedor fica fora (PRs #98/#102).
-- Reversível: ver o bloco "Reversão" no fim.

-- 1) Situação do produto ----------------------------------------------------------------------------
-- ADD COLUMN anulável, sem default: não reescreve a tabela. Sem GRANT de INSERT/UPDATE: só a função grava.
alter table public.products add column archived_at timestamptz
  constraint products_archived_at_check check (archived_at is null or isfinite(archived_at));

-- 2) Auditoria de nome e situação, por qualquer caminho de escrita --------------------------------------
alter table public.entity_changes drop constraint entity_changes_field_check;
alter table public.entity_changes add constraint entity_changes_field_check
  check (field in ('name', 'timezone', 'display_name', 'storage_condition',
                   'production_registrar', 'production_window_minutes', 'unlabeled_limit_minutes',
                   'portion_expiry_rule', 'role', 'access', 'status'));

create function private.log_product_correction()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.name is distinct from old.name then
    insert into public.entity_changes(organization_id, establishment_id, entity, entity_id, field, old_value, new_value, changed_by)
    values (new.organization_id, new.establishment_id, 'product', new.id, 'name', old.name, new.name, auth.uid());
  end if;
  if (new.archived_at is null) is distinct from (old.archived_at is null) then
    insert into public.entity_changes(organization_id, establishment_id, entity, entity_id, field, old_value, new_value, changed_by)
    values (new.organization_id, new.establishment_id, 'product', new.id, 'status',
      case when old.archived_at is null then 'active' else 'archived' end,
      case when new.archived_at is null then 'active' else 'archived' end, auth.uid());
  end if;
  return null;
end;
$$;
revoke all on function private.log_product_correction() from public, anon, authenticated, service_role;
create trigger log_product_correction after update of name, archived_at on public.products
  for each row execute function private.log_product_correction();
alter table public.products enable always trigger log_product_correction;

-- 3) Arquivado não recebe nem produz lote novo ------------------------------------------------------------
-- Vale para receive_batch, register_production e qualquer caminho futuro que grave batch_receipts.
-- A repetição de uma operação já gravada (mesmo intent_id) passa: a função devolve o lote existente.
-- FOR SHARE espera um arquivamento em andamento terminar (a função de arquivar usa FOR UPDATE).
create function private.refuse_archived_product_batch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_archived timestamptz;
begin
  if exists (select 1 from public.batch_receipts b
              where b.organization_id = new.organization_id and b.establishment_id = new.establishment_id
                and b.intent_id = new.intent_id) then
    return new;
  end if;
  select p.archived_at into v_archived from public.products p
   where p.organization_id = new.organization_id and p.establishment_id = new.establishment_id
     and p.id = new.product_id
   for share;
  if v_archived is not null then
    raise exception 'Este produto está arquivado e não aceita recebimento nem produção novos. Reative-o em Cadastros.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_archived_product_batch() from public, anon, authenticated, service_role;
create trigger batch_receipts_refuse_archived_product before insert on public.batch_receipts
  for each row execute function private.refuse_archived_product_batch();
alter table public.batch_receipts enable always trigger batch_receipts_refuse_archived_product;

-- 4) Renomear: só o proprietário ativo, com o produto bloqueado ------------------------------------------
create function private.rename_product(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_name text := private.visible_text(p_name); v_current text;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_product_id is null or v_name is null or length(v_name) > 120 then
    raise exception 'Informe um nome de 1 a 120 caracteres.' using errcode = '22023';
  end if;
  select p.name into v_current from public.products p
   where p.organization_id = p_organization_id and p.establishment_id = p_establishment_id and p.id = p_product_id
   for update;
  if not found then
    raise exception 'Produto não encontrado.' using errcode = '23503';
  end if;
  if v_current is distinct from v_name then
    begin
      update public.products set name = v_name where id = p_product_id;
    exception when unique_violation then
      raise exception 'Já existe um cadastro com esse nome nesta unidade (inclusive entre os arquivados).'
        using errcode = '23505';
    end;
  end if;
  return v_name;
end;
$$;
revoke all on function private.rename_product(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.rename_product(uuid, uuid, uuid, text) to authenticated;
create function public.rename_product(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_name text)
returns text language sql security invoker set search_path = '' as $$
  select private.rename_product(p_organization_id, p_establishment_id, p_product_id, p_name);
$$;
revoke all on function public.rename_product(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.rename_product(uuid, uuid, uuid, text) to authenticated;

-- 5) Arquivar e reativar: só o proprietário ativo; repetir o mesmo pedido não muda nada --------------------
create function private.set_product_archived(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_archived boolean)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_current timestamptz;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_product_id is null or p_archived is null then
    raise exception 'Dados inválidos.' using errcode = '22023';
  end if;
  select p.archived_at into v_current from public.products p
   where p.organization_id = p_organization_id and p.establishment_id = p_establishment_id and p.id = p_product_id
   for update;
  if not found then
    raise exception 'Produto não encontrado.' using errcode = '23503';
  end if;
  if p_archived and v_current is null then
    update public.products set archived_at = now() where id = p_product_id returning archived_at into v_current;
  elsif not p_archived and v_current is not null then
    update public.products set archived_at = null where id = p_product_id;
    v_current := null;
  end if;
  return v_current;
end;
$$;
revoke all on function private.set_product_archived(uuid, uuid, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function private.set_product_archived(uuid, uuid, uuid, boolean) to authenticated;
create function public.set_product_archived(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_archived boolean)
returns timestamptz language sql security invoker set search_path = '' as $$
  select private.set_product_archived(p_organization_id, p_establishment_id, p_product_id, p_archived);
$$;
revoke all on function public.set_product_archived(uuid, uuid, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_product_archived(uuid, uuid, uuid, boolean) to authenticated;

-- Reversão (antes de uso real): drop das funções public/private rename_product e set_product_archived,
-- drop trigger batch_receipts_refuse_archived_product e log_product_correction e das funções
-- private.refuse_archived_product_batch e private.log_product_correction; drop column
-- products.archived_at. Recriar entity_changes_field_check sem 'status' só depois de confirmar que não há
-- linhas com esse campo (a auditoria é append-only e não deve ser apagada). Nomes renomeados continuam
-- valendo; o nome anterior fica em entity_changes.
