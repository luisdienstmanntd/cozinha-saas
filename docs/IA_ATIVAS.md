# Painel de tarefas ativas entre IAs

Fotografia consolidada: **não é bloqueio, não é fonte de verdade e não autoriza nada**, em especial aplicar ou reaplicar migração, mesclar ou publicar. O Git e o GitHub prevalecem; painel desatualizado não substitui o GitHub. Ordem de leitura e regras: [protocolo](COORDENACAO_IA.md). Detalhes ficam no registro de cada tarefa, na branch dela; histórico encerrado em [IA_ESTADO.md](IA_ESTADO.md).

- **Consolidado em:** 01/12/2026 17:10 UTC, pela API do GitHub; `main` `90e7f5e`; 122 branches remotas (`git ls-remote --heads origin`).
- **Consolidador designado:** Claude Code, pelo PR de consolidação [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) (designado por luis em 01/12/2026 17:15 UTC; transferência futura só com autorização dele). Só ele edita este arquivo; se estiver indisponível, ninguém precisa esperá-lo ([§ Consolidação](COORDENACAO_IA.md#consolidação-do-painel)).
- **Tarefas fora do painel:** ausência aqui não libera recursos ([§ Descoberta](COORDENACAO_IA.md#descoberta-de-tarefas-sem-pr-ou-fora-do-painel)).
- **Estados:** `em_andamento`, `aguardando_aceite`, `bloqueada`, `preservada`, `concluida` ([correspondência](COORDENACAO_IA.md#estados-das-tarefas)); **WIP** marca trabalho incompleto, não é estado. "Declarado" = só no registro, não verificável daqui.

## Operações hospedadas (conferir de novo antes de qualquer ação)

- D-080 **aplicada**: [46664703550](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46664703550) `prevalidar-e-aplicar`, tag `migracoes-2026-12-01-5` (`90e7f5e`), 14:12 UTC, sucesso (pré-validação [46663910491](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46663910491)). **Não reaplicar.**
- Consulta das 17:07 UTC por estado (`queued`, `in_progress`, `waiting`, `requested`, `pending`, `action_required`), geral e do workflow de migrações: nenhuma execução ativa. Uma primeira leitura de `in_progress` devolveu contagem 2 sem itens e as repetições deram 0; por isso o protocolo manda repetir e conferir a lista.
- Segundo a revisão independente de luis: 32 migrações aplicadas, nenhuma pendente no conjunto aprovado, contagens iguais nas 51 tabelas, sem tabela nova sem RLS nem advisor novo, backup cifrado preservado. Daqui só foram verificados o estado e o resultado das execuções.

## Em andamento e aguardando

### corrigir-cadastro-produto (D-080): renomear, arquivar e reativar produto
- **Claude Code · `aguardando_aceite`** (autorização de merge). Migração já aplicada (acima).
- **PR** [#105](https://github.com/luisdienstmanntd/cozinha-saas/pull/105) aberto, rascunho, não mesclado · `claude/corrigir-cadastro-produto` · base `b930ed9` (+ `main` `90e7f5e`) · HEAD remoto `58d4513`
- **Último commit testado:** `58d4513` (CI [46648031521](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46648031521) verde; bateria local no PR)
- **Último checkpoint publicado:** registro alterado pela última vez em `360cab8` (29/11); não registra a aplicação (**divergência**)
- **Sequência restante:** (1) autorização humana de merge → (2) merge do #105 → (3) publicação no Cloudflare → (4) homologação funcional no aplicativo → (5) registro definitivo. A homologação vem depois do merge, não é condição para ele.
- **Reservados:** `src/features/catalog/*`, `BatchPanel.tsx`, `ProductionPanel.tsx`, `history.ts`, migração `20261129000000`
- **Registro:** [`corrigir-cadastro-produto.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/corrigir-cadastro-produto/docs/ia-tarefas/corrigir-cadastro-produto.md)

### proteger-mudanca-local: proteger rascunho da mudança de local
- **Codex · `em_andamento`** (declarado; revisão independente do próprio PR iniciada); sem commit novo desde 12:22 UTC
- **PR** [#114](https://github.com/luisdienstmanntd/cozinha-saas/pull/114) rascunho · `codex/proteger-mudanca-local-20261201` · worktree `D:/codex-proteger-mudanca-local-20261201` (declarado) · base `90e7f5e` · HEAD remoto `20b0502`
- **Último commit testado:** `20b0502` (CI manual [46645431867](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46645431867) verde) · **Último checkpoint publicado:** `20b0502`
- **Reservados:** `src/features/locations/components/MoveContainer.tsx`, `MoveContainerDraft.test.tsx`, `tests/e2e/locations.spec.mjs`
- **Próxima ação (registro):** gates e CI do novo commit; o CI já passou, o registro ainda não diz · **Autorizações:** merge
- **Registro:** [`proteger-mudanca-local.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/proteger-mudanca-local-20261201/docs/ia-tarefas/proteger-mudanca-local.md)

### painel-ia-ativas: este painel e o protocolo de retomada
- **Claude Code · `aguardando_aceite`** (aceito por luis em 01/12 sobre `48148e3`; merge autorizado após CI verde) · **PR** [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) rascunho · `claude/painel-ia-ativas` · base `90e7f5e` · HEAD remoto: ver o PR
- **Último commit testado:** não se aplica (só documentação; checks pulados por `[skip ci]`, não aprovados)
- **Reservados:** este arquivo, `COORDENACAO_IA.md`, `ia-tarefas/MODELO.md`, coordenação em `AGENTS.md` e `CLAUDE.md` · **Registro:** [`painel-ia-ativas.md`](ia-tarefas/painel-ia-ativas.md)

## Bloqueadas, preservadas e concluídas

| Tarefa | IA · estado | Situação verificada | Registro |
| --- | --- | --- | --- |
| Fornecedores completo | Codex · `bloqueada` (registro: aguardando revisão) | [#111](https://github.com/luisdienstmanntd/cozinha-saas/pull/111), HEAD `bdef11b` (CI verde), 11 atrás da `main`. Depende do merge do #105; migrações `20991230…_provisorio` precisam de versão posterior a `20261129000000` e nunca vão ao hospedado como estão | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/gestao-fornecedores-20261130/docs/ia-tarefas/gestao-fornecedores-paralelo.md) |
| Anulação de recebimentos (E.0) | Codex · `aguardando_aceite` | [#112](https://github.com/luisdienstmanntd/cozinha-saas/pull/112), HEAD `b9e8750`, sem checks (`[skip ci]`). E.0 encerrada no papel; E.1+E.2 exigem autorização e dependem do #105 mesclado e de fornecedores | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/plano-anulacao-recebimento/docs/ia-tarefas/planejamento-anulacao-recebimento.md) |
| Auditoria de formulários | Codex · `aguardando_aceite` (declarado) | branch sem PR, HEAD `61502e3`; o #114 a cita como aceita (**divergência**) | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/auditoria-formularios-nao-salvos-20261201/docs/ia-tarefas/auditoria-formularios-nao-salvos.md) |
| Migrações controladas (D-081) | Claude Code · `concluida` (camadas 1–3) | aplicação homologada em 46664703550; recuperação integral de um projeto Supabase é pendência pré-piloto, sem tarefa aberta | [registro](ia-tarefas/migracoes-controladas.md) |
| Fornecedores: só contatos | Claude/Codex · `preservada` (registro: bloqueada) | [#102](https://github.com/luisdienstmanntd/cozinha-saas/pull/102), `9763507`, 45 atrás; conteúdo recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/fornecedor-contatos-so/docs/ia-tarefas/fornecedor-contatos.md) |
| Fornecedores: edição e exclusão | Codex · `preservada` (registro: em_andamento) | [#98](https://github.com/luisdienstmanntd/cozinha-saas/pull/98), `24f885c`, 49 atrás, `banco-api-e2e` vermelho; recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/fornecedor-contatos/docs/ia-tarefas/fornecedor-acoes.md) |

## Branches fora da `main` sem PR aberto e sem estado verificado

Achadas por `git ls-remote --heads origin` + comparação com a `main` (16 branches à frente ou divergentes; 8 abaixo não aparecem acima). Estado **não avaliado**: leia o registro antes de mexer na mesma área.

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
