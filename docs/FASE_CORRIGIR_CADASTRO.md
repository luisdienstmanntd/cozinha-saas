# Corrigir cadastro de produto (D-080, fatia D da auditoria)

Status (02/12/2026): **mesclada na `main`** (PR #105, `aa10ff1`) e publicada pelo Cloudflare Pages; migração `20261129000000` **já aplicada** no hospedado em 01/12/2026 (execução 46664703550, fluxo D-081). **Homologada funcionalmente por luis em 02/12/2026 e aceita em definitivo** ([roteiro e resultado](HOMOLOGACAO_D080.md)); isso não declara conformidade sanitária nem homologação integral do piloto. Histórico da entrega: branch `claude/corrigir-cadastro-produto` (base `main` `b930ed9`). Pedido de luis em 29/11/2026 ("prossiga com o recomendado"): pela ordem da auditoria (#79, seção 5), a fatia seguinte às já entregues (A, B, C e F) é a **D**.

## 1. Problema

Um produto ou uma preparação própria com nome errado (erro de digitação, grafia duplicada) não podia ser corrigido, e um item que a cozinha deixou de usar não podia sair das listas. O cliente só tinha INSERT em `products`, e nenhuma função mudava o nome. Ver `AUDITORIA_FUNCIONALIDADES_SEM_TELA.md`, lacuna 2.

## 2. O que muda na tela

- Em **Cadastros > Produtos** e **Cadastros > Preparações próprias**, cada item ganha, **só para o proprietário**, os botões **Corrigir nome** e **Arquivar** (ou **Reativar**, se arquivado).
- **Corrigir nome:** campo com o nome atual, aviso de que o nome novo aparece nas telas, no histórico e nas próximas etiquetas, e de que o anterior fica guardado no Histórico. Nome vazio ou com mais de 120 caracteres é recusado antes de chamar o banco. Nome repetido na unidade (sem diferenciar maiúsculas, inclusive entre arquivados) volta com a mensagem do banco, sem perder o que foi digitado.
- **Arquivar** pede confirmação, explicando que o item sai da lista de recebimento (ou de produção, para preparação), não aceita lote novo, e que saldo, etiquetas, QR e histórico não mudam. **Reativar** não pede confirmação (só devolve o item às listas).
- Arquivados ficam **fora da lista** por padrão. Quando existe algum, aparece a opção **Mostrar arquivados (n)**; o item mostrado leva " — arquivado" (ou "arquivada").
- **Receber** e **Produção** não oferecem item arquivado. Se ele for arquivado com a tela aberta, o banco recusa e a tela explica ("Este produto foi arquivado e não aceita recebimento novo...").
- **Histórico** (D-079) mostra "Alteração do produto: nome" (anterior e novo) e "Alteração do produto: situação" (Ativo/Arquivado).
- Fornecedor fica **fora** desta fatia: contatos, edição e exclusão estão nos PRs #98/#102.
- O colaborador não tem a área Cadastros (como antes); nenhum botão novo aparece para ele.

## 3. Regras no banco (`20261129000000_product_corrections.sql`)

| Regra                                              | Como                                                                                                                                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Só o proprietário ativo da própria empresa corrige | `private.rename_product` e `private.set_product_archived` conferem `has_membership(org, true)` (vínculo ativo e papel owner); colaborador, outra empresa, vínculo revogado e anônimo recebem "Acesso negado" (`42501`)                                             |
| Produto de outra unidade ou empresa                | Tratado como inexistente (`23503`, "Produto não encontrado."), mesmo com o identificador certo                                                                                                                                                                     |
| Nome                                               | Mesmas regras do cadastro: sem espaços nas pontas, 1 a 120 caracteres (`22023`); único por unidade sem diferenciar maiúsculas, inclusive entre arquivados (`23505`, mensagem própria)                                                                              |
| Arquivar não apaga nada                            | Só grava `products.archived_at`; lotes, recipientes, saldos, etiquetas, QR, ocorrências e histórico ficam como estão. Consumo, descarte, manipulação e mudança de local do que já existe continuam valendo                                                         |
| Arquivado não recebe nem produz lote novo          | Gatilho `BEFORE INSERT` em `batch_receipts` (vale para `receive_batch`, `register_production` e qualquer caminho futuro). A repetição de uma operação já gravada (mesmo `intent_id`) passa e devolve o mesmo lote. `FOR SHARE` espera um arquivamento em andamento |
| Idempotência                                       | Repetir o mesmo nome, arquivar o arquivado ou reativar o ativo não muda nada nem grava auditoria; arquivar de novo mantém a data original                                                                                                                          |
| Auditoria                                          | Gatilho em `products` grava em `entity_changes` (`entity='product'`, campos `name` e `status` com `active`/`archived`, `changed_by`), por qualquer caminho de escrita, inclusive fora das funções                                                                  |
| Imutáveis                                          | Unidade de medida, tipo (produto/preparação) e conservação não mudam: trocar mudaria o sentido dos lotes antigos                                                                                                                                                   |
| API                                                | Funções privadas SECURITY DEFINER com `search_path` vazio; fachada pública SECURITY INVOKER; `anon` sem execução; nenhum UPDATE direto do cliente em `products`                                                                                                    |

**Consequência conhecida do renomear:** as telas leem o nome atual do produto (não há cópia do nome no lote), então uma etiqueta baixada de novo sai com o nome corrigido. O lote não muda; o nome anterior fica no Histórico.

## 4. Proteção contra publicação antes da migração

A lista de produtos lê `archived_at`. Se o site novo for publicado antes de a migração chegar ao banco hospedado, a consulta recebe "coluna inexistente" (`42703`) e **repete sem a coluna**, tratando tudo como ativo: Cadastros, Recebimentos e Produção continuam funcionando como hoje. O cadastro novo não lê `archived_at`. Só os botões Corrigir nome e Arquivar falham, com mensagem, até a migração ser aplicada. Mesmo assim, a ordem certa continua sendo **migração antes do merge** (seção 6).

## 5. Verificação (local, Supabase descartável)

- pgTAP `supabase/tests/product_corrections.test.sql`: permissões de coluna e de função, quem corrige, outra empresa e outra unidade, nome inválido, duplicado e idempotente, auditoria de nome e situação, arquivado recusa recebimento e produção, repetição devolve o mesmo lote, saldo do arquivado continua consumível, reativado volta a receber, gatilho vale fora da função.
- Integração `tests/integration/product-corrections.test.mjs`: o mesmo pela API real com usuários reais (proprietário, colaborador, outra empresa, anônimo), UPDATE direto recusado, auditoria só para a própria empresa.
- Vitest: `ProductCorrection.test.tsx` (tela), `productCorrections.test.ts` (gateway, domínio e a proteção da seção 4), mensagem do recebimento e rótulos do Histórico.
- E2E `tests/e2e/product-corrections.spec.mjs`: desktop (corrigir, arquivar, sumir do recebimento e da produção, histórico, reativar e voltar ao recebimento) e celular 390 px sem rolagem lateral.
- Bateria inteira: ver o resultado no PR.

## 6. Aplicação no hospedado (EXECUTADA em 01/12/2026; texto abaixo é o plano original)

**Resultado:** aplicada por `prevalidar-e-aplicar` (execução [46664703550](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46664703550), tag `migracoes-2026-12-01-5` sobre `90e7f5e`, 14:12 UTC, sucesso; pré-validação 46663910491). Arquivo SQL sha256 `af749fdefe661c29ca52a6642e1aaf005c3740dd5c339f29f7d6bad3ec5308f4`, pacote `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`, ambos iguais aos da `main`. Pela revisão independente de luis: 32 migrações aplicadas, nenhuma pendente no conjunto aprovado, contagens iguais nas 51 tabelas, sem tabela nova sem RLS nem aviso novo de segurança, backup cifrado preservado. **Não reaplicar.** O merge do #105 veio depois, com autorização própria.

Ordem obrigatória: **migração antes do merge** (o merge publica o site). A aplicação **não é manual**: usa o fluxo controlado da D-081 (`docs/MIGRACOES_CONTROLADAS.md`; estado e plano no registro `docs/MIGRACOES_CONTROLADAS_REGISTRO.md`, seção 7).

Estado em 01/12/2026: o histórico do hospedado tem as 31 migrações da `main` (inclui `20261126000000_team_management.sql`, da Equipe, já aplicada); a **única** pendente é `20261129000000_product_corrections.sql`. Backup e restauração foram homologados pelo `ensaio-backup`; a **aplicação** (`prevalidar-e-aplicar`) ainda **não foi homologada** e nada desta migração foi aplicado.

1. Autorização escrita de luis para aplicar **esta** migração em `cozinha-saas-testes`.
2. Nova tag `migracoes-*` (ação de luis) e `somente-prevalidar` com os valores da seção 7 do registro: `migracoes` = `20261129000000_product_corrections.sql` e `sha256` = `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`; o `commit` é a ponta atual deste PR. A única pendente tem de ser esta.
3. `prevalidar-e-aplicar` com aprovação do ambiente `banco-testes-escrita`: backup preservado, aplicação, validação posterior. Qualquer outra migração listada: pare.
4. Conferências só de leitura depois: histórico remoto igual ao local e advisors de segurança sem aviso novo.
5. Só então, com autorização própria, o merge. Depois, com o proprietário fictício: corrigir o nome de um produto fictício, arquivar, conferir que some de Receber, reativar.

**Reversão:** ver o bloco no fim da migração. A coluna `archived_at` é anulável e sem valor padrão; nenhum dado existente muda.

_Histórico:_ a versão anterior deste texto (29/11) previa `supabase db push --remote` manual na máquina de luis; foi substituída pelo fluxo controlado.

## 7. Capturas

Desktop e celular, com dados fictícios, na pasta do projeto (fora do repositório): `capturas-corrigir-cadastro-d080/`.
