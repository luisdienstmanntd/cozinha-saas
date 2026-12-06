# Validade automática por regras: análise e planejamento

> **Reconciliado em 06/12/2026:** luis adotou decisões em 05/12/2026 (22:51, horário de Brasília). **Vale o documento [decisões vigentes e primeira fatia](PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md)**, que registra o que foi decidido, o que segue pendente e o que este plano tinha e foi **superado** (tabela `product_categories`, tabela de capacidades, roadmap V1–V3, nome do modo, contagem de dias). Onde este texto disser "nenhuma decisão foi tomada", "recomendação para discussão" ou "próxima livre D-082", leia o documento vigente. O restante (motor, precedência, transições, etiquetas, riscos) continua como proposta **não aprovada**.
>
> **Situação (02/12/2026, texto original):** documento de **análise e planejamento**, em PR rascunho, para revisão de luis. Atualizado em 02/12 para a `main` `ff9cf66` (D-080 concluída); as decisões P0 a P11 estão detalhadas, para discussão, em [PLANO_VALIDADE_AUTOMATICA_DECISOES.md](PLANO_VALIDADE_AUTOMATICA_DECISOES.md). Em 06/12: a categoria já existe no produto (D-082, lista fechada), o que revê P1; a leitura da RDC 216/2004 enviada por luis está em [PLANO_VALIDADE_AUTOMATICA_FONTES.md](PLANO_VALIDADE_AUTOMATICA_FONTES.md) (não é avaliação de conformidade) e acrescenta P12 e P13. **Nenhuma decisão foi tomada.** **Nada aqui está autorizado para implementação.** Nenhum código, migração, workflow, banco hospedado ou PR ativo foi alterado. Nenhuma decisão `D-` foi criada: a próxima livre era **D-082** (hoje consumida pela categoria do produto; a próxima é D-083); cada etapa implementada recebe o seu número quando for aceita.
>
> **Sem conformidade sanitária e sem prazos inventados.** Este plano não define nenhum prazo de validade. Todo número de horas ou dias citado como exemplo é **fictício e ilustrativo** (marcado "ex."), não vira valor padrão, sugestão ou semente de dados. Prazos reais só entram no sistema cadastrados por cada estabelecimento e liberados por quem ele designar (responsável técnica ou profissional habilitado).

Base auditada: `main` `ff403e0` (01/12/2026), revista sobre `ff9cf66` (02/12/2026). Pedidos de luis em 01/12/2026, 23:49 UTC, e 02/12/2026, 16:43 UTC, na thread "Planejar validade automática".

## Sumário

1. [Objetivo e restrições](#1-objetivo-e-restrições)
2. [Estado atual da main e dos trabalhos em andamento](#2-estado-atual-da-main-e-dos-trabalhos-em-andamento)
3. [Auditoria das decisões existentes](#3-auditoria-das-decisões-existentes)
4. [Mapa do que é afetado](#4-mapa-do-que-é-afetado)
5. [Conceitos: estado de manipulação e condição de conservação](#5-conceitos-estado-de-manipulação-e-condição-de-conservação)
6. [Modelo de dados proposto](#6-modelo-de-dados-proposto)
7. [Arquitetura do motor (cálculo definitivo no banco)](#7-arquitetura-do-motor-cálculo-definitivo-no-banco)
8. [Precedência de regras](#8-precedência-de-regras)
9. [Transições de estado e de conservação](#9-transições-de-estado-e-de-conservação)
10. [Modos, exceções e permissões](#10-modos-exceções-e-permissões)
11. [Quando não há regra configurada](#11-quando-não-há-regra-configurada)
12. [Etiquetas, QR e telas](#12-etiquetas-qr-e-telas)
13. [Compatibilidade com dados existentes e com o hospedado](#13-compatibilidade-com-dados-existentes-e-com-o-hospedado)
14. [Dependências e conflitos com Claude Code e Codex](#14-dependências-e-conflitos-com-claude-code-e-codex)
15. [Roadmap incremental com aceite e testes](#15-roadmap-incremental-com-aceite-e-testes)
16. [Decisões pendentes](#16-decisões-pendentes)
17. [Riscos](#17-riscos)

---

## 1. Objetivo e restrições

**Objetivo.** Permitir que o estabelecimento cadastre regras de validade próprias (por categoria e por produto ou preparação), libere-as para uso por quem tem autoridade técnica e, a partir daí, que o banco calcule a validade de aberturas, fracionamentos, produções, porcionamentos, congelamentos e descongelamentos a partir do horário real da operação, com histórico, versão da regra e origem técnica registrados em cada recipiente, e com isolamento integral entre empresas.

Produto genérico: restaurantes, hotéis, bares, cafeterias, padarias, confeitarias e pequenos estabelecimentos. Nada é desenhado para um tipo só; categorias e regras são dados do cliente, não do sistema.

**Restrições firmes (do pedido e das decisões vigentes):**

| # | Restrição | Onde vale no desenho |
|---|---|---|
| R1 | Não inventar prazos sanitários. Nenhum valor padrão, sugestão ou carga inicial de prazos. | §6.3, §11, §15 (testes T-SEM-PADRAO) |
| R2 | Reimpressão, porcionamento, troca de recipiente e mudança entre locais equivalentes **não renovam** a validade. | §9.2 (herança estrita), §15 |
| R3 | Preservar os limites atuais: nunca posterior à validade de origem (D-021, Q2), porção de preparação igual ao lote (D-054/D-055). Extensão por mudança de conservação só como **decisão independente**, com avaliação técnica. | §9.3, §16 (P-EXT) |
| R4 | Sem recálculo retroativo: mudar regra não altera recipiente existente. | §6.4, §13 |
| R5 | Cálculo definitivo no banco; a tela só mostra prévia. | §7 |
| R6 | Isolamento integral entre empresas (RLS por conjunto, D-002/D-035). | §6.6, §15 |

## 2. Estado atual da main e dos trabalhos em andamento

Consulta pela API do GitHub e `git ls-remote --heads origin` em 02/12/2026 ~16:45 UTC. `main` em `ff9cf66`: desde a primeira versão deste plano entraram o #119 (testes de saldo com datas relativas), o #105 (D-080, renomear/arquivar/reativar produto, **concluída e homologada por luis em 02/12**) e o #121 (registro da D-080). A migração `20261129000000_product_corrections.sql` é a última aplicada no hospedado.

| PR | Branch | Autor | Situação | Toca área da validade automática? |
|---|---|---|---|---|
| #120 | `codex/corrigir-utf8-d081-20261202` | Codex | rascunho | Indireto: corrige o fluxo de migrações (`scripts/hosted-db/tools.mjs`). Qualquer migração desta frente deve usar o fluxo já corrigido. |
| #118 | `codex/corrigir-cross-spawn-20261202` | Codex | rascunho | Não (dependência do `package-lock.json`). |
| #116 | `claude/painel-ia-ativas-20261201` | Claude Code | rascunho, PR de consolidação do painel; sem merge | Não (documental). Esta tarefa **não** edita o painel. |
| #114 | `codex/proteger-mudanca-local-20261201` | Codex | rascunho | Pouco: `MoveContainer.tsx` e E2E de locais. "Mudar de local não renova" já vale (D-046). |
| #112 | `codex/plano-anulacao-recebimento` | Codex | rascunho, E.0 encerrada; E.1+ sem autorização | **Sim, indireto**: E.1 planeja mexer em `receive_batch`, `handle_container`, `list_containers`, `find_operation`, saldo e etiquetas. |
| #111 | `codex/gestao-fornecedores-20261130` | Codex | rascunho; a dependência do #105 foi resolvida, falta atualizar com a `main` | **Sim**: `CatalogPanel.tsx`, `catalogGateway.ts`, `catalog.ts`, `supabaseCatalog.ts`; migrações provisórias `20991230…` que precisam de versão posterior a `20261129000000`. |
| #102, #98 | fornecedores (antigos) | Claude/Codex | preservados | Só via catálogo; conteúdo recuperado no #111. |

Na `main`, a D-080 acrescentou `products.archived_at` e um gatilho que recusa recebimento e produção de produto arquivado: uma regra de validade de produto arquivado fica sem uso, e categoria arquivada deve seguir o mesmo padrão. O backlog de 02/12 traz três itens que se cruzam com este plano: distribuição dos textos na etiqueta (P8), convite de colaboradores por e-mail (P5/P10) e revisão das datas fixas nos testes pgTAP (os testes novos desta frente nascem com datas relativas).

Branches sem PR com registro (`codex/auditoria-formularios-nao-salvos-20261201` e as 8 listadas no painel) não tocam regras de validade; nenhuma foi alterada.

Operações hospedadas: segundo o painel consolidado (18:20 UTC), nenhuma execução ativa do workflow de migrações; 32 migrações aplicadas, incluindo D-080. Esta tarefa **não** consultou nem acionou workflows, tags ou o banco.

## 3. Auditoria das decisões existentes

### 3.1 D-004 — Datas e validade

> "distinguir validade original e pós-manipulação; **nunca calcular prazos sanitários sem regra explicitamente aprovada**; registrar timezone da unidade e autoria das edições."

A D-004 **não proíbe** o cálculo; ela proíbe calcular **sem regra explicitamente aprovada**. O motor proposto é compatível com a letra da D-004 desde que:

1. só regras **liberadas** (versão com liberação técnica registrada) sejam usadas;
2. a regra e a liberação tenham autoria, data/hora com fuso e origem técnica;
3. a validade original (fabricante) continue separada da validade pós-manipulação;
4. o sistema nunca forneça regra própria.

Mas a D-004 foi **interpretada de forma mais estrita** por decisões posteriores, que precisam ser revistas explicitamente (não revogadas em silêncio):

| Decisão / texto | O que diz hoje | O que muda com o motor | Tratamento proposto |
|---|---|---|---|
| D-021 | "validade após abertura é sempre informada, **sem sugestão**" | Com regra liberada e modo automático, a validade é calculada | Nova decisão (ex.: D-082) **altera** D-021 só quando há regra liberada; sem regra, D-021 continua igual |
| D-043 | tela "sem prazo sugerido ou calculado"; texto fixo "O sistema não calcula prazos" | O texto fica falso quando há regra | Texto muda só nos fluxos com regra; sem regra permanece |
| D-049, D-050, D-052 | validade da produção "digitada pela pessoa, sem cálculo nem sugestão"; campo vazio | Produção com regra calcula | Idem: alterar com nova decisão, manter sem regra |
| FASE_06_DESENHO §2 (fora do escopo) | "Regras ou sugestões automáticas de prazo, inclusive 'abrir = validade original menos N dias'" | Passa a ser escopo | Registrar a mudança de escopo na nova decisão |
| AGENTS.md (domínio) | "Validade … deve ser informada/confirmada por profissional responsável …; NUNCA inventar prazo padrão. Registrar origem da validade (original / definida pelo responsável)" | Compatível se a regra é do estabelecimento e liberada por responsável; a origem ganha um terceiro valor ("por regra") | **AGENTS.md é regra permanente**: alterar o texto só com autorização de luis, na mesma decisão |

### 3.2 Regras das fases 6 e 7 que continuam valendo e o motor precisa respeitar

| Regra | Origem | Efeito no motor |
|---|---|---|
| Validade pós-manipulação **nunca posterior** à da origem, inclusive congelado; restrição `CHECK` + FK `(id, expiry_date)` | D-021, D-039, Q2 | Teto obrigatório de todo cálculo (§9.3) |
| Origem vencida na data de `handled_at` não é manipulada; validade nova não pode ser anterior à data do registro | D-031 | Mantido; com hora, compara instantes (§7.4) |
| Horário real (`handled_at`, `produced_at`) separado do registro (`created_at`), janela configurável, ocorrência tardia | D-031, D-055, D-056 | O cálculo usa **o horário real**, não o do registro |
| Porção de preparação = validade do lote; "igual ou menor" implementado mas oculto (`PORTION_RULE_SELECTABLE`) | D-054, D-055 | Porcionar **herda**; nenhuma regra de porcionamento renova |
| Congelar **não** prorroga ("Congelar não prorroga a validade nesta versão") | FASE_06_DESENHO §6.6 item 8, I-13, resposta 6 de luis (FASE_07_DESENHO §11) | Congelamento entra só com teto na validade atual; prorrogação é P-EXT |
| Mudar de local não altera saldo, validade nem conservação; divergência só gera confirmação | D-030, D-046 | Mudança de local nunca chama o motor |
| Etiqueta não é estoque; reimpressão não grava nada | D-003, D-044 | Reimprimir nunca chama o motor |
| Consumo de vencido recusado no banco; no dia da validade vale | D-048 | Com hora, passa a valer o instante (§7.4) |
| Validade de preparação não limitada pelos ingredientes | Resposta 3 de luis (FASE_07_DESENHO §11) | Motor não olha ingredientes (não existem no modelo) |
| Ocorrências bloqueiam uso até decisão; nada libera sozinho | D-029, D-041 | Exceções do motor não liberam ocorrências |
| Só o proprietário escreve, salvo produção configurável | D-019, D-055 | Permissões novas (§10.3) somam-se a isso, não o substituem |
| Nenhum texto afirma conformidade; lista de expressões proibidas | Teste 16 (`src/compliance/forbiddenTexts.test.ts`) | **A palavra "aprovada/aprovado" é proibida na interface.** A tela usa "liberada para uso", "vigente", "liberação técnica" |
| Histórico append-only (`containers`, `batch_receipts`, `container_handlings`, `entity_changes` …) | D-023, D-034 | Regras e versões também append-only; recipientes antigos **não podem** ser reescritos (§13) |
| Fuso da unidade imutável depois do primeiro recebimento | D-036 | Base da contagem de dias de calendário |

### 3.3 O que já existe e ajuda

- `products.kind` (`product` / `preparation`), `products.storage_condition`, `products.production_window_minutes`.
- `container_handlings` com `kind` (`opening` / `portioning`), `handled_at`, `storage`, `source_expiry_date` e a FK que garante o teto.
- `containers` com `kind` (`integral` / `derived`), `parent_container_id`, `expiry_date`, `expiry_origin` (`receipt` / `handling`), `storage` (derivados), `timezone`.
- `establishment_settings` (padrões por unidade, auditados em `entity_changes`).
- `find_operation` + recuperação de tentativa (D-045) para toda escrita nova.
- `pilot_metrics` para indicadores.

### 3.4 O que não existe

- Categoria de produto (nenhuma tabela; o #112 usa "categorias" para motivos de anulação, conceito diferente).
- Validade com **hora**: toda validade é `date`. "Prazos em horas" exige representação nova (§6.4).
- Operação de congelar ou descongelar (hoje só a condição do derivado escolhida na manipulação).
- Estado de manipulação explícito no recipiente (é inferido de `kind` + origem do lote).
- Permissões além de `owner` / `member`.

## 4. Mapa do que é afetado

### 4.1 Tabelas

| Tabela | Hoje | Mudança prevista | Etapa |
|---|---|---|---|
| `products` | catálogo por unidade; `kind`, `storage_condition`, janela | + `category_id` (anulável) | V1 |
| *(nova)* `product_categories` | — | categorias por empresa | V1 |
| *(nova)* `membership_capabilities` | — | permissões específicas | V2 |
| *(nova)* `expiry_rules`, `expiry_rule_versions`, `expiry_rule_releases` | — | regras, versões imutáveis, liberação técnica | V3 |
| `establishment_settings` | padrões da unidade | + política sem regra, modo padrão | V3/V5 |
| `containers` | `expiry_date`, `expiry_origin` | + `expires_at`, `handling_state`, `expiry_calc_id` (todos anuláveis; legado fica nulo) | V4 |
| *(nova)* `expiry_calculations` | — | registro imutável de cada cálculo usado numa escrita | V4 |
| `container_handlings` | `kind` opening/portioning | + `expires_at`; `kind` ganha `freezing`, `thawing` | V4/V7 |
| `batch_receipts` / `batch_productions` | validade digitada | + `expires_at` no lote produzido; vínculo ao cálculo | V5 |
| `container_balances` (projeção) | ordena por `expiry_date` | + `expires_at` para ordenar e contar vencidos por instante | V4 |
| `occurrences` | 3 tipos | possivelmente `expiry_override` (se P6 exigir) | V8 |
| `entity_changes` | campos auditados | + `category`, `capability` | V1/V2 |

### 4.2 Funções (RPC e privadas)

| Função | Arquivo da versão vigente | Efeito |
|---|---|---|
| `private.handle_container` / `public.handle_container` | `20261114070000_establishment_settings.sql` (corpo reescrito por substituição de texto também em `…060000_production_portioning.sql`) | chama o motor na abertura; herança no porcionamento; novos kinds V7 |
| `private.register_production` / `public.register_production` | `20261114070000_establishment_settings.sql` | chama o motor na produção |
| `private.receive_batch_core` | `20261113100000_receiving_occurrence_ui.sql` | sem mudança (validade do fabricante continua informada); exceção possível em P-FLV |
| `private.apply_stock_exit` | `20261114030000_expired_consumption.sql` | vencido por instante quando há `expires_at` |
| `public.list_containers`, `public.container_expiry_summary` | `20261113060000_list_containers.sql` | devolver `expires_at`; contar vencidos por instante |
| `public.find_operation` | `20261114010000_locations.sql` | novos tipos de intenção (congelar, descongelar, liberar regra) |
| `public.pilot_metrics` | `20261114060000_production_portioning.sql` | indicadores de regra (V8) |
| `private.stock_conservation_problems`, `private.assert_history_protected` | várias | incluir tabelas novas nas guardas |
| *(novas)* `private.compute_expiry`, `public.preview_expiry`, `public.save_expiry_rule_draft`, `public.release_expiry_rule_version`, `public.retire_expiry_rule`, `public.set_product_category`, `public.grant_capability`/`revoke_capability` | — | §7 e §10 |

### 4.3 RLS

Toda tabela nova com `organization_id` e políticas por conjunto (`organization_id in (select private.member_organizations())`, D-035), escrita só por funções `SECURITY DEFINER` com `search_path` fixo, sem `insert/update/delete` diretos para `authenticated`. Leitura de regras por qualquer membro ativo (o colaborador precisa ver por que a validade saiu assim); escrita por capacidade (§10.3). Testes pgTAP positivos e negativos, inclusive FK cruzada entre empresas e unidade de outra empresa.

### 4.4 Componentes de interface

`src/features/handling/components/HandlingForm.tsx`, `src/features/production/components/ProductionPanel.tsx`, `src/features/catalog/components/CatalogPanel.tsx`, `src/features/settings/components/SettingsPanel.tsx`, `src/features/team/*` (capacidades), `src/features/batches/domain/expiryStatus.ts` e `expiryFilter.ts` (hoje só data civil), `src/shared/ui/StatusBadge.tsx`, `src/features/batches/components/BatchPanel.tsx`, `src/features/overview/components/OperationsOverview.tsx`, `src/features/movements/components/MovementPanel.tsx`, `src/features/history/domain/history.ts`, `src/features/metrics/*`, `src/features/pending/application/trackGateways.ts`, `src/features/navigation/domain/areas.ts` (área nova "Regras de validade" em Configurações). Nova feature `src/features/expiry-rules/` (domínio, gateway, componentes).

### 4.5 Etiquetas e QR

`src/features/labels/domain/label.ts` (esquemas Zod com `expiry_date` como data), `application/labelContent.ts` (textos "Validade … (original/responsável)", "Validade informada pelo responsável"), `application/pdf.ts`, `components/LabelView.tsx`, `LabelDirectory.tsx`, `data/supabaseLabels.ts`. Três modelos (recebimento, produto aberto/fracionado, preparação própria) mais um provável quarto texto para descongelado (V7).

### 4.6 Testes existentes que mudam ou servem de base

- pgTAP: `container_handling`, `handling_void`, `production`, `production_portioning`, `production_settings`, `production_label`, `expired_consumption`, `list_containers`, `rls_set_based`, `security_guard`, `history_append_only`, `find_operation`, `timezone_audit`, `team_management`, `catalog`.
- Integração (`tests/integration/`): `container-handling`, `handling-ui`, `production*`, `expired-consumption`, `list-containers`, `establishment-settings`, `find-operation`, `catalog`, `validate-isolation` (lista de tabelas isoladas).
- E2E: `expired`, `expiry-cards`, `expiry-filter`, `expiry-pagination`, `production`, `catalog`, `history`, `metrics`.
- Vitest: `forbiddenTexts.test.ts` (teste 16), testes de `labelContent`, `expiryStatus`.
- Scripts: `scripts/hosted/validate-isolation.mjs` (lista de tabelas do hospedado), `scripts/hosted-db/` (D-081).

Lição já registrada: testes com validade fixa que registram consumo quebram quando a data passa; usar datas distantes ou relativas ao fuso da unidade. Para horas, usar instantes explícitos e fusos extremos (UTC+14 / UTC−11), como na 6.11.

## 5. Conceitos: estado de manipulação e condição de conservação

O pedido separa duas dimensões que hoje estão misturadas na conservação do derivado:

| Dimensão | Valores propostos | Muda quando | Hoje |
|---|---|---|---|
| **Estado de manipulação** (o que aconteceu com o alimento) | `sealed` (fechado como recebido), `opened` (aberto ou fracionado a partir de fechado), `produced` (preparação própria), `thawed` (descongelado) | abertura, produção, descongelamento | inferido de `containers.kind` + `batch_receipts.origin` |
| **Condição de conservação** (como está guardado) | `ambient`, `refrigerated`, `frozen` | congelamento, descongelamento, abertura com mudança de condição | `batch_receipts.storage_condition`, `containers.storage` |

"Porcionado" **não é estado**: porcionar divide sem mudar estado nem condição, e por isso herda a validade (R2). O mesmo vale para troca de recipiente.

A regra de validade é escolhida pelo **evento de transição** (abertura, produção, congelamento, descongelamento) e pela **condição resultante**. Tudo o que não muda estado nem condição herda.

## 6. Modelo de dados proposto

Nomes em inglês no banco, rótulos em português na tela (AGENTS.md). Esboço para revisão; tipos e restrições definitivos na etapa correspondente.

### 6.1 Categorias (V1)

```text
product_categories
  id, organization_id, name (1..80, único por empresa, sem diferenciar maiúsculas),
  archived_at, created_by, created_at
products.category_id  -> FK (organization_id, category_id), anulável
```

- **Escopo proposto: empresa** (reaproveita entre unidades da mesma empresa). Produtos continuam por unidade (D-012). Ver P1.
- Sem categorias pré-cadastradas: nomes são do cliente (um restaurante, uma padaria e um bar têm categorias diferentes). Opcional: lista de **nomes** de exemplo só como texto de ajuda, sem regra associada (P1).
- Arquivar, nunca apagar (como D-080 para produtos).

### 6.2 Permissões (V2)

```text
membership_capabilities
  organization_id, user_id, capability in ('expiry_rules_edit', 'expiry_rules_release', 'expiry_override'),
  granted_by, granted_at, revoked_at, revoked_by
```

Append-only por evento (concessão/revogação), auditado em `entity_changes` (campo `capability`), concedido só pelo proprietário, nunca a si mesmo para `expiry_rules_release` quando P5 exigir dupla checagem. Detalhes em §10.3.

### 6.3 Regras, versões e liberação (V3)

```text
expiry_rules                         -- identidade estável da regra
  id, organization_id,
  scope in ('category', 'product'),
  category_id (se scope=category) | product_id (se scope=product),
  event in ('opening', 'production', 'freezing', 'thawing'),
  result_storage in ('ambient', 'refrigerated', 'frozen'),
  created_by, created_at, retired_at, retired_by, retired_reason
  único por (organization_id, alvo, event, result_storage) entre as não aposentadas

expiry_rule_versions                 -- conteúdo imutável (append-only)
  id, rule_id, version (1, 2, 3…),
  duration_value (inteiro > 0), duration_unit in ('hours', 'days'),
  day_counting in ('elapsed', 'calendar_end_of_day')   -- só para 'days' (decisão técnica T2)
  mode in ('manual_hint', 'confirm', 'mandatory'),      -- §10.1
  allow_shorter boolean,                                -- encurtar com justificativa
  technical_source_kind in ('technical_procedure', 'manufacturer_instruction', 'internal_manual', 'other'),
  technical_source_reference text (1..300),             -- ex.: "Procedimento interno PI-03 rev. 2"
  note text, created_by, created_at

expiry_rule_releases                 -- liberação técnica (append-only)
  id, rule_version_id, released_by, released_by_name (cópia),
  technical_responsible_name text,                      -- quem assina tecnicamente (P10)
  technical_responsible_registration text null,         -- ex.: registro profissional, opcional (dado pessoal)
  effective_from timestamptz, released_at, reason
```

- **Nenhum prazo é carregado pelo sistema.** Não há tabela de "valores padrão", seed ou catálogo de prazos. Migrações e fixtures de teste usam valores fictícios só dentro dos testes, com nomes explícitos de teste.
- Uma versão só vale depois de **liberada** e a partir de `effective_from`; a anterior deixa de valer no mesmo instante (sem sobreposição).
- Aposentar uma regra não apaga versões; recipientes calculados por ela continuam apontando para a versão usada.
- Validação de entrada (só para recusar o absurdo, como D-055/D-058, **sem caráter sanitário**): `hours` de 1 a 2160, `days` de 1 a 365 (limites a confirmar; P-LIM).

### 6.4 Validade com hora e registro do cálculo (V4)

Hoje toda validade é `date`, e a semântica real é "vale até o fim desse dia no fuso da unidade" (D-048: no dia da validade o consumo vale). Para prazos em horas:

```text
containers.expires_at  timestamptz null   -- instante exato do fim da validade, quando houver hora
containers.handling_state text null       -- §5; nulo no legado (inferível)
containers.expiry_calc_id uuid null       -- FK para expiry_calculations

expiry_calculations (append-only)
  id, organization_id, establishment_id, operation_kind, operation_intent_id,
  rule_version_id null, source_container_id null,
  basis_at timestamptz,                  -- horário real da operação usado na conta
  computed_expires_at timestamptz,       -- resultado da regra, sem teto
  ceiling_expires_at timestamptz null,   -- teto da origem
  final_expires_at timestamptz,          -- min(computed, ceiling), ou o informado
  outcome in ('rule', 'capped_by_source', 'inherited', 'manual_no_rule', 'shortened_exception'),
  mode, override_reason null, decided_by, created_at
```

**Prazo efetivo de qualquer recipiente** (uma função, usada por consumo, lista, painel e etiqueta):

```text
private.container_deadline(c) = coalesce(c.expires_at,
                                         ((c.expiry_date + 1)::timestamp at time zone c.timezone))
```

Para o legado (`expires_at` nulo) isso reproduz exatamente a regra atual (vencido a partir da meia-noite seguinte à data). `expiry_date` continua preenchida em toda linha nova (= data civil do prazo no fuso da unidade), para que listas, filtros, FKs `(id, expiry_date)` e telas antigas continuem funcionando durante a transição.

### 6.5 Configuração da unidade

`establishment_settings` ganha:

- `no_rule_policy in ('manual', 'block')`, padrão `manual` (comportamento atual) — §11;
- possivelmente `expiry_default_mode` se P3 escolher modo por unidade.

### 6.6 Isolamento

Toda tabela nova leva `organization_id` (e `establishment_id` quando a linha é de unidade), FKs compostas `(organization_id, id)` para impedir referência cruzada entre empresas, RLS por conjunto e entrada em `validate-isolation` (local e hospedado). Regras de uma empresa nunca são lidas, copiadas nem sugeridas a outra (não há "biblioteca global").

## 7. Arquitetura do motor (cálculo definitivo no banco)

### 7.1 Uma função privada, chamada dentro das escritas

```text
private.compute_expiry(
  p_organization_id, p_establishment_id,
  p_product_id, p_event, p_result_storage,
  p_basis_at timestamptz,            -- handled_at / produced_at: horário real
  p_source_container_id uuid null,   -- para teto e herança
  p_at timestamptz default now()     -- qual versão estava vigente
) returns (rule_version_id, computed_expires_at, ceiling_expires_at, final_expires_at, outcome, mode)
```

- `STABLE`, `SECURITY DEFINER`, `search_path` fixo, sem efeitos colaterais.
- Chamada **dentro** de `handle_container`, `register_production` e das novas operações de conservação, na mesma transação e sob os mesmos bloqueios (linha do recebimento), depois das verificações de autorização e de ocorrência.
- A escrita grava `expiry_calculations` e copia `final_expires_at` para o recipiente. **A validade gravada não depende mais da regra** depois disso (R4).

### 7.2 Prévia para a tela (sem confiança)

`public.preview_expiry(...)`, `SECURITY INVOKER`, só leitura, devolve o mesmo resultado para a tela mostrar **antes** de confirmar. A tela envia junto da escrita o `rule_version_id` e o `final_expires_at` que exibiu; o banco recalcula e **recusa** se divergirem ("A regra mudou desde a prévia; revise"), para que ninguém confirme uma data que não viu. A tela nunca calcula prazo (não há função de domínio TS com duração).

### 7.3 Aritmética

- `hours`: `basis_at + make_interval(hours => n)` (tempo decorrido real, imune a horário de verão).
- `days` + `elapsed`: `basis_at + make_interval(days => n)` calculado **no fuso da unidade** (`(basis_at at time zone tz + n days) at time zone tz`), para que "3 dias" não vire 71 ou 73 horas em mudança de horário.
- `days` + `calendar_end_of_day`: fim do dia civil `data_local(basis_at) + n` no fuso da unidade.
- Qual das duas contagens em dias vale é **decisão técnica** (T2); o motor suporta as duas porque cozinhas diferentes usam convenções diferentes, e a escolha fica registrada na versão.

### 7.4 Vencimento por instante

Com `expires_at`, "vencido" passa a ser `now() >= deadline`. `apply_stock_exit` (D-048), `list_containers`, `container_expiry_summary`, `pilot_metrics` e `expiryStatus.ts` passam a usar `container_deadline`. Para o legado nada muda. A tela mostra "vence hoje às 15:30" quando há hora.

### 7.5 Por que não calcular no front-end nem em trigger genérico

- Front-end: a entrada do navegador não é prova (AGENTS.md); duas abas com regras diferentes gerariam validades diferentes.
- Trigger `BEFORE INSERT` em `containers`: esconderia a regra da função de escrita, dificultaria a prévia e a recuperação de tentativa (`find_operation` precisa comparar o que foi enviado). A chamada explícita na função de escrita mantém o padrão do projeto (uma função por operação, D-038).

### 7.6 Idempotência e recuperação

Reenvio com o mesmo `intent_id` devolve o cálculo gravado, **mesmo que a regra tenha mudado depois** (não recalcula). Divergência nos dados enviados continua recusada, como hoje.

## 8. Precedência de regras

Proposta (P2): **a mais específica vence; não há combinação entre níveis**.

1. **Exceção na operação** (§10.2): só para **encurtar**, por quem tem `expiry_override` (ou conforme o modo), com justificativa. Nunca alonga além da regra.
2. **Regra do produto ou preparação** para `(evento, condição resultante)`, versão liberada vigente (ver "Versão usada" abaixo).
3. **Regra da categoria** do produto para `(evento, condição resultante)`.
4. **Sem regra:** política da unidade (§11).

Depois da escolha, **sempre** se aplica o teto (§9.3): `final = min(resultado, prazo da origem)`. O teto nunca é dispensado, nem por exceção.

**Versão usada:** a vigente no **momento do registro** (`created_at`), não em `basis_at`. Motivo: uma regra liberada às 10h não deve valer para uma abertura registrada às 9h com `handled_at` 8h, nem uma regra aposentada às 9h deve continuar valendo para um registro das 10h com horário real 8h. Alternativa (vigente em `basis_at`) fica em P2b.

**Alternativa rejeitada:** "a mais restritiva entre produto e categoria". Parece mais segura, mas torna a regra do produto inútil quando é mais longa por motivo técnico legítimo e dificulta explicar a etiqueta. Fica registrada em P2 para luis.

**Unidades diferentes:** regras de categoria são por empresa e a regra de produto é da unidade do produto. Uma **particularidade da unidade** para a regra de categoria (modelo M3) ficaria entre a regra do produto e a da categoria; a análise e as alternativas estão no documento de decisões (P1).

## 9. Transições de estado e de conservação

### 9.1 Tabela de eventos

| Evento | Estado antes → depois | Conservação | Validade | Novo recipiente/etiqueta | Hoje |
|---|---|---|---|---|---|
| Reimprimir etiqueta | igual | igual | **herda (inalterada)** | não | D-003/D-044 |
| Mudar de local equivalente | igual | igual | **herda** | não | D-046 |
| Mudar de local de outra condição | igual | **igual** (só aviso) | **herda** | não | D-046; congelar exige o evento próprio |
| Troca de recipiente / porcionar | igual | igual | **herda exatamente** | sim (porções) | D-054 (preparação), D-021 |
| Abertura ou fracionamento de **fechado** | `sealed` → `opened` | escolhida (pode mudar, ex. ambiente → refrigerado) | **regra `opening` da condição resultante**, a partir de `handled_at`, com teto | sim | informada |
| Porcionar **aberto** | `opened` → `opened` | igual | **herda** | sim | hoje permite informar menor ou igual |
| Produção | — → `produced` | da preparação | **regra `production`**, a partir de `produced_at` (fim do preparo/início do resfriamento, resposta 4 de luis; RT confirma, T3) | sim (integral) | informada |
| Porcionar preparação | `produced` → `produced` | igual | **herda exatamente** (D-054) | sim | igual |
| Congelamento | qualquer exceto `thawed` → mesmo estado | → `frozen` | **regra `freezing`, com teto na validade atual** (sem prorrogar, R3) | sim (novo código e etiqueta) | inexistente |
| Descongelamento | → `thawed` | `frozen` → `refrigerated` (ou outra, se a regra existir) | **regra `thawing`**, a partir do horário-base técnico (T3), com teto | sim | inexistente |
| Recongelar descongelado | `thawed` → ? | `frozen` | **recusado por padrão** (sem regra explícita para essa transição) | — | inexistente |

**Primeira abertura e consumos posteriores (critérios de luis, 06/12/2026):** só a primeira abertura calcula; consumos posteriores apenas reduzem o saldo; a sobra fechada mantém a validade original; a hora-base é a hora real da abertura. Detalhe, pontos em aberto e testes RG-AB-1 a RG-AB-11 em [PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md §8](PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md#8-primeira-abertura-e-consumos-posteriores-critérios-de-luis-06122026).

Transição não listada é **recusada** no modo automático; no modo manual, segue o comportamento de hoje (validade informada, com teto).

### 9.2 Não renovação (R2), em uma frase

O motor só é chamado nos eventos que **mudam o estado ou a condição** (abertura, produção, congelamento, descongelamento). Todos os outros caminhos (porcionar, trocar recipiente, mudar de local, reimprimir, anular e refazer) copiam `expires_at`/`expiry_date` da origem. Testes negativos garantem que nenhum desses caminhos produz validade posterior à da origem.

**Ponto de atenção — anular e refazer:** anular uma abertura (D-032/D-040) devolve a origem com a validade dela; uma nova abertura recalcula a partir do **novo** `handled_at`. Isso não renova nada (a origem ainda fechada tem a própria validade), mas o horário informado na segunda abertura deve ser o real; a janela de registro e a ocorrência tardia (D-031) continuam valendo.

### 9.3 Teto (preservar limites existentes, R3)

- Teto = prazo efetivo da origem (`container_deadline(origem)`); para recebido fechado, a validade do fabricante.
- Se a regra der mais que o teto, grava-se o teto e `outcome = 'capped_by_source'`; a tela e o QR dizem "limitada pela validade de origem".
- Se o teto já passou no `basis_at`, a operação é recusada (como hoje: origem vencida não é manipulada).
- A restrição `CHECK (expiry_date <= source_expiry_date)` e a FK `(id, expiry_date)` continuam; com hora, soma-se a verificação `final_expires_at <= ceiling` na função e no pgTAP.
- **Congelamento nunca prorroga nesta versão.** Uma regra `freezing` maior que o teto é gravada com teto. A proposta de prorrogação por congelamento é **P-EXT**, decisão independente com avaliação técnica, fora do roadmap principal (V9).

## 10. Modos, exceções e permissões

### 10.1 Modos (na versão da regra; P3)

| Modo | O que a pessoa vê | O que o banco aceita |
|---|---|---|
| **Manual** (`manual_hint`) | campo de validade vazio, como hoje; a regra aparece só como referência em texto ("Regra da unidade: …") | validade informada, com teto; grava `manual_no_rule` ou referência à regra mostrada |
| **Automático com confirmação** (`confirm`) | validade calculada exibida por extenso (dia da semana, hora); botão "Confirmar validade"; opção "Usar validade menor" se `allow_shorter` | o calculado; ou menor, com justificativa |
| **Automático obrigatório** (`mandatory`) | validade calculada, sem campo editável | só o calculado; menor só por quem tem `expiry_override`, com justificativa |

Nenhum modo aceita validade **maior** que a calculada (P6). Sem regra, vale §11.

### 10.2 Exceções

- **Encurtar:** permitido conforme o modo, com justificativa obrigatória (10–300 caracteres), registrada em `expiry_calculations` (`shortened_exception`) e no histórico; a etiqueta mostra a validade menor sem destacar a exceção; o QR (para usuários autorizados) mostra "validade reduzida por <nome>".
- **Alongar:** **não existe** na primeira versão. Quem precisa de prazo maior altera a regra (nova versão, nova liberação), o que vale só para registros novos.
- **Sem regra quando a unidade bloqueia:** ver §11 (opção C).
- Exceção **não** libera ocorrência nem vencido (D-029, D-048).

### 10.3 Permissões (V2; P5)

| Capacidade | Quem tem por padrão | Pode |
|---|---|---|
| (proprietário) | todo `owner` ativo | conceder/revogar capacidades; criar categorias; tudo abaixo, salvo restrição de P5 |
| `expiry_rules_edit` | ninguém além do proprietário | criar regra e rascunho de versão; não libera |
| `expiry_rules_release` | ninguém | registrar a liberação técnica de uma versão (pode ser a RT com conta própria) |
| `expiry_override` | ninguém | encurtar no modo obrigatório |

- Compatível com D-019/D-055: a capacidade não dá direito a registrar manipulação ou produção; só complementa quem já pode registrar.
- **Dupla checagem (P5):** opcional por empresa: quem editou a versão não pode liberá-la. Recomendado ligado quando a empresa tem RT com conta; estabelecimentos pequenos de uma pessoa ficariam travados se fosse obrigatório.
- **RT sem conta (P10):** a liberação registra `technical_responsible_name` e a referência ao documento técnico, informados por quem tem `expiry_rules_release`. A alternativa (exigir conta da RT) é mais forte em autoria, mas pressupõe a RT usando o sistema.

### 10.4 Histórico e versionamento

- Regras, versões, liberações, aposentadorias, categorias e capacidades: append-only, com autoria e instante, visíveis na área **Histórico** (D-079) e exportáveis no CSV.
- A tela de uma regra mostra todas as versões, qual está vigente, quem liberou e a origem técnica.
- Cada recipiente aponta para o cálculo, e o cálculo para a versão exata: é possível responder "por que este recipiente vence às 15h" anos depois, mesmo com a regra já aposentada.

## 11. Quando não há regra configurada

| Opção | Comportamento | Prós | Contras | Recomendação |
|---|---|---|---|---|
| **A. Manual (padrão)** | exatamente como hoje: validade informada, sem sugestão, com teto | compatível; nenhum risco de travar o turno | sem cobertura das regras | **padrão de toda unidade** |
| **B. Bloquear** | a operação é recusada com "Cadastre e libere uma regra para … antes de registrar" | força cobertura completa | pode travar a cozinha num item novo | opção por unidade, para quem já cobriu o cardápio |
| **C. Manual só com permissão** | sem regra, só quem tem `expiry_override` informa a validade, com justificativa | meio-termo | depende de a pessoa estar presente | opção por unidade, se luis quiser |
| **D. Prazo genérico do sistema** | — | — | **viola D-004 e R1** | **rejeitada** |
| **E. Herdar regra de outro produto/categoria "parecida"** | — | — | inventa regra por semelhança | **rejeitada** |

Complemento proposto para todas: um indicador "itens sem regra" por evento e condição (V8), para o proprietário saber o que ainda é manual.

## 12. Etiquetas, QR e telas

- **Etiqueta:** quando houver `expires_at`, imprimir `dd/mm/aaaa às HH:mm` (hoje só `dd/mm/aaaa`, D-044). Texto da origem: "Validade pela regra da unidade" (substitui "Validade informada pelo responsável" só quando houve regra); "Limitada pela validade de origem" quando `capped_by_source`. Nome da regra e versão: **no QR**, não na etiqueta (espaço de 100 × 100 mm). Nunca "aprovada", "conforme", "segura" (teste 16). Novo teste de texto desenhado para cada modelo.
- **QR (usuários autorizados, sessão ativa):** evento, horário-base, regra e versão, origem técnica (tipo + referência), quem liberou, teto aplicado ou exceção com justificativa. A justificativa de exceção fica só para o proprietário, se P6 decidir assim (paralelo à E05 do #112).
- **Reimpressão** gera o mesmo conteúdo, sempre lido do recipiente gravado; nunca chama o motor.
- **Telas novas:** Configurações › Regras de validade (lista por categoria e produto, com lacunas visíveis), editor de versão, liberação, histórico; Cadastros › Categorias; Equipe › capacidades.
- **Telas alteradas:** abrir/porcionar (prévia e confirmação), produção (prévia e confirmação), novo fluxo congelar/descongelar (V7), lista de Validades e painel (hora), ficha do recipiente.

## 13. Compatibilidade com dados existentes e com o hospedado

### 13.1 Dados existentes

- **Sem backfill.** `containers`, `container_handlings` e `batch_receipts` são append-only (D-023/D-034; `assert_history_protected`). Preencher `expires_at` no legado exigiria desligar a proteção numa migração e seria, na prática, reescrever recipientes (contra R4). O legado fica com `expires_at`, `handling_state` e `expiry_calc_id` nulos, e `container_deadline` reproduz a semântica atual.
- **Nenhum recálculo retroativo:** mudar ou aposentar regra nunca toca recipiente existente; teste explícito (T-RETRO) cria recipiente, muda a regra e confere que nada mudou.
- **Produtos sem categoria** continuam funcionando (categoria anulável); a política sem regra padrão é `manual`.
- **`establishment_settings`** ganha colunas com padrão compatível; unidades sem linha continuam com os padrões da função `establishment_settings_of`.

### 13.2 Infraestrutura hospedada

- Migrações **aditivas**: tabelas novas, colunas anuláveis, funções novas. Funções existentes mantêm a assinatura antiga até a tela nova estar publicada (o site e o banco não mudam juntos: migração primeiro, merge depois, D-081).
- Aplicação **só pelo workflow D-081**, com tag criada por luis, lista e sha256 aprovados, backup verificado e autorização específica de luis por migração. Nenhuma sessão de IA acessa o banco hospedado. A aplicação pelo fluxo foi homologada em 01/12 (execução 46664703550, D-080).
- **Ordem de versões de migração:** as provisórias do #111 (`20991230…`) precisam de versão nova posterior a `20261129000000`; as desta frente devem vir **depois** delas se o #111 entrar antes, porque o fluxo recusa versão anterior à última aplicada (sem `--include-all`). Numeração só na hora de implementar, coordenada.
- **Plano Free do Supabase:** volume pequeno (algumas tabelas e linhas por regra); sem jobs, filas ou funções de borda.
- **Isolamento:** cada tabela nova entra em `scripts/hosted/validate-isolation.mjs` e no teste de integração correspondente; a pós-validação do D-081 confere RLS e advisors.
- **Rollback:** script em `supabase/rollback/` por etapa, válido enquanto não houver dados gravados pela etapa; depois disso, a correção é nova migração (histórico não se apaga).

## 14. Dependências e conflitos com Claude Code e Codex

| Trabalho | Conflito | Como evitar |
|---|---|---|
| #105 (D-080, Claude) | **resolvido**: mesclado e concluído em 02/12 | V1 parte da `main` com D-080 |
| #111 (fornecedores, Codex) | mesmos arquivos do catálogo; versão de migração | começar V1 depois de #111 integrado ou combinar com o Codex a área de `CatalogPanel` (categorias num componente separado); migrações desta frente com versão posterior |
| #112 / Fatia E (anulação de recebimentos, Codex) | E.1 e V4–V7 alteram `handle_container`, `list_containers`, `find_operation`, etiquetas e a projeção de saldo | sequenciar: **não implementar V4+ em paralelo com E.1**; quem entrar depois rebasa e refaz os testes de regressão; registrar a dependência nos dois registros |
| #114 (Codex) | `MoveContainer` não muda; testes E2E de locais compartilhados | nenhum ajuste previsto; regra de não renovação por local já vale |
| #118, #120 (fluxo D-081, Codex) | não tocam os mesmos arquivos; corrigem o fluxo de migrações | migrações desta frente só depois de o fluxo corrigido estar na `main` |
| #116 (painel, Claude) | painel não lista esta tarefa | o consolidador a inclui na próxima consolidação (sem editar o painel neste PR) |
| D-077 / Equipe (na `main`) | V2 estende a área Equipe | aditivo; sem conflito aberto |

Nenhum arquivo, branch ou PR de outra tarefa foi alterado. Esta tarefa reserva apenas `docs/PLANO_VALIDADE_AUTOMATICA.md`, `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md` e o próprio registro.

## 15. Roadmap incremental com aceite e testes

Cada etapa é uma fatia própria: plano curto, aceite de luis antes de começar, branch e PR próprios, decisão `D-` própria quando aceita, bateria inteira verde (`lint`, `typecheck`, `test`, `build`, pgTAP, integração, E2E), teste 16, isolamento, e, quando houver migração, aplicação no hospedado pelo D-081 com autorização específica **antes** do merge. Nenhuma etapa vale como aprovação sanitária.

**Testes transversais (valem para todas as etapas com banco):**

- **T-ISO:** pgTAP e integração com duas empresas: leitura cruzada negada, escrita com IDs de outra empresa negada, FK composta recusa mistura, unidade de outra empresa recusada; `validate-isolation` atualizado.
- **T-SEM-PADRAO:** nenhuma migração insere regra, prazo ou categoria; pgTAP confere `count(*) = 0` nas tabelas de regra após `db reset` sem fixtures.
- **T-RETRO:** mudar/aposentar regra não altera nenhum recipiente existente.
- **T-NAO-RENOVA:** porcionar, trocar recipiente, mudar de local (mesma e outra condição), reimprimir e reenviar intenção nunca produzem prazo posterior ao da origem.
- **T-TETO:** regra maior que a origem grava o teto; origem vencida no `basis_at` recusa.
- **T-16:** textos novos de tela, PDF e mensagens do banco passam pela lista de expressões proibidas.

| Etapa | Escopo | Migração? | Critérios de aceite | Testes específicos |
|---|---|---|---|---|
| **V0 — Este plano** | documento, registro | não | luis aprova o desenho e responde as decisões P-* que bloqueiam V1–V3 | — |
| **V1 — Categorias** | `product_categories`, `products.category_id`, Cadastros › Categorias, filtro por categoria | sim | proprietário cria, renomeia, arquiva categoria; produto ganha/perde categoria; tudo auditado; nada de validade muda | pgTAP RLS e unicidade; integração; E2E de cadastro; T-ISO |
| **V2 — Permissões** | `membership_capabilities`, Equipe › capacidades, funções de verificação | sim | proprietário concede/revoga; ninguém concede a si o que P5 proibir; revogação vale na hora; auditado | matriz de papéis pgTAP (owner/member × capacidade × ação); T-ISO |
| **V3 — Regras e versões (sem efeito)** | regras, versões, liberação, origem técnica, aposentadoria, histórico; tela de regras com lacunas visíveis | sim | regra criada, versionada, liberada e aposentada com autoria; versão liberada é imutável; **nenhuma operação muda** | pgTAP de imutabilidade e vigência; T-SEM-PADRAO; T-16 |
| **V4 — Motor e prévia (sombra)** | `compute_expiry`, `preview_expiry`, `container_deadline`, colunas `expires_at`, `expiry_calculations`, vencido por instante | sim | prévia correta para todos os casos de §9; legado idêntico ao atual (mesma contagem de vencidos, mesma ordem na lista); escritas ainda não usam o motor | tabela de casos pgTAP (horas, dias decorridos, fim do dia, fusos UTC+14/UTC−11, mudança de horário de verão em fuso que tenha), T-TETO; regressão de D-048 e `list_containers` |
| **V5 — Produção com regra** | `register_production` usa o motor; modos; prévia e confirmação na tela; etiqueta com hora | sim | produção com regra grava o cálculo; sem regra, comportamento atual; divergência prévia × banco recusada; reenvio idempotente devolve o cálculo antigo | integração e E2E de produção nos três modos e sem regra; etiqueta de preparação com hora; T-RETRO; T-NAO-RENOVA (porção de preparação) |
| **V6 — Abertura e fracionamento** | `handle_container` usa o motor em `sealed → opened`; porcionar aberto herda | sim | abertura com regra calcula a partir de `handled_at`; ocorrência tardia continua; anulação devolve a origem | testes de §9.1 linhas de abertura e porcionamento; regressão de D-032/D-040; **testes RG-AB-1 a RG-AB-11** (PRIMEIRA_FATIA §8.4) |
| **V7b — Reavaliação de validade (R1 a R8 decididas; implementação sem aceite)** | operação própria, tabela de revisões e de autorizações, campos e procedimento na regra, estado "revisão pendente", QR com nº da revisão | sim | ver PRIMEIRA_FATIA §9; depende da V4; fora da primeira fatia | RV-1 a RV-20 |
| **V7 — Congelar e descongelar** | novos kinds em `container_handlings`, fluxo e etiqueta; teto obrigatório | sim | congelar nunca prorroga; descongelar aplica regra com teto; recongelar recusado sem regra; `find_operation` reconhece as intenções | T-TETO com regra `freezing` maior que a origem; recongelamento; recuperação de tentativa |
| **V8 — Exceções e indicadores** | encurtar com justificativa, `expiry_override`, política sem regra B/C, indicadores (itens sem regra, limitados pelo teto, exceções) | talvez | exceções auditadas, visíveis no Histórico e CSV; bloqueio sem regra funciona por unidade | pgTAP de permissão da exceção; E2E dos três modos |
| **V9 — (independente) Prorrogação por mudança de conservação** | só se P-EXT for aprovada pela avaliação técnica | sim | decisão própria, regra de prorrogação explícita, teste de que nada prorroga sem ela | fora do roadmap principal |

**Antes do uso real (pré-piloto):** a RT (ou profissional habilitado) revisa as regras do estabelecimento piloto **dentro do sistema** (liberação técnica), o teste físico de impressão com hora é feito, e Q10 continua pendente para qualquer texto de conformidade.

**Ordem e paralelismo:** V1 → V2 → V3 podem seguir sem tocar operações; V4 só depois de combinar com a Fatia E (#112); V5 antes de V6 (produção já tem o campo de validade da pessoa e menos variações); V7 por último entre as operacionais.

## 16. Decisões pendentes

> **02/12/2026:** cada decisão P0 a P11 está detalhada (situação atual, proposta, exemplo, alternativas, recomendação, impacto e dependências), com a análise de categorias da empresa com particularidades por unidade, em [PLANO_VALIDADE_AUTOMATICA_DECISOES.md](PLANO_VALIDADE_AUTOMATICA_DECISOES.md). As recomendações abaixo são **para discussão**; nenhuma foi adotada.

### 16.1 De luis (produto)

| ID | Pergunta | Recomendação (para discussão) |
|---|---|---|
| **P0** | Aceitar que a nova decisão (ex.: D-082) altere D-021, D-043, D-049/D-050/D-052 e o texto de domínio do `AGENTS.md` **apenas quando há regra liberada**? | Sim; sem regra tudo continua como hoje |
| **P1** | Categorias e regras de categoria são por **empresa** (reuso entre unidades) ou por **unidade**? Mostrar nomes de exemplo como ajuda? | Por empresa (M2), com desenho pronto para particularidade por unidade (M3); sem nada pré-cadastrado |
| **P2** | Precedência: a mais específica vence (produto > categoria) ou a mais restritiva? | Mais específica vence, com teto sempre |
| **P2b** | Versão usada: vigente no registro ou no horário real? | No registro |
| **P3** | Modo fica na versão da regra ou é padrão da unidade? | Na versão da regra |
| **P4** | Política sem regra disponível por unidade: A (manual), B (bloquear), C (manual com permissão)? | A como padrão; B e C opcionais |
| **P5** | Capacidades propostas servem? Dupla checagem (quem edita não libera) obrigatória, opcional ou ausente? | Capacidades como em §10.3; dupla checagem opcional por empresa |
| **P6** | Exceções: só encurtar, com justificativa; alongar nunca. Justificativa visível só ao proprietário? | Sim; justificativa para proprietário e quem tem `expiry_override` |
| **P7** | Congelar e descongelar geram recipiente e etiqueta novos (como abertura) ou mudam o mesmo recipiente? | Novo recipiente e etiqueta (mantém D-030: "descongelamento com validade nova continua sendo manipulação") |
| **P8** | Etiqueta com hora sempre que houver `expires_at`; nome da regra só no QR? | Sim |
| **P9** | Vocabulário da interface: "liberada para uso", "vigente", "liberação técnica" (a palavra "aprovada" é proibida pelo teste 16) | Sim |
| **P10** | Liberação técnica pela RT com conta própria ou registrada por quem tem `expiry_rules_release` com nome e referência? Guardar registro profissional (dado pessoal)? | Registro por quem tem a capacidade, nome obrigatório, registro profissional opcional |
| **P11** | Confirmar: sem preenchimento de `expires_at` no legado | Sim (append-only) |
| **P-LIM** | Limites de entrada só contra absurdo (ex. 1–2160 h, 1–365 dias) | Definir junto com a RT; não são prazo sanitário |
| **P-ORD** | Ordem com a Fatia E (#112) e fornecedores (#111) | #105 → #111 → V1–V3; V4+ depois de combinar com E.1 |

### 16.2 Da responsável técnica (RT) ou profissional habilitado

Nenhuma destas respostas vira regra do sistema; viram **regras do estabelecimento**, cadastradas e liberadas por ele.

| ID | Pergunta |
|---|---|
| **T1** | Quais prazos valem para cada combinação de categoria/produto × evento × condição no estabelecimento piloto? (nada é preenchido antes disso) |
| **T2** | Prazo em dias conta como dias corridos a partir da hora real ou até o fim do dia civil? |
| **T3** | Horário-base de cada evento: abertura (no ato), produção (luis definiu fim do preparo/início do resfriamento; confirmar), descongelamento (início ou fim; e em qual condição) |
| **T4** | Descongelamento: prazo e condição de guarda; recongelar é admitido em algum caso? |
| **T5** | (P-EXT) Congelamento pode prorrogar a validade? Em quais condições e com qual limite? **Decisão independente**, fora do roadmap principal |
| **T6** | Porção de preparação pode ter validade menor que o lote (opção oculta da D-055)? |
| **T7** | Produtos recebidos sem validade do fabricante (ex.: hortifrúti in natura) devem ter regra de recebimento? (hoje a validade é informada pelo responsável) |
| **T8** | Quem pode liberar regras: só a RT, ou também o proprietário com referência documental? |
| **T9** | Com validade em hora, o uso até o instante exato é aceitável, ou a regra de "uso no dia da validade" (D-048) deve continuar por data? |
| **T10** | Em quais situações encurtar a validade na operação é esperado, e se deve existir algum caso de alongar |

## 17. Riscos

| Risco | Gravidade | Mitigação |
|---|---|---|
| Regra cadastrada errada vira erro em massa (antes era um erro por etiqueta) | **Crítica** | liberação técnica obrigatória; dupla checagem opcional; teto pela origem; prévia antes de confirmar; versão nova só para registros novos; indicadores de exceção |
| Etiqueta calculada parecer "garantia" | Alta | teste 16; "Validade pela regra da unidade"; origem técnica visível no QR; Q10 segue pendente |
| Mudança de hora/fuso gerar prazo diferente do esperado | Alta | aritmética no fuso imutável da unidade; testes com fusos extremos e horário de verão |
| Divergência entre prévia e gravação | Média | prévia com `rule_version_id`; recusa se divergir |
| Conflito com Fatia E e fornecedores nas mesmas funções e arquivos | Média | sequência §14; numeração coordenada |
| Equipe contornar congelamento sem prorrogação registrando recebimento novo (R14 antigo) | Média | mantém a mensagem atual; indicador; tema para a RT |
| Travar o turno com "sem regra: bloquear" | Média | padrão manual; bloqueio só por escolha da unidade |
| Crescimento de escopo (ingredientes, ficha técnica, baixa automática) | Média | fora deste plano; D-073 e 8.1 continuam separados |
