# Painel de tarefas ativas entre IAs

Fotografia consolidada, **não é bloqueio** nem fonte de verdade: o Git e o GitHub prevalecem. Leia depois das regras permanentes e antes de escolher uma tarefa ([protocolo](COORDENACAO_IA.md)). Cada entrada traz só referências e o mínimo para decidir; detalhes ficam no registro da tarefa, na branch dela. Histórico encerrado: [IA_ESTADO.md](IA_ESTADO.md).

- **Consolidado por:** Claude Code, 01/12/2026 13:05 UTC, a partir da API do GitHub; `main` em `90e7f5e`.
- **Como atualizar:** só o consolidador da vez edita este arquivo ([§ Concorrência](COORDENACAO_IA.md#concorrência-e-consolidação-do-painel)). As demais IAs atualizam o bloco "Estado atual" do próprio registro, na própria branch.
- **Ler o registro remoto mais recente sem merge:** `git fetch origin <branch>` e `git show origin/<branch>:docs/ia-tarefas/<id>.md`.
- Campos não verificáveis daqui aparecem como "não registrado" ou "declarado no registro"; nada foi presumido.

## Ativas

### proteger-mudanca-local: proteger rascunho da mudança de local
- **IA / status:** Codex · em_andamento (revisão independente do próprio PR iniciada em 01/12)
- **Branch / worktree:** `codex/proteger-mudanca-local-20261201` · `D:/codex-proteger-mudanca-local-20261201` (declarado no registro)
- **PR:** [#114](https://github.com/luisdienstmanntd/cozinha-saas/pull/114) rascunho · **base** `90e7f5e` · **último commit** `20b0502` (01/12 12:22 UTC; checks `quality` e `banco-api-e2e` verdes nesse commit)
- **Último checkpoint:** 01/12/2026, hora não registrada (seção "P1–P3")
- **Reservados:** `src/features/locations/components/MoveContainer.tsx`, `MoveContainerDraft.test.tsx`, `tests/e2e/locations.spec.mjs`
- **Depende de:** auditoria `61502e3` (abaixo) · **Último marco:** correção local de cancelamento e resposta tardia, com reprodução prévia
- **Próxima ação:** executar gates e CI do novo commit · **Bloqueios:** nenhum registrado
- **Autorizações pendentes:** merge (publica o site); proposta separada de `cross-spawn` só no lockfile
- **Registro:** [`proteger-mudanca-local.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/proteger-mudanca-local-20261201/docs/ia-tarefas/proteger-mudanca-local.md)

### corrigir-cadastro-produto: renomear, arquivar e reativar produto (D-080)
- **IA / status:** Claude Code · aguardando_aceite
- **Branch / worktree:** `claude/corrigir-cadastro-produto` · worktree de nuvem, não persistente
- **PR:** [#105](https://github.com/luisdienstmanntd/cozinha-saas/pull/105) rascunho · **base** `b930ed9`, `main` `90e7f5e` mesclada · **último commit** `58d4513` (01/12 12:37 UTC; CI e Cloudflare verdes)
- **Último checkpoint:** registro em 29/11/2026; atualização de 01/12 está só no corpo do PR (divergência a reconciliar no registro)
- **Reservados:** `supabase/migrations/20261129000000_product_corrections.sql`, `src/features/catalog/*`, `BatchPanel.tsx`, `ProductionPanel.tsx`, `history.ts`, D-080
- **Depende de:** fluxo D-081 (aplicação não homologada) · **Último marco:** branch atualizada com a `main`, migração idêntica (pacote `49b1a487…`)
- **Próxima ação:** aplicar a migração pelo fluxo D-081 (`prevalidar-e-aplicar`); só então merge
- **Bloqueios:** aplicação de migração ainda não homologada
- **Autorizações pendentes:** aplicação no hospedado; merge (publica o site), nessa ordem
- **Registro:** [`corrigir-cadastro-produto.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/corrigir-cadastro-produto/docs/ia-tarefas/corrigir-cadastro-produto.md)

### migracoes-controladas: fluxo D-081 (aplicação ainda não homologada)
- **IA / status:** Claude Code · "mesclada (#106)" no cabeçalho do registro; pela entrada de 01/12 em `IA_ESTADO.md`, infraestrutura, pré-validação e backup/restauração homologados, aplicação não
- **Branch / PR:** sem PR aberto; última integração [#110](https://github.com/luisdienstmanntd/cozinha-saas/pull/110) em `90e7f5e` · **base** `main`
- **Último checkpoint:** 01/12/2026, hora não registrada ("segundo ensaio homologado e plano da D-080")
- **Reservados:** `.github/workflows/migracoes-hospedado.yml`, `scripts/hosted-db/`, ambientes `banco-testes-*`, tags `migracoes-*`
- **Último marco:** `ensaio-backup` homologado (tag `migracoes-2026-12-01-4`)
- **Próxima ação:** primeira aplicação real com a D-080, conforme [§7 do registro](MIGRACOES_CONTROLADAS_REGISTRO.md#7-retomada-da-d-080-pr-105-plano-ainda-não-executado)
- **Bloqueios:** nenhum técnico registrado · **Autorizações pendentes:** tag nova e aprovação do ambiente por luis
- **Registro:** [`migracoes-controladas.md`](ia-tarefas/migracoes-controladas.md)

### gestao-fornecedores-paralelo: contatos, edição e exclusão auditada
- **IA / status:** Codex · aguardando revisão humana; "congelado" segundo o registro do #112
- **Branch / worktree:** `codex/gestao-fornecedores-20261130` · `D:/codex-fornecedores-20261130` (declarado)
- **PR:** [#111](https://github.com/luisdienstmanntd/cozinha-saas/pull/111) rascunho · **base** `0c9e364` declarada, merge-base atual `43503b4` (11 atrás da `main`) · **último commit** `bdef11b` (30/11 16:31 UTC; CI e Cloudflare verdes)
- **Último checkpoint:** 30/11/2026 ("Resultado para revisão")
- **Reservados:** `src/features/catalog/*`, `src/shared/ui/IconButton.tsx`, migrações provisórias `20991230000001/2_*_provisorio.sql`, testes de fornecedor e `validate-isolation`
- **Depende de:** D-080 (#105) e D-081 · **Último marco:** gates locais e CI verdes
- **Próxima ação:** após D-080 integrada, renumerar migrações e conciliar `catalog`/isolamento
- **Bloqueios:** versões provisórias nunca podem ir ao hospedado · **Autorizações pendentes:** revisão; aplicação; merge
- **Registro:** [`gestao-fornecedores-paralelo.md`](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/gestao-fornecedores-20261130/docs/ia-tarefas/gestao-fornecedores-paralelo.md)

### painel-ia-ativas: este painel e o protocolo de retomada
- **IA / status:** Claude Code · em_andamento (WIP) · **Branch:** `claude/painel-ia-ativas` · **PR:** [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) rascunho · **base** `90e7f5e`
- **Reservados:** este arquivo, `COORDENACAO_IA.md`, `ia-tarefas/MODELO.md`, seção de coordenação de `AGENTS.md`, `CLAUDE.md`
- **Próxima ação:** revisão independente · **Autorizações pendentes:** merge (publica o site)
- **Registro:** [`painel-ia-ativas.md`](ia-tarefas/painel-ia-ativas.md)

## Bloqueadas ou preservadas em rascunho

| Tarefa | IA | Situação verificada | Registro |
| --- | --- | --- | --- |
| Plano de anulação de recebimentos (E.0) | Codex | [#112](https://github.com/luisdienstmanntd/cozinha-saas/pull/112) rascunho, `b9e8750`; E.0 encerrada no papel; E.1+E.2 aguardam D-080, D-081, fornecedores e autorização | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/plano-anulacao-recebimento/docs/ia-tarefas/planejamento-anulacao-recebimento.md) |
| Auditoria de formulários não salvos | Codex | branch sem PR, `61502e3`; registro diz aguardando_aceite, mas o #114 a cita como aceita | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/auditoria-formularios-nao-salvos-20261201/docs/ia-tarefas/auditoria-formularios-nao-salvos.md) |
| Fornecedores: só contatos | Claude/Codex | [#102](https://github.com/luisdienstmanntd/cozinha-saas/pull/102) rascunho, `9763507`, 45 atrás; registro diz bloqueada; conteúdo recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/claude/fornecedor-contatos-so/docs/ia-tarefas/fornecedor-contatos.md) |
| Fornecedores: contatos, edição e exclusão | Codex | [#98](https://github.com/luisdienstmanntd/cozinha-saas/pull/98) rascunho, `24f885c`, 49 atrás, `banco-api-e2e` vermelho; recuperado no #111 | [registro](https://github.com/luisdienstmanntd/cozinha-saas/blob/codex/fornecedor-contatos/docs/ia-tarefas/fornecedor-acoes.md) |

Não feche nem altere essas branches sem pedido de luis: são preservadas como histórico.
