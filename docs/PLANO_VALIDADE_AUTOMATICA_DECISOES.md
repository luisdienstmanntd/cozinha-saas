# Validade automática: decisões P0 a P11 para discussão

> **Reconciliado em 06/12/2026:** em 05/12/2026 luis decidiu P1, P3, P9, P10, P12, P13, P14 e P15 e a categoria Pastosos/doces; ver [decisões vigentes e primeira fatia](PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md), que **prevalece** sobre as recomendações "para discussão" abaixo e lista o que segue pendente (P0, P2, P4 a P8, P-LIM, T1 a T10). Onde o texto abaixo diz "nenhuma decisão foi tomada", leia o documento vigente. P15 deixou de ser "manter a validade de origem" e passou a "respeitar a validade aplicável do fabricante após aberto".
>
> **Situação (02/12/2026, texto original):** documento de **discussão**, complemento do [plano](PLANO_VALIDADE_AUTOMATICA.md), no PR rascunho #117. **Nenhuma decisão foi tomada.** Cada item traz uma recomendação para discussão, mas a escolha é de luis (decisões comerciais e operacionais) ou da responsável técnica (decisões técnicas). Nada foi implementado, nenhuma migração criada, nenhuma regra atual alterada e nenhum trabalho do Codex tocado.
>
> **Sem prazos.** Os exemplos usam prazos simbólicos ("A horas", "B dias"). Não são sugestão nem valor padrão: prazos reais só existem quando o estabelecimento os cadastra e libera.

Base: `main` `ff9cf66` (02/12/2026, D-080 mesclada e concluída). Produto: SaaS comercial para hotéis, restaurantes, bares, cafeterias, padarias, confeitarias e pequenos estabelecimentos de alimentação, sem especialização em hotelaria.

## Sumário

- [Como ler](#como-ler)
- [Quem decide o quê](#quem-decide-o-quê)
- [Análise especial: categorias da empresa com particularidades por unidade](#análise-especial-categorias-da-empresa-com-particularidades-por-unidade)
- [P0 — Alcance da mudança nas decisões atuais](#p0--alcance-da-mudança-nas-decisões-atuais)
- [P1 — Escopo de categorias e regras](#p1--escopo-de-categorias-e-regras)
- [P2 — Precedência e versão usada](#p2--precedência-e-versão-usada)
- [P3 — Onde se define o modo](#p3--onde-se-define-o-modo)
- [P4 — Quando não há regra](#p4--quando-não-há-regra)
- [P5 — Permissões e dupla checagem](#p5--permissões-e-dupla-checagem)
- [P6 — Exceções na operação](#p6--exceções-na-operação)
- [P7 — Congelar e descongelar](#p7--congelar-e-descongelar)
- [P8 — Hora na etiqueta e conteúdo do QR](#p8--hora-na-etiqueta-e-conteúdo-do-qr)
- [P9 — Vocabulário da interface](#p9--vocabulário-da-interface)
- [P10 — Registro da liberação técnica](#p10--registro-da-liberação-técnica)
- [P11 — Recipientes já existentes](#p11--recipientes-já-existentes)
- [Itens complementares (P-LIM, P-ORD)](#itens-complementares-p-lim-p-ord)
- [Respostas de luis em 05/12/2026](#respostas-de-luis-em-05122026-2239-horário-de-brasília)
- [Resumo das recomendações](#resumo-das-recomendações)

## Como ler

Cada decisão segue o mesmo roteiro: **natureza** (quem decide), **hoje**, **proposta**, **exemplo**, **alternativas**, **recomendação** (para discussão), **impacto** (banco, interface, segurança, operação) e **dependências**.

## Quem decide o quê

| Natureza | Decisões | Por quê |
|---|---|---|
| **Comercial / produto (luis)** | P0, P1, P3, P9, P11, P-ORD | definem o que o produto oferece, como se vende e como evolui; não afirmam nada sobre o alimento |
| **Operacional (luis, ouvindo o cliente-piloto)** | P2, P4, P5, P6 (parte), P7 (parte), P8 | mudam a rotina da cozinha e quem faz o quê |
| **Técnica sanitária (responsável técnica — RT)** | prazos de cada regra (T1), contagem de dias (T2), horário-base (T3), descongelamento e recongelamento (T4), prorrogação por congelamento (T5), porção menor (T6), produtos sem validade do fabricante (T7), quem pode liberar regra (T8), uso até o instante exato (T9), quando encurtar ou alongar (T10) | dizem respeito à segurança do alimento; o sistema só registra o que a RT define |
| **Mista** | P6 (o produto decide se exceção existe; a RT diz quando é aceitável), P7 (o produto decide a mecânica; a RT diz o prazo), P10 (o produto decide como registrar; a RT diz quem assina), P-LIM | uma parte é de produto, outra é técnica |

**Importante:** nenhuma decisão de luis cria prazo. Mesmo com todas as P aprovadas, o sistema continua sem nenhuma regra até cada estabelecimento cadastrar e liberar as suas.

## Análise especial: categorias da empresa com particularidades por unidade

### Como é hoje

- Uma **empresa** (`organizations`) tem uma ou mais **unidades** (`establishments`), cada uma com fuso próprio e imutável depois do primeiro recebimento (D-036).
- **Produtos e preparações são da unidade** (`products.establishment_id`, D-012). Duas unidades da mesma empresa têm cadastros separados: o "Leite integral" da Unidade Centro e o da Unidade Praia são linhas diferentes, com nomes reservados por unidade (D-080).
- Configurações operacionais (janela de produção, quem registra produção, tempo sem etiqueta, regra da porção) são **por unidade** (`establishment_settings`, D-055).
- Não existem categorias.

### O problema real

Uma rede (duas lojas de padaria, um hotel com restaurante e bar, uma rede de cafeterias) quer **organizar e cadastrar uma vez**. Mas as unidades podem diferir de verdade: equipamentos diferentes, cardápio diferente, uma unidade com câmara de congelamento e outra sem, ou um procedimento técnico diferente aprovado para uma delas. Ao mesmo tempo, regras diferentes entre unidades sem motivo são exatamente o tipo de divergência que gera erro.

### Modelos possíveis

| Modelo | Como funciona | Prós | Contras |
|---|---|---|---|
| **M1 — Tudo por unidade** | categorias e regras de categoria cadastradas em cada unidade | simples; igual ao catálogo atual | rede cadastra tudo N vezes; regras divergem por descuido; trocar uma regra exige repetir em cada unidade |
| **M2 — Tudo por empresa** | categorias e regras de categoria valem para todas as unidades; particularidade só pela regra do produto (que já é da unidade) | um cadastro só; consistência | unidade com procedimento diferente precisa criar regra produto a produto |
| **M3 — Categoria da empresa + particularidade da unidade** | categorias e regras de categoria são da empresa; uma unidade pode ter uma **particularidade** (substituição) para uma combinação categoria × evento × condição, com liberação própria | cadastro único com exceção explícita e rastreável | mais uma camada na precedência; precisa mostrar claramente quando a unidade foge do padrão da empresa |
| **M4 — Empresa como modelo copiado** | a empresa mantém modelos; cada unidade copia e passa a ter a sua cópia independente | unidades autônomas | as cópias se distanciam; mudar o modelo não chega às unidades; difícil auditar |

### Exemplo com M3

Uma rede de cafeterias com unidades "Centro" e "Aeroporto" cria a categoria **Laticínios** na empresa, com regra de abertura em refrigerado "A horas", liberada pela RT da rede. A unidade Aeroporto usa um equipamento diferente e a RT define para ela "A' horas": cadastra-se uma **particularidade da unidade Aeroporto** para Laticínios × abertura × refrigerado, liberada à parte. A tela de regras da unidade Aeroporto mostra "Laticínios: particularidade desta unidade (difere da empresa)". O produto "Creme de leite" da unidade Centro, que tem orientação do fabricante específica, tem regra de produto própria.

Precedência resultante (com M3): **produto (da unidade) > particularidade da unidade para a categoria > categoria da empresa > sem regra**, e sempre com teto na validade de origem.

### Cuidados se M3 for escolhido

- A particularidade é uma **substituição inteira** (não "soma" nem "ajuste em %"), para a validade sempre ter uma regra única identificável.
- A particularidade tem a **mesma liberação técnica** de qualquer regra (P10); não é atalho.
- A tela da empresa lista as unidades que têm particularidade em cada categoria, para que a divergência seja visível.
- Arquivar a categoria da empresa não apaga particularidades; elas ficam inativas junto.
- Isolamento: a particularidade só pode apontar para uma unidade da mesma empresa (FK composta), testada em pgTAP.

### Recomendação para discussão

**M2 na primeira versão, com o desenho de dados já preparado para M3** (a regra guarda um campo de unidade anulável que, na primeira versão, fica sempre vazio). Motivo: o cliente típico hoje tem uma unidade (restaurante independente, padaria, bar), e M2 entrega quase todo o valor com menos telas e menos regras para a RT revisar. A particularidade por unidade entra como etapa própria quando um cliente com mais de uma unidade precisar, sem migração destrutiva. Se luis já prevê vender para redes no curto prazo, **M3 direto** é a alternativa coerente; M1 e M4 não são recomendados.

---

## P0 — Alcance da mudança nas decisões atuais

**Natureza:** comercial / produto (luis). Toca o texto de `AGENTS.md`, que é regra permanente.

**Hoje.** A D-004 proíbe calcular prazo "sem regra explicitamente aprovada". Decisões posteriores foram além: a D-021 (abertura) e a D-043 (telas de manipulação) dizem "sem sugestão" e "O sistema não calcula prazos"; a D-049, D-050 e D-052 (preparação própria) dizem "validade digitada pela pessoa, sem cálculo nem sugestão", com o campo vazio. O desenho da Fase 6 deixou fora do escopo "regras ou sugestões automáticas de prazo".

**Proposta.** Uma nova decisão (número na implementação) que **altera essas decisões somente quando existe regra liberada** para aquele produto, evento e condição. Sem regra, tudo continua exatamente como hoje. O texto de domínio do `AGENTS.md` ganharia a terceira origem da validade ("por regra do estabelecimento"), mantendo "nunca inventar prazo padrão".

**Exemplo.** Uma padaria cadastra e libera a regra de produção do "Recheio de creme" (B horas, refrigerado). A partir daí, a tela de Produção mostra a validade calculada em vez do campo vazio. Para o "Pão de queijo congelado", que não tem regra, a tela continua como hoje: campo vazio, digitado pela pessoa.

**Alternativas.**
- (a) Alterar só quando há regra liberada (proposta).
- (b) Revogar as restrições de "sem cálculo" para todo o produto (o cálculo vira o padrão e o manual, exceção).
- (c) Manter as decisões atuais e oferecer a regra só como **texto de referência**, nunca calculando (equivale a ficar só no modo "manual com referência" de P3).

**Recomendação para discussão:** (a). Preserva o comportamento conhecido de quem não cadastra regras e torna a mudança reversível por estabelecimento (basta não liberar regras). (b) obriga todos os clientes a cadastrar regras para não perder o fluxo atual. (c) não entrega o que foi pedido.

**Impacto.** Banco: nenhum por si só (é decisão de escopo). Interface: textos fixos como "O sistema não calcula prazos" passam a depender de haver regra. Segurança: nenhum. Operação: o cliente escolhe quando ativar, cadastrando regras.

**Dependências.** Pré-requisito de todas as demais. Alterar `AGENTS.md` afeta Codex e Claude; precisa ser comunicado no painel.

---

## P1 — Escopo de categorias e regras

**Natureza:** comercial / produto (luis). Ver também a [análise especial](#análise-especial-categorias-da-empresa-com-particularidades-por-unidade).

> **Atualização de 06/12/2026:** a D-082 (mesclada e aceita por luis em 03/12) já criou `products.category`, uma **lista fechada de 13 tipos de alimento** escolhida pelo proprietário, auditada e trocável. Isso muda as alternativas abaixo: em vez de uma tabela nova de categorias por empresa, as regras de categoria podem usar **empresa × categoria da D-082**, sem cadastro duplicado (alternativa M2' recomendada para discussão). Categorias próprias por empresa (tabela nova) ficam como evolução, se o piloto pedir (a D-082 já prevê revisar nesse caso). Também: o número D-082 que o plano citava como exemplo foi usado; a próxima decisão livre é D-083.

**Hoje.** Não há categorias. Produtos são por unidade.

**Proposta.** Categorias de produto criadas pelo cliente, por **empresa**; o produto da unidade aponta para uma categoria da empresa (opcional). Regras de categoria também por empresa. Regras de produto, por consequência, ficam na unidade do produto.

**Exemplo.** Um hotel com restaurante e bar como duas unidades cria as categorias "Laticínios", "Molhos da casa", "Frutas cortadas" e "Bases de coquetel". O restaurante classifica o "Molho branco" em "Molhos da casa"; o bar classifica o "Xarope de gengibre" em "Bases de coquetel". Uma padaria de unidade única cria "Recheios", "Coberturas", "Massas cruas". Nenhuma categoria vem pronta.

**Alternativas.** M1 a M4 da análise especial. E, à parte, se o sistema mostra **nomes de exemplo** de categorias como texto de ajuda (sem regra associada) ou começa totalmente vazio.

**Recomendação para discussão:** categorias por empresa (M2), preparadas para particularidade por unidade (M3) depois; **sem categorias nem nomes pré-cadastrados**. Nomes de exemplo, se houver, apenas como texto de ajuda variado por tipo de negócio (padaria, bar, restaurante), nunca gravados.

**Impacto.** Banco: tabela `product_categories` com `organization_id`, `products.category_id` anulável com FK composta; categoria arquivável (como a D-080). Interface: Cadastros › Categorias; campo de categoria no produto; filtro por categoria nas listas. Segurança: RLS por empresa; teste de que um produto não aponta para categoria de outra empresa. Operação: categoria é organização, não muda nenhuma validade até existir regra.

**Dependências.** Mexe em `CatalogPanel.tsx`, `catalog.ts`, `supabaseCatalog.ts`, que o #111 (fornecedores, Codex) também altera: começar depois de o #111 ser integrado ou combinar a área com o Codex. A D-080 já está na `main` (sem conflito).

---

## P2 — Precedência e versão usada

**Natureza:** operacional (luis). A RT pode ter preferência.

**Hoje.** Não há regra; a validade é digitada. Os limites existentes já funcionam como "teto": nunca posterior à origem (D-021), porção de preparação igual ao lote (D-054).

**Proposta.** (P2) A regra **mais específica vence**: produto > (particularidade da unidade, se M3) > categoria > sem regra. Depois, sempre o **teto** da validade de origem. (P2b) A versão usada é a **vigente no momento do registro**.

**Exemplo.** A categoria "Molhos da casa" tem regra de produção "B horas". O "Molho de tomate" da unidade tem regra própria "B' horas", liberada pela RT por usar outro processo. A produção de molho de tomate usa B'; a de molho branco (sem regra própria) usa B. Se a RT liberar às 10h uma versão nova da regra da categoria, uma produção feita às 9h e registrada às 10h30 usa a versão nova (vigente no registro).

**Alternativas.**
- (a) Mais específica vence (proposta).
- (b) **Mais restritiva** vence (o menor prazo entre produto e categoria).
- (c) Produto obrigatório: categoria só organiza, não tem regra.
- Para a versão: (d) vigente no registro (proposta) ou (e) vigente no horário real da operação.

**Recomendação para discussão:** (a) + (d). Com (b), a regra do produto deixa de ter efeito sempre que for maior que a da categoria, mesmo quando a RT a definiu de propósito, e a etiqueta fica difícil de explicar. (c) perde o ganho de cadastrar por categoria. Sobre a versão: (e) permitiria usar uma regra já aposentada para registros feitos depois da aposentadoria (bastando informar um horário real anterior), o que abre uma porta de contorno.

**Impacto.** Banco: a função de cálculo resolve a precedência numa consulta só, com teste de cada nível. Interface: a prévia diz de onde veio a regra ("Regra do produto", "Regra da categoria Laticínios"). Segurança: nenhum novo. Operação: o proprietário precisa saber que regra de produto substitui a da categoria.

**Dependências.** P1 (níveis existentes); P10 (o que é "liberada").

---

## P3 — Onde se define o modo

**Natureza:** comercial e operacional (luis).

**Hoje.** Só existe o modo manual: a pessoa digita a validade, com teto.

**Proposta.** Três modos, definidos **na versão de cada regra**: manual com referência (a regra aparece como texto, a pessoa digita), automático com confirmação (o sistema calcula e a pessoa confirma), automático obrigatório (o sistema calcula, sem edição; só encurtar por exceção, P6).

**Exemplo.** Uma confeitaria começa com todas as regras em "com confirmação" para a equipe conferir as datas durante um mês. Para "Chantilly", a RT pede "obrigatório" logo de início. Para "Frutas cortadas", deixa "manual com referência" até padronizar o corte.

**Alternativas.**
- (a) Modo na versão da regra (proposta).
- (b) Modo único por unidade (todas as regras da unidade no mesmo modo).
- (c) Modo por unidade com exceção por regra.
- (d) Só dois modos (com confirmação e obrigatório), sem o manual com referência.

**Recomendação para discussão:** (a). O modo é parte da regra técnica (quanto a equipe pode interferir), e mudar o modo vira versão nova, com histórico. (c) é aceitável se luis preferir uma chave geral por unidade; (b) não permite transição gradual.

**Impacto.** Banco: coluna `mode` na versão; validação na escrita (recusa valor diferente do calculado no modo obrigatório). Interface: três variações nos formulários de abertura e produção. Segurança: o modo obrigatório só vale se a validação estiver no banco (a tela pode ser contornada). Operação: o modo com confirmação acrescenta um toque por registro.

**Dependências.** P5 (quem altera modo), P6 (exceção no obrigatório).

---

## P4 — Quando não há regra

**Natureza:** operacional (luis). Também comercial (é argumento de venda para quem quer cobertura total).

**Hoje.** Sempre manual: validade digitada com teto.

**Proposta.** Política por unidade: **(A) manual**, como hoje, como padrão; opcionais **(B) bloquear** a operação até existir regra e **(C) manual só para quem tem permissão de exceção**, com justificativa. Prazo genérico do sistema e "copiar regra de produto parecido" ficam **rejeitados** (violariam a D-004).

**Exemplo.** Um bar cadastra regras só para as bases de coquetel; o resto continua manual (A). Uma rede de padarias que já cobriu todo o cardápio liga (B) na unidade nova, para que nenhum item novo seja produzido sem regra. Um restaurante liga (C): sem regra, só o chef (com a permissão de exceção) informa a validade, com justificativa.

**Alternativas.** A, B, C (combináveis por unidade); D (prazo genérico) e E (regra por semelhança) rejeitadas.

**Recomendação para discussão:** A como padrão; B e C disponíveis por unidade; mais um indicador "itens sem regra" para o proprietário saber o que segue manual.

**Impacto.** Banco: coluna da política em `establishment_settings`, conferida dentro das funções de escrita. Interface: mensagem clara no bloqueio ("Cadastre e libere uma regra para …"); indicador. Segurança: B e C só valem no banco. Operação: B pode travar o turno se um produto novo entrar sem regra; por isso não é padrão.

**Dependências.** P5 (permissão de exceção para C), P3.

---

## P5 — Permissões e dupla checagem

**Natureza:** operacional (luis); a RT opina sobre quem libera (T8).

**Hoje.** Dois papéis: proprietário e colaborador (D-019, D-077). Só o proprietário escreve, salvo produção, que a unidade pode abrir ao colaborador (D-055).

**Proposta.** Três permissões específicas, concedidas pelo proprietário a pessoas da equipe: **editar regras** (rascunhos), **liberar regras** (liberação técnica) e **exceção na operação** (encurtar no modo obrigatório; informar validade sem regra na política C). Proprietário pode tudo. Opção por empresa de **dupla checagem**: quem editou a versão não pode liberá-la.

**Exemplo.** Num restaurante, o proprietário dá "editar regras" ao chef e "liberar regras" à nutricionista RT (que tem conta). Com dupla checagem ligada, o chef rascunha, a RT libera. Numa cafeteria de dono único, a dupla checagem fica desligada: o dono rascunha e registra a liberação com o nome da RT e a referência do documento (P10).

**Alternativas.**
- (a) Permissões específicas por pessoa (proposta).
- (b) Papel novo "Responsável técnica" fixo, com tudo de regras.
- (c) Só o proprietário faz tudo (sem permissões novas).
- Dupla checagem: obrigatória / opcional por empresa / inexistente.

**Recomendação para discussão:** (a) com dupla checagem **opcional por empresa**. (b) engessa (em muitos lugares quem libera é o próprio dono ou um consultor externo); (c) não atende cozinhas onde o chef cuida das regras. Dupla checagem obrigatória travaria o estabelecimento de uma pessoa só.

**Impacto.** Banco: tabela de permissões com eventos de concessão e revogação, auditada; funções de verificação usadas por todas as escritas de regra. Interface: Equipe › permissões. Segurança: matriz de testes papel × permissão × ação; revogação vale na hora; ninguém concede a si mesmo a liberação quando a dupla checagem estiver ligada. Operação: o proprietário passa a administrar mais uma coisa.

**Dependências.** D-077 (Equipe) já na `main`; P10 (liberação); backlog de convite por e-mail (02/12) facilita trazer a RT para o sistema, mas não é pré-requisito.

---

## P6 — Exceções na operação

**Natureza:** mista. Luis decide se a exceção existe e como fica registrada; a RT diz quando é aceitável (T10).

**Hoje.** A pessoa pode digitar qualquer validade entre a data do registro e o teto. Não há "exceção" porque não há cálculo.

**Proposta.** Com regra: **encurtar** é permitido (no modo com confirmação, por quem registra; no obrigatório, só com a permissão de exceção), sempre com justificativa. **Alongar** não existe na primeira versão: quem precisa de prazo maior altera a regra, e a mudança vale só para registros novos. A justificativa fica visível para o proprietário e para quem tem a permissão de exceção.

**Exemplo.** Num hotel, o molho tem regra de B horas; o cozinheiro percebe que a bandeja ficou fora do refrigerador por mais tempo que o normal e encurta a validade, com a justificativa "bandeja ficou na bancada no serviço do almoço". A etiqueta sai com a validade menor; o QR, para o proprietário, mostra que houve redução e por quê.

**Alternativas.**
- (a) Só encurtar, com justificativa (proposta).
- (b) Encurtar e alongar com justificativa e permissão.
- (c) Nenhuma exceção: valeria só o calculado.
- Visibilidade da justificativa: só proprietário / proprietário e permissão de exceção / toda a equipe.

**Atualização (06/12/2026):** luis pediu uma operação própria de **reavaliação de validade** (alternativa **(d)**: alongar só por reavaliação autorizada, com limite máximo desde a primeira abertura). **Decidida por luis em 05/12/2026 (R1 a R8 e ajustes), só como planejamento.** O desenho está em [PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md §9](PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md#9-reavaliação-de-validade-pedido-de-luis-06122026-revisão-da-p6); fora da primeira fatia.

**Recomendação para discussão:** (a). Alongar na operação contorna a regra técnica e abre o erro mais grave (prazo maior que o definido). (c) impede a reação a um problema real da cozinha. A visibilidade restrita segue a linha da anulação de recebimentos (E05 do #112).

**Impacto.** Banco: resultado "encurtada por exceção" gravado com autor e justificativa; recusa de valor maior que o calculado. Interface: opção "Usar validade menor" e campo de justificativa. Segurança: justificativa pode conter dado pessoal (nomes); minimizar e restringir a leitura. Operação: a exceção não libera ocorrência nem vencido (D-029, D-048).

**Dependências.** P5 (permissão), P3 (modo), Histórico (D-079) para listar as exceções.

---

## P7 — Congelar e descongelar

**Natureza:** mista. Luis decide a mecânica; a RT define prazos, horário-base e se há recongelamento (T3, T4) e, à parte, se congelar pode prorrogar (T5).

**Hoje.** Não há operação de congelar ou descongelar. A conservação só muda quando se abre ou porciona (a pessoa escolhe a condição do derivado). Mudar de local para um freezer não altera conservação nem validade (D-046). A regra de produto diz "congelar não prorroga" e a D-030 diz que descongelamento com validade nova "continua sendo manipulação".

**Proposta.** Congelar e descongelar como **novas operações de manipulação**, que geram **recipiente e etiqueta novos** (como a abertura), com teto na validade atual: **congelar nunca prorroga** nesta versão. Descongelar aplica a regra de descongelamento, também com teto. Recongelar o que foi descongelado fica **recusado** a menos que exista regra explícita para isso.

**Exemplo.** Uma padaria congela parte do recheio produzido: registra "Congelar" de 2 kg; sai uma etiqueta nova "Congelado em …", com a mesma validade (teto). Dias depois, registra "Descongelar" de 500 g em refrigerado: sai etiqueta nova com a validade pela regra de descongelamento (C horas a partir do horário-base que a RT definir), sem passar do teto.

**Alternativas.**
- (a) Novo recipiente e etiqueta (proposta).
- (b) Evento no **mesmo** recipiente (muda condição e validade sem novo código).
- (c) Não modelar congelamento, só descongelamento.

**Recomendação para discussão:** (a). Mantém a regra da D-030, separa fisicamente o que mudou de estado e evita que uma etiqueta já colada fique com a validade errada (em (b), a etiqueta antiga continuaria no pote com outra data). (c) perde o registro do congelamento, de onde sai o horário-base do descongelamento.

**Impacto.** Banco: dois tipos novos de manipulação, com teto e regras de transição; registro na recuperação de tentativa. Interface: dois fluxos novos e um texto de etiqueta para "descongelado". Segurança: nada novo além de RLS e testes. Operação: mais uma etiqueta por congelamento (custo de impressão e tempo).

**Dependências.** P-EXT (prorrogação por congelamento) é **decisão independente** e técnica, fora desta; anulação de manipulação (D-032/D-040) precisa cobrir os tipos novos; Fatia E (#112) mexe nas mesmas funções.

---

## P8 — Hora na etiqueta e conteúdo do QR

**Natureza:** operacional (luis); a lista de campos obrigatórios da etiqueta depende da RT (Q10 segue pendente). O backlog de 02/12 já pede melhorar a distribuição dos textos na etiqueta.

**Hoje.** A etiqueta imprime a validade como `dd/mm/aaaa` e "Validade informada pelo responsável" (preparação). O QR mostra origem, derivados e quem manipulou. Etiqueta 100 × 100 mm, sem teste físico.

**Proposta.** Quando houver validade com hora, imprimir `dd/mm/aaaa às HH:mm`; texto de origem "Validade pela regra da unidade" (só quando houve regra) e "Limitada pela validade de origem" quando o teto foi aplicado. Nome da regra, versão, origem técnica e liberação ficam **no QR** (para usuários autorizados), não na etiqueta.

**Exemplo.** Num bar, a base de coquetel aberta às 18h40 com regra de A horas sai com "Validade: (data e hora resultantes de 18h40 + A horas) — Validade pela regra da unidade". Pelo QR, o gerente vê "Regra da categoria Bases de coquetel, versão 3, liberada por (nome) em (data), procedimento interno (referência)".

**Alternativas.**
- (a) Hora sempre que houver; regra no QR (proposta).
- (b) Hora só quando a regra é em horas; em dias, só a data.
- (c) Regra também impressa na etiqueta.

**Recomendação para discussão:** (a). Se a regra em dias for "corridos" (T2), a hora importa também; mostrar sempre evita duas leituras diferentes. (c) não cabe em 100 × 100 mm sem perder legibilidade.

**Impacto.** Banco: leitura de `expires_at` nas funções de etiqueta. Interface: três modelos de PDF mudam; teste de texto desenhado e teste 16. Segurança: o QR só mostra detalhes a quem tem sessão ativa e vínculo (como hoje). Operação: **exige novo teste físico de impressão** (pendência do piloto) e nova aprovação visual de luis, pela mesma regra do item de backlog das etiquetas.

**Dependências.** Item de backlog "Melhorar a distribuição dos textos nas etiquetas" (02/12): convém fazer os dois juntos para um único teste físico; Q10.

---

## P9 — Vocabulário da interface

**Natureza:** comercial / produto (luis).

**Hoje.** O teste 16 (`src/compliance/forbiddenTexts.test.ts`) proíbe na interface, no PDF e nas mensagens do banco, entre outras, as palavras "aprovada/aprovado", "conforme", "certificado", "regularizado" e citações de norma ou órgão.

**Proposta.** Usar "**liberada para uso**", "**vigente**", "**liberação técnica**", "**regra da unidade**" e "**origem técnica**". Nunca "regra aprovada", "prazo legal", "prazo da vigilância" ou citação de norma.

**Exemplo.** Tela de regras: "Laticínios — abertura em refrigerado: A horas. Vigente desde 03/12/2026, liberada por (nome)". Etiqueta: "Validade pela regra da unidade".

**Alternativas.** (a) Vocabulário proposto; (b) relaxar o teste 16 para permitir "aprovada" no contexto de regras.

**Recomendação para discussão:** (a). O teste 16 existe para não parecer garantia sanitária; "aprovada" numa etiqueta é lido como aprovação oficial. Relaxar o teste exige a Q10 (RT) e decisão própria.

**Impacto.** Banco: mensagens de erro novas passam pelo teste. Interface: todos os textos novos. Segurança/jurídico: reduz o risco de o produto ser lido como garantia. Operação: nenhum.

**Dependências.** Teste 16; Q10.

---

## P10 — Registro da liberação técnica

**Natureza:** mista. Luis decide como o sistema registra; a RT (ou quem o cliente designar) define quem pode assinar (T8).

**Hoje.** Não há liberação de nada: cada validade é de quem digitou, com nome curto e autoria.

**Proposta.** Cada versão de regra só vale depois de uma **liberação** registrada por quem tem a permissão "liberar regras", com: nome de quem responde tecnicamente (obrigatório), referência do documento técnico (obrigatória: procedimento, manual, orientação do fabricante) e registro profissional (opcional). A RT pode ter conta e liberar ela mesma, ou o proprietário registra em nome dela com a referência.

**Exemplo.** Uma cafeteria contrata consultoria de uma nutricionista que não usa o sistema. A consultora entrega o procedimento "PI-02 rev. 1"; o dono registra a liberação: "Responsável técnica: (nome); referência: PI-02 rev. 1". Uma rede com RT contratada dá a ela conta própria com a permissão "liberar regras"; a liberação sai com a autoria dela.

**Alternativas.**
- (a) Registro por quem tem a permissão, com nome e referência (proposta).
- (b) Exigir conta da RT (só ela libera).
- (c) Liberação sem referência técnica (só autoria).
- Registro profissional: guardar / não guardar / opcional.

**Recomendação para discussão:** (a) com registro profissional **opcional**. (b) dá a autoria mais forte, mas exclui o estabelecimento cuja RT não usa o sistema (comum em pequenos negócios); pode ser uma configuração mais rígida por empresa. (c) enfraquece a rastreabilidade que a D-004 pede.

**Impacto.** Banco: tabela de liberações append-only com cópia do nome. Interface: passo "Liberar versão" com os campos e confirmação. Segurança/privacidade: nome e registro profissional são dados pessoais (entram no procedimento de dados pessoais do pré-piloto, P8 de `PRE_PILOTO.md`). Operação: o proprietário que registra em nome da RT assume essa declaração; o texto da tela deve deixar isso claro.

**Dependências.** P5 (permissão), P9 (vocabulário), convite por e-mail (backlog) para facilitar (b) no futuro.

---

## P11 — Recipientes já existentes

**Natureza:** comercial / produto (luis), com efeito técnico no banco.

**Hoje.** Toda validade é uma data, que vale até o fim do dia no fuso da unidade (D-048). Recipientes, lotes e manipulações são **append-only**: o banco recusa alteração e exclusão (D-023, D-034).

**Proposta.** **Não preencher nada nos recipientes existentes.** Eles continuam com a data, sem hora e sem regra; o prazo efetivo deles é calculado como hoje (fim do dia). Regra nova ou alterada nunca recalcula recipiente existente.

**Exemplo.** Um restaurante libera a regra de abertura de "Laticínios" em 10/12. Um pote de creme de leite aberto em 08/12, com validade digitada para 11/12, continua com 11/12 (fim do dia). Uma abertura em 10/12 às 15h já sai pela regra, com hora.

**Alternativas.**
- (a) Sem preenchimento (proposta).
- (b) Preencher a hora dos existentes como "fim do dia" numa migração (mesmo instante, outra forma de guardar).
- (c) Recalcular os existentes pela regra nova.

**Recomendação para discussão:** (a). (b) exigiria desligar a proteção do histórico numa migração, sem ganho para o usuário. (c) viola a restrição de não recalcular retroativamente e mudaria etiquetas já coladas.

**Impacto.** Banco: colunas novas anuláveis; uma função de prazo efetivo trata os dois formatos. Interface: recipientes antigos mostram só a data; novos, data e hora. Segurança: nenhuma mudança de dados. Operação: por um período, a lista mistura itens com e sem hora; a ordenação usa o prazo efetivo.

**Dependências.** D-081 (migração aditiva pelo fluxo controlado); backlog das datas fixas em testes pgTAP (02/12): os testes novos devem usar datas relativas desde o início.

---

## Itens complementares (P-LIM, P-ORD)

- **P-LIM — limites de entrada** (mista). Valores mínimo e máximo aceitos numa regra (em horas e em dias), só para recusar erro de digitação, como as janelas da D-055. **Não são prazo sanitário**; os números ficam para definir com a RT. Nenhuma recomendação de valor aqui.
- **P-ORD — ordem com os outros trabalhos** (comercial e operacional). Situação em 02/12: a D-080 está concluída na `main`; seguem abertos o #111 (fornecedores, Codex, mesmo catálogo), o #112 (anulação de recebimentos, Codex, mesmas funções de manipulação, lista e etiqueta), o #114 (mudança de local, Codex, sem conflito), o #118 e o #120 (ajustes do fluxo de migrações D-081, Codex) e o #116 (painel). Recomendação para discussão: etapas V1 a V3 (categorias, permissões, regras sem efeito) depois do #111; V4 em diante só depois de combinar com a fatia E (#112); qualquer migração depois do #118/#120, para usar o fluxo D-081 já corrigido.

## Respostas de luis em 05/12/2026 (22:39, horário de Brasília)

Registro das entradas de luis, sem interpretar além do que foi dito. As dúvidas de leitura estão marcadas e foram perguntadas na thread.

- **P12 (decidida por luis):** as condições de conservação continuam **ambiente, refrigerado e congelado**. Sem manutenção a quente.
- **Fonte dos prazos (entrada de produto):** luis informou que serão usados os prazos da norma estadual do RS e, para o manipulado, o prazo da norma de SP. **Este documento não verifica essas normas** nem afirma conformidade; os valores abaixo são os informados por luis e continuam sujeitos à liberação técnica (T1, P10).
- **Prazos informados por luis (após aberto):**

  | Situação | Prazo após aberto |
  |---|---|
  | Manipulado / refrigerado | 3 dias |
  | Seco (ambiente) | 30 dias |
  | Congelado | 90 dias |
  | Pastosos (exemplos: creme de avelã, doce de leite, geleias, pasta de pistache) | segue a validade do fabricante |

### O que essas respostas mudam no desenho

1. **Regra geral por condição (novo nível, P14 para discussão).** Os prazos informados dependem da **conservação**, não da categoria. Isso cabe como um nível novo, abaixo da categoria: *regra geral da empresa por evento × conservação*. Precedência resultante (para discussão): produto > categoria > **geral por conservação** > sem regra; sempre com teto na validade de origem.
2. **Regra "segue a validade do fabricante" (P15 para discussão).** Os pastosos não ganham prazo: a validade após aberto é a mesma da origem. O motor precisa de um tipo de regra explícito "manter a validade de origem", para que um pastoso refrigerado não caia na regra geral de 3 dias.
3. **Pastosos não são uma categoria da D-082.** A lista fechada (carnes, aves, peixes, laticínios, ovos, hortaliças, frutas, grãos, pães, bebidas, temperos, molhos, outros) não tem "pastosos" nem "doces". Alternativas: (a) regra por produto em cada pastoso; (b) nova categoria na lista da D-082 (mudança na D-082, com migração); (c) uma marca no produto "validade após aberto = do fabricante". A escolha é de luis.
4. **Os valores não entram no código nem em migração.** Seguindo D-004 e R1, eles seriam **cadastrados pelo estabelecimento piloto** na tela de regras (depois da V1) e liberados com a referência técnica. Oferecer esses valores como modelo para todo cliente novo seria um valor padrão do sistema: só com decisão própria de luis, e por estado, já que as normas variam (art. 2º da RDC 216).
5. **Contagem de "3 dias" (T2).** Falta definir se conta dias corridos a partir da hora da abertura ou até o fim do dia civil.

### Respostas de luis às perguntas de 05/12/2026 (22:42, horário de Brasília)

1. **"Manipulado/refrigerado: 3 dias"** vale para qualquer produto aberto e guardado refrigerado **e também para as preparações próprias** (evento produção em refrigerado). Decisão de produto de luis; o valor segue sujeito à liberação técnica.
2. **Pastosos:** **categoria nova** na lista da D-082 (ex.: "Pastosos/doces"). Exige alterar a lista fechada da D-082 por migração própria, com a regra "manter a validade do fabricante" ligada a essa categoria.
3. **Escopo dos prazos:** **somente no estabelecimento piloto, no RS.** Nada de modelo ou valor padrão para outros clientes: os valores são cadastrados como regras do piloto, depois da fatia de cadastro.
4. **Contagem:** a partir da **hora da abertura** (dias corridos; T2 = `elapsed`). Ex.: aberto às 15h de um dia, vence às 15h do terceiro dia seguinte, quando o prazo é de 3 dias.

Consequências para o desenho: o nível "regra geral por conservação" (P14) e o tipo de regra "manter validade de origem" (P15) passam a ser necessários para atender o piloto; a contagem em horas exige a validade com hora (`expires_at`) já na primeira fatia que calcular.

## Resumo das recomendações

Todas **para discussão**; nenhuma adotada.

| ID | Natureza | Recomendação para discussão |
|---|---|---|
| P0 | Produto | Alterar as decisões atuais **só quando há regra liberada** |
| P1 | Produto | Categorias e regras de categoria **por empresa** (M2), com desenho pronto para particularidade por unidade (M3); nada pré-cadastrado |
| P2 | Operacional | **Mais específica vence**, com teto sempre; versão **vigente no registro** |
| P3 | Produto/operacional | Modo **na versão da regra** (manual com referência, com confirmação, obrigatório) |
| P4 | Operacional | **Manual** como padrão; bloquear e manual com permissão como opções por unidade |
| P5 | Operacional | Três **permissões específicas**; dupla checagem **opcional** por empresa |
| P6 | Mista | **Só encurtar**, com justificativa; alongar nunca na operação |
| P7 | Mista | Congelar e descongelar como **manipulação com recipiente e etiqueta novos**; congelar nunca prorroga; recongelar recusado sem regra |
| P8 | Operacional | **Hora** na etiqueta sempre que houver; detalhes da regra **no QR**; novo teste físico |
| P9 | Produto | "Liberada para uso", "vigente", "liberação técnica"; manter o teste 16 |
| P10 | Mista | Liberação por quem tem a permissão, **nome e referência obrigatórios**, registro profissional opcional |
| P11 | Produto | **Sem preenchimento nem recálculo** dos recipientes existentes |
