import { z } from 'zod';

export const units = ['kg', 'g', 'l', 'ml', 'un'] as const;
const unitSchema = z.enum(units);
const nameSchema = z.string().trim().min(1).max(120);
// Fatia 7.3: preparações próprias (D-049, D-050) ficam na tabela de produtos, com `kind = 'preparation'`.
export type CatalogKind = 'products' | 'suppliers' | 'preparations';
export type CatalogScope = { organizationId: string; establishmentId: string };
export type CatalogInput = {
  name: string;
  unit?: (typeof units)[number];
  email?: string | null;
  contact?: string | null;
};
export const catalogRow = z.object({ id: z.uuid(), name: nameSchema });
export const supplierRow = catalogRow.extend({
  // Leitura tolera todos os endereços aceitos pelo banco; entrada é validada estritamente.
  email: z.string().min(3).max(254).nullable().optional(),
  contact: z.string().min(1).max(80).nullable().optional(),
});
function optionalContact(value: unknown, email: boolean): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw new Error('Informe um contato válido.');
  const text = value.trim();
  if (!text) return null;
  const valid = email
    ? z.email().max(254).safeParse(text).success
    : text.length <= 80;
  if (!valid)
    throw new Error(
      email
        ? 'Informe um e-mail válido com até 254 caracteres.'
        : 'O contato deve ter até 80 caracteres.',
    );
  return text;
}
// Fatia 6.5a/6.5b: conservação definida uma vez pelo proprietário (auditada no banco; não muda depois).
export const storageConditions = ['ambient', 'refrigerated', 'frozen'] as const;
export type StorageCondition = (typeof storageConditions)[number];
export const storageConditionSchema = z.enum(storageConditions);
export const storageLabels: Record<StorageCondition, string> = {
  ambient: 'Ambiente',
  refrigerated: 'Refrigerado',
  frozen: 'Congelado',
};
// D-082: categoria do produto (tipo de alimento). Só organiza as telas (cartões com ícone); não muda
// validade, conservação nem nenhuma regra. Lista fechada, igual à do banco (products_category_check).
export const productCategories = [
  'carnes',
  'aves',
  'peixes',
  'laticinios',
  'ovos',
  'hortalicas',
  'frutas',
  'graos',
  'paes',
  'bebidas',
  'temperos',
  'molhos',
  'pastosos_doces',
  'outros',
] as const;
export type ProductCategory = (typeof productCategories)[number];
export const productCategorySchema = z.enum(productCategories);
export const categoryLabels: Record<ProductCategory, string> = {
  carnes: 'Carnes',
  aves: 'Aves',
  peixes: 'Peixes e frutos do mar',
  laticinios: 'Laticínios',
  ovos: 'Ovos',
  hortalicas: 'Hortaliças e legumes',
  frutas: 'Frutas',
  graos: 'Grãos e massas',
  paes: 'Pães e massas assadas',
  bebidas: 'Bebidas',
  temperos: 'Temperos e condimentos',
  molhos: 'Molhos e caldos',
  pastosos_doces: 'Pastosos e doces',
  outros: 'Outros',
};
export const NO_CATEGORY_LABEL = 'Sem categoria';
export const productRow = catalogRow.extend({
  unit: unitSchema,
  storage_condition: storageConditionSchema.nullable(),
  // Fatia 7.7: janela de registro da produção própria da preparação (nulo = a da unidade).
  production_window_minutes: z.number().int().nullable().optional(),
  // Fatia D (D-080): arquivado deixa de aceitar recebimento e produção novos; nada é apagado.
  archived_at: z.string().nullable().optional(),
  // D-082: ausente em banco sem a migração; nulo = sem categoria.
  category: productCategorySchema.nullable().optional(),
});
export type CatalogItem = CatalogInput & {
  id: string;
  storage_condition?: StorageCondition | null;
  production_window_minutes?: number | null;
  archived_at?: string | null;
  category?: ProductCategory | null;
};

export type CategoryCount = {
  /** `null` = produtos sem categoria. */
  category: ProductCategory | null;
  count: number;
};

/** Contagem por categoria na ordem fixa da lista; só entram as que têm produtos (e "Sem categoria" ao fim). */
export function countByCategory(
  items: readonly { category?: ProductCategory | null }[],
): CategoryCount[] {
  const counts = new Map<ProductCategory | null, number>();
  for (const item of items)
    counts.set(
      item.category ?? null,
      (counts.get(item.category ?? null) ?? 0) + 1,
    );
  const result: CategoryCount[] = [];
  for (const category of productCategories) {
    const count = counts.get(category);
    if (count) result.push({ category, count });
  }
  const none = counts.get(null);
  if (none) result.push({ category: null, count: none });
  return result;
}

export function categoryName(category: ProductCategory | null | undefined) {
  return category ? categoryLabels[category] : NO_CATEGORY_LABEL;
}

export function parseCategory(value: unknown): ProductCategory | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = productCategorySchema.safeParse(value);
  if (!parsed.success) throw new Error('Categoria inválida.');
  return parsed.data;
}

/** Ativo = não arquivado. Dublês de teste sem o campo contam como ativos. */
export function isActive(item: { archived_at?: string | null }): boolean {
  return !item.archived_at;
}

/** Nome corrigido: mesmas regras do cadastro (1 a 120 caracteres, sem espaços nas pontas). */
export function parseProductName(name: unknown): string {
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success)
    throw new Error('Informe um nome de 1 a 120 caracteres.');
  return parsed.data;
}

export function parseStorageCondition(value: unknown): StorageCondition {
  const parsed = storageConditionSchema.safeParse(value);
  if (!parsed.success) throw new Error('Selecione a conservação do produto.');
  return parsed.data;
}

export function parseCatalogInput(
  kind: CatalogKind,
  name: unknown,
  unit: unknown,
  email?: unknown,
  contact?: unknown,
): CatalogInput {
  const parsedName = nameSchema.safeParse(name);
  if (!parsedName.success)
    throw new Error('Informe um nome de 1 a 120 caracteres.');
  if (kind === 'suppliers')
    return {
      name: parsedName.data,
      email: optionalContact(email, true),
      contact: optionalContact(contact, false),
    };
  const parsedUnit = unitSchema.safeParse(unit);
  if (!parsedUnit.success) throw new Error('Selecione a unidade de medida.');
  return { name: parsedName.data, unit: parsedUnit.data };
}
