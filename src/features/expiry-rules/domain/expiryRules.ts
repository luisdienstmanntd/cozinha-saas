import { z } from 'zod';
import {
  productCategories,
  productCategorySchema,
  storageConditions,
  type ProductCategory,
  type StorageCondition,
} from '../../catalog/domain/catalog';

// D-084: regras de validade (só cadastro). A tela mostra e pede; quem autoriza, valida combinações,
// numera versões, libera e aposenta é o banco. Nenhum prazo mora aqui: os números vêm do estabelecimento.

export const SCOPES = ['general', 'category', 'product'] as const;
export type Scope = (typeof SCOPES)[number];
export const scopeLabels: Record<Scope, string> = {
  general: 'Toda a empresa',
  category: 'Uma categoria',
  product: 'Um produto ou preparação',
};

export const EVENTS = ['opening', 'production', 'freezing', 'thawing'] as const;
export type RuleEvent = (typeof EVENTS)[number];
export const eventLabels: Record<RuleEvent, string> = {
  opening: 'Abertura',
  production: 'Produção própria',
  freezing: 'Congelamento',
  thawing: 'Descongelamento',
};

export const storageLabels: Record<StorageCondition, string> = {
  ambient: 'Ambiente',
  refrigerated: 'Refrigerado',
  frozen: 'Congelado',
};

/** Conservações que o evento pode resultar (espelha a restrição do banco). */
export function storagesFor(event: RuleEvent): StorageCondition[] {
  if (event === 'freezing') return ['frozen'];
  if (event === 'thawing') return ['refrigerated', 'ambient'];
  return [...storageConditions];
}

export const KINDS = ['fixed_duration', 'follow_manufacturer'] as const;
export type VersionKind = (typeof KINDS)[number];
export const kindLabels: Record<VersionKind, string> = {
  fixed_duration: 'Prazo fixo',
  follow_manufacturer: 'Seguir a validade do fabricante após aberto',
};

export const MODES = ['manual_reference', 'confirm', 'mandatory'] as const;
export type Mode = (typeof MODES)[number];
export const modeLabels: Record<Mode, string> = {
  manual_reference: 'Manual, com referência',
  confirm: 'Automático, com confirmação',
  mandatory: 'Automático, obrigatório',
};

export const SOURCE_KINDS = [
  'technical_procedure',
  'manufacturer_instruction',
  'internal_manual',
  'other',
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export const sourceLabels: Record<SourceKind, string> = {
  technical_procedure: 'Procedimento técnico',
  manufacturer_instruction: 'Instrução do fabricante',
  internal_manual: 'Manual interno',
  other: 'Outra origem',
};

export const UNITS = ['hours', 'days'] as const;
export type DurationUnit = (typeof UNITS)[number];
export const unitLabels: Record<DurationUnit, string> = {
  hours: 'horas',
  days: 'dias',
};

// Mesmo limite do banco nas duas unidades (8760 horas = 365 dias). Só barra erro de digitação.
export const MAX_DURATION_HOURS = 8760;
export function durationHours(value: number, unit: DurationUnit): number {
  return unit === 'days' ? value * 24 : value;
}
export function durationText(value: number | null, unit: DurationUnit | null) {
  if (value === null || unit === null) return '';
  const singular = unit === 'days' ? 'dia' : 'hora';
  return `${value} ${value === 1 ? singular : unitLabels[unit]}`;
}

const releaseSchema = z.object({
  id: z.uuid(),
  technicalResponsibleName: z.string(),
  technicalReference: z.string(),
  professionalRegistration: z.string().nullable(),
  declarationKind: z.literal('owner_declaration'),
  releasedByName: z.string(),
  releasedAt: z.string(),
  effectiveFrom: z.string(),
});
export type Release = z.infer<typeof releaseSchema>;

const versionSchema = z.object({
  id: z.uuid(),
  version: z.number().int(),
  kind: z.enum(KINDS),
  durationValue: z.number().int().nullable(),
  durationUnit: z.enum(UNITS).nullable(),
  durationHours: z.number().int().nullable(),
  mode: z.enum(MODES),
  technicalSourceKind: z.enum(SOURCE_KINDS),
  technicalSourceReference: z.string(),
  note: z.string().nullable(),
  createdAt: z.string(),
  release: releaseSchema.nullable(),
});
export type RuleVersion = z.infer<typeof versionSchema>;

export const ruleSchema = z.object({
  id: z.uuid(),
  scope: z.enum(SCOPES),
  category: productCategorySchema.nullable(),
  productId: z.uuid().nullable(),
  productName: z.string().nullable(),
  event: z.enum(EVENTS),
  storageCondition: z.enum(storageConditions),
  createdAt: z.string(),
  retiredAt: z.string().nullable(),
  retiredReason: z.string().nullable(),
  currentVersionId: z.uuid().nullable(),
  versions: versionSchema.array(),
});
export type ExpiryRule = z.infer<typeof ruleSchema>;
export const ruleListSchema = ruleSchema.array();

export type NewRuleInput = {
  scope: Scope;
  category: ProductCategory | null;
  productId: string | null;
  event: RuleEvent;
  storageCondition: StorageCondition;
};
export type NewVersionInput = {
  kind: VersionKind;
  durationValue: number | null;
  durationUnit: DurationUnit | null;
  mode: Mode;
  sourceKind: SourceKind;
  sourceReference: string;
  note: string | null;
};
export type ReleaseInput = {
  responsibleName: string;
  reference: string;
  registration: string | null;
  effectiveFrom: string | null;
};

export const REFERENCE_MAX = 300;
export const NAME_MAX = 120;
export const REGISTRATION_MAX = 60;
export const NOTE_MAX = 500;
export const REASON_MAX = 300;

export const GENERIC_FAILURE = 'Não foi possível concluir. Tente de novo.';
export const ACCESS_DENIED =
  'Só o proprietário gerencia as regras de validade. Atualize a página.';

// Mensagens do banco que podem aparecer como estão (texto da migração 20261206000100).
export const RULE_MESSAGES = [
  'Já existe uma regra ativa para este alvo, evento e conservação.',
  'Combinação de evento e conservação inválida.',
  'Alvo da regra inválido.',
  'Produto não encontrado.',
  'Produto arquivado não recebe regra nova.',
  'Regra de produção só vale para preparação própria.',
  'Duração inválida.',
  'Regra que segue o fabricante não tem duração nem modo obrigatório.',
  'Só a abertura pode seguir a validade do fabricante.',
  'Regra aposentada não recebe versão nova.',
  'Regra aposentada não recebe liberação.',
  'Esta versão já foi liberada.',
  'Já existe liberação de uma versão mais nova desta regra.',
  'O início da vigência não pode estar no passado.',
  'O início da vigência precisa ser posterior ao da liberação anterior.',
  'Nome do responsável técnico e referência do documento técnico são obrigatórios.',
  'O motivo da aposentadoria é obrigatório.',
  'Regra não encontrada.',
  'Versão não encontrada.',
] as const;

export function ruleErrorMessage(error: {
  code?: string;
  message?: string;
}): string {
  if (error.code === '42501') return ACCESS_DENIED;
  const known = RULE_MESSAGES.find((text) => error.message === text);
  return known ?? GENERIC_FAILURE;
}

export function targetLabel(
  rule: Pick<ExpiryRule, 'scope' | 'category' | 'productName'>,
  categoryName: (category: ProductCategory) => string,
): string {
  if (rule.scope === 'general') return 'Toda a empresa';
  if (rule.scope === 'category' && rule.category)
    return `Categoria ${categoryName(rule.category)}`;
  return rule.productName ?? 'Produto';
}

export type RuleStatus = 'retired' | 'current' | 'scheduled' | 'draft';
/** Situação mostrada na lista: aposentada, vigente, com vigência futura ou só rascunho. */
export function ruleStatus(rule: ExpiryRule): RuleStatus {
  if (rule.retiredAt) return 'retired';
  if (rule.currentVersionId) return 'current';
  return rule.versions.some((version) => version.release)
    ? 'scheduled'
    : 'draft';
}
export const statusLabels: Record<RuleStatus, string> = {
  retired: 'Aposentada',
  current: 'Vigente',
  scheduled: 'Liberada, vigência futura',
  draft: 'Sem versão liberada',
};

/** Categorias sem nenhuma regra de categoria ativa (só informação; não sugere prazo). */
export function categoriesWithoutRule(
  rules: readonly ExpiryRule[],
): ProductCategory[] {
  const covered = new Set(
    rules
      .filter((rule) => rule.scope === 'category' && !rule.retiredAt)
      .map((rule) => rule.category),
  );
  return productCategories.filter((category) => !covered.has(category));
}
