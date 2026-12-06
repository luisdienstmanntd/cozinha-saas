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
