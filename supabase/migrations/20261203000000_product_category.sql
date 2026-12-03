-- D-082: categoria do produto e da preparação própria (tipo de alimento), para a seleção por cartões em
-- Produtos e em Produção. Pedido de luis em 03/12/2026: "categoria salva no produto".
-- A categoria é só organização visual: não muda validade, conservação, saldo, etiqueta nem regra
-- sanitária. Por isso, ao contrário da conservação e da unidade, pode ser trocada depois (com auditoria).
--   * coluna anulável `products.category`, com lista fechada (CHECK); sem default: os cadastros atuais
--     ficam "sem categoria" até o proprietário escolher;
--   * só a função `set_product_category` grava (proprietário ativo da empresa, produto da unidade);
--   * toda troca fica em entity_changes (campo 'category'), por qualquer caminho de escrita.
-- Reversível: ver o bloco "Reversão" no fim.

-- 1) Coluna -------------------------------------------------------------------------------------------
-- ADD COLUMN anulável, sem default: não reescreve a tabela. Sem GRANT de INSERT/UPDATE ao cliente.
alter table public.products add column category text
  constraint products_category_check check (category is null or category in (
    'carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos',
    'paes', 'bebidas', 'temperos', 'molhos', 'outros'));

-- 2) Auditoria ----------------------------------------------------------------------------------------
alter table public.entity_changes drop constraint entity_changes_field_check;
alter table public.entity_changes add constraint entity_changes_field_check
  check (field in ('name', 'timezone', 'display_name', 'storage_condition',
                   'production_registrar', 'production_window_minutes', 'unlabeled_limit_minutes',
                   'portion_expiry_rule', 'role', 'access', 'status', 'category'));

create function private.log_product_category()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.category is distinct from old.category then
    insert into public.entity_changes(organization_id, establishment_id, entity, entity_id, field, old_value, new_value, changed_by)
    values (new.organization_id, new.establishment_id, 'product', new.id, 'category', old.category, new.category, auth.uid());
  end if;
  return null;
end;
$$;
revoke all on function private.log_product_category() from public, anon, authenticated, service_role;
create trigger log_product_category after update of category on public.products
  for each row execute function private.log_product_category();
alter table public.products enable always trigger log_product_category;

-- 3) Definir ou trocar: só o proprietário ativo; null volta a "sem categoria"; repetir não audita de novo --
create function private.set_product_category(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_category text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_current text;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_product_id is null or (p_category is not null and p_category not in (
      'carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos',
      'paes', 'bebidas', 'temperos', 'molhos', 'outros')) then
    raise exception 'Categoria inválida.' using errcode = '22023';
  end if;
  select p.category into v_current from public.products p
   where p.organization_id = p_organization_id and p.establishment_id = p_establishment_id and p.id = p_product_id
   for update;
  if not found then
    raise exception 'Produto não encontrado.' using errcode = '23503';
  end if;
  if v_current is distinct from p_category then
    update public.products set category = p_category where id = p_product_id;
  end if;
  return p_category;
end;
$$;
revoke all on function private.set_product_category(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.set_product_category(uuid, uuid, uuid, text) to authenticated;
create function public.set_product_category(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_category text)
returns text language sql security invoker set search_path = '' as $$
  select private.set_product_category(p_organization_id, p_establishment_id, p_product_id, p_category);
$$;
revoke all on function public.set_product_category(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.set_product_category(uuid, uuid, uuid, text) to authenticated;

-- Reversão (antes de uso real): drop das funções public/private set_product_category, do gatilho
-- log_product_category e da função private.log_product_category; drop column products.category.
-- Recriar entity_changes_field_check sem 'category' só depois de confirmar que não há linhas com esse
-- campo (a auditoria é append-only e não deve ser apagada).
