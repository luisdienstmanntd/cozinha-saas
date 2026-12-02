# Diagnóstico isolado — cross-spawn

## Estado atual

- **Responsável / estado:** Codex; em_andamento, 02/12/2026.
- **Branch / worktree / base:** `codex/diagnostico-cross-spawn-20261202`; `D:/codex-diagnostico-cross-spawn-20261202`; `origin/main` `ff403e0`.
- **Objetivo:** confirmar cadeia e advisory, avaliar exclusivamente em cópia descartável atualização limitada, comparar `npm audit` antes/depois e preparar proposta para futura autorização.
- **Recursos próprios:** este registro, própria entrada em `docs/IA_ESTADO.md`, diretório de experimento fora dos worktrees do projeto. Não reservar package/lockfile; preservá-los em todas as branches.
- **Restrições:** sem PR funcional, sem `npm audit fix --force`, sem atualização de dependências do projeto, sem banco/hospedado, sem merge/deploy; coordenar futura execução com D-080.
- **Coordenação:** #105 `58d4513` aberto, Claude ativo; #116 painel lido em `3bf661e`; #114 aceite registrado em branch separada; #111 e #112 preservados.
- **Próximo passo:** criar cópia experimental isolada de package/lockfile, confirmar npm/audit antes e após atualização estrita, comparar integralmente diff e preservar resultados sem segredos.
