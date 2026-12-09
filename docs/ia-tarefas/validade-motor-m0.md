# Tarefa: motor de validade, M0 (inventário e testes de regressão)

- **ID:** validade-motor-m0
- **Responsável / sessão:** Claude Code (thread "Planejar validade automática" do projeto)
- **Estado:** em_andamento (PR rascunho; aguarda conferência de luis)
- **Objetivo e aceite:** M0 do [planejamento do motor](../PLANO_MOTOR_VALIDADE.md) (D-085, numeração conferida livre em 08/12/2026): inventário das funções e telas que usam validade e testes de regressão do comportamento **atual**. **Nenhum código funcional alterado**; sem M1, sem ativar o motor, sem migração, sem banco hospedado. Autorização de luis em 08/12/2026.
- **Branch / worktree / base:** `claude/validade-motor-m0`, worktree de nuvem, base `main` `95a3524`
- **Arquivos e recursos em uso (reservas):** só arquivos **novos**: `docs/INVENTARIO_VALIDADE_M0.md`, `supabase/tests/expiry_legacy_regression.test.sql`, `supabase/tests/expiry_legacy_order.test.sql`, `tests/ci/expiry-inventory.test.mjs`, este registro e uma seção própria em `docs/IA_ESTADO.md`. Nenhum arquivo funcional, migração ou workflow.
- **Dependências e riscos:** a M1b e a M3 tocam funções que a Fatia E (#112, Codex) também altera (`handle_container`, `list_containers`, `find_operation`, saldo); a M0 não toca nenhuma. O planejamento revisado está no #130 (aguarda conferência documental).
- **Próximo passo:** luis confere o PR da M0 e o SHA do #130; M1a só com autorização específica.

## Estado atual

- **Status:** em_andamento
- **Branch / worktree / PR:** `claude/validade-motor-m0` / clone de nuvem / PR rascunho (número no painel)
- **Commit base:** `95a3524`
- **Atualizado em:** 08/12/2026 01:20 UTC
- **Último marco concluído:** pgTAP 36 arquivos, 1889 testes verdes em banco local descartável; `test:ci-scripts` 98 verdes; lint do arquivo novo limpo

## Checkpoints

### 08/12/2026 01:10 UTC — Claude Code (M0 concluída para conferência)

- **Planejado / feito:** inventário (banco: 11 funções, 9 colunas, restrições e índices; interface: 22 arquivos) e três guardas/testes novos: `expiry_legacy_regression.test.sql` (inventário, motor ausente, fórmula do limite do dia em 10 fusos incluindo salto de horário de verão, instantes de meia-noite), `expiry_legacy_order.test.sql` (ordem total e paginação com datas iguais, baldes do resumo, consumo no dia e no dia seguinte, descarte do vencido) e `tests/ci/expiry-inventory.test.mjs` (arquivos de `src/` coincidem com o inventário).
- **Alterações e commits:** só testes e documentação; nenhum código funcional, migração ou workflow.
- **Testes:** `npx supabase test db` (banco local descartável, 127.0.0.1): 36 arquivos, 1889 testes, PASS; `npm run test:ci-scripts`: 98 PASS; `eslint tests/ci` sem avisos. Antes disso, um teste novo falhou duas vezes por erro meu de fixture (tipo de saída `discard` e motivo obrigatório); corrigido no próprio teste.
- **Pendências / riscos:** a guarda falha de propósito quando uma fatia futura mudar funções, colunas ou arquivos listados; a fatia deve atualizar teste e inventário. Lacunas conhecidas no §5 do inventário.
- **Próximo passo:** conferência de luis; M1a só com autorização.

### 08/12/2026 01:20 UTC — Claude Code (ajustes da revisão independente e atualização pela `main`)

- **Planejado / feito:** a guarda `tests/ci/expiry-inventory.test.mjs` passou a usar `fileURLToPath` (compatível com Windows e Linux) e a varrer **todo `src/`** (não só `src/features`; inclui o apoio de teste `src/test/fakeContainers.ts`); o inventário foi ajustado. O #130 (planejamento revisado, `9ee69db`) foi **mesclado** por autorização de luis, com CI verde no SHA exato, na `main` `093e811`; esta branch recebeu a `main` por **merge** (sem rebase nem push forçado), preservando os registros das duas fatias.
- **Alterações e commits:** só testes e documentação; nenhum código funcional, migração ou workflow.
- **Testes:** ver o resultado dos gates no PR (rodados de novo depois do merge, em banco local descartável).
- **Pendências / riscos:** #131 **não** pode ser mesclado sem nova autorização de luis; M1a **não** autorizada.
- **Próximo passo:** luis aceita o SHA final do #131.
