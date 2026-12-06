import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CatalogGateway } from '../../catalog/application/catalogGateway';
import {
  categoryLabels,
  isActive,
  productCategories,
  type CatalogItem,
  type CatalogScope,
  type ProductCategory,
  type StorageCondition,
} from '../../catalog/domain/catalog';
import {
  ExpiryRulesRejected,
  type ExpiryRulesGateway,
} from '../application/expiryRulesGateway';
import {
  EVENTS,
  GENERIC_FAILURE,
  KINDS,
  MAX_DURATION_HOURS,
  MODES,
  NAME_MAX,
  NOTE_MAX,
  REASON_MAX,
  REFERENCE_MAX,
  REGISTRATION_MAX,
  SCOPES,
  SOURCE_KINDS,
  UNITS,
  categoriesWithoutRule,
  durationText,
  eventLabels,
  kindLabels,
  modeLabels,
  ruleStatus,
  scopeLabels,
  sourceLabels,
  statusLabels,
  storageLabels,
  storagesFor,
  targetLabel,
  unitLabels,
  type DurationUnit,
  type ExpiryRule,
  type Mode,
  type RuleEvent,
  type RuleVersion,
  type Scope,
  type SourceKind,
  type VersionKind,
} from '../domain/expiryRules';

// D-084: cadastro das regras de validade, só para o proprietário. As regras cadastradas aqui AINDA NÃO
// alteram recebimento, abertura, produção, porcionamento, etiqueta nem vencimentos. A liberação é uma
// declaração registrada pelo proprietário; o sistema não valida prazo nem substitui a responsável técnica.

type Action =
  | { kind: 'version'; rule: ExpiryRule }
  | { kind: 'release'; rule: ExpiryRule; version: RuleVersion }
  | { kind: 'retire'; rule: ExpiryRule };

function stamp(value: string, timezone: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(value));
}

function messageOf(cause: unknown) {
  return cause instanceof ExpiryRulesRejected ? cause.message : GENERIC_FAILURE;
}

function versionSummary(version: RuleVersion) {
  const base =
    version.kind === 'follow_manufacturer'
      ? kindLabels.follow_manufacturer
      : durationText(version.durationValue, version.durationUnit);
  return `${base} · ${modeLabels[version.mode]}`;
}

export function ExpiryRulesPanel({
  organizationId,
  timezone,
  gateway,
  catalog,
  scope,
}: {
  organizationId: string;
  timezone: string;
  gateway: ExpiryRulesGateway;
  catalog: CatalogGateway;
  scope: CatalogScope;
}) {
  const titleId = useId();
  const [rules, setRules] = useState<ExpiryRule[] | null>(null);
  const [products, setProducts] = useState<CatalogItem[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  // Um identificador por formulário aberto: repetir o envio devolve o mesmo registro.
  const intent = useRef(crypto.randomUUID());
  const freshIntent = () => {
    intent.current = crypto.randomUUID();
  };

  // Nova regra
  const [ruleScope, setRuleScope] = useState<Scope>('general');
  const [ruleCategory, setRuleCategory] = useState<ProductCategory | ''>('');
  const [ruleProduct, setRuleProduct] = useState('');
  const [ruleEvent, setRuleEvent] = useState<RuleEvent>('opening');
  const [ruleStorage, setRuleStorage] =
    useState<StorageCondition>('refrigerated');
  // Nova versão
  const [kind, setKind] = useState<VersionKind>('fixed_duration');
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState<DurationUnit>('days');
  const [mode, setMode] = useState<Mode>('manual_reference');
  const [sourceKind, setSourceKind] = useState<SourceKind>(
    'technical_procedure',
  );
  const [sourceReference, setSourceReference] = useState('');
  const [note, setNote] = useState('');
  // Liberação
  const [responsible, setResponsible] = useState('');
  const [reference, setReference] = useState('');
  const [registration, setRegistration] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  // Aposentadoria
  const [reason, setReason] = useState('');

  useEffect(() => {
    let active = true;
    gateway.list(organizationId).then(
      (rows) => {
        if (!active) return;
        setRules(rows);
        setLoadFailed(false);
      },
      () => {
        if (active) setLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [gateway, organizationId, reload]);

  useEffect(() => {
    let active = true;
    Promise.all([
      catalog.list('products', scope),
      catalog.list('preparations', scope),
    ]).then(
      ([plain, preparations]) => {
        if (active) setProducts([...plain, ...preparations].filter(isActive));
      },
      () => {
        if (active) setProducts([]);
      },
    );
    return () => {
      active = false;
    };
  }, [catalog, scope]);

  async function act(run: () => Promise<unknown>, done: string) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await run();
      setNotice(done);
      setReload((n) => n + 1);
      freshIntent();
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function open(next: Action | null) {
    setAction(next);
    setError('');
    setNotice('');
    freshIntent();
    setKind('fixed_duration');
    setValue('');
    setUnit('days');
    setMode('manual_reference');
    setSourceKind('technical_procedure');
    setSourceReference('');
    setNote('');
    setResponsible('');
    setReference('');
    setRegistration('');
    setEffectiveFrom('');
    setReason('');
  }

  async function createRule(event: FormEvent) {
    event.preventDefault();
    const ok = await act(
      () =>
        gateway.createRule(organizationId, intent.current, {
          scope: ruleScope,
          category:
            ruleScope === 'category' && ruleCategory ? ruleCategory : null,
          productId: ruleScope === 'product' ? ruleProduct : null,
          event: ruleEvent,
          storageCondition: ruleStorage,
        }),
      'Regra criada. Cadastre uma versão e libere para uso.',
    );
    if (ok) setFormOpen(false);
  }

  async function addVersion(event: FormEvent, rule: ExpiryRule) {
    event.preventDefault();
    const fixed = kind === 'fixed_duration';
    const ok = await act(
      () =>
        gateway.addVersion(organizationId, intent.current, rule.id, {
          kind,
          durationValue: fixed ? Number(value) : null,
          durationUnit: fixed ? unit : null,
          mode,
          sourceKind,
          sourceReference,
          note: note.trim() || null,
        }),
      'Versão cadastrada como rascunho. Ela só vale depois de liberada para uso.',
    );
    if (ok) setAction(null);
  }

  async function release(event: FormEvent, version: RuleVersion) {
    event.preventDefault();
    const ok = await act(
      () =>
        gateway.release(organizationId, intent.current, version.id, {
          responsibleName: responsible,
          reference,
          registration: registration.trim() || null,
          effectiveFrom: effectiveFrom
            ? new Date(effectiveFrom).toISOString()
            : null,
        }),
      `Versão ${version.version} liberada para uso. Nenhum registro existente foi alterado.`,
    );
    if (ok) setAction(null);
  }

  async function retire(event: FormEvent, rule: ExpiryRule) {
    event.preventDefault();
    const ok = await act(
      () => gateway.retire(organizationId, rule.id, reason),
      'Regra aposentada. O histórico foi mantido.',
    );
    if (ok) setAction(null);
  }

  const needsCategory = ruleScope === 'category' && ruleCategory === '';
  const needsProduct = ruleScope === 'product' && ruleProduct === '';
  const active = rules?.filter((rule) => !rule.retiredAt) ?? [];
  const retired = rules?.filter((rule) => rule.retiredAt) ?? [];
  const uncovered = rules ? categoriesWithoutRule(rules) : [];

  function renderRule(rule: ExpiryRule) {
    const status = ruleStatus(rule);
    const drafts = rule.versions.filter((version) => !version.release);
    const current = rule.versions.find(
      (version) => version.id === rule.currentVersionId,
    );
    return (
      <li key={rule.id} className="mesa-catalog-item expiry-rule">
        <div className="expiry-rule-head">
          <strong>
            {targetLabel(rule, (category) => categoryLabels[category])}
          </strong>
          <span>
            {eventLabels[rule.event]} · resulta em{' '}
            {storageLabels[rule.storageCondition]}
          </span>
          <span className="team-badge">{statusLabels[status]}</span>
        </div>
        {current?.release && (
          <p className="mesa-panel-message">
            Vigente: versão {current.version}, {versionSummary(current)}.
            Liberada para uso em {stamp(current.release.releasedAt, timezone)}{' '}
            por {current.release.releasedByName}; liberação técnica de{' '}
            {current.release.technicalResponsibleName} (
            {current.release.technicalReference}).
          </p>
        )}
        {rule.retiredAt && (
          <p className="mesa-panel-message">
            Aposentada em {stamp(rule.retiredAt, timezone)}:{' '}
            {rule.retiredReason}
          </p>
        )}
        <details>
          <summary>Versões ({rule.versions.length})</summary>
          <ul>
            {rule.versions.map((version) => (
              <li key={version.id}>
                Versão {version.version}: {versionSummary(version)}. Origem:{' '}
                {sourceLabels[version.technicalSourceKind]},{' '}
                {version.technicalSourceReference}.{' '}
                {version.release
                  ? `Liberada para uso em ${stamp(version.release.releasedAt, timezone)}, vigência a partir de ${stamp(version.release.effectiveFrom, timezone)}. Liberação técnica: ${version.release.technicalResponsibleName}, ${version.release.technicalReference}${version.release.professionalRegistration ? `, registro ${version.release.professionalRegistration}` : ''}. Declaração registrada pelo proprietário.`
                  : 'Rascunho, ainda não liberada.'}
                {!rule.retiredAt && !version.release && (
                  <>
                    {' '}
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => open({ kind: 'release', rule, version })}
                    >
                      Liberar para uso
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </details>
        {!rule.retiredAt && (
          <div className="mesa-action-row">
            <button
              type="button"
              className="secondary"
              onClick={() => open({ kind: 'version', rule })}
            >
              Nova versão
            </button>
            <button
              type="button"
              className="risk"
              onClick={() => open({ kind: 'retire', rule })}
            >
              Aposentar regra
            </button>
          </div>
        )}
        {drafts.length > 0 && !rule.retiredAt && (
          <p className="mesa-panel-message">
            {drafts.length === 1 ? '1 rascunho' : `${drafts.length} rascunhos`}{' '}
            aguardando liberação.
          </p>
        )}
        {action?.rule.id === rule.id && action.kind === 'version' && (
          <form
            className="mesa-panel team-form"
            aria-label="Nova versão"
            onSubmit={(event) => void addVersion(event, rule)}
          >
            <div className="team-form-fields">
              <label>
                Tipo
                <select
                  value={kind}
                  onChange={(event) =>
                    setKind(event.target.value as VersionKind)
                  }
                >
                  {KINDS.filter(
                    (item) =>
                      item === 'fixed_duration' || rule.event === 'opening',
                  ).map((item) => (
                    <option key={item} value={item}>
                      {kindLabels[item]}
                    </option>
                  ))}
                </select>
              </label>
              {kind === 'fixed_duration' && (
                <>
                  <label>
                    Duração
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_DURATION_HOURS}
                      value={value}
                      onChange={(event) => setValue(event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Unidade
                    <select
                      value={unit}
                      onChange={(event) =>
                        setUnit(event.target.value as DurationUnit)
                      }
                    >
                      {UNITS.map((item) => (
                        <option key={item} value={item}>
                          {unitLabels[item]}
                        </option>
                      ))}
                    </select>
                    <small>
                      O limite é o mesmo em horas e em dias (365 dias).
                    </small>
                  </label>
                </>
              )}
              <label>
                Modo
                <select
                  value={mode}
                  onChange={(event) => setMode(event.target.value as Mode)}
                >
                  {MODES.filter(
                    (item) => item !== 'mandatory' || kind === 'fixed_duration',
                  ).map((item) => (
                    <option key={item} value={item}>
                      {modeLabels[item]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Origem do prazo
                <select
                  value={sourceKind}
                  onChange={(event) =>
                    setSourceKind(event.target.value as SourceKind)
                  }
                >
                  {SOURCE_KINDS.map((item) => (
                    <option key={item} value={item}>
                      {sourceLabels[item]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Referência do documento
                <input
                  value={sourceReference}
                  maxLength={REFERENCE_MAX}
                  onChange={(event) => setSourceReference(event.target.value)}
                  required
                />
              </label>
              <label>
                Observação (opcional)
                <input
                  value={note}
                  maxLength={NOTE_MAX}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
            </div>
            <div className="mesa-action-row">
              <button
                type="submit"
                disabled={
                  busy ||
                  sourceReference.trim() === '' ||
                  (kind === 'fixed_duration' && value === '')
                }
              >
                Salvar rascunho
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => open(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
        {action?.rule.id === rule.id && action.kind === 'release' && (
          <form
            className="mesa-panel team-form"
            aria-label="Liberação técnica"
            onSubmit={(event) => void release(event, action.version)}
          >
            <p className="mesa-panel-message">
              Liberação técnica da versão {action.version.version}:{' '}
              {versionSummary(action.version)}. É uma declaração registrada pelo
              proprietário, com o nome e a referência informados abaixo. Não é a
              assinatura da responsável técnica.
            </p>
            <div className="team-form-fields">
              <label>
                Nome do responsável técnico
                <input
                  value={responsible}
                  maxLength={NAME_MAX}
                  onChange={(event) => setResponsible(event.target.value)}
                  required
                />
              </label>
              <label>
                Referência do documento técnico
                <input
                  value={reference}
                  maxLength={REFERENCE_MAX}
                  onChange={(event) => setReference(event.target.value)}
                  required
                />
              </label>
              <label>
                Registro profissional (opcional)
                <input
                  value={registration}
                  maxLength={REGISTRATION_MAX}
                  onChange={(event) => setRegistration(event.target.value)}
                />
              </label>
              <label>
                Início da vigência (opcional)
                <input
                  type="datetime-local"
                  value={effectiveFrom}
                  onChange={(event) => setEffectiveFrom(event.target.value)}
                />
                <small>
                  Em branco, vale a partir de agora. Nunca no passado.
                </small>
              </label>
            </div>
            <div className="mesa-action-row">
              <button
                type="submit"
                disabled={
                  busy || responsible.trim() === '' || reference.trim() === ''
                }
              >
                Liberar para uso
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => open(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
        {action?.rule.id === rule.id && action.kind === 'retire' && (
          <form
            className="mesa-panel team-form"
            aria-label="Aposentar regra"
            onSubmit={(event) => void retire(event, rule)}
          >
            <label>
              Motivo
              <input
                value={reason}
                maxLength={REASON_MAX}
                onChange={(event) => setReason(event.target.value)}
                required
              />
              <small>
                A regra deixa de valer para novos registros. Versões e
                liberações ficam no histórico.
              </small>
            </label>
            <div className="mesa-action-row">
              <button
                type="submit"
                className="risk"
                disabled={busy || reason.trim() === ''}
              >
                Aposentar
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => open(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </li>
    );
  }

  return (
    <section className="mesa-overview team-page" aria-labelledby={titleId}>
      <header className="mesa-page-heading mesa-catalog-heading">
        <div>
          <h2 id={titleId}>Regras de validade</h2>
          <p>
            Cadastre as regras do estabelecimento e libere cada versão para uso.
            Os prazos são seus: o sistema não traz nenhum. Por enquanto, as
            regras cadastradas aqui não alteram recebimento, abertura, produção,
            porcionamento nem etiquetas.
          </p>
        </div>
        <button
          type="button"
          aria-expanded={formOpen}
          onClick={() => {
            setFormOpen(!formOpen);
            setError('');
            freshIntent();
          }}
        >
          {formOpen ? 'Fechar' : 'Nova regra'}
        </button>
      </header>

      {formOpen && (
        <form
          className="mesa-panel team-form"
          aria-label="Nova regra"
          onSubmit={(event) => void createRule(event)}
        >
          <div className="team-form-fields">
            <label>
              Vale para
              <select
                value={ruleScope}
                onChange={(event) => setRuleScope(event.target.value as Scope)}
              >
                {SCOPES.map((item) => (
                  <option key={item} value={item}>
                    {scopeLabels[item]}
                  </option>
                ))}
              </select>
            </label>
            {ruleScope === 'category' && (
              <label>
                Categoria
                <select
                  value={ruleCategory}
                  onChange={(event) =>
                    setRuleCategory(event.target.value as ProductCategory)
                  }
                  required
                >
                  <option value="">Escolha…</option>
                  {productCategories.map((item) => (
                    <option key={item} value={item}>
                      {categoryLabels[item]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {ruleScope === 'product' && (
              <label>
                Produto ou preparação
                <select
                  value={ruleProduct}
                  onChange={(event) => setRuleProduct(event.target.value)}
                  required
                >
                  <option value="">Escolha…</option>
                  {products.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Evento
              <select
                value={ruleEvent}
                onChange={(event) => {
                  const next = event.target.value as RuleEvent;
                  setRuleEvent(next);
                  if (!storagesFor(next).includes(ruleStorage))
                    setRuleStorage(storagesFor(next)[0]!);
                }}
              >
                {EVENTS.map((item) => (
                  <option key={item} value={item}>
                    {eventLabels[item]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Conservação depois do evento
              <select
                value={ruleStorage}
                onChange={(event) =>
                  setRuleStorage(event.target.value as StorageCondition)
                }
              >
                {storagesFor(ruleEvent).map((item) => (
                  <option key={item} value={item}>
                    {storageLabels[item]}
                  </option>
                ))}
              </select>
              <small>
                O prazo deve corresponder à forma real de guardar o alimento.
              </small>
            </label>
          </div>
          <p className="mesa-panel-message">
            <button
              type="submit"
              disabled={busy || needsCategory || needsProduct}
            >
              Criar regra
            </button>
          </p>
        </form>
      )}

      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      {loadFailed && (
        <div className="mesa-panel">
          <p role="alert" className="mesa-panel-message">
            Não foi possível carregar as regras.
          </p>
          <p className="mesa-panel-message">
            <button
              type="button"
              className="secondary"
              onClick={() => setReload((n) => n + 1)}
            >
              Tentar novamente
            </button>
          </p>
        </div>
      )}
      {!loadFailed && rules === null && <p role="status">Carregando regras…</p>}

      {rules && (
        <section className="mesa-panel" aria-label="Regras cadastradas">
          <header className="mesa-panel-heading">
            <h3>Regras ({active.length})</h3>
          </header>
          {active.length === 0 ? (
            <p className="mesa-panel-message">
              Nenhuma regra cadastrada. Sem regra, tudo continua como hoje: a
              validade é informada por quem registra.
            </p>
          ) : (
            <ul className="mesa-catalog-list team-list">
              {active.map(renderRule)}
            </ul>
          )}
        </section>
      )}

      {rules && uncovered.length > 0 && (
        <details className="mesa-panel">
          <summary className="mesa-panel-heading">
            Categorias sem regra ({uncovered.length})
          </summary>
          <p className="mesa-panel-message">
            {uncovered.map((category) => categoryLabels[category]).join(', ')}.
            Só informação: nenhuma regra é obrigatória.
          </p>
        </details>
      )}

      {retired.length > 0 && (
        <details className="mesa-panel team-revoked">
          <summary className="mesa-panel-heading">
            Regras aposentadas ({retired.length})
          </summary>
          <ul className="mesa-catalog-list team-list">
            {retired.map(renderRule)}
          </ul>
        </details>
      )}
    </section>
  );
}
