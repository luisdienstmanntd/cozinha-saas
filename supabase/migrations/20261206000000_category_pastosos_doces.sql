-- Validade automática, primeira fatia (D-084): categoria "Pastosos/doces" na lista fechada da D-082.
-- Decisão de luis (05/12/2026): incluir a categoria reutilizando a estrutura da D-082, de forma ADITIVA:
-- os 13 valores existentes e as classificações já gravadas não mudam; nenhum produto é reclassificado.
-- A categoria continua sendo só organização visual; não define prazo nem regra.
-- Reversível antes de uso: ver o bloco "Reversão" no fim.

-- 1) Lista da coluna: mesmos 13 valores + 'pastosos_doces' ------------------------------------------------
alter table public.products drop constraint products_category_check;
alter table public.products add constraint products_category_check check (category is null or category in (
  'carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos',
  'paes', 'bebidas', 'temperos', 'molhos', 'pastosos_doces', 'outros'));

-- 2) Função de gravação com a mesma lista (corpo idêntico ao da D-082, só a lista muda) -------------------
create or replace function private.set_product_category(
  p_organization_id uuid, p_establishment_id uuid, p_product_id uuid, p_category text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_current text;
begin
  if v_user is null or not private.has_membership(p_organization_id, true) then
    raise exception 'Acesso negado.' using errcode = '42501';
  end if;
  if p_product_id is null or (p_category is not null and p_category not in (
      'carnes', 'aves', 'peixes', 'laticinios', 'ovos', 'hortalicas', 'frutas', 'graos',
      'paes', 'bebidas', 'temperos', 'molhos', 'pastosos_doces', 'outros')) then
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

-- Reversão (antes de uso real): só depois de confirmar que nenhum produto usa 'pastosos_doces' (e que nenhuma
-- regra de validade referencia a categoria), recriar products_category_check e private.set_product_category
-- com a lista de 13 valores da D-082 (migração 20261203000000_product_category.sql).
