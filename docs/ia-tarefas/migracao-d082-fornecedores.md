# Aplicação das migrações da D-082 (categoria e fornecedores)

## Estado atual — 03/12/2026

- **Responsável / estado:** Claude Code; `aguardando_aceite` (revisão independente dos parâmetros). **Nada foi aplicado** no hospedado.
- **Branch / base:** `claude/project-thread-89el0a`; `main` `049cbe1f26d3738bf32adbe64b035ebdc855ca22`. Só documentação.
- **Decisão de luis (03/12/2026):** aplicar somente pelo fluxo D-081 (`migracoes-hospedado.yml`). Sem `db push` direto, SQL aplicado à mão, `--include-all`, reaplicação da D-080 ou alteração de migrações.

## Parâmetros do formulário

| Campo                              | Valor                                                                                                          |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Tag de liberação (criada por luis) | `migracoes-2026-12-03-1`                                                                                       |
| Commit da tag                      | `049cbe1f26d3738bf32adbe64b035ebdc855ca22`                                                                     |
| `operacao`                         | `somente-prevalidar`                                                                                           |
| `projeto`                          | `wtscafnacsmyfmqcaffy`                                                                                         |
| `commit`                           | `049cbe1f26d3738bf32adbe64b035ebdc855ca22`                                                                     |
| `migracoes`                        | `20261203000000_product_category.sql,20261203000100_supplier_contacts.sql,20261203000200_supplier_actions.sql` |
| `sha256`                           | `ab396b607bb49eac4fde121b051e711b7edf6c73b5026ff0f55bf4e215943768`                                             |

## Conferências feitas

- `main` remota = `049cbe1`; CI do commit: `quality` e `banco-api-e2e` concluídos com sucesso.
- Hash calculado por `scripts/hosted-db/hash.mjs` sobre os blobs do Git (`git cat-file blob`, sem CR). **Armadilha no Windows:** com `core.autocrlf=true`, a cópia de trabalho e também `git archive` entregam CRLF e produzem outro pacote (`eb744498…`), que o workflow rejeitaria.
- Histórico remoto (`migration list`): 32 aplicadas, as 3 novas ausentes. Tipos gerados do esquema `public`: sem `products.category`, sem `suppliers.email`/`contact`, sem `set_product_category`, `edit_supplier`, `delete_supplier`. Não conferidos diretamente: objetos do esquema `private`, gatilhos e restrições (consulta ao catálogo negada pelo conector).
- Workflow, CODEOWNERS, `scripts/hosted-db/` e `package-lock.json` sem diferença desde a tag `migracoes-2026-12-01-5`. `MIGRACOES_HOSPEDADO_ATIVO=sim`; regra de tags `tags-migracoes` ativa. O ambiente e o revisor obrigatório são conferidos pela própria pré-validação.
- O commit é aceito: `checkRelease` e `checkProvenance` aceitam commit idêntico à `main` ou ancestral dela.
- Risco conhecido: o PR #120 (decodificação UTF-8 da D-081) segue em rascunho. Se a pré-validação acusar divergência de histórico, parar e avaliar; não contornar.

## Ocorrências desta sessão

- A sessão tentou `db push --remote` três vezes, seguindo o caminho alternativo do roteiro e o pedido de luis na conversa; as três foram barradas pela proteção do modo automático. Também sugeriu a luis rodar o comando no terminal. Luis rodou numa cópia antiga (`Documents\GitHub\cozinha-saas`), e a CLI recusou por histórico ausente. `migration repair` e `db pull` não foram executados.
- O roteiro apresentava a CLI como alternativa. Para o hospedado, o único caminho é o fluxo D-081.

## Desvio de sequência: publicação antes da migração

- O merge dos PRs #122 e #123 publicou as telas antes de o banco receber as migrações. Até a aplicação, falham com mensagem: escolher categoria, cadastrar fornecedor com e-mail/contato, editar e excluir fornecedor. A degradação foi prevista nas telas, mas a ordem planejada era banco antes do site.

## Prevenção proposta (aguarda decisão de luis)

1. PR com migração nova só é mesclado depois de aplicada. O D-081 já permite: a tag fica na `main` e o campo `commit` recebe a ponta do PR aberto, com CI verde. Exige migração compatível com o site já publicado.
2. Registrar no corpo do PR e no `AGENTS.md` o item obrigatório "migração aplicada (execução nº …)" antes do merge.
3. Opcional, em tarefa própria: verificação de CI que bloqueie merge de PR com migração sem esse registro.

## Próximo passo

Revisão independente; luis cria a tag e roda `somente-prevalidar`; depois `prevalidar-e-aplicar` com aprovação humana, sem uso do aplicativo entre backup e aplicação; por fim conferir no site com dados fictícios.
