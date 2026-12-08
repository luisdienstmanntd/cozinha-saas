# Planejamento técnico do motor de cálculo automático de validade (D-085)

**Situação (revisão de 08/12/2026, UTC):** só planejamento. Direção arquitetural **aprovada por luis** em 08/12/2026, com as decisões D1 a D10 e dez ajustes obrigatórios (§0), após revisão independente do SHA `df25bdd`. Desta versão, **só a M0** (inventário e testes de regressão, sem alterar código funcional) está autorizada; **M1 em diante não está**, e o motor **não será ativado**. Parte do plano de validade automática (#117), sem repeti-lo. Datas deste documento em UTC (o pedido de luis é de 07/12/2026 21:40, UTC-3, ou 08/12/2026 00:40 UTC). Não declara conformidade sanitária; **nenhum prazo entra em código, seed ou migração**: todo prazo vem de regra liberada pelo estabelecimento. Numeração **D-085** conferida em 08/12/2026: não existe na `main`, nas branches remotas nem nos PRs abertos (o #127 propõe a D-083, sem reservá-la); a D-085 só entra em `DECISOES.md` quando a fatia correspondente for aceita.

## 0. Decisões de luis e ajustes obrigatórios (08/12/2026)

| #   | Decisão                                                                                                                                                                                                                                                     | Onde está no plano |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| D1  | Regra **vigente no momento do registro** (relógio do servidor, depois dos bloqueios); cálculo pela **hora real da operação**                                                                                                                                | §3.2, §3.7         |
| D2  | Produto > categoria > geral, **respeitando os limites aplicáveis** (origem, fabricante, faixa de entrada)                                                                                                                                                   | §3.2               |
| D3  | Sem regra, **funcionamento manual**, como hoje (por ora)                                                                                                                                                                                                    | §3.2, §8           |
| D4  | Ativação **por unidade, desligada por padrão**                                                                                                                                                                                                              | §3.5               |
| D5  | Data **e hora** na etiqueta e no QR quando a validade tiver hora                                                                                                                                                                                            | §3.6               |
| D6  | Consumo total de recipiente **fechado** encerra o saldo. Consumo parcial que implique **abertura física** registra abertura e consumo **atomicamente**, calculando a validade do restante. A quantidade efetivamente **lacrada** mantém a validade original | §4 (M3)            |
| D7  | Horário-base da **produção** depende de validação técnica (T3, confirmada por luis em 08/12/2026); bloqueia a M2                                                                                                                                            | §4 (M2)            |
| D8  | **Recebimento** mantém a validade do fornecedor ou fabricante; o motor não calcula no recebimento                                                                                                                                                           | §4 (M4)            |
| D9  | Funções compartilhadas **coordenadas com a Fatia E** (#112)                                                                                                                                                                                                 | §3.8, §4           |
| D10 | Numeração **D-085**, conferida                                                                                                                                                                                                                              | cabeçalho          |

| Ajuste | Resposta no plano                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Teto da origem = **prazo efetivo com hora** (`container_deadline`), não só `expiry_date`: §3.1, §3.3                                |
| 2      | Desativar o motor **nunca** prolonga nem altera o já calculado: §3.5                                                                |
| 3      | Ativação **por operação**, só liberada quando a operação estiver completa e os leitores já usarem o prazo efetivo: §3.5             |
| 4      | Operações com **vários recipientes**: cálculo por operação e por recipiente, atômico e idempotente: §3.4                            |
| 5      | Limite do fabricante obrigatório ausente **impede o cálculo**, sem fallback silencioso: §3.2                                        |
| 6      | **Tipo da regra** (`fixed_duration`, `follow_manufacturer`) separado do **modo** (`manual_reference`, `confirm`, `mandatory`): §3.2 |
| 7      | M1 dividida: a parte aditiva não toca funções de leitura da Fatia E; religar leitores só depois de sequenciar: §3.8, §4             |
| 8      | Prévia desatualizada, concorrência, vigência e troca de categoria entre prévia e registro: §3.7                                     |
| 9      | Projeção de `expiry_date` para prazos que acabam à meia-noite, preservando a semântica do legado: §3.3                              |
| 10     | Reconciliação com P0, P2, P4, P6, abertura e reavaliação do #117: §7                                                                |

## 1. Ponto de partida (o que já existe)

- **D-084 na `main` e no hospedado de testes:** `expiry_rules` (escopo `general`/`category`/`product`; evento `opening`, `production`, `freezing`, `thawing`; condição `ambient`/`refrigerated`/`frozen`), `expiry_rule_versions` (tipo `fixed_duration` ou `follow_manufacturer`; duração em horas por coluna gerada, 1 a 8760 h; modo `manual_reference`, `confirm` ou `mandatory`, e `follow_manufacturer` só aceita os dois primeiros) e `expiry_rule_releases` (liberação técnica, `effective_from` único por regra, `effective_immediate`). `private.expiry_rule_current_version(regra, instante)` é determinística. **Nenhum fluxo as lê** (T-NAO-EFEITO). Não existe evento de recebimento: coerente com D8.
- **Validade hoje:** `date` (`expiry_date`), "vale até o fim do dia" no fuso da unidade (D-048): vencido quando `expiry_date < (now() at time zone fuso)::date`. Informada por pessoa, com teto na origem. `containers`, lotes e histórico são **append-only**, com FK por `(id, expiry_date)`.
- **Inventário (M0, ver `docs/INVENTARIO_VALIDADE_M0.md`, no PR da M0):** escritas `receive_batch`, `register_production`, `handle_container`; leituras que decidem "vencido" ou ordenam por validade: `apply_stock_exit` (recusa consumo vencido), `list_containers`, `container_expiry_summary`, `pilot_metrics`, `container_balance_problems`; telas, etiquetas e QR.
- **Fragilidade conhecida:** `handle_container` e `receive_batch` já foram reescritos por substituição de texto em mais de uma migração. O motor **não** repete isso (§6).
- **Concorrência com o Codex:** a Fatia E (#112) altera `handle_container`, `list_containers`, `find_operation` e a projeção de saldo (§3.8).

## 2. Princípios (decididos; o motor os implementa, não os rediscute)

1. O **banco calcula**; a tela só mostra prévia. Prévia diferente do banco é recusada (§3.7); reenvio com o mesmo `intent_id` devolve o cálculo já gravado.
2. **Nunca ultrapassar a validade de origem** (com hora, quando houver) nem a do fabricante após aberto; o menor vale (`capped_by_source`).
3. Contagem em **tempo decorrido** a partir da **hora real** da operação (nunca `created_at`; ocorrência tardia mantém a regra atual). Produção: horário-base conforme T3 (D7).
4. **Sem recálculo retroativo.** Regra nova ou nova versão **nunca** muda recipiente existente: o prazo calculado fica gravado.
5. Porcionar, transferir, trocar de recipiente, mudar de local e reimprimir **herdam e não renovam**; consumo só reduz saldo; **recongelar descongelado é bloqueado**; congelar nunca prorroga.
6. **Sem regra, comportamento de hoje** (D3).
7. O motor **nunca estende** um prazo. Prorrogar é a reavaliação, operação humana, autorizada e com teto, de fatia própria (§5).
8. **Desativar nunca prolonga** (§3.5).

## 3. Arquitetura

### 3.1 Prazo efetivo (uma definição) e cálculo (puro)

```text
private.container_deadline(container) =
  coalesce(containers.expires_at, ((containers.expiry_date + 1)::timestamp at time zone containers.timezone))

private.compute_expiry(org, unidade, operação, base_at, decided_at, produto, origem(s), informado, intent) -> cálculo
```

- `container_deadline` é a **única definição** de "até quando vale", **exclusiva** (`vencido` = `now() >= deadline`). Para o legado (`expires_at` nulo) reproduz **exatamente** a regra de hoje: vencido quando `expiry_date < data local de hoje`. Não depende da chave de ativação (§3.5). Todo consumidor passa a usá-la (§4, M1b). A reavaliação futura muda só esta função (§5).
- **Teto da origem (ajuste 1):** o teto é `container_deadline(origem)`, com hora quando a origem a tem. A conferência é **por instante**: `final_expires_at <= container_deadline(origem)`. No caminho manual (sem motor) a data informada vale até o fim do dia; se a origem tem hora e o fim desse dia a ultrapassa, a data **é recusada** e a tela pede a hora (a prévia já traz a hora da origem). Hoje a comparação `p_expiry_date > source.expiry_date` e a CHECK `expiry_date <= source_expiry_date` só enxergam datas; elas **ficam** e ganham a verificação por instante (M1b/M3), de modo que ninguém ganha horas de validade só por escolher a mesma data.
- `compute_expiry` resolve a regra, escolhe a versão, aplica tipo, modo e teto, e devolve resultado e motivo. Não escreve; a escrita chama e **grava**.

### 3.2 Resolução, tipo e modo (ajustes 5 e 6)

- **Resolução (D1, D2):** para o mesmo evento e condição, a regra mais específica **com versão vigente** vence: produto > categoria > geral. Regra aposentada ou sem versão vigente é ignorada; o motivo fica em `resolved_from`. A versão é a vigente no **instante de decisão** `decided_at` (relógio do servidor, tomado **depois** dos bloqueios do §3.7), nunca em `handled_at`: ninguém escolhe regra anterior retroagindo a hora. O **cálculo** usa a hora real da operação.
- **Sem regra resolvida (D3):** funciona como hoje (validade informada, com o teto). Política de bloqueio por unidade só na M6.
- **Tipo da regra** (o que a regra **é**), na versão:
  - `fixed_duration`: `final = min(base_at + duration_hours, teto da origem, limite do fabricante quando aplicável)`. O limite do fabricante vale também aqui (por exemplo, a validade do fabricante do recebido fechado e o prazo após aberto informado na embalagem, quando existir); a regra nunca o ultrapassa.
  - `follow_manufacturer`: **não há duração na regra**; quem opera informa o prazo do fabricante após aberto, e `final = min(base_at + informado, teto)`. Se o prazo é obrigatório e **não vem**, o cálculo é **recusado** com código próprio (`manufacturer_limit_required`); **não há** fallback para outra regra, para a duração geral, nem para o modo manual. Valor informado fora da faixa de entrada (1 a 8760 h) também é recusado.
- **Modo** (o que o sistema **faz** com o cálculo), na versão, independente do tipo:

| Modo               | Efeito com o motor ativo para a operação                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `manual_reference` | Nada é calculado; a tela mostra a regra como referência e a pessoa informa a validade como hoje                                    |
| `confirm`          | O banco calcula; a tela mostra a prévia; a pessoa confirma ou **encurta, com justificativa** (nunca alonga); o escolhido é gravado |
| `mandatory`        | O banco calcula e grava; não há campo de validade (só vale em `fixed_duration`)                                                    |

O banco rejeita a combinação inválida (`follow_manufacturer` + `mandatory`) como a D-084 já faz.

### 3.3 Projeção para `expiry_date` e meia-noite (ajuste 9)

`expiry_date` continua preenchida em toda linha nova (FKs, filtros, telas e ordenação do legado). Regra de projeção, preservando "vale até o fim do dia":

```text
expiry_date = ((final_expires_at - interval '1 microsecond') at time zone fuso_da_unidade)::date
```

- Prazo `D 14:00` → `expiry_date = D`; prazo **exatamente `D 00:00`** → `expiry_date = D-1` (o último instante válido é `D-1 23:59:59,999999`); sem isso o legado enxergaria um dia a mais.
- O sentido é **exclusivo**: com `expires_at`, o recipiente vence **no** instante `expires_at`, não depois. Vale o mesmo para a leitura legada e a nova. A validade só com data continua como hoje (até o fim do dia).
- A coerência `expiry_date = projeção(expires_at)` é garantida por **gatilho** (precisa do fuso da linha, que não é imutável para CHECK) e por teste nos limites `23:59:59,999999`, `00:00:00`, `00:00:00,000001`, mudança de data civil e **fusos diferentes, inclusive um com horário de verão**. Quem decide "vencido" usa `container_deadline`, nunca `expiry_date`.
- Ordenação e paginação de `list_containers` (por `expiry_date`, `id`) precisam desempatar por prazo efetivo quando houver hora: ponto da M1b, **depois de combinar com a Fatia E**.

### 3.4 Dados e operações com vários recipientes (ajuste 4)

Todos aditivos; nenhuma coluna existente muda de tipo; tabelas históricas continuam **append-only**.

```text
containers.expires_at           timestamptz null  -- fim exclusivo da validade quando há hora; nulo no legado
containers.first_opened_at      timestamptz null  -- hora real da primeira abertura, herdada pelos derivados
containers.expiry_calc_id       uuid null         -- FK composta para o cálculo que originou o prazo
expiry_calculations (append-only, RLS por conjunto, sem escrita direta; uma linha por OPERAÇÃO)
  id, organization_id, establishment_id, operation_kind, operation_intent_id (único por empresa),
  rule_id null, rule_version_id null, resolved_from ('product'|'category'|'general'|null),
  rule_kind null, mode null, engine_state ('on'|'off'), basis_at, decided_at,
  manufacturer_limit_hours null, ceiling_expires_at null, computed_expires_at null,
  final_expires_at, outcome ('rule'|'capped_by_source'|'inherited'|'manual_no_rule'|'shortened'|'manual_reference'),
  shortening_reason null, decided_by, created_at
expiry_calculation_items (append-only; uma linha por RECIPIENTE resultante)
  calculation_id, container_id, position, final_expires_at, role ('derived'|'remainder'|'integral')
  unique (calculation_id, container_id)
```

- **Atomicidade:** o cálculo e todos os itens são gravados **na mesma transação** da operação (`handle_container` cria de 1 a 21 recipientes mais a sobra). Uma verificação adiada (constraint trigger no fim da transação) exige que, quando o motor esteve ligado, **todo recipiente criado tenha item** e que o prazo gravado no recipiente seja o do item. Falha em qualquer parte desfaz tudo.
- **Rastreabilidade:** `containers.expiry_calc_id` aponta o cálculo; o item liga o recipiente; o cálculo guarda a versão da regra, o motivo e quem decidiu.
- **Idempotência:** `operation_intent_id` é único por empresa; o reenvio devolve a **mesma** operação e o **mesmo** cálculo com os mesmos itens, sem recalcular (a regra pode ter mudado), com o padrão 23505 "Identificador já utilizado com outros dados." quando os dados divergem. A sobra e as porções usam os `intent_id` derivados já existentes.
- **Anular:** anular a operação (D-032/D-040) **não apaga** cálculo nem itens; a origem volta com o prazo dela; uma nova operação gera **novo** cálculo (novo `intent_id`) a partir da nova hora real.
- Todos os derivados de uma mesma abertura ou porcionamento têm o **mesmo** prazo; o item permite registrar prazos diferentes no futuro sem mudar o modelo.

### 3.5 Ativação segura por operação; desativar não prolonga (ajustes 2 e 3; D4)

```text
establishment_settings.expiry_engine_enabled  boolean not null default false      -- chave geral da unidade (D4)
expiry_engine_operations (catálogo, escrito só por migração, nunca por tela)
  operation_kind ('production'|'opening'|'freezing'|'thawing'), status ('not_implemented'|'shadow'|'ready')
expiry_engine_activations (append-only: ligar/desligar por unidade e por operação, com quem, quando e intent)
```

- Uma operação só usa o motor se **todas** valerem: chave geral ligada na unidade; ativação ligada para **aquela operação**; catálogo `ready` para ela; regra vigente resolvida. **Nenhuma chave habilita fluxo incompleto:** `ready` só é gravado pela migração da fatia que **termina** a operação (escrita, tela, etiqueta, QR, leitores já religados na M1b e testes). Ligar uma operação `not_implemented` ou `shadow` é **recusado pelo banco**.
- Ligar e desligar é ato do proprietário, com `intent_id`, auditado em histórico append-only (padrão `entity_changes`), **depois** da liberação técnica de pelo menos uma regra da operação.
- **Desativar nunca prolonga nem altera o histórico:** a chave governa **só operações novas**. `container_deadline` lê `expires_at` gravado e **não consulta a chave**; `expiry_calculations`, itens e ativações nunca são alterados nem apagados; desligar não reavalia nada. Operações novas, com a chave desligada, voltam ao manual **mantendo o teto** da origem com hora. Religar não recalcula recipientes existentes.
- **T-DESATIVAR (obrigatório):** liga, calcula, desliga, religa, publica nova versão e prova que `container_deadline`, `expires_at`, `expiry_calc_id` e as linhas de cálculo de todo recipiente existente ficam **idênticos** byte a byte; e que uma unidade com a chave desligada executa cada operação **igual à de hoje**.

### 3.6 Etiqueta e QR (D5)

Etiqueta e QR mostram **data e hora** só quando o recipiente tem `expires_at`; sem hora, só a data, como hoje. O fuso é o da unidade. O QR, para usuário autorizado, traz regra, versão, motivo (`capped_by_source`, `shortened`) e quem liberou. Textos sem afirmar conformidade (teste 16). A hora na etiqueta é a da M2 (primeira operação com hora); a etiqueta impressa **não muda** antes disso.

### 3.7 Prévia, concorrência e vigência (ajuste 8)

- `preview_expiry(...)` (só leitura) devolve o cálculo e um **comprovante** (token) com: `rule_version_id`, `resolved_from`, categoria do produto lida, `basis_at` informado, `final_expires_at`, `ceiling_expires_at`, estado e versão da ativação, e o `decided_at` da prévia.
- **No registro, o banco recalcula** (nunca confia na prévia). Ordem: (1) bloqueia, em ordem fixa para evitar impasse, a origem (`for update`), o produto (`for share`) e as regras candidatas produto/categoria/geral (`for share`); (2) toma `decided_at`; (3) resolve a regra e calcula; (4) compara com o comprovante: **versão, regra, instante final e teto devem ser iguais**; se algo diferir, **recusa** com `expiry_preview_stale` e devolve a prévia nova para nova confirmação. Não há aceitação silenciosa de prazo diferente do confirmado.
- **Criação concorrente de regra mais específica:** `for share` só protege regras que **já existem**; uma regra de produto ou de categoria criada durante o registro não tem linha para bloquear. A M1a acrescenta às funções de criação e de liberação (D-084) um **bloqueio consultivo exclusivo** por `(empresa, escopo e chave, evento, condição)`, e o registro toma o **compartilhado** das três chaves candidatas (produto, categoria, geral), em ordem fixa, antes de resolver. Assim, ou a regra nova é confirmada antes (e a prévia anterior fica desatualizada), ou depois (e sua vigência futura não vale o `decided_at`). Teste com duas sessões reais: criar e liberar regra de produto durante o registro que resolveria para a de categoria.
- **Liberação concorrente:** a liberação de versão já toma a regra `for update`; o registro, `for share`. Ou a liberação acontece antes (e a prévia fica desatualizada, se mudou o resultado) ou depois (a versão futura não vale `decided_at`). `effective_from` igual a `decided_at` **vale** (vigente em `>=`), como na D-084.
- **Categoria do produto:** a alteração de categoria bloqueia o produto `for update`; o registro o lê `for share`. Se a categoria mudou entre prévia e registro e a regra resolvida difere, o resultado difere e a prévia é recusada. A regra de uma categoria nunca é aplicada a produto cuja categoria mudou depois da prévia sem nova confirmação.
- **Hora da operação:** `basis_at` vem do cliente (a hora real escolhida, dentro da janela de registro atual) e entra no comprovante; o servidor não a substitui por `now()`, e ocorrência tardia segue D-031.
- Testes com **duas sessões reais** (como no #128): criar regra mais específica durante o registro; liberar versão durante o registro; mudar categoria durante o registro; dois registros com o mesmo `intent_id`; anular durante o registro; prévia velha.

### 3.8 Fatia E e funções compartilhadas (ajuste 7; D9)

A M1 original religava `list_containers`, `container_expiry_summary`, `find_operation` e a projeção de saldo ao novo prazo; são as funções que a Fatia E também altera. Revisão:

- **M1a (aditiva):** tabelas, `container_deadline`, `compute_expiry`, `preview_expiry`, catálogo e ativação. **Não altera nenhuma função de fluxo nem de leitura compartilhada**; só acrescenta o bloqueio de §3.7 às funções de **regras da D-084** (criar e liberar), que a Fatia E não toca; a equivalência com o legado é provada por teste que compara `container_deadline` com o predicado atual sobre os dados de teste, **sem** religar leitor. Não há sobreposição com a Fatia E. **Testes obrigatórios da M1a (08/12/2026, revisão de luis):** (1) `fixed_duration` respeita o limite do fabricante quando aplicável; (2) fusos com **meia-noite inexistente** (salto à meia-noite, por exemplo `America/Sao_Paulo` em 2018, `America/Havana`, `America/Asuncion`) e com **meia-noite ou hora anterior repetida** (fim do horário de verão à meia-noite, por exemplo `America/Sao_Paulo` em 2019-02-17), verificando **por teste** se `container_deadline` e a projeção de `expiry_date` preservam a semântica legada (último instante válido ainda na data, primeiro instante inválido já na seguinte); se a fórmula falhar em algum caso, a M1a registra o caso e propõe a correção antes de seguir; (3) a criação concorrente de regra mais específica (§3.7).
- **M1b (religar leitores):** troca o predicado nos leitores. Só começa **depois de combinar com luis e o Codex** a ordem com a Fatia E (cada função é recriada **inteira** por quem tocar nela primeiro; a outra parte rebaseia). Enquanto a M1b não termina, o catálogo **não** aceita `ready` (§3.5): nenhum recipiente com hora pode existir antes de todo leitor o entender. É a trava que impede o desencontro.
- M3 (`handle_container`) só depois de a Fatia E estabilizar essa função.

## 4. Fatias (cada uma em PR rascunho, SHA para revisão, migração só pelo D-081 com autorização)

| Fatia                           | Escopo                                                                                                                                                                                                                                                                                                                                            | Muda comportamento?          | Estado                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------- |
| **M0 — Rede de segurança**      | Inventário das funções, telas e etiquetas que usam validade; **testes de regressão do comportamento atual** (limite do dia, fusos, recusa de consumo vencido, tetos, ordenação, contagens, porcionamento, anulação) e guarda que falha se surgir leitor de validade não inventariado                                                              | **Não** (só testes e docs)   | **Autorizada**                   |
| **M1a — Motor aditivo**         | §3.4 e §3.5 sem alterar função existente; `compute_expiry`, `preview_expiry`, `container_deadline`; equivalência provada                                                                                                                                                                                                                          | Não                          | Depende de autorização           |
| **M1b — Leitores**              | Religar os leitores a `container_deadline`; ordem e paginação com hora                                                                                                                                                                                                                                                                            | Não (equivalência provada)   | Depois de combinar com a Fatia E |
| **M2 — Produção**               | `register_production` com o motor; prévia e confirmação; etiqueta com hora; T3 resolvido (D7)                                                                                                                                                                                                                                                     | Só com ativação por operação | Bloqueada por T3                 |
| **M3 — Abertura e consumo**     | `handle_container` em `sealed → opened`; **D6**: consumo total fechado encerra o saldo sem abrir; consumo parcial com abertura física = abertura + consumo na **mesma transação** (uma operação composta, um `intent_id`), calculando a validade do restante; o **lacrado** mantém a validade original; porcionar aberto herda; `first_opened_at` | Só com ativação por operação | Depois da Fatia E                |
| **M4 — Recebimento**            | **Sem motor (D8):** o recebimento segue com a validade do fornecedor ou fabricante. Só se registra a hora se o fornecedor a informar e a M1b já estiver pronta; fora do caminho crítico                                                                                                                                                           | Não                          | Retirada do caminho              |
| **M5 — Congelar e descongelar** | Novos tipos de manipulação, teto obrigatório, recongelar recusado (P7)                                                                                                                                                                                                                                                                            | Só com ativação por operação | —                                |
| **M6 — Exceções e indicadores** | Encurtar com justificativa, política sem regra por unidade (P4), indicadores de itens sem regra e limitados pelo teto                                                                                                                                                                                                                             | Só com ativação por operação | —                                |
| **Reavaliação (V7b)**           | Fatia própria **depois** da M3 (§5); pede desenho e autorização à parte                                                                                                                                                                                                                                                                           | —                            | Fora                             |

Ordem: M0 → M1a → M1b → M2 → M3 → M5 → M6. A M1a e a M1b separam o risco aditivo do risco de leitura compartilhada.

### Detalhe da D6 (consumo e abertura)

- **Total de recipiente fechado:** o consumo encerra o saldo (`apply_stock_exit` como hoje); **não** gera abertura nem validade nova.
- **Parcial que implique abertura física:** uma operação composta registra **abertura** (com cálculo e itens) **e** consumo juntos; se qualquer parte falhar, nada é gravado. Reenvio com o mesmo `intent_id` devolve o resultado inteiro.
- **Lacrado:** a quantidade que continua fechada mantém **a validade original**; só o recipiente efetivamente aberto recebe a validade calculada. **Decidido por luis (08/12/2026):** a distinção física entre quantidades abertas e lacradas será decidida **na M3**; o ponto é como a tela separa "aberto" de "lacrado" quando o recipiente tem várias unidades (hoje o modelo trata o recipiente como uma peça; a sobra fechada é `remainder`/`portion` da D-050).
- **Primeira abertura:** só ela calcula; consumos posteriores reduzem o saldo; a hora-base é a hora real da abertura (A1 a A8 de 06/12).

## 5. Reavaliação (contemplada, não implementada)

O desenho **não bloqueia nem antecipa** a V7b e deixa estes pontos:

- `container_deadline` é o **único** lugar que passará a considerar a revisão vigente; `containers` segue append-only (a revisão virá em `container_expiry_reviews`, §9.5 do #117). A chave de ativação **não** governa revisões já feitas (princípio 8).
- `first_opened_at` (herdado por todo derivado) e `expiry_calculations.rule_version_id` guardam a **abertura original** e a **versão que a autorizou**, base do limite máximo desde a primeira abertura (R2) e da herança por porções (R6, A3). Itens do cálculo ligam cada porção à abertura.
- Porcionar, transferir e reimprimir **herdam** `first_opened_at` e `expires_at`.
- Novos campos de regra (`review_allowed`, intervalo, `max_validity`, `max_reviews`, referência técnica) entram **só em versões novas** e só com liberação técnica (R1, R8, P10); a reavaliação segue **só por regra de produto**, nunca por categoria inteira. O teto de uma revisão é calculado contra `first_opened_at`, não contra a data atual.
- "Revisão pendente" e o QR com o número da revisão (R5, R7) são **leitura** sobre `container_deadline` e as revisões.
- Enquanto a reavaliação não existe, **nenhum caminho** estende um prazo: nem o motor, nem a desativação, nem a anulação seguida de nova operação (a origem mantém o prazo dela).

## 6. Testes e critérios de aceite (por fatia, além da bateria completa)

- **M0:** o comportamento atual caracterizado e fixado em teste **antes** de qualquer mudança (ver o inventário); a guarda lista as funções que leem validade e falha se surgir ou sumir uma sem atualizar o inventário.
- **Equivalência com o legado (M1a/M1b):** contagem de vencidos, ordem das listas, saldo e painel idênticos; `container_deadline(legado)` igual à regra de hoje nos limites (`23:59:59`, `00:00:00`), em fusos diferentes e com horário de verão.
- **Cálculo:** nunca maior que a origem (com hora) nem que o prazo do fabricante; 48 h = 2 dias; mudança de versão no `effective_from` exato; regra aposentada; versão futura ignorada; mesma entrada, mesmo resultado; `manufacturer_limit_required` sem fallback; fora da faixa recusado.
- **Tipo × modo:** matriz completa (inclui combinação inválida recusada e "encurtar sim, alongar não", com justificativa).
- **Projeção (ajuste 9):** `expires_at` em `D 00:00` projeta `D-1`; `D 14:00` projeta `D`; coerência garantida por gatilho.
- **T-DESATIVAR** (§3.5) e **ativação por operação**: ligar operação não pronta é recusado.
- **Vários recipientes:** 1, 2, 21 porções e sobra, todos com item; falha no meio desfaz tudo; reenvio idempotente; dados divergentes dão 23505.
- **Prévia (§3.7):** versão liberada, categoria alterada, prévia velha, mesma `intent_id` em paralelo, anulação concorrente.
- **Sem retroatividade:** nova versão não altera `expires_at` nem `expiry_calc_id` de recipiente existente.
- **Isolamento:** regra e cálculo de uma empresa nunca resolvem a operação de outra; `validate-isolation.mjs` ganha `expiry_calculations`, itens, catálogo e ativações (só por função), com `--esquema-anterior-d085`.
- **Interface:** prévia igual ao banco, mensagem de recusa quando divergem, hora só quando existe, textos pelo teste 16, celular e tablet.
- **Hospedado:** migrações aditivas, testadas em bancos **descartáveis**, pré-validação e aplicação só pelo D-081 com autorização.

## 7. Reconciliação com as decisões do #117 (ajuste 10)

| Item do #117                                                                      | Situação nesta versão                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0** (alterar D-021, D-043, D-049/D-050/D-052 e o `AGENTS.md` só onde há regra) | Adotada com a trava do §3.5: o texto antigo só deixa de valer **para a operação ativada, na unidade, com regra liberada**; sem isso nada muda. Antes da M2, um **adendo textual** lista as frases superadas, para luis aprovar; `AGENTS.md` não muda antes disso           |
| **P2** precedência e **P2b** versão no registro                                   | D2 e D1: mais específica vence, com os limites; versão vigente em `decided_at`, cálculo pela hora real                                                                                                                                                                     |
| **P3** modo na versão                                                             | Mantido; agora separado do tipo (ajuste 6)                                                                                                                                                                                                                                 |
| **P4** sem regra                                                                  | D3: manual por ora; bloqueio ou "manual com permissão" por unidade só na M6                                                                                                                                                                                                |
| **P6** exceções: só encurtar, com justificativa; alongar nunca                    | Mantida: `confirm` permite encurtar com justificativa (visível ao proprietário e a quem tiver `expiry_override`); o motor e a desativação nunca alongam; prorrogar só pela reavaliação                                                                                     |
| **P7** congelar e descongelar                                                     | Novo recipiente e etiqueta; recongelar descongelado recusado (M5)                                                                                                                                                                                                          |
| **P8, P9, P10, P11**                                                              | D5; vocabulário "liberada para uso" (sem "aprovada"); liberação técnica por quem tem a capacidade; legado sem preenchimento retroativo de `expires_at`                                                                                                                     |
| **T3**                                                                            | D7: bloqueia a M2                                                                                                                                                                                                                                                          |
| **T9** (uso até o instante exato, ou por dia)                                     | Com hora, a validade é **exclusiva no instante**; sem hora, vale até o fim do dia. **Decidido por luis (08/12/2026):** com hora, vence **no instante** registrado; só com data, vale até o fim do dia. **Confirmar tecnicamente** (com a RT) antes da ativação operacional |
| **Primeira abertura** (A1 a A8, RG-AB-1 a 11)                                     | D6 e M3: só a primeira abertura calcula; consumos posteriores reduzem saldo; sobra fechada mantém a validade original; hora-base real                                                                                                                                      |
| **Reavaliação** (R1 a R8, RV-1 a RV-20)                                           | §5: pontos de extensão preservados; fatia própria; só por regra de produto; limite desde a primeira abertura                                                                                                                                                               |
| **P-ORD** (ordem com a Fatia E)                                                   | D9 e §3.8                                                                                                                                                                                                                                                                  |

## 8. Riscos e mitigações

| Risco                                                                     | Mitigação                                                                                                             |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Reescrever `handle_container` e `receive_batch` por substituição de texto | Recriar a função **inteira** em migração nova, com teste de equivalência do corpo antigo; nunca regex sobre definição |
| Mudar "vencido" em vários lugares e esquecer um                           | Inventário e guarda da M0; catálogo só aceita `ready` depois da M1b                                                   |
| Efeito no piloto sem querer                                               | Chave geral desligada, ativação por operação e catálogo `ready`; desativar não altera o já calculado                  |
| Conflito com a Fatia E                                                    | M1a aditiva; M1b e M3 só depois de combinar a ordem                                                                   |
| Prazo com hora ultrapassando a origem por comparar só datas               | Verificação por instante; teste nos limites                                                                           |
| Confundir prazo calculado com prazo sanitário                             | Linguagem de P9; nenhuma tela afirma conformidade                                                                     |
| Ordem de migração no hospedado                                            | Migrações aditivas e independentes por fatia; validação de isolamento declara o esquema esperado                      |

## 9. Fora deste plano

Implementação além da M0, migração, alteração de fluxo, ativação do motor, reavaliação, congelamento com prorrogação (P-EXT), controle de temperatura de equipamento e qualquer texto de conformidade sanitária. Cada uma exige decisão e autorização de luis.
