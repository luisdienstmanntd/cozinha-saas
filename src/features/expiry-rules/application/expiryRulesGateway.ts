import type {
  ExpiryRule,
  NewRuleInput,
  NewVersionInput,
  ReleaseInput,
} from '../domain/expiryRules';

// Recusa do banco com mensagem já pronta para a tela (lista fechada em expiryRules.ts).
export class ExpiryRulesRejected extends Error {}

// Cada escrita leva um identificador de tentativa: repetir a mesma tentativa devolve o mesmo registro.
export interface ExpiryRulesGateway {
  list(organizationId: string): Promise<ExpiryRule[]>;
  createRule(
    organizationId: string,
    intentId: string,
    input: NewRuleInput,
  ): Promise<string>;
  addVersion(
    organizationId: string,
    intentId: string,
    ruleId: string,
    input: NewVersionInput,
  ): Promise<string>;
  release(
    organizationId: string,
    intentId: string,
    versionId: string,
    input: ReleaseInput,
  ): Promise<string>;
  retire(
    organizationId: string,
    ruleId: string,
    reason: string,
  ): Promise<string>;
}
