# Painel de tarefas ativas entre IAs

Fotografia consolidada: **não é bloqueio, não é fonte de verdade e não autoriza nada**, em especial aplicar ou reaplicar migração, mesclar ou publicar. O Git e o GitHub prevalecem. Ordem de leitura e regras: [protocolo](COORDENACAO_IA.md). Detalhes ficam no registro de cada tarefa, na branch dela; histórico encerrado em [IA_ESTADO.md](IA_ESTADO.md).

- **Consolidado em:** 01/12/2026 14:25 UTC, pela API do GitHub; `main` `90e7f5e`.
- **Consolidador designado:** Claude Code, pelo PR de consolidação [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) (proposto; vale após confirmação de luis). Só ele edita este arquivo; transferência só com autorização de luis ([§ Consolidação](COORDENACAO_IA.md#consolidação-do-painel)).
- **Tarefas fora do painel:** a ausência aqui não libera recursos; procure branches novas ([§ Descoberta](COORDENACAO_IA.md#descoberta-de-tarefas-sem-pr-ou-fora-do-painel)).
- Status usados: **ativo** (desenvolvimento), **aguardando** (revisão ou autorização), **bloqueado** (dependência), **preservado** (rascunho parado), **concluído**. "Declarado" = consta só no registro, não verificável daqui.

## Operações hospedadas (conferir de novo antes de qualquer ação)

- Última aplicação: [46664703550](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46664703550) `prevalidar-e-aplicar` da D-080, tag `migracoes-2026-12-01-5` (`90e7f5e`), 14:12 UTC, **sucesso**; pré-validação [46663910491](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46663910491), 14:08 UTC, sucesso.
- Às 14:23 UTC nenhuma execução de workflow em andamento ou na fila. A D-080 **já está aplicada: não reaplicar**.
- Segundo a revisão independente de luis (01/12): 32 migrações aplicadas, nenhuma pendente no conjunto aprovado, contagens iguais nas 51 tabelas, nenhuma tabela nova sem RLS, nenhum advisor novo, backup cifrado preservado. Daqui foram verificados só o estado e o resultado das execuções.

## Ativas e aguardando

### corrigir-cadastro-produto (D-080): renomear, arquivar e reativar produto
- **Claude Code · aguardando:** merge autorizado e homologação funcional; migração aplicada (acima)
- **PR** [#105](https://github.com/luisdienstmanntd/cozinha-saas/pull/105) · `claude/corrigir-cadastro-produto` · base `b930ed9` (+ `main` `90e7f5e` mesclada) · HEAD remoto `58d4513`
- **Último commit testado:** `58d4513` (CI [46648031521](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46648031521) verde; bateria local descrita no PR)
- **Último checkpoint publicado:** registro alterado pela última vez em 29/11; a atualização de 01/12 está só no corpo do PR e a aplicação ainda não foi registrada (**divergência**)
- **Reservados:** `src/features/catalog/*`, `BatchPanel.tsx`, `ProductionPanel.tsx`, `history.ts`, migração `20261129000000`
- **Próxima ação:** registrar a aplicação no registro e no PR; aguardar homologação funcional e autorização de merge (publica o site)
- **Registro:** [`corrigir-cadastro-produto.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/corrigir-cadastro-produto/docs/ia-tarefas/corrigir-cadastro-produto.md)

### proteger-mudanca-local: proteger rascunho da mudança de local
- **Codex · ativo** segundo o registro (revisão independente do próprio PR iniciada); sem commit novo desde 12:22 UTC
- **PR** [#114](https://github.com/luisdienstmanntd/cozinha-saas/pull/114) · `codex/proteger-mudanca-local-20261201` · worktree `D:/codex-proteger-mudanca-local-20261201` (declarado) · base `90e7f5e` · HEAD remoto `20b0502`
- **Último commit testado:** `20b0502` (CI manual [46645431867](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46645431867) verde, 12:41 UTC)
- **Último checkpoint publicado:** registro no commit `20b0502` (seção "P1–P3", 01/12)
- **Reservados:** `src/features/locations/components/MoveContainer.tsx`, `MoveContainerDraft.test.tsx`, `tests/e2e/locations.spec.mjs`
- **Próxima ação (do registro):** gates e CI do novo commit; o CI já passou, falta o registro dizer isso · **Autorizações:** merge
- **Registro:** [`proteger-mudanca-local.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/proteger-mudanca-local-20261201/docs/ia-tarefas/proteger-mudanca-local.md)

### painel-ia-ativas: este painel e o protocolo de retomada
- **Claude Code · aguardando** nova revisão independente após os ajustes P1 a P6
- **PR** [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) · `claude/painel-ia-ativas` · base `90e7f5e` · HEAD remoto: ver o PR
- **Último commit testado:** não se aplica (só documentação; verificações documentais no registro)
- **Reservados:** este arquivo, `COORDENACAO_IA.md`, `ia-tarefas/MODELO.md`, coordenação em `AGENTS.md` e `CLAUDE.md`
- **Próxima ação:** revisão; merge só com autorização (publica o site) · **Registro:** [`painel-ia-ativas.md`](ia-tarefas/painel-ia-ativas.md)

## Bloqueadas, preservadas e concluídas

| Tarefa | IA · status | Situação verificada | Registro |
| --- | --- | --- | --- |
| Fornecedores completo | Codex · **bloqueado** | [#111](https://github.com/luisdienstmanntd/cozinha-saas/pull/111), HEAD `bdef11b` (CI verde), 11 atrás da `main`. Depende do merge do #105; migrações `20991230…_provisorio` precisam de versão posterior a `20261129000000` e nunca podem ir ao hospedado como estão | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/gestao-fornecedores-20261130/docs/ia-tarefas/gestao-fornecedores-paralelo.md) |
| Anulação de recebimentos (E.0) | Codex · **aguardando** | [#112](https://github.com/luisdienstmanntd/cozinha-saas/pull/112), HEAD `b9e8750`, sem checks (`[skip ci]`). E.0 encerrada no papel; E.1+E.2 exigem autorização e estão **bloqueadas** por D-080 (merge), fornecedores | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/plano-anulacao-recebimento/docs/ia-tarefas/planejamento-anulacao-recebimento.md) |
| Auditoria de formulários | Codex · **aguardando** (declarado) | branch sem PR, HEAD `61502e3`; o #114 a cita como aceita (**divergência**) | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/auditoria-formularios-nao-salvos-20261201/docs/ia-tarefas/auditoria-formularios-nao-salvos.md) |
| Migrações controladas (D-081) | Claude Code · **concluído** (camadas 1–3) | aplicação homologada em 46664703550; recuperação integral de um projeto Supabase é pendência pré-piloto, sem tarefa aberta | [registro](ia-tarefas/migracoes-controladas.md) |
| Fornecedores: só contatos | Claude/Codex · **preservado** | [#102](https://github.com/luisdienstmanntd/cozinha-saas/pull/102), `9763507`, 45 atrás; conteúdo recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/fornecedor-contatos-so/docs/ia-tarefas/fornecedor-contatos.md) |
| Fornecedores: edição e exclusão | Codex · **preservado** | [#98](https://github.com/luisdienstmanntd/cozinha-saas/pull/98), `24f885c`, 49 atrás, `banco-api-e2e` vermelho; recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/fornecedor-contatos/docs/ia-tarefas/fornecedor-acoes.md) |

Não feche nem altere essas branches sem pedido de luis.
