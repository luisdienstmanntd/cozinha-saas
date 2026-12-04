# Aplicação das migrações da D-082 (categoria e fornecedores)

## Estado atual — aceite funcional registrado

- **Responsável / estado:** Claude Code; `aguardando_aceite`. **Aplicação técnica concluída; D-082 funcionalmente aceita por luis** em 03/12/2026, com ressalvas ([resultado](../HOMOLOGACAO_D082.md#resultado)). Aguarda revisão independente do #124.
- **Branch / PR / base:** `claude/project-thread-89el0a`, [#124](https://github.com/luisdienstmanntd/cozinha-saas/pull/124) rascunho; `main` `b4e1a83` (integrada por merge em 04/12). Só documentação.
- **Não reaplicar** as migrações `20261203000000`, `20261203000100` e `20261203000200`.
- **Arquivos reservados:** só documentação deste PR (`HOMOLOGACAO_D082.md`, entradas da D-082 em `DECISOES.md`, `BACKLOG.md` e `IA_ESTADO.md`, registros das tarefas da D-082).
- **Próximo passo:** revisão independente do #124 e autorização de luis para o merge (publica o site). Sem merge antes disso.

As seções de parâmetros e conferências abaixo são o registro anterior à aplicação.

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

## Checkpoint — aplicação pelo D-081, 03/12/2026

- Execuções do fluxo D-081, tag `migracoes-2026-12-03-1` (`049cbe1`): #7 [47102281884](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47102281884) bloqueada corretamente por parâmetro inválido (o sha256 foi informado no campo `migracoes`), sem alterações; #8 [47102794991](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47102794991) pré-validação aprovada; #9 [47103333366](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47103333366) aplicação aprovada.
- Resumo da #9, lido nos logs: histórico 32 → 35, nada pendente, contagens iguais em 51 tabelas, nenhuma tabela nova sem RLS, nenhum advisor de segurança novo, API avisada para recarregar o esquema. luis informa confirmação independente dos logs pelo ChatGPT.
- Backup criptografado `backup-criptografado-47103333366`, artefato 15717352186, expira em 17/12/2026.
- Conferência adicional, só leitura: os tipos gerados do esquema `public` já mostram as colunas e funções novas.
- Escritos o roteiro de homologação e o registro de um defeito de rótulos no Histórico (leitura do código; sem correção).

## Checkpoint — 03/12/2026, privacidade de fornecedores

- Por decisão de luis, registrada no `BACKLOG.md` como prioridade obrigatória pré-piloto a restrição pela API de e-mail e contato de fornecedores. Só registro; nenhuma migração.

## Checkpoint — 04/12/2026, roteiro definitivo

- #125 aceito e integrado (`main` `b4e1a83`). Passo 12 reescrito com os registros esperados; passos 6, 9 e 10 ganharam valores fixos; seção do defeito trocada por limitações conhecidas.
- Textos esperados conferidos no código (`history.ts`, gatilhos das migrações) e no E2E; o roteiro em si não foi executado.
- Pendências preservadas no `BACKLOG.md`: restrição pela API de e-mail e contato (prioridade pré-piloto) e auditoria da criação de fornecedores.

## Checkpoint — aceite funcional

- Registrado o relato de luis dos 15 passos (`main` `b4e1a83`, 03/12/2026, data local), com ressalvas de evidência, nomes das unidades usadas, duas melhorias e as pendências anteriores no `BACKLOG.md`.
- Só documentação: nenhum código, banco, RLS, migração ou dependência alterado; nenhuma migração reaplicada; nenhuma captura anexada.
- Gates do SHA final: no corpo do #124.
