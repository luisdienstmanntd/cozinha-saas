# Roteiro de homologação funcional da D-084 (regras de validade: cadastro e gerenciamento)

**Situação:** migrações `20261206000000` e `20261206000100` **aplicadas** no banco de testes pelo D-081 ([execução 47711287464](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47711287464), tag `migracoes-2026-12-06-1`) e código integrado na `main` pelo [#128](https://github.com/luisdienstmanntd/cozinha-saas/pull/128). **Executada por luis em 07–08/12/2026: aceite funcional preliminar** (ver [Resultado](#resultado)). Executar no site publicado (https://cozinha-saas.pages.dev), recarregando a página antes de começar, **só com dados fictícios** e as empresas de teste (`CozziGo Teste A` e `CozziGo Teste B`). Nada aqui usa SQL, workflow ou tag, e as migrações **não devem ser reaplicadas**. O repositório é público: não anexe capturas com dados reais. Este roteiro não declara conformidade sanitária, e os prazos usados abaixo são **valores de teste, não recomendação**.

## Contas e dados

Proprietário da Teste A (cadastra e altera), colaborador da Teste A (sem a área) e proprietário da Teste B (não vê nada da Teste A). Dados: produto `HOM84 Creme` (kg), criado em Produtos, só para conferir a categoria nova.

## Passos

| #   | Área e ação (conta: proprietário A, salvo indicação)                                                                                                      | Resultado esperado                                                                                                                                                                       | OK? / obs. |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Configurações > **Regras de validade**                                                                                                                    | A área abre; o texto avisa que as regras ainda não alteram recebimento, abertura, produção; lista vazia ("Nenhuma regra cadastrada"); o sistema não traz nenhum prazo pronto.            |            |
| 2   | Colaborador A: entrar e procurar a área; abrir o endereço da área direto. Proprietário B: abrir a área                                                    | Colaborador não tem a área e o endereço direto abre a Visão geral. B vê a área vazia, sem nenhuma regra da Teste A.                                                                      |            |
| 3   | **Nova regra**: Vale para **Uma categoria**, categoria **Pastosos e doces**, evento **Abertura**, conservação **Refrigerado**; **Criar regra**            | Mensagem "Regra criada"; a regra aparece como "Sem versão liberada".                                                                                                                     |            |
| 4   | Repetir exatamente a mesma regra                                                                                                                          | Recusada, com mensagem de que já existe regra ativa para o mesmo alvo, evento e conservação.                                                                                             |            |
| 5   | **Nova regra**: evento **Congelamento**; depois **Descongelamento**                                                                                       | Congelamento só oferece **Congelado**; Descongelamento nunca oferece **Congelado**.                                                                                                      |            |
| 6   | Na regra do passo 3: **Nova versão**, **Prazo fixo**, 48 **horas**, modo **Manual, com referência**, origem e referência fictícias (`Documento fictício`) | Versão 1 criada. Depois, nova versão com 2 **dias**: criada como versão 2 (a mesma duração, em outra unidade).                                                                           |            |
| 7   | Nova versão com 366 **dias** (e outra com 8761 **horas**)                                                                                                 | As duas recusadas por duração inválida (o teto é só limite de digitação, igual nas duas unidades).                                                                                       |            |
| 8   | **Liberar para uso** a versão 1 sem preencher nada; depois com nome `Responsável Fictício` e referência `Documento fictício`; início da vigência vazio    | Sem nome ou referência, o botão fica desabilitado. Com os dois, a versão passa a **Vigente**; o texto diz que é declaração do proprietário, **não** a assinatura da responsável técnica. |            |
| 9   | Tentar liberar a versão 1 de novo                                                                                                                         | Recusada: a versão já foi liberada.                                                                                                                                                      |            |
| 10  | Nova versão 3 e **Liberar para uso** com início da vigência amanhã                                                                                        | A versão 3 aparece como "Liberada, vigência futura"; a versão 1 segue vigente até lá.                                                                                                    |            |
| 11  | Tentar liberar a versão 2 (mais antiga que a 3)                                                                                                           | Recusada: já existe liberação de versão mais nova.                                                                                                                                       |            |
| 12  | **Aposentar regra** da categoria (motivo `Teste de homologação`)                                                                                          | Regra **Aposentada**; versões e liberações continuam visíveis; repetir é inofensivo. Criar de novo a mesma combinação agora é permitido.                                                 |            |
| 13  | Produtos: conferir os cartões de categoria; cadastrar `HOM84 Creme` com **Pastosos e doces**; recarregar                                                  | Cartão novo "Pastosos e doces" com ícone; as 13 categorias anteriores continuam iguais (nomes, ícones e contagens); a categoria do produto persiste.                                     |            |
| 14  | Recebimentos, Produção, abrir recipiente e Painel de vencimentos com os dados de sempre                                                                   | **Nada muda**: validades, etiquetas, indicadores e telas iguais ao que eram antes; nenhuma regra é aplicada a lote ou recipiente.                                                        |            |
| 15  | Celular (cerca de 390 px) e tablet: repetir 1, 3, 6 e 8                                                                                                   | Formulários utilizáveis, alvos de toque confortáveis, sem rolagem horizontal; área acessível pelo menu "Mais".                                                                           |            |

## O que NÃO deve acontecer

- Nenhum prazo, regra ou valor padrão aparecer sem ter sido cadastrado por você.
- Qualquer lote, recipiente, etiqueta ou validade existente mudar por causa de uma regra (o motor de cálculo e a reavaliação **não** fazem parte desta fatia).
- Colaborador ou a Teste B verem regras, nomes de responsáveis ou referências técnicas da Teste A.
- Texto da tela afirmar conformidade sanitária ou assinatura da responsável técnica.

## Limitações conhecidas (não reprovam este roteiro)

- Só o proprietário cadastra e libera; a liberação é declaração dele, com nome e documento informados.
- A regra liberada ainda não é usada por nenhum fluxo.
- O teste de concorrência com duas sessões roda no banco local descartável, não no site publicado.

## Resultado

**Aceite funcional preliminar, informado por luis em 08/12/2026 (00:30 UTC):** a homologação dos 15 passos foi executada por ele no site publicado e, "a princípio", **os 15 passaram, sem problemas identificados**. Este registro é a **confirmação informada por luis**; o texto dele não traz o resultado por passo, e **nenhuma evidência por passo, captura ou arquivo foi enviada ou conferida por Claude**.

| Origem                                                           | O que comprova                                                                                                                                                    | O que NÃO comprova                                                             |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Confirmação de luis (preliminar, sem detalhe por passo)          | Que o roteiro foi executado e, na percepção dele, os 15 passos passaram                                                                                           | Cada subteste individualmente; isolamento pela API; qualquer aspecto sanitário |
| Evidências automatizadas (CI do #128 e da `main`, testes locais) | pgTAP, vitest, integração com concorrência real, hosted-db, Playwright, advisors; aplicação D-081 (execução 47711287464) com histórico 35 → 37 e contagens iguais | Comportamento no site publicado com dados reais de uso; usabilidade            |

Itens a completar se luis quiser tornar o aceite definitivo: anotar por passo o resultado e uma observação (sem dados reais) nas colunas "OK? / obs." acima. **Não é homologação sanitária, não declara conformidade e não autoriza o motor de cálculo, a reavaliação nem o piloto comercial.**
