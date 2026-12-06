import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  ExpiryRulesRejected,
  type ExpiryRulesGateway,
} from '../application/expiryRulesGateway';
import {
  MAX_DURATION_HOURS,
  NAME_MAX,
  NOTE_MAX,
  REASON_MAX,
  REFERENCE_MAX,
  REGISTRATION_MAX,
  EVENTS,
  KINDS,
  MODES,
  SCOPES,
  SOURCE_KINDS,
  UNITS,
  durationHours,
  ruleErrorMessage,
  ruleListSchema,
} from '../domain/expiryRules';
import {
  productCategorySchema,
  storageConditionSchema,
} from '../../catalog/domain/catalog';

const text = (max: number) => z.string().trim().min(1).max(max);

export function createExpiryRulesGateway(
  client: SupabaseClient,
): ExpiryRulesGateway {
  const refuse = (error: { code?: string; message?: string }) =>
    new ExpiryRulesRejected(ruleErrorMessage(error));
  const org = (value: string) => z.uuid().parse(value);
  return {
    async list(organizationId) {
      const { data, error } = await client.rpc('list_expiry_rules', {
        p_organization_id: org(organizationId),
      });
      if (error) throw new Error('Não foi possível carregar as regras.');
      return ruleListSchema.parse(data);
    },
    async createRule(organizationId, intentId, input) {
      const { data, error } = await client.rpc('create_expiry_rule', {
        p_organization_id: org(organizationId),
        p_intent_id: z.uuid().parse(intentId),
        p_scope: z.enum(SCOPES).parse(input.scope),
        p_category:
          input.scope === 'category'
            ? productCategorySchema.parse(input.category)
            : null,
        p_product_id:
          input.scope === 'product' ? z.uuid().parse(input.productId) : null,
        p_event: z.enum(EVENTS).parse(input.event),
        p_storage: storageConditionSchema.parse(input.storageCondition),
      });
      if (error) throw refuse(error);
      return z.uuid().parse(data);
    },
    async addVersion(organizationId, intentId, ruleId, input) {
      const kind = z.enum(KINDS).parse(input.kind);
      const fixed = kind === 'fixed_duration';
      const unit = fixed ? z.enum(UNITS).parse(input.durationUnit) : null;
      const value = fixed
        ? z.number().int().min(1).parse(input.durationValue)
        : null;
      if (
        fixed &&
        value !== null &&
        unit !== null &&
        durationHours(value, unit) > MAX_DURATION_HOURS
      )
        throw new ExpiryRulesRejected('Duração inválida.');
      const { data, error } = await client.rpc('add_expiry_rule_version', {
        p_organization_id: org(organizationId),
        p_intent_id: z.uuid().parse(intentId),
        p_rule_id: z.uuid().parse(ruleId),
        p_kind: kind,
        p_duration_value: value,
        p_duration_unit: unit,
        p_mode: z.enum(MODES).parse(input.mode),
        p_source_kind: z.enum(SOURCE_KINDS).parse(input.sourceKind),
        p_source_reference: text(REFERENCE_MAX).parse(input.sourceReference),
        p_note: input.note ? text(NOTE_MAX).parse(input.note) : null,
      });
      if (error) throw refuse(error);
      return z.uuid().parse(data);
    },
    async release(organizationId, intentId, versionId, input) {
      const { data, error } = await client.rpc('release_expiry_rule_version', {
        p_organization_id: org(organizationId),
        p_intent_id: z.uuid().parse(intentId),
        p_version_id: z.uuid().parse(versionId),
        p_responsible_name: text(NAME_MAX).parse(input.responsibleName),
        p_reference: text(REFERENCE_MAX).parse(input.reference),
        p_registration: input.registration
          ? text(REGISTRATION_MAX).parse(input.registration)
          : null,
        p_effective_from: input.effectiveFrom
          ? z.iso.datetime({ offset: true }).parse(input.effectiveFrom)
          : null,
      });
      if (error) throw refuse(error);
      return z.uuid().parse(data);
    },
    async retire(organizationId, ruleId, reason) {
      const { data, error } = await client.rpc('retire_expiry_rule', {
        p_organization_id: org(organizationId),
        p_rule_id: z.uuid().parse(ruleId),
        p_reason: text(REASON_MAX).parse(reason),
      });
      if (error) throw refuse(error);
      return z.uuid().parse(data);
    },
  };
}
