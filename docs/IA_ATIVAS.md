# Painel de tarefas ativas entre IAs

Fotografia consolidada: **não é bloqueio, não é fonte de verdade e não autoriza nada**, em especial aplicar ou reaplicar migração, mesclar ou publicar. O Git e o GitHub prevalecem; painel desatualizado não substitui o GitHub. Ordem de leitura e regras: [protocolo](COORDENACAO_IA.md). Detalhes ficam no registro de cada tarefa, na branch dela; histórico encerrado em [IA_ESTADO.md](IA_ESTADO.md).

- **Consolidado em:** 02/12/2026 16:35 UTC, pela API do GitHub; `main` `ff9cf66` (#119 `5c4235a`, #105 `aa10ff1` e #121 `ff9cf66`, cada um mesclado por autorização de luis, sem merges simultâneos; `quality`, `banco-api-e2e` e Cloudflare verdes em cada um); 129 branches remotas na última contagem (`git ls-remote --heads origin`). Atualização pedida por luis no #116. Branch do painel atualizada com a `main` por merge.
- **Consolidador designado:** Claude Code, pelo PR de consolidação aberto com título "Painel IA_ATIVAS" (designado por luis em 01/12/2026 17:15 UTC; transferência futura só com autorização dele). Só ele edita este arquivo; se estiver indisponível, ninguém precisa esperá-lo ([§ Consolidação](COORDENACAO_IA.md#consolidação-do-painel)).
- **Tarefas fora do painel:** ausência aqui não libera recursos ([§ Descoberta](COORDENACAO_IA.md#descoberta-de-tarefas-sem-pr-ou-fora-do-painel)).
- **Estados:** `em_andamento`, `aguardando_aceite`, `bloqueada`, `preservada`, `concluida` ([correspondência](COORDENACAO_IA.md#estados-das-tarefas)); **WIP** marca trabalho incompleto, não é estado. "Declarado" = só no registro, não verificável daqui.

## Operações hospedadas (conferir de novo antes de qualquer ação)

- D-080 **aplicada**: [46664703550](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46664703550) `prevalidar-e-aplicar`, tag `migracoes-2026-12-01-5` (`90e7f5e`), 14:12 UTC, sucesso (pré-validação [46663910491](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46663910491)). **Não reaplicar.**
- Última consulta por estado, 12:48 UTC (a conferir de novo antes de agir): nenhuma execução de `Migrações` ativa e nenhuma nova desde 01/12 14:12. Os merges de 02/12 não disparam migração; o fluxo só roda por tag `migracoes-*` de luis.
- Segundo a revisão independente de luis: 32 migrações aplicadas, nenhuma pendente no conjunto aprovado, contagens iguais nas 51 tabelas, sem tabela nova sem RLS nem advisor novo, backup cifrado preservado. Daqui só foram verificados o estado e o resultado das execuções.

## Dependência resolvida em 02/12/2026

O bloqueio por validade fixa vencida em `container_balance.test.sql` foi **resolvido**: [#119](https://github.com/luisdienstmanntd/cozinha-saas/pull/119) mesclado em `5c4235a`, com `quality`, `banco-api-e2e` e Cloudflare verdes na `main` (execução [46889857384](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46889857384)), confirmados também em `aa10ff1` (execução [46896397761](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46896397761)). **Quem tem PR aberto (Codex: #114, #118, #120)** deve atualizar a branch com a `main` por merge (sem rebase nem push forçado) e rodar os gates no HEAD novo; o `banco-api-e2e` vermelho por data fixa não deve mais ocorrer. Sinalização ao Codex feita só por este painel e pela coordenação, porque o consolidador não escreve nos registros dele. **Pendência preventiva (backlog, sem tarefa):** os testes `batches`, `history_append_only`, `list_containers`, `movements`, `security_guard` e `timezone_audit` ainda têm datas literais de 2026-11/12.

## Em andamento e aguardando

| Tarefa · IA · estado | PR · HEAD · checks | Próxima ação e bloqueios | Registro |
| --- | --- | --- | --- |
| **Correção UTF-8 da D-081** · Codex · `em_andamento` (WIP, declarado por luis no #116) | [#120](https://github.com/luisdienstmanntd/cozinha-saas/pull/120) rascunho · `25c8341` · base `ff403e0`, 9 atrás da `main` (sem a correção do #119); sem checks no HEAD na consulta de 14:30 | TDD: 3 de 5 testes falharam antes; correção em `tools.mjs`. Reservados: `scripts/hosted-db/tools.mjs`, `tests/ci/hosted-db-streams.test.mjs`, registro, entrada própria no `IA_ESTADO.md`. Sem mudar comparações, SQL, workflows nem hospedado. Causa na CI original é hipótese | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/corrigir-utf8-d081-20261202/docs/ia-tarefas/corrigir-utf8-d081.md) |
| **Proteger mudança de local** · Codex · `aguardando_aceite` (correção aceita, sem merge autorizado) | [#114](https://github.com/luisdienstmanntd/cozinha-saas/pull/114) · `b2856f2` (só registro, `[skip ci]`) · base `90e7f5e`, 19 atrás da `main` · último código testado `20b0502` (CI manual [46645431867](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46645431867) verde) | #105 integrado: reconciliar com a `main` e rodar gates no HEAD novo antes de pedir revisão | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/proteger-mudanca-local-20261201/docs/ia-tarefas/proteger-mudanca-local.md) |
| **cross-spawn 7.1.0 (só lockfile)** · Codex · `bloqueada` | [#118](https://github.com/luisdienstmanntd/cozinha-saas/pull/118) · `6f03754` (registro `[skip ci]`), 9 atrás da `main` · gates testados em `7f2bcc2`: Windows ok; CI Linux `quality` ok, `banco-api-e2e` falhou por data fixa | #119 já integrado: atualizar com a `main` por merge e repetir gates no HEAD exato. Não mexer em `package.json` | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/corrigir-cross-spawn-20261202/docs/ia-tarefas/corrigir-cross-spawn.md) |
| **Planejamento da validade automática** · Claude · `aguardando_aceite` | [#117](https://github.com/luisdienstmanntd/cozinha-saas/pull/117) · `37182cb` · só documentação, 3 checks verdes, base `ff403e0` | Revisão de luis e decisões P-*; implementação depende de #105, #111 e Fatia E | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/plano-validade-automatica/docs/ia-tarefas/plano-validade-automatica.md) |
| **Investigação de equivalência de restrições** · Codex · `aguardando_aceite` | branch `codex/investigar-equivalencia-restricoes-20261202`, sem PR, HEAD `b2e9ef0`, só docs | Investigação encerrada; correção funcional não autorizada (a UTF-8 nasce dela, aprovada por luis) | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/investigar-equivalencia-restricoes-20261202/docs/ia-tarefas/investigar-equivalencia-restricoes.md) |
| **Diagnóstico do cross-spawn** · Codex · `aguardando_aceite` | branch `codex/diagnostico-cross-spawn-20261202`, sem PR, HEAD `687a315`, só docs | Correção virou o #118 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/diagnostico-cross-spawn-20261202/docs/ia-tarefas/diagnostico-cross-spawn.md) |

## Bloqueadas, preservadas e concluídas

| Tarefa | IA · estado | Situação verificada | Registro |
| --- | --- | --- | --- |
| **D-080: corrigir cadastro de produto** (com #119 e #121) | Claude · `concluida` (aceite definitivo de luis em 02/12/2026, após homologação funcional) | [#105](https://github.com/luisdienstmanntd/cozinha-saas/pull/105) em `aa10ff1`, [#119](https://github.com/luisdienstmanntd/cozinha-saas/pull/119) (datas relativas no `container_balance`) em `5c4235a` e [#121](https://github.com/luisdienstmanntd/cozinha-saas/pull/121) (registro e roteiro) em `ff9cf66`; CI da `main` verde nos três ([46924292174](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46924292174) no último). Migração aplicada em 01/12 (46664703550), **não reaplicar**; SQL sha256 `af749fde…08f4`, pacote `49b1a487…3d9d`. **Reservas liberadas** (`src/features/catalog/*`, `BatchPanel.tsx`, `ProductionPanel.tsx`, `history.ts`, migração `20261129000000`, `container_balance.test.sql`): quem tem PR aberto atualiza a branch com a `main` por merge. Sem declaração de conformidade sanitária nem de homologação integral do piloto. Melhorias só no backlog (botões, textos das etiquetas, convite por e-mail), sem tarefa aberta | [registro](ia-tarefas/corrigir-cadastro-produto.md), [roteiro e resultado](HOMOLOGACAO_D080.md) |
| Fornecedores completo | Codex · `bloqueada` | [#111](https://github.com/luisdienstmanntd/cozinha-saas/pull/111), `bdef11b` (CI verde), 21 à frente e 30 atrás da `main`. Depende do merge do #105; migrações `20991230…_provisorio` precisam de versão posterior a `20261129000000` e nunca vão ao hospedado como estão | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/gestao-fornecedores-20261130/docs/ia-tarefas/gestao-fornecedores-paralelo.md) |
| Anulação de recebimentos (E.0) | Codex · `aguardando_aceite` | [#112](https://github.com/luisdienstmanntd/cozinha-saas/pull/112), `b9e8750`, sem checks (`[skip ci]`). E.1+E.2 dependem do #105 mesclado e de fornecedores | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/plano-anulacao-recebimento/docs/ia-tarefas/planejamento-anulacao-recebimento.md) |
| Auditoria de formulários | Codex · `aguardando_aceite` (declarado) | branch sem PR, `61502e3`; o registro do #114 trata a correção como aceita (**divergência** persiste no registro da auditoria) | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/auditoria-formularios-nao-salvos-20261201/docs/ia-tarefas/auditoria-formularios-nao-salvos.md) |
| Painel IA_ATIVAS e protocolo | Claude · `concluida` | [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) mesclado em `ff403e0`; este PR ([#116](https://github.com/luisdienstmanntd/cozinha-saas/pull/116)) segue aberto para consolidar | [registro](ia-tarefas/painel-ia-ativas.md) |
| Migrações controladas (D-081) | Claude · `concluida` (camadas 1–3) | aplicação homologada em 46664703550; a correção UTF-8 acima é tarefa à parte; recuperação integral de projeto Supabase é pendência pré-piloto | [registro](ia-tarefas/migracoes-controladas.md) |
| Fornecedores: só contatos | Claude/Codex · `preservada` | [#102](https://github.com/luisdienstmanntd/cozinha-saas/pull/102), `9763507`; conteúdo recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/fornecedor-contatos-so/docs/ia-tarefas/fornecedor-contatos.md) |
| Fornecedores: edição e exclusão | Codex · `preservada` | [#98](https://github.com/luisdienstmanntd/cozinha-saas/pull/98), `24f885c`, `banco-api-e2e` vermelho; recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/fornecedor-contatos/docs/ia-tarefas/fornecedor-acoes.md) |

## Branches fora da `main` sem PR aberto e sem estado verificado

Achadas por `git ls-remote --heads origin` + comparação com a `main` (consolidação de 01/12; as 8 abaixo seguem sem alteração de HEAD em 02/12). Estado **não avaliado**: leia o registro antes de mexer na mesma área.

| Branch | Último commit (UTC) | PR | Registro ou área |
| --- | --- | --- | --- |
| `codex/integrar-pr81-20261127` | 27/11 14:07 | nenhum | `ia-tarefas/equipe-empresa.md` |
| `codex/validar-e2e-20261126` | 26/11 10:21 | nenhum | `validar-e2e-apos-pr77.md`, `IdentityDrafts.test.tsx` |
| `codex/investigar-e2e-20261125` | 26/11 09:31 | nenhum | `investigar-e2e-main-20261125.md`, `IdentityDrafts.test.tsx` |
| `codex/reuniao-cinco-agentes-20261114` | 25/11 11:56 | nenhum | `reuniao-cinco-agentes-2026-11-14.md` |
| `claude/diagnostico-e2e-locais` | 23/11 00:33 | nenhum | sem registro nem código |
| `claude/pr66-d074` | 22/11 23:40 | #70 fechado sem merge | `cozzigo-interface-final.md`, `src/app/*` |
| `codex/proteger-rascunhos-20261122` | 22/11 20:49 | #68 fechado sem merge | `useUnitDrafts.ts`, sem registro |
| `claude/corrige-teste-manipulacao-meia-noite` | 16/11 12:24 | #35 fechado sem merge | `corrige-teste-manipulacao-meia-noite.md` |

Não feche nem altere essas branches sem pedido de luis.
