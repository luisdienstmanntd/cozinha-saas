# Tarefa: planejamento da validade automática por regras

- **ID:** plano-validade-automatica
- **Responsável / sessão:** Claude Code (thread "Planejar validade automática" do projeto, 01/12/2026)
- **Estado:** aguardando_aceite
- **Objetivo e aceite:** só análise e planejamento ([PLANO_VALIDADE_AUTOMATICA.md](../PLANO_VALIDADE_AUTOMATICA.md)); aceite = revisão de luis e respostas às decisões P-* (§16). Nenhuma implementação, migração, workflow, alteração no hospedado ou em PR ativo.
- **Branch / worktree / base:** `claude/plano-validade-automatica`, clone de nuvem, base `main` `ff403e0`
- **Arquivos e recursos em uso:** `docs/PLANO_VALIDADE_AUTOMATICA.md`, `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md`, este registro, a própria entrada em `IA_ESTADO.md`
- **Dependências e riscos:** a implementação futura depende do #111 (fornecedores) no catálogo (o #105/D-080 foi concluído em 02/12) e precisa ser sequenciada com a Fatia E (#112). D-082 citada só como referência, não reservada.
- **Próximo passo:** aguardar a revisão de luis; nenhuma etapa V1+ começa sem aceite próprio.

## Estado atual

- **Status:** aguardando_aceite
- **Branch / worktree / PR:** `claude/plano-validade-automatica` / clone de nuvem / PR rascunho (ver GitHub)
- **Commit base:** `ff403e0`; `main` `ff9cf66` incorporada por merge em 02/12
- **Último commit de código testado:** nenhum (só documentação; nenhum teste executado, pois não há código alterado)
- **Alterações locais não publicadas:** nenhuma após o push
- **Atualizado em:** 02/12/2026 17:10 UTC
- **Arquivos e recursos reservados:** `docs/PLANO_VALIDADE_AUTOMATICA.md`, `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md`, `docs/ia-tarefas/plano-validade-automatica.md`
- **Dependências:** #111, #112, #118/#120 (só para a implementação futura); #105 resolvido
- **Último marco concluído:** decisões P0–P11 detalhadas para discussão e plano atualizado para a `main` `ff9cf66`
- **Próxima ação:** discussão das decisões P0–P11 com luis (nenhuma decidida); perguntas T1–T10 vão para a RT
- **Bloqueios / autorizações pendentes:** aceite do plano; nenhuma implementação autorizada

## Checkpoints

### 01/12/2026 23:52 UTC — Claude Code
- **Planejado / feito:** lidos `AGENTS.md`, `CLAUDE.md`, `COORDENACAO_IA.md`, `IA_ATIVAS.md` (versão do PR #116), PRs abertos (#98, #102, #105, #111, #112, #114, #116) e `git ls-remote --heads origin`; auditadas D-004, D-019 a D-058, D-073 a D-081, desenhos das fases 6 e 7, migrações, testes e telas ligadas à validade. Antes da primeira alteração: branch criada a partir de `ff403e0`, sem outras mudanças.
- **Alterações e commits:** nenhuma ainda.
- **Testes:** não aplicável.
- **Estado do ambiente:** nenhum banco local ou hospedado usado; nenhum workflow consultado ou disparado.
- **Pendências / riscos:** nenhum.
- **Próximo passo:** escrever o plano e o registro, publicar em PR rascunho.

### 02/12/2026 00:05 UTC — Claude Code
- **Planejado / feito:** escrito `docs/PLANO_VALIDADE_AUTOMATICA.md` (estado atual, auditoria, mapa de impacto, modelo de dados, motor no banco, precedência, transições, modos e exceções, sem regra, etiquetas/QR, compatibilidade, conflitos, roadmap V0–V9, decisões P-* e T-*, riscos), este registro e a entrada em `IA_ESTADO.md`.
- **Alterações e commits:** só os três arquivos de documentação; commit e push da branch `claude/plano-validade-automatica` (hash no Git), sem `[skip ci]`.
- **Testes:** nenhum teste executado (sem código). A CI do PR roda normalmente.
- **Estado do ambiente:** nenhum banco usado; o painel `IA_ATIVAS.md` não foi editado (cabe ao PR de consolidação #116).
- **Pendências / riscos:** aceite de luis; decisões P-*; perguntas à RT.
- **Próximo passo:** aguardar revisão de luis no PR.

### 02/12/2026 16:45 UTC — Claude Code
- **Planejado / feito:** pedido de luis (16:43 UTC) para amadurecer só o planejamento do #117. Conferidos `main` `ff9cf66` (#119, #105 e #121 mesclados; D-080 concluída), PRs abertos (#98, #102, #111, #112, #114, #116, #117, #118, #120) e o painel do #116 (16:35 UTC). Antes de alterar: `main` incorporada por merge (sem conflito).
- **Próximo passo:** escrever o documento de decisões e atualizar o plano.

### 02/12/2026 17:10 UTC — Claude Code
- **Planejado / feito:** novo `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md` (P0–P11 com situação atual, proposta, exemplo, alternativas, recomendação para discussão, impacto e dependências; separação entre decisões comerciais/operacionais e técnicas da RT; análise de categorias da empresa com particularidades por unidade, modelos M1–M4). Plano atualizado: estado da `main` e dos PRs, dependências, ponte para o novo documento. Nenhuma decisão tomada.
- **Alterações e commits:** só documentação, na branch `claude/plano-validade-automatica` (hash no Git), sem `[skip ci]`.
- **Testes:** nenhum (sem código).
- **Pendências / riscos:** discussão e escolhas de luis; RT.
- **Próximo passo:** aguardar a discussão de luis.
