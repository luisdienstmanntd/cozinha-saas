# Planejamento técnico do motor de cálculo automático de validade (D-085, proposta)

**Situação:** só planejamento, **nada implementado**; aguarda a revisão e a autorização de luis. Pedido de luis em 08/12/2026, depois do aceite funcional preliminar da D-084. Parte do plano de validade automática (#117) e das decisões ali vigentes (P1, P3, P9 a P15, R1 a R8, A1 a A7, A1 a A8 da primeira abertura), sem repeti-las. Não declara conformidade sanitária; **nenhum prazo entra em código, seed ou migração**: todo prazo vem de regra liberada pelo estabelecimento. Numeração `D-085` provisória (a D-083 segue livre para o #127).

## 1. Ponto de partida (o que já existe)

- **D-084 na `main` e no hospedado de testes:** `expiry_rules`, `expiry_rule_versions` (duração em horas por coluna gerada, tipos `fixed_duration` e `follow_manufacturer`, modo `manual_reference`/`confirm`/`mandatory`) e `expiry_rule_releases` (liberação técnica, `effective_from` único por regra, `effective_immediate`). Função `private.expiry_rule_current_version(regra, instante)` já é determinística. **Nenhum fluxo as lê** (testado: T-NAO-EFEITO).
- **Validade hoje:** `date` (`expiry_date`), "vale até o fim do dia" no fuso da unidade (D-048), informada por pessoa, com teto na origem. `containers`, lotes e histórico são **append-only**, com FK por `(id, expiry_date)`.
- **Escritas que o motor tocará:** `receive_batch` (recebimento), `register_production`, `handle_container` (abrir e porcionar), futuros congelar/descongelar. **Leituras que decidem "vencido":** consumo e manipulação (recusa de vencido), `list_containers`, `container_balance`, `container_expiry_summary`, `find_operation`, painel de vencimentos, `pilot_metrics`, etiquetas e QR. O inventário exato é a **primeira tarefa da M0**.
- **Fragilidade conhecida:** `handle_container` já foi reescrito por substituição de texto em mais de uma migração. O motor **não** deve repetir isso (ver §7).
- **Concorrência com o Codex:** a Fatia E (anulação de recebimentos, #112) altera `handle_container`, `list_containers`, `find_operation` e a projeção de saldo. Nenhuma fatia do motor que toque essas funções começa sem sequenciar com ela e com luis.

## 2. Princípios (decididos; o motor os implementa, não os rediscute)

1. O **banco calcula**; a tela só mostra prévia. Prévia diferente do banco é recusada; reenvio com o mesmo `intent_id` devolve o cálculo já gravado.
2. **Nunca ultrapassar a validade de origem** nem a validade do fabricante após aberto; o menor vale (`capped_by_source`).
3. Contagem **em tempo decorrido** a partir da **hora real** (`handled_at`, nunca `created_at`; ocorrência tardia mantém a regra atual); produção: horário-base conforme T3 (pendente).
4. **Sem recálculo retroativo.** Regra nova ou nova versão **nunca** muda recipiente existente: o prazo calculado fica gravado (`expires_at` + `expiry_calculations`).
5. Porcionar, transferir, trocar de recipiente, mudar de local e reimprimir **herdam e não renovam**; consumo só reduz saldo; **recongelar descongelado é bloqueado**; congelar nunca prorroga.
6. **Sem regra, comportamento de hoje** (validade informada) enquanto a P4 não for decidida.
7. Reavaliação **fora** destas fatias, mas o desenho deixa os pontos de extensão (§6).

## 3. Arquitetura

### 3.1 Uma função de prazo e uma de cálculo (puras, no banco)

```text
private.container_deadline(container)  =  coalesce(expires_at, ((expiry_date + 1)::timestamp at time zone fuso_da_unidade))
private.compute_expiry(org, estabelecimento, operação, base_at, produto, origem, informado, intent) -> linha de cálculo
```

- `container_deadline` é a **única definição** de "até quando vale". Todo consumidor (lista, saldo, painel, consumo, métricas, etiqueta) passa a usá-la; para o legado (`expires_at` nulo) reproduz **exatamente** a regra de hoje. A reavaliação futura muda só esta função (ela passará a considerar a última revisão, §6).
- `compute_expiry` resolve a regra, escolhe a versão vigente, aplica o modo e o teto, e devolve o resultado e o motivo. Não escreve; as escritas chamam e **gravam** o resultado.
- **Resolução da regra** (precisa da P2): produto → categoria → geral, para o mesmo evento e conservação; a regra mais específica **com versão vigente** vence. Regra aposentada ou sem versão vigente é ignorada na resolução; se uma regra mais geral resolver, o cálculo registra isso em `resolved_from`; se nada resolver, vale a P4.
- **Instante da vigência:** a versão é a vigente em `now()` do registro (servidor), **não** em `handled_at`. Assim ninguém escolhe uma regra anterior retroagindo a hora, e o cálculo é reproduzível. (Decisão D1 abaixo.)
- **Cálculo:** `calculado = base_at + duration_hours`; `final = min(calculado, teto_da_origem, prazo_do_fabricante_se_informado)`. Dias contados como 24 h decorridas (`day_counting = 'elapsed'`). Teto da origem = fim do dia de `expiry_date` no fuso da unidade.

### 3.2 Modos (por versão, P3)

| Modo                  | Efeito quando o motor está ativo                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `manual_reference`    | Nada é calculado; a tela mostra a regra como referência e a pessoa informa a validade como hoje                                        |
| `confirm`             | O banco calcula; a tela mostra a prévia e a pessoa confirma ou **encurta** (nunca alonga); o escolhido é gravado                       |
| `mandatory`           | O banco calcula e grava; não há campo de validade                                                                                      |
| `follow_manufacturer` | Quem abre informa o prazo do fabricante após aberto; o motor aplica `min(origem, informado, base + regra, se houver)` e grava o motivo |

### 3.3 Dados (todos aditivos; nenhuma coluna existente muda de tipo)

```text
containers.expires_at          timestamptz null   -- fim exato da validade quando há hora; nulo no legado
containers.first_opened_at     timestamptz null   -- hora real da primeira abertura; herdada pelos derivados (ponto de extensão da reavaliação)
expiry_calculations (append-only, RLS por conjunto, sem escrita direta)
  id, organization_id, establishment_id, operation_kind, operation_intent_id (único por empresa),
  rule_id null, rule_version_id null, resolved_from ('product'|'category'|'general'|null),
  mode null, basis_at, computed_expires_at null, ceiling_expires_at null, manufacturer_limit_at null,
  final_expires_at, outcome ('rule'|'capped_by_source'|'inherited'|'manual_no_rule'|'shortened'|'manual_reference'),
  decided_by, created_at
containers.expiry_calc_id      uuid null          -- FK composta para o cálculo que originou o prazo
establishment_settings.expiry_engine_enabled boolean not null default false  -- chave por unidade
```

- Containers, lotes e movimentos continuam **append-only**; as colunas novas são nulas no legado e preenchidas só em linhas novas. `expiry_date` continua preenchida em toda linha nova (= data civil de `expires_at` no fuso da unidade) para filtros, FKs e telas antigas.
- **Chave por unidade (`expiry_engine_enabled`, padrão desligada):** o código e as migrações podem entrar na `main` e no hospedado **sem efeito**; ligar para o piloto é um ato do proprietário **depois** da liberação técnica das regras. Desligada, toda escrita se comporta como hoje. É o mecanismo que garante "não ativar o motor" por construção.
- Nova versão de regra com campos da reavaliação (§6) entra por colunas nulas **em versões novas**; versões já liberadas não são editadas.

## 4. Fatias propostas (cada uma em PR rascunho, SHA para revisão, migração só pelo D-081 com autorização)

| Fatia                             | Escopo                                                                                                                                                                                                                                                                  | Muda comportamento?          |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **M0 — Rede de segurança**        | Inventário dos consumidores de validade; **testes de regressão do comportamento atual** (RG-AB-3, -4, -5, -9, -10, -11 e os de consumo, porcionamento e anulação) escritos **antes** de qualquer mudança; foto "antes/depois" de contagem de vencidos e ordem de listas | Não                          |
| **M1 — Motor em sombra**          | `compute_expiry` e `preview_expiry` (só leitura), `container_deadline` ligada aos consumidores com equivalência provada para o legado, colunas e `expiry_calculations`, chave por unidade. **Nenhuma escrita usa o motor**                                              | Não (equivalência provada)   |
| **M2 — Produção**                 | `register_production` usa o motor com a chave ligada; prévia e confirmação na tela; etiqueta com hora; T3 resolvido                                                                                                                                                     | Só unidades com chave ligada |
| **M3 — Abertura e fracionamento** | `handle_container` em `sealed → opened` calcula a partir de `handled_at`; porcionar aberto herda; `first_opened_at`; RG-AB-1 a 11; **só depois** de combinar com a Fatia E                                                                                              | Só com chave ligada          |
| **M4 — Recebimento**              | `receive_batch`: regra de recebimento quando a P0 incluir (a validade vem do fornecedor; o motor só confere o teto e registra)                                                                                                                                          | Só com chave ligada          |
| **M5 — Congelar e descongelar**   | Novos tipos de manipulação, teto obrigatório, recongelar recusado, P7                                                                                                                                                                                                   | Só com chave ligada          |
| **M6 — Exceções e indicadores**   | Encurtar com justificativa, política sem regra por unidade (P4), indicadores de itens sem regra e limitados pelo teto                                                                                                                                                   | Só com chave ligada          |
| **Reavaliação (V7b)**             | Fatia própria **depois** da M3, conforme §6; precisa do seu desenho e autorização à parte                                                                                                                                                                               | —                            |

Ordem recomendada: M0 → M1 → M2 → M3 → M4 → M5 → M6. A M1 é a que mais reduz risco porque prova a equivalência com o legado antes de qualquer escrita depender do motor.

## 5. Testes e critérios de aceite (por fatia, além da bateria completa)

- **Equivalência com o legado (M1):** para o conjunto de dados de teste, contagem de vencidos, ordem das listas, saldo e painel idênticos antes e depois; `container_deadline(legado)` igual à regra de D-048 para datas no limite (23:59 e 00:00, fusos diferentes).
- **Cálculo:** nunca maior que a origem nem que o prazo do fabricante; horas e dias equivalentes (48 h = 2 dias); mudança de versão no `effective_from` exato; regra aposentada; versão futura ignorada; empate impossível; mesma entrada, mesmo resultado.
- **Modos:** matriz dos quatro modos (manual, confirmar, obrigatório, seguir o fabricante), inclusive "encurtar sim, alongar não".
- **Sem retroatividade:** liberar nova versão não altera `expires_at` nem `expiry_calc_id` de nenhum recipiente existente; reabrir não prolonga.
- **Idempotência e concorrência (duas sessões reais, como no #128):** mesma operação em paralelo grava um cálculo; liberação de versão durante uma abertura não corrompe; anulação concorrente.
- **Isolamento:** regra e cálculo de uma empresa nunca resolvem a operação de outra (T-ISO); `validate-isolation.mjs` ganha `expiry_calculations` (só por função).
- **Chave desligada:** cada fatia prova que, com `expiry_engine_enabled = false`, **nada** muda em recebimento, abertura, produção, etiqueta e painel (T-NAO-EFEITO ampliado).
- **Interface:** prévia igual ao banco, mensagem de recusa quando divergem, hora só quando existe, textos pelo teste 16 (sem afirmar conformidade), celular e tablet.
- **Hospedado:** migrações aditivas, testadas em bancos descartáveis, pré-validação e aplicação só pelo D-081 com autorização; `validate-isolation` com `--esquema-anterior-d085` na ordem certa.

## 6. Requisitos de reavaliação já contemplados (sem implementá-la)

O desenho do motor **não bloqueia nem antecipa** a V7b; deixa estes pontos:

- `container_deadline` é o único lugar que passa a considerar a revisão vigente; `containers` segue append-only (a revisão virá em tabela própria, `container_expiry_reviews`, §9.5 do plano).
- `first_opened_at` e `expiry_calculations.rule_version_id` guardam a **abertura original** e a **versão que autorizou**, base do limite máximo desde a primeira abertura (R2) e da herança por porções (R6, A3).
- Porcionar, transferir e reimprimir **herdam** `first_opened_at` e `expires_at` (princípio 5), o que é pré-requisito de "nada reinicia a contagem de revisões".
- Novos campos de regra (`review_allowed`, intervalo, `max_validity`, `max_reviews`, referência técnica) entram **só em versões novas** e só com liberação técnica (R1, R8, P10). A reavaliação segue **só por regra de produto** e nunca por categoria inteira.
- O estado "Revisão pendente" e o QR com número da revisão (R5, R7) são leitura sobre `container_deadline` e as revisões; não exigem mudar o motor.
- O motor **nunca** estende um prazo: qualquer prorrogação é a operação humana, autorizada, justificada e com teto, de fatia própria (RV-1 a RV-20).

## 7. Riscos e mitigações

| Risco                                                                             | Mitigação                                                                                                                            |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Reescrever `handle_container` e `receive_batch` por substituição de texto de novo | Em cada fatia, recriar a função **inteira** em migração nova, com teste de equivalência do corpo antigo; nunca regex sobre definição |
| Mudar "vencido" em vários lugares e esquecer um                                   | Inventário na M0 e teste que **falha** se alguma função ler `expiry_date` para decidir vencido sem `container_deadline`              |
| Efeito no piloto sem querer                                                       | Chave por unidade desligada por padrão; ligar é ato do proprietário depois da liberação técnica                                      |
| Conflito com a Fatia E do Codex                                                   | M3 e qualquer toque nas funções compartilhadas só depois de sequenciar com luis e o Codex                                            |
| Confundir prazo calculado com prazo sanitário                                     | Linguagem de P9; nenhuma tela afirma conformidade; o prazo é da regra liberada pelo estabelecimento                                  |
| Ordem de migração no hospedado                                                    | Migrações aditivas e independentes por fatia; validação de isolamento declara o esquema esperado                                     |

## 8. Decisões que preciso de você antes de autorizar a M1

| #   | Decisão                                                                                       | Recomendação                                                                         |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| D1  | Instante da vigência da regra: `now()` do registro ou `handled_at`                            | `now()` do registro (reproduzível, sem retroagir regra)                              |
| D2  | P2: a regra mais específica vence (produto > categoria > geral)                               | Sim, com o motivo registrado em `resolved_from`                                      |
| D3  | P4: sem regra, o que acontece                                                                 | Manter manual (validade informada) como hoje; bloqueio opcional por unidade só na M6 |
| D4  | Chave por unidade `expiry_engine_enabled` (padrão desligada)                                  | Sim: é o que torna "não ativar" verificável                                          |
| D5  | P8: hora na etiqueta e no QR (só quando o prazo tem hora)                                     | Sim, só quando há `expires_at`; validade só-data continua como hoje                  |
| D6  | Consumo de recipiente **fechado** com o motor ativo (permitir sem abrir ou exigir a abertura) | Decidir antes da M3; sem prazo novo se permitido                                     |
| D7  | T3: horário-base da produção (início, fim ou registro)                                        | Pede a RT; bloqueia a M2, não a M1                                                   |
| D8  | P0: o recebimento entra no motor (M4) ou continua informado pelo fornecedor                   | Continuar informado; o motor só confere o teto                                       |
| D9  | Ordem e sequência com a Fatia E (#112)                                                        | M0 e M1 não tocam as funções dela; M3 só depois de combinar                          |
| D10 | Numeração: D-085 provisória para o motor                                                      | Confirmar, mantendo a D-083 livre para o #127                                        |

## 9. O que não está neste plano

Implementação, migração, alteração de fluxo, ligação do motor, reavaliação, congelamento com prorrogação (P-EXT), controle de temperatura de equipamento e qualquer texto de conformidade sanitária. Qualquer uma exige decisão e autorização suas.
