# Validade automática: decisões vigentes e desenho da primeira fatia (cadastro de regras)

> **Situação (06/12/2026):** documento de **planejamento**, no PR rascunho #117 (só documentação). Reconcilia o [plano](PLANO_VALIDADE_AUTOMATICA.md), as [decisões P0–P11](PLANO_VALIDADE_AUTOMATICA_DECISOES.md) e as [fontes](PLANO_VALIDADE_AUTOMATICA_FONTES.md) com as decisões que luis adotou em 05/12/2026 (22:51, horário de Brasília). **Em caso de conflito entre documentos, vale este.** Nenhum código, migração, workflow ou banco hospedado foi tocado. **A implementação da primeira fatia só começa depois da revisão deste desenho** (pedido de luis: apresentar o desenho antes de implementar), em branch e PR próprios.
>
> **Sem prazos no sistema.** Nenhum prazo entra em código, seed, fixture de produção ou migração. Prazos são regras do estabelecimento piloto, cadastradas por ele depois desta fatia e sujeitas à liberação técnica. Nada aqui afirma conformidade sanitária.

Base: `main` `65b649e` (06/12/2026; D-082 mesclada e aceita; próximo número livre na `main`: **D-083**, ver §6).

## 1. Decisões vigentes (adotadas por luis em 05/12/2026)

| ID | Decisão | Observação |
|---|---|---|
| P1 | Regras gerais por empresa, evento e conservação; regras por categoria da D-082; regras específicas por produto. Arquitetura preparada para particularidades por unidade, **sem implementar** essa complexidade agora | Substitui a tabela `product_categories` do plano original: a categoria já existe (D-082) |
| P3 | Modo configurado em **cada versão** da regra: manual com referência, automático com confirmação, automático obrigatório | Nesta fatia o modo só é gravado; não tem efeito |
| P9 | Vocabulário: "Liberada para uso", "Vigente", "Liberação técnica". O sistema **não se apresenta como certificador sanitário** | Teste 16 continua valendo |
| P10 | Nome do responsável técnico e referência do documento técnico **obrigatórios** na liberação; registro profissional **opcional**; preservar autoria, data, horário e versão | A liberação é **declaração registrada pelo proprietário**; não é assinatura direta da RT e a tela não pode sugerir isso |
| P12 | Conservação: ambiente, refrigerado, congelado | Sem manutenção a quente |
| P13 | Na primeira versão o prazo considera as condições reais de conservação definidas pelo responsável técnico | Controle de temperatura de equipamento fica para etapa posterior |
| P14 | Regra geral por **operação e conservação** | Nível entre a categoria e "sem regra" |
| P15 | Tipo de regra que **respeita a validade aplicável do fabricante após abertura**, sem presumir que seja igual à validade original | Ver §3.2: não é "manter a validade de origem" |
| Categoria | **Pastosos/doces**, nova, reaproveitando a estrutura da D-082, de forma **aditiva** (sem alterar classificações existentes) | Entra na primeira fatia (§3.1) |
| Escopo | Prazos **exclusivos do estabelecimento piloto**, sujeitos à liberação técnica; nenhum modelo para outros clientes | |
| Contagem | Produtos abertos: a partir da **hora real da abertura**, em tempo decorrido (T2 = `elapsed`); produções: horário-base conforme decisão técnica (T3, pendente) | |
| Regras fundamentais | Respeitar instruções do fabricante e limites sanitários aplicáveis; **nunca ultrapassar a validade de origem aplicável**; **recongelar descongelado é bloqueado**; porcionar, transferir, trocar recipiente e reimprimir **não renovam** a validade; **nenhum recálculo retroativo**; regras novas **não modificam recipientes existentes** | Fecham P11 e reforçam P7 |
| Processo | Primeira fatia = só cadastro e gerenciamento de regras, **sem efeito nos fluxos**; migrações aditivas, testadas em bancos descartáveis; hospedado só pelo D-081 com autorização específica; rascunho, sem merge nem deploy; SHA final para revisão independente | |

## 2. O que continua pendente

| Item | Natureza | Situação |
|---|---|---|
| P0 (alcance sobre as decisões atuais) | luis | Pendente; só importa a partir da V4 (motor). Recomendação anterior mantida para discussão |
| P2 (precedência: mais específica vence) | luis | Pendente. P14 pressupõe produto > categoria > geral, mas luis não confirmou; só importa quando o motor existir. O **teto na validade de origem** já está decidido |
| P4 (sem regra: manual, bloquear) | luis | Pendente; sem efeito nesta fatia |
| P5 (permissões e dupla checagem) | luis | Pendente. Nesta fatia **só o proprietário** cadastra e libera, sem tabela de capacidades (§5.3) |
| P6 (exceções na operação), P7 (mecânica de congelar/descongelar), P8 (hora na etiqueta/QR) | luis (P7 e P6 mistas) | Pendentes; só importam a partir da V5. O bloqueio de recongelar já está decidido |
| T1–T10 (RT) | RT | Pendentes, em especial T1 (prazos), T3 (horário-base da produção), T4 (descongelar) |
| Validação técnica dos prazos informados para o piloto | RT | Pendente. Em particular **30 dias para seco aberto**: não consta nos itens lidos da norma gaúcha e não é prazo legal universal ([Fontes §6](PLANO_VALIDADE_AUTOMATICA_FONTES.md)) |
| Reavaliação de validade (§9): R1 a R8 e ajustes **decididos**; falta definir quem suspende, janela preventiva, QR exato | luis / RT | **Fora da primeira fatia**; depende da V4; só documental |
| Consumo de recipiente **fechado** com o motor ativo (permitir sem abrir, ou exigir a abertura) | luis | Pendente (§8.3). Não afeta a primeira fatia |
| P-LIM (limites de entrada) | mista | Os limites só recusam erro de digitação e **não são prazo sanitário**; valores a definir (§5.2) |
| Q10 (RT do piloto), retenção, teste físico de impressão | luis/RT | Pendentes, fora desta fatia |
| Número da decisão `D-` desta fatia | luis | Ver §6 |

## 3. Reconciliação dos documentos antigos

### 3.1 Substituições

| Texto antigo | Onde | Passa a valer |
|---|---|---|
| "Nenhuma decisão foi tomada"; "próxima livre D-082" | cabeçalhos do plano, das decisões e das fontes | Decisões da §1; próxima livre D-083 |
| Tabela `product_categories` e `products.category_id` (§6.1 e V1 do plano) | plano | **Superada**: a categoria é `products.category`, lista fechada da D-082. Nada de categorias por empresa nesta fatia |
| Etapas V1 (categorias), V2 (permissões) e V3 (regras) | plano §15 | Fundidas em uma **primeira fatia "Regras de validade (cadastro)"**, sem tabela de capacidades. O motor (antes V4) e as demais etapas seguem como estavam, **sem aprovação** |
| `membership_capabilities` | plano §6.2 e §10.3 | **Adiada** até P5 ser decidida |
| Tipo "manter a validade de origem" (P15 como lançada em 05/12) | decisões | Trocado por "validade do fabricante após aberto" (§3.2) |
| Modo `manual_hint` | plano §6.3 | Nome final: `manual_reference` (manual com referência) |
| `day_counting in ('elapsed','calendar_end_of_day')` | plano §6.3 | Só `elapsed` nesta fatia (decidido); a coluna fica para extensão futura |
| Categorias da empresa e M3 (unidade) | decisões | P1 decidida: arquitetura pronta, sem implementar (§5.1, coluna `establishment_id`) |
| "Os prazos informados por luis entram como modelo" | decisões 05/12 | **Não entram**: nenhum valor em código, seed ou migração; o piloto os cadastra |

### 3.2 Três grupos de regra e a validade do fabricante

A [Portaria SES/RS 799/2023 (itens 9.8, 9.9, 10.09 a 10.11)](PLANO_VALIDADE_AUTOMATICA_FONTES.md) leva a distinguir:

1. **Industrializado aberto** (evento `opening`): a base lida é a validade após aberto **indicada pelo fabricante** (9.9). A regra pode ser *"seguir o fabricante"* (P15) ou um prazo próprio do estabelecimento, **sempre limitado pelo que o fabricante indica**.
2. **Pré-preparado ou preparado pelo estabelecimento** (evento `production`): a norma lida traz teto de 3 dias refrigerado (5 °C ou menos) e 90 dias congelado (−18 °C ou menos). O sistema não registra temperatura de equipamento (P13); a RT escolhe o prazo sabendo disso.
3. **Sem condição especial na rotulagem** (9.8): a norma lida não fixa prazo após aberto. Qualquer prazo é do estabelecimento, com validação técnica.

Consequência para o desenho: o **evento já separa** industrializado aberto (`opening`) de preparação própria (`production`); não é preciso outra coluna. O tipo de regra `follow_manufacturer` é distinto de um prazo fixo, e na futura operação o prazo do fabricante após aberto será **informado por quem abre** (não se presume igual à validade original; a validade de origem continua sendo o teto). Esse comportamento só é construído na V5/V6.

## 4. Escopo da primeira fatia

**Entra:**

- Categoria **Pastosos/doces** na lista da D-082 (aditivo).
- Cadastro de regras, versões e liberações, com aposentadoria e histórico, e tela **Cadastros › Regras de validade** (só proprietário), com lacunas visíveis (o que não tem regra).

**Não entra (e testes garantem):**

- Motor de cálculo, `compute_expiry`, `preview_expiry`, `expires_at`, `expiry_calculations`.
- Qualquer mudança em `receive_batch`/recebimento, `handle_container`, `register_production`, porcionamento, mudança de local, etiqueta, QR, lista e vencimentos.
- Tabela de capacidades, dupla checagem, exceções, política sem regra, congelar/descongelar.
- Seed, valor padrão, modelo de prazos, regra pré-cadastrada.
- Particularidade por unidade (só a coluna reservada, §5.1).

## 5. Desenho final de banco, permissões e versionamento

Nomes em inglês no banco, rótulos em português na tela. Tipos e restrições abaixo são o desenho a revisar; a implementação segue o padrão da D-082 e da D-080 (`security definer`, `search_path = ''`, `revoke` + `grant` explícitos, RLS por `private.member_organizations()`, histórico protegido por `assert_history_protected`).

### 5.1 Tabelas (três, todas novas)

```text
expiry_rules                      -- identidade estável da regra
  id uuid pk
  organization_id uuid not null (FK organizations)
  establishment_id uuid null    -- RESERVADA para particularidade por unidade; CHECK (establishment_id is null) nesta fatia
  scope text not null           -- 'general' | 'category' | 'product'
  category text null            -- valor da lista D-082, obrigatório se scope='category'
  product_id uuid null          -- obrigatório se scope='product' (FK composta por empresa)
  event text not null           -- 'opening' | 'production' | 'freezing' | 'thawing'
  storage_condition text not null -- 'ambient' | 'refrigerated' | 'frozen'  (conservação resultante)
  created_by uuid, created_at timestamptz
  retired_at, retired_by, retired_reason  (nulos até aposentar)
  único (organization_id, scope, category, product_id, event, storage_condition) entre as não aposentadas
  CHECK de coerência: scope x category/product_id (exatamente o campo do escopo preenchido)

expiry_rule_versions              -- conteúdo imutável; versão = rascunho até ser liberada
  id uuid pk, organization_id, rule_id (FK composta), version int (1,2,3…, único por regra)
  kind text not null            -- 'fixed_duration' | 'follow_manufacturer'
  duration_value int null, duration_unit text null  -- 'hours' | 'days'; obrigatórios só em fixed_duration
  day_counting text null        -- só 'elapsed' nesta fatia; obrigatório quando unit='days'
  mode text not null            -- 'manual_reference' | 'confirm' | 'mandatory'
  technical_source_kind text, technical_source_reference text (1..300)  -- ver nota
  note text null, created_by, created_at

expiry_rule_releases              -- liberação técnica; no máximo uma por versão
  id uuid pk, organization_id, rule_version_id (FK composta, único)
  technical_responsible_name text not null (1..120)
  technical_reference text not null (1..300)            -- documento técnico (POP, manual, instrução)
  professional_registration text null (1..60)           -- opcional; dado pessoal, só para o proprietário/quem libera
  declaration_kind text not null default 'owner_declaration'  -- fixo; ver abaixo
  released_by uuid not null, released_at timestamptz not null default now()
  effective_from timestamptz not null  -- >= released_at (nunca no passado)
```

- **Nota sobre `technical_source_*` na versão e `technical_reference` na liberação:** a versão guarda a origem que quem cadastrou invocou; a liberação guarda a referência de **quem responde tecnicamente**, obrigatória. Se a revisão achar redundante, a origem da versão pode ser removida sem afetar o resto.
- `declaration_kind = 'owner_declaration'` torna explícito, no dado e na tela, que a liberação é a **declaração do proprietário** com o nome e a referência informados; **não é assinatura da RT**. Uma futura assinatura direta (conta da RT) seria outro valor, em decisão própria.
- **Vigente** = a versão liberada com maior `effective_from` já alcançado, de regra não aposentada. A liberação de uma versão nova faz a anterior deixar de ser vigente a partir de `effective_from` (sem sobreposição). **Rascunho** = versão sem liberação.
- Versões e liberações **nunca** são alteradas nem apagadas (gatilho `assert_history_protected`, igual ao histórico existente). Corrigir uma versão = criar a seguinte. A aposentadoria só preenche os campos `retired_*` da regra por função própria e não apaga nada.
- **Nenhum prazo é inserido pela migração**: as três tabelas nascem vazias (T-SEM-PADRAO).
- Limites de entrada (P-LIM): `hours` de 1 a 2160 e `days` de 1 a 365 como **valores a confirmar**; só recusam erro de digitação, sem caráter sanitário.
- Particularidade por unidade (P1): a coluna `establishment_id` já existe e é obrigatoriamente nula por um `CHECK`. Habilitar unidades depois é **remover o CHECK e ampliar a unicidade** numa migração aditiva, sem tocar nas regras existentes.

### 5.2 Funções (todas `security definer`, só chamáveis por autenticado, com checagem interna)

| Função | O que faz | Quem |
|---|---|---|
| `create_expiry_rule(org, scope, category, product, event, storage)` | cria a regra (sem versão); recusa duplicada ativa, categoria fora da lista, produto de outra empresa | proprietário |
| `add_expiry_rule_version(org, rule, kind, duration…, mode, source…, note)` | cria a próxima versão (rascunho); valida coerência de `kind` e limites | proprietário |
| `release_expiry_rule_version(org, version, responsible_name, reference, registration, effective_from)` | grava a liberação; recusa se já liberada, se nome ou referência vazios, ou `effective_from` no passado | proprietário |
| `retire_expiry_rule(org, rule, reason)` | aposenta a regra (motivo obrigatório) | proprietário |
| `list_expiry_rules(org)` | leitura com versão vigente, rascunho e lacunas | membros da empresa (o registro profissional só aparece ao proprietário) |

### 5.3 Permissões

- **Nesta fatia: só o proprietário ativo da empresa** (`private.has_membership(org, true)`), igual à D-082. Membros comuns **leem** as regras (necessário para telas futuras), sem ver o registro profissional.
- **Sem `membership_capabilities` e sem dupla checagem**: dependem de P5. A mesma pessoa pode cadastrar e liberar, e isso fica registrado como declaração do proprietário.
- Nenhum acesso direto às tabelas: `revoke all` de `anon`/`authenticated`; leitura por função ou por `select` com RLS apenas para membros da empresa; **nenhum `insert/update/delete` direto**.
- Isolamento: toda tabela com `organization_id`, FKs compostas por empresa, RLS por conjunto de empresas, nenhuma tabela nova sem RLS.

### 5.4 Auditoria

Cada criação, versão, liberação e aposentadoria grava autor e instante nas próprias tabelas (append-only). A integração com a área **Histórico** (D-079) e o CSV entra na própria fatia **se** o padrão de `entity_changes` comportar o novo tipo de entidade sem alterar o contrato atual; senão, fica registrada como pendência para a fatia seguinte. A decisão será anotada no registro da tarefa.

### 5.5 Categoria Pastosos/doces (aditivo)

- Valor novo na lista fechada de `products.category` e de `set_product_category` (o identificador exato, por exemplo `pastosos_doces`, e o rótulo "Pastosos/doces" seguem o padrão dos 13 existentes), por **migração própria** que troca o `CHECK` mantendo os 13 valores atuais. Produtos já classificados **não mudam**; nenhum produto é reclassificado automaticamente.
- Mudança correspondente na lista da interface e no ícone do cartão (padrão da D-082) e teste de que os 13 antigos continuam aceitos e inalterados.
- Reversão documentada no próprio arquivo, como na D-082.

### 5.6 Interface (Cadastros › Regras de validade)

- Só o proprietário vê e edita; os demais não veem o item.
- Lista por regra: alvo (geral, categoria, produto), evento, conservação, **Vigente** (com data de início), rascunho se houver, **Liberada para uso** por, **Liberação técnica** (nome, referência), número da versão, modo.
- Lacunas: categorias e eventos sem regra, **sem sugerir prazo**.
- Texto fixo na tela de liberação: "Declaração registrada pelo proprietário. Não é assinatura da responsável técnica." (a redação final passa pelo teste 16).
- Na tela, **o modo fica gravado, mas esta fatia não altera nenhuma operação**: aviso visível "Regras cadastradas ainda não afetam recebimento, abertura, produção ou porcionamento".
- Proibido na interface: citar norma ou órgão, "aprovada", "conforme", "certificado", "RDC", "Anvisa".

## 6. Critérios de aceite e testes

**Critérios de aceite (para luis):**

1. O proprietário cria, versiona, libera e aposenta regras; tudo com autor, data e hora.
2. Uma versão liberada não muda; corrigir exige nova versão; a vigente é a última liberada já em vigor.
3. A liberação exige nome do responsável e referência técnica; registro profissional é opcional; a tela e o dado deixam claro que é declaração do proprietário.
4. **Nenhuma operação muda**: recebimento, abertura, produção, porcionamento, local, etiqueta, QR, lista e vencimentos se comportam como na `main`.
5. A categoria Pastosos/doces existe e as classificações atuais ficam como estavam.
6. Nenhuma regra, prazo ou valor existe após `db reset` sem fixtures.
7. Outra empresa não vê, não cria nem referencia regras, produtos ou categorias de outra empresa.

**Testes:**

| Teste | Garante |
|---|---|
| T-SEM-PADRAO | as três tabelas têm `count(*) = 0` após o reset; nenhuma migração contém números de prazo de regra |
| T-NAO-EFEITO | as definições de `handle_container`, `register_production`, `receive_batch`, `move_container`, `container_balance` e `container_deadline` (quando existir) são **idênticas** às da `main`; `containers` e `batch_receipts` ganham **zero colunas**; pgTAP compara a definição ou o comportamento |
| T-RETRO | criar, versionar, liberar ou aposentar regra não altera nenhum recipiente nem lote existente |
| T-ISO | duas empresas: leitura cruzada negada, escrita com IDs de outra empresa negada, FK composta recusa mistura, produto de outra empresa recusado |
| Imutabilidade | `update`/`delete` em versões e liberações recusados por qualquer caminho |
| Vigência | sem sobreposição, `effective_from` no passado recusado, liberação duplicada recusada |
| Coerência | `scope` x `category`/`product_id`; `kind` x duração; limites; unicidade ativa; `establishment_id` obrigatoriamente nulo |
| Permissão | matriz owner/membro comum/outra empresa × função; membro comum não vê registro profissional |
| Categoria | 13 valores antigos aceitos e inalterados; novo valor aceito; valor inventado recusado; produtos existentes sem alteração |
| T-16 | todos os textos novos de tela e das mensagens do banco passam pela lista de expressões proibidas |
| Interface | testes de componente da tela; E2E do ciclo cadastro → versão → liberação → aposentadoria; lacunas |

Bateria inteira do repositório (`lint`, `typecheck`, `format`, `test`, `build`, pgTAP, integração, E2E) verde, em banco **descartável**.

## 7. Processo, conflitos e reservas

- **Conferido em 06/12/2026** (`main` `65b649e`; PRs abertos #98, #102, #112, #114, #116, #117, #118, #127; #111 não está mais aberto): nenhuma reserva do Codex toca `docs/PLANO_VALIDADE_AUTOMATICA*`. A implementação toca catálogo (D-082), uma migração nova, telas de Cadastros e testes; **antes de abrir a branch** repete-se a conferência de `IA_ATIVAS`, PRs e branches `codex/*`, em especial as que mexem em `src/features/catalog/*`, migrações de fornecedores (#98/#102) e a ordem de timestamps.
- **Migrações:** duas, aditivas e reversíveis antes do uso real: (1) lista de categorias; (2) tabelas e funções de regras. Aplicação no hospedado **só** pelo workflow D-081, com autorização específica de luis, **antes** de qualquer merge; nada disso é feito agora.
- **Decisão `D-`:** a próxima livre na `main` é D-083; o #127 (privacidade de fornecedores) a cita como proposta, sem reserva. Antes de gravar a decisão desta fatia, confirmar o número com luis para não colidir.
- **Branches e PRs:** o #117 permanece **só documental**. A implementação usa branch própria `claude/validade-regras-cadastro` e PR rascunho próprio, **sem merge nem deploy**, e termina com o SHA final para revisão independente. Sem subagentes e sem refatorações além do necessário.
- **Não interferir:** nenhum arquivo dos PRs do Codex é alterado; `IA_ATIVAS.md` só pelo PR de consolidação (#116).

## 8. Primeira abertura e consumos posteriores (critérios de luis, 06/12/2026)

Critérios adotados por luis em 05/12/2026 (23:00, horário de Brasília), para o **futuro motor** (etapa V6, abertura e fracionamento). **Nada disto é implementado na primeira fatia** (§4): ela só cadastra regras. Aqui ficam registrados como planejamento e como testes de regressão futuros.

### 8.1 Como é hoje (verificado em D-021, D-031, D-032/D-040 e `container_handlings`)

- **Abrir** é uma manipulação (`kind = 'opening'`): gera **um derivado** com ID e código curto novos e etiqueta de produto aberto, com `handled_at` (hora real) e validade informada por uma pessoa, nunca posterior à da origem (restrição do banco).
- A **sobra** da origem tem tratamento obrigatório: `sealed` (só se a origem é o recipiente integral e a pessoa confirma que o resto continua fechado), `discarded`, `portion` (só em porcionamento) ou `none`. A sobra que fica fechada **mantém a validade original**.
- **Retirar quantidade para uso é consumo**, não manipulação (D-021): um movimento de saldo, sem etiqueta nova e sem tocar a validade. Consumo total zera o saldo.
- **Porcionar aberto** hoje aceita validade informada menor ou igual à da origem; o plano já propõe que passe a **herdar** (§9.1).
- A hora usada na etiqueta é `handled_at`, separada de `created_at` (D-031, janela de 2 horas, ocorrência tardia).

### 8.2 Critérios, e como cada um se encaixa

| # | Critério de luis | Como fica no planejamento |
|---|---|---|
| A1 | Abrir um produto fechado para o primeiro consumo **calcula automaticamente** a validade do saldo restante | Evento `opening`: o motor calcula a validade do **derivado aberto** (o saldo que passa a existir aberto) pela regra vigente, a partir da hora real da abertura, sempre com teto na validade de origem. Só com regra liberada e modo automático; sem regra, comportamento atual (validade informada). Fica para a V6 |
| A2 | **Etiqueta do produto aberto** com data e hora da abertura e a nova validade | Etiqueta de produto aberto (D-044) passa a trazer **hora** da abertura e **hora** da validade quando houver (P8); a validade impressa é a gravada pelo banco, não a da tela |
| A3 | **Consumos posteriores só reduzem o saldo**, sem reiniciar nem prolongar | Consumo não chama o motor e não altera a validade nem a hora da abertura. Já é assim hoje; vira teste de regressão para que nenhuma fatia futura mude isso |
| A4 | **Consumo total encerra o saldo, sem nova etiqueta** | Saldo zerado encerra o recipiente; nenhuma etiqueta é gerada. Regressão do comportamento atual |
| A5 | **Porcionar produto já aberto herda** a validade vigente | `opened → opened`: cada porção recebe a validade e a hora de abertura **da origem**, nunca recalculadas; é o mesmo princípio de "não renova" (§9.2) |
| A6 | **Abertura parcial preserva a validade original** do que continua fechado | A sobra `sealed` na origem **mantém exatamente** `expiry_date` e `expires_at` de antes, sem recalcular; só o derivado aberto recebe o prazo da regra |
| A7 | O cálculo usa a **hora real da primeira abertura**, não a do registro | Base do cálculo = `handled_at` informado (D-031), nunca `created_at`; registro tardio continua só com justificativa e ocorrência. A hora da primeira abertura fica gravada e é herdada pelos derivados |
| A8 | **Preservar** rastreabilidade, saldo, auditoria e identidade dos recipientes | Nenhum recipiente muda de ID ou código; a conservação do saldo (D-037/D-038) e a anulação (D-040: a origem volta com a validade que tinha) seguem iguais; `handled_by` e histórico append-only intactos |

### 8.3 Pontos que dependem de decisão de luis ou da RT

- **"Aberto para o primeiro consumo" x consumo de recipiente fechado.** Hoje a pessoa pode registrar consumo direto de um recipiente que está fechado, sem manipulá-lo. Os critérios supõem que abrir é um ato registrado. Falta decidir se, com o motor ativo, o consumo de recipiente fechado continua permitido sem abertura (sem prazo novo), ou se passa a exigir a abertura antes. Não decidido; **não presumir**.
- **Abertura parcial de recipiente que não é o integral** (por exemplo, um derivado fechado de uma porção anterior): hoje a sobra fechada só é permitida na origem integral. Manter essa regra é a recomendação, por ser a mais restritiva.
- **Hora-base** exata em abertura tardia (ocorrência) continua sob T3, e o prazo do fabricante após aberto (P15) é **informado por quem abre**, com a validade de origem como teto.

### 8.4 Testes de regressão para a V6 (e para qualquer etapa que toque estas funções)

Valem como critérios de aceite da futura V6; os que descrevem comportamento atual podem ser escritos **antes** do motor, para travá-lo.

| Teste | Garante |
|---|---|
| RG-AB-1 | Abrir com regra liberada e modo automático calcula pela regra vigente no registro, a partir de `handled_at`; sem regra, mantém a validade informada |
| RG-AB-2 | O prazo calculado nunca passa a validade de origem (`capped_by_source`) e nunca passa o prazo do fabricante após aberto, quando informado |
| RG-AB-3 | A hora usada é `handled_at`, mesmo registrando 1 h 59 min depois; `created_at` não entra no cálculo |
| RG-AB-4 | Consumo parcial posterior não altera `expiry_date`, `expires_at` nem a hora da abertura do recipiente |
| RG-AB-5 | Consumos sucessivos até zero encerram o saldo, sem etiqueta nem recipiente novo |
| RG-AB-6 | Porcionar aberto: toda porção herda validade e hora de abertura da origem, byte a byte; informar prazo maior é recusado |
| RG-AB-7 | Abertura parcial com sobra `sealed`: a origem fica com a validade e o `expires_at` de antes, intactos |
| RG-AB-8 | Anular a abertura devolve a origem com a validade dela; nova abertura calcula de novo, a partir da **nova** hora real, sem prolongar o que já existia |
| RG-AB-9 | Reimprimir, trocar de local e trocar de recipiente depois da abertura nunca produzem prazo posterior |
| RG-AB-10 | Saldo e conservação (D-037/D-038), IDs, códigos curtos, `handled_by` e histórico append-only seguem idênticos aos de hoje |
| RG-AB-11 | Duas empresas: a regra de uma empresa nunca calcula a abertura da outra (T-ISO) |

Na **primeira fatia** estes testes não são escritos para o motor; o teste **T-NAO-EFEITO** (§6) já garante que `handle_container` e o consumo não mudam.

## 9. Reavaliação de validade (pedido de luis, 06/12/2026: revisão da P6; decisões R1 a R8 adotadas)

Luis quer incluir no planejamento uma **operação própria de reavaliação**: depois do prazo de revisão, uma pessoa autorizada pode emitir nova etiqueta, dentro de um limite máximo contado desde a abertura original, só para produtos cujo procedimento técnico autorize isso. **Não entra na primeira fatia e não altera nenhum fluxo existente.** Este capítulo é desenho para discussão; nada foi decidido além do que luis escreveu, e todo prazo é da regra do estabelecimento, nunca do código. Sem declaração de conformidade sanitária.

### 9.0 Decisões de luis sobre a reavaliação (R1 a R8, 05/12/2026 23:14, horário de Brasília)

Adotadas após a revisão independente do §9 no SHA `5ad527f`. **Continuam valendo só no planejamento:** a reavaliação **fica fora da primeira fatia**, o #117 segue **exclusivamente documental**, e nem o motor nem a operação são implementados agora. Todo intervalo, limite e critério técnico é definido pelo estabelecimento com validação técnica; **nenhum prazo padrão no código**.

| ID | Decisão |
|---|---|
| R1 | Reavaliação só por **regra específica do produto**, com procedimento técnico registrado. **Nunca** habilitada automaticamente para uma categoria inteira |
| R2 | **Limite máximo de validade obrigatório**, contado desde a **primeira abertura**. Número máximo de reavaliações **configurável** na regra |
| R3 | Reavaliar **antes do prazo (preventiva)** ou com a revisão **pendente**, desde que a validade máxima **ainda não tenha sido atingida** |
| R4 | **Proprietário e colaboradores com permissão específica**. **Dupla checagem configurável** |
| R5 | **Número da revisão no QR Code**; etiquetas antigas identificadas como **substituídas** |
| R6 | **Cada recipiente é reavaliado individualmente**. Porções **herdam** o prazo vigente, a hora original da abertura, o limite máximo e o **número de revisões já realizadas** |
| R7 | Painel e etiquetas **distinguem** prazo de revisão e validade máxima. Novo estado **"Revisão pendente"**, distinto de "Vencido" |
| R8 | Inicialmente, **apenas produtos abertos, refrigerados ou em ambiente**, que tenham procedimento técnico autorizando a reavaliação. Outras condições (congelado, fechado, produção própria) dependem de **decisão técnica própria** |

**Ajustes complementares adotados:**

- **A1 — Suspensão ou revogação** da autorização de novas revisões por motivo técnico, **sem apagar histórico** (§9.4-A).
- **A2 — Atomicidade, idempotência e concorrência** (§9.4-B).
- **A3 — Nada reinicia a contagem de revisões**: porcionar, transferir, trocar de recipiente ou reimprimir/gerar nova etiqueta **herdam** o número de revisões e o teto (§9.4-C).
- **A4 — Etiquetas anteriores preservadas e marcadas como substituídas** (§9.7).
- **A5 — Sem uso após o prazo de revisão** enquanto não houver reavaliação autorizada (revisão pendente bloqueia).
- **A6 — Nunca prorrogar após a validade máxima**, nem acima dos limites sanitários e do fabricante.
- **A7 — Cumprir o procedimento técnico**, não apenas justificar nem avaliar visualmente (§9.4-D).

### 9.1 Mudança na P6 e o que ela reabre

- A P6 recomendava **só encurtar** na operação e **nunca alongar** (alternativa a). A reavaliação é uma **quarta alternativa (d)**: alongar **somente** por operação própria, autorizada, justificada, limitada por regra e com teto absoluto. Quem a escolhe é luis; a RT diz em quais produtos e com que limites (T1, T10).
- Continuam valendo: encurtar com justificativa (a); nada alonga fora desta operação; **nenhum prazo passa a validade de origem do fabricante** nem o limite sanitário aplicável; congelar nunca prorroga (P-EXT segue independente).
- Reaberto: o princípio "sem prorrogação" (R3, D-021: a validade nunca é posterior à da origem) continua sobre a **origem**. A reavaliação não ultrapassa a origem; ela só permite que **um prazo operacional mais curto** seja renovado, em etapas, até um teto técnico que também está dentro da origem.

### 9.2 Dois prazos que o sistema precisa distinguir

| Conceito | O que é | Quem define | O que acontece ao chegar |
|---|---|---|---|
| **Prazo de revisão** (`review_due_at`) | Até quando o alimento pode ser usado **sem nova avaliação** | Regra (intervalo de revisão, ex.: A dias, valor simbólico) | A revisão fica **pendente**: uso bloqueado, só reavaliar ou descartar |
| **Validade máxima** (`max_validity_at`) | Teto técnico contado **desde a abertura original** (e nunca acima da origem do fabricante) | Regra (limite máximo), definido pela RT | Acabou: **vencido**, só descarte; nenhuma reavaliação possível |

- O prazo de revisão é sempre `<=` a validade máxima. A validade que o painel e a etiqueta mostram como "vence" passa a ser, nos produtos com revisão, o **prazo de revisão vigente**; a validade máxima aparece ao lado.
- Produtos **sem** revisão na regra funcionam como hoje e como no plano: um único prazo.

### 9.3 O que a regra passa a conter (versão da regra, só no futuro)

Campos novos na versão da regra, **adiados** (não existem na primeira fatia; hoje `expiry_rule_versions` não os tem):

```text
review_allowed        boolean   -- a regra autoriza reavaliação
review_interval_value int, review_interval_unit ('hours'|'days')   -- intervalo de cada revisão
max_validity_value int, max_validity_unit ('hours'|'days')         -- teto desde a abertura original (obrigatório se review_allowed)
max_reviews           int null  -- opcional: número máximo de reavaliações (tem de ser finito)
review_requires_second_person boolean  -- opcional (liga à dupla checagem da P5)
review_source_reference text  -- procedimento técnico que autoriza a prática (obrigatório se review_allowed)
```

- `review_allowed` só pode ser verdadeiro com **referência técnica e liberação técnica** da versão (P10). Sem as duas, a reavaliação não existe para aquela regra.
- O intervalo de revisão e o limite máximo são **valores da regra**; o sistema não traz padrão. As duas grandezas respeitam também a instrução do fabricante após aberto (P15): se o fabricante limita, o teto é o menor.
- `review_interval <= max_validity` e `max_validity <=` validade de origem (conferido na criação da versão e de novo na operação, com a origem real do recipiente).

### 9.4 A operação

`reevaluate_expiry(org, container, intent_id, justification, [new_due_at opcional menor])` (nome provisório), escrita só no banco, idempotente por `intent_id` (padrão das outras operações).

1. **Quando pode (R3):** o recipiente tem saldo, a regra do **produto** que calculou o prazo autoriza revisão (e a autorização não está suspensa ou revogada, §9.4-A), a validade máxima **ainda não foi atingida**, e o recipiente está **na janela preventiva** ou com a **revisão pendente** (§9.4-E). Fora disso: **recusada**.
2. **Novo prazo:** `min(agora + intervalo da regra, validade máxima, validade de origem)`. O banco calcula; a tela só mostra a prévia (padrão da P2/§7.2). A pessoa pode **encurtar**, nunca alongar além do calculado.
3. **Bloqueio de prorrogação:** se `agora >= validade máxima`, a operação é recusada e o recipiente fica **vencido** (só descarte). Se o novo prazo calculado não passa do atual, recusada ("nada a prorrogar"). Se `max_reviews` foi atingido, recusada.
4. **Sem automatismo:** nenhuma revisão acontece por tempo, gatilho ou tarefa agendada. Cada prorrogação é um ato humano com justificativa. Não existe "renovar sempre".
5. **Autorização e justificativa:** permissão própria `expiry_review` (proprietário e colaboradores com a permissão, R4) e justificativa obrigatória (1..500). Opcionalmente, segunda pessoa (a mesma dupla checagem da P5). Quem pediu e quem autorizou ficam gravados.
6. **Preservado:** data e hora da **abertura original** (`opened_at`, herdada por derivados), saldo, recipiente, lote, ID e código curto, `handled_by`, origem. A reavaliação **não cria recipiente**, não gera movimento de saldo e não passa por `handle_container`.
7. **Etiqueta:** a operação libera a emissão de uma **nova etiqueta** com número de revisão. O histórico das anteriores é preservado (§9.7).
8. **Uso enquanto pendente:** recipiente com revisão pendente **não pode ser consumido, porcionado, movido para consumo nem usado como insumo** (mesma recusa de D-048 para vencido), exceto **descarte** e a própria reavaliação. Isso vale por instante, com a função de prazo (§7.4 do plano).

### 9.5 Registro (tabela nova, append-only, futura)

```text
container_expiry_reviews
  id, organization_id, establishment_id, container_id (FK composta), intent_id (único por empresa)
  review_number int            -- 1, 2, 3…
  rule_version_id              -- versão que autorizou (a do cálculo original)
  opened_at                    -- hora original da abertura (cópia, para a leitura)
  previous_due_at, new_due_at  -- prazo anterior e novo
  max_validity_at              -- teto vigente na ocasião
  justification text (1..500)
  requested_by, authorized_by, authorized_by_name (cópia)
  reviewed_at timestamptz default now()
  late_reason null             -- se a reavaliação foi feita depois do prazo (ver §9.8)
```

- Append-only (`assert_history_protected`); `container_deadline` passa a considerar a **última** reavaliação do recipiente (sem alterar `containers`, que é append-only e tem FK por `(id, expiry_date)`).
- Isolamento: FKs compostas por empresa, RLS por conjunto, `revoke` de escrita direta.

### 9.6 Distinguir reavaliação, correção de cadastro e reimpressão

| | Reavaliação de validade | Correção de erro de cadastro | Reimpressão de etiqueta |
|---|---|---|---|
| **Pergunta** | "O alimento ainda pode ser usado depois do prazo de revisão?" | "O que gravamos estava errado" | "Perdi ou estragou a etiqueta" |
| **Muda o prazo?** | Sim, até o teto e dentro da regra | Só por evento próprio que preserve auditoria (D-080: nome do produto, não prazo); prazo errado = anular a manipulação (D-040) | **Nunca** |
| **Grava registro?** | Sim (revisão nº N, autorização, justificativa) | Sim, na própria auditoria | **Não** (D-044: reimpressão não grava) |
| **Etiqueta nova?** | Sim, com nº de revisão | Conforme o caso | Mesma etiqueta, mesmo conteúdo |
| **Permissão** | `expiry_review` (e dupla opcional) | proprietário (D-080) | quem já imprime |
| **Pode ser usada para** | Prorrogar uma vez por revisão, até o teto | Corrigir cadastro, nunca "dar mais prazo" | Reproduzir a etiqueta vigente |

Regra de ouro: **reimprimir ou corrigir cadastro nunca prorroga validade**; só a reavaliação, dentro da regra.

### 9.7 Etiquetas, QR e histórico das anteriores

- A etiqueta de reavaliação traz: designação, **hora da abertura original**, **"Reavaliada nº N em [data/hora]"**, **"Usar até"** (prazo de revisão novo, com hora) e **"Validade máxima"**. Texto passa pelo teste 16 ("reavaliada", sem "aprovada/conforme").
- **QR:** continua levando URL e ID do recipiente (como hoje). A página mostra sempre o **estado atual** (prazo vigente, validade máxima, revisão pendente ou vencido). Problema: o QR de uma **etiqueta antiga** aponta para a mesma página, que agora mostra o prazo novo; a etiqueta física antiga ainda diz o prazo velho. Mitigação adotada: a etiqueta carrega o **número de revisão** impresso e dentro do QR (parâmetro opcional, sem dado pessoal), e a página avisa "esta etiqueta foi substituída pela revisão nº N". **Decidido por luis (R5):** o número da revisão entra no QR e as etiquetas antigas são identificadas como substituídas; o formato exato do parâmetro segue em desenho (só o número, sem dado pessoal).
- **Histórico das anteriores:** cada reavaliação é um registro; a etiqueta de qualquer revisão pode ser **reconstruída** a partir da manipulação original + revisão nº K, sem gravar PDF. Reimprimir a etiqueta da revisão K não grava nada, mas rotula "2ª via da revisão K". Pergunta aberta: guardar também um registro de emissão (`label_issues`) para contar impressões? Recomendação: **não** na primeira versão (mantém D-044).

### 9.8 Impactos

- **P6:** nova alternativa (d); a recomendação anterior (a) fica para o caso geral, e (d) vale só para regras com `review_allowed`.
- **Modelo de regras:** campos do §9.3; regra e versão continuam imutáveis; mudar o limite cria versão nova, **sem afetar recipientes já abertos** (T-RETRO), que seguem a versão que os calculou.
- **Painel de validades:** novo estado "**Revisão pendente**" (distinto de "vence hoje" e "vencido"), contagem e filtro; mostra prazo de revisão e validade máxima; ordenação continua por `container_deadline`. Nenhuma tela existente muda na primeira fatia.
- **Banco:**
  - `containers.expiry_date` é referenciado por FK `(id, expiry_date)` e por `CHECK (expiry_date <= source_expiry_date)`; a validade efetiva, com revisão, **não pode** viver nessa coluna. Só `container_deadline` (função) mistura data original, `expires_at` e revisões.
  - A reavaliação depende da V4 (`expires_at` com hora, `container_deadline` e teto **por instante**); sem isso o prazo de revisão em horas não é representável.
  - Porcionar depois de uma revisão: o derivado herda o **prazo vigente**, a **hora de abertura original** e o **teto**, e a restrição de data `expiry_date <= source_expiry_date` precisa ser trocada na V4 por `expires_at <= teto` (já previsto em §9.3 do plano). Cada derivado passa a ter revisão **própria**.
  - D-048 e D-029: o bloqueio por revisão pendente reaproveita a recusa de consumo vencido.
- **Auditoria:** cada reavaliação aparece no Histórico (D-079) e no CSV, com os campos de §9.5; a justificativa tem leitura restrita (pode conter dados pessoais).
- **Segurança e isolamento:** permissão própria, registro por empresa, nenhuma escrita direta; T-ISO.

### 9.4-A Suspensão e revogação da autorização de revisões

- A regra (produto) tem **estado de autorização de revisão**, controlado por **eventos append-only** (`expiry_review_authorizations`: `authorized`, `suspended`, `revoked`, `resumed`), cada um com autor, data, hora e **motivo técnico obrigatório**. Nunca se edita nem se apaga o evento anterior.
- **Suspensa ou revogada:** nenhuma **nova** reavaliação (preventiva ou pendente) é aceita para os recipientes daquela regra, a partir do instante do evento; os registros anteriores, as etiquetas e o histórico **permanecem**. Recipientes com revisão pendente ficam bloqueados (só descarte) até a retomada.
- **Efeito sobre os já reavaliados:** o prazo vigente de recipiente já reavaliado **não é encurtado retroativamente** (nenhum recálculo retroativo); se a RT exigir encurtar, é decisão e operação própria (encurtar, P6 alternativa a), nunca automática.
- Quem pode: proprietário, ou colaborador com a permissão de **suspender revisões** (a definir em P5; recomendação: só proprietário).

### 9.4-B Atomicidade, idempotência e concorrência

- A operação roda **em uma transação**: trava o recipiente (`select … for update`), reconfere saldo, estado de autorização, versão da regra, número de revisões, teto e **prazo vigente no instante**, grava a revisão, atualiza o prazo vigente (por registro, não por `update` do recipiente) e libera a etiqueta. Falhou, nada fica gravado.
- **Idempotência:** `intent_id` único por empresa; repetir devolve a revisão já gravada. `unique (container_id, review_number)` impede duas revisões com o mesmo número.
- **Concorrência:** duas pessoas reavaliando o mesmo recipiente ao mesmo tempo: uma vence; a outra recebe "revisão já registrada" (conferência do `review_number` esperado, enviado pela tela) e **não** soma prazo. Reavaliação concorrente com consumo, descarte ou porcionamento é serializada pelo mesmo bloqueio do recipiente.
- **Dupla checagem configurável (R4):** com a opção ligada na regra, a revisão nasce **proposta** por uma pessoa e só vale após **confirmação de outra** com permissão (autor da proposta ≠ confirmador). Proposta não confirmada **não** prorroga nem tira o recipiente do estado pendente; propostas vencem após prazo curto configurável, sem efeito.

### 9.4-C Contagem de revisões e herança

- Cada recipiente carrega `review_count`, `opened_at` (**hora da primeira abertura**) e `max_validity_at`, herdados por **porções, transferências, trocas de recipiente e novas etiquetas**: nenhum desses eventos zera nem reduz a contagem, nem recalcula o teto.
- Porção de recipiente reavaliado nasce com o **prazo vigente** do pai, o mesmo teto e a mesma contagem; cada porção pode ser reavaliada **individualmente**, e a contagem de uma não afeta a da outra, mas ambas partem do mesmo número herdado.
- O limite de revisões (`max_reviews`) vale **por recipiente (e herdado)**; nunca reinicia ao mudar de recipiente.

### 9.4-D Cumprimento do procedimento técnico

- A regra com `review_allowed` guarda a **referência do procedimento** e a **lista de verificações do procedimento** (textos escritos pelo estabelecimento e liberados com a versão pela liberação técnica; **o sistema não traz itens prontos**).
- A operação exige a **confirmação item a item** de cada verificação, com nome de quem confirmou, hora e (se a regra pedir) um valor ou observação por item. **Justificativa livre e "avaliação visual" não bastam**: sem todos os itens confirmados a operação é recusada.
- O registro da revisão guarda os itens confirmados (cópia dos textos da versão vigente no ato). O sistema **não valida** se o procedimento foi de fato cumprido na cozinha; ele registra a declaração de quem confirmou. Nada aqui afirma conformidade sanitária.

### 9.4-E Revisão preventiva e pendente (R3)

- **Preventiva:** antes do prazo de revisão, a partir de uma janela configurável na regra (ex.: "nas últimas X horas antes do prazo", valor do estabelecimento); o novo prazo conta **a partir do instante da reavaliação**, mas **nunca ultrapassa** a validade máxima.
- **Pendente:** passado o prazo de revisão e antes da validade máxima.
- Em ambos os casos o novo prazo é `min(agora + intervalo, validade máxima, origem do fabricante)` e o prazo vigente **não pode ser menor** do que o já vigente (nada a prorrogar → recusada).

### 9.9 Decisões e pontos que continuam abertos

| ID | Situação |
|---|---|
| R1 a R8 | **Decididas** por luis (§9.0) |
| A1 a A7 | **Adotados** (§9.0) |
| Quem suspende ou revoga a autorização | Pendente (recomendação: só proprietário) |
| Janela da revisão preventiva, prazo de validade das propostas da dupla checagem | Pendentes; são valores do estabelecimento, sem padrão no código |
| Lista de verificações do procedimento e valores de cada regra | Do estabelecimento, com validação técnica da RT |
| Condições além de abertos refrigerados ou em ambiente (R8) | Dependem de decisão técnica própria |
| Conteúdo exato do QR com número de revisão | Pendente de desenho: só o número, sem dado pessoal; página avisa "etiqueta substituída" |

### 9.10 Testes de regressão futuros (RV-1 a RV-20)

Valem para a futura etapa V7b (depende da V4). **Nenhum é escrito na primeira fatia.** RV-1 a RV-12 são os anteriores, revistos; RV-13 a RV-20 são novos.

| Teste | Garante |
|---|---|
| RV-1 | Sem regra **específica do produto** com `review_allowed` e procedimento técnico registrado, a operação é recusada; regra de **categoria** nunca habilita reavaliação (R1) |
| RV-2 | **Preventiva** (dentro da janela da regra) e **pendente** são aceitas; fora da janela e antes dela, recusada (R3) |
| RV-3 | Novo prazo = `min(agora + intervalo, validade máxima, origem do fabricante)`; nunca acima de nenhum dos três; nunca menor que o vigente |
| RV-4 | Validade máxima atingida: recusada; só descarte; nenhuma renovação automática ou indefinida (A6). `max_reviews` atingido: recusada |
| RV-5 | Hora da **primeira abertura**, saldo, ID, código curto, lote e `handled_by` idênticos antes e depois |
| RV-6 | Registro com prazo anterior, novo prazo, responsável(is), data, hora, justificativa e itens do procedimento; justificativa vazia, item do procedimento não confirmado ou falta de permissão recusam (A7) |
| RV-7 | **Revisão pendente** bloqueia consumo, porcionamento e uso; só descarte e reavaliação; estado distinto de "Vencido" (R7, A5) |
| RV-8 | Reimprimir e corrigir cadastro **nunca** alteram prazo nem criam revisão |
| RV-9 | Alterar a regra depois não muda recipientes existentes (T-RETRO); a reavaliação usa a versão que calculou o prazo, e as verificações do procedimento são as dessa versão |
| RV-10 | Reenvio com o mesmo `intent_id` devolve a mesma revisão; nenhuma revisão por agendamento, gatilho ou tarefa em segundo plano |
| RV-11 | Porcionar depois da revisão: porção herda prazo vigente, hora da primeira abertura, teto e **número de revisões**; nenhum derivado passa do teto (R6) |
| RV-12 | Duas empresas: regra, revisão, itens do procedimento e justificativa nunca vazam (T-ISO); texto novo passa no teste 16 |
| RV-13 | **Concorrência:** duas reavaliações simultâneas do mesmo recipiente: só uma grava; a outra recebe "revisão já registrada" e não soma prazo (A2) |
| RV-14 | **Atomicidade:** falha no meio (etiqueta, auditoria) não deixa revisão, prazo nem número parcial |
| RV-15 | Porcionar, transferir, trocar de recipiente e gerar nova etiqueta **não reiniciam** nem reduzem `review_count` (A3) |
| RV-16 | **Suspensão ou revogação** impede novas revisões, preserva todo o histórico e etiquetas, e **não** recalcula prazos já gravados (A1) |
| RV-17 | **Dupla checagem** ligada: proposta sem confirmação não prorroga; confirmador ≠ proponente; proposta vencida não vale (R4) |
| RV-18 | **QR** inclui o número da revisão; etiqueta de revisão anterior mostra "substituída"; histórico de etiquetas preservado (R5, A4) |
| RV-19 | Apenas recipientes **abertos, refrigerados ou em ambiente** (R8); congelado, fechado e produção própria recusados até decisão técnica própria |
| RV-20 | O painel mostra prazo de revisão e validade máxima distintos, e "Revisão pendente" ≠ "Vencido"; ordenação por `container_deadline` |

Nada disto altera a primeira fatia: o T-NAO-EFEITO (§6) já garante que nenhum fluxo muda, e as tabelas e campos do §9 **não** são criados agora.
