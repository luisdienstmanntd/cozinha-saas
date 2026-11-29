# Tarefa: Corrigir cadastro de produto (renomear, arquivar, reativar)

- **ID:** corrigir-cadastro-produto
- **Responsável / sessão:** Claude Code (thread do projeto)
- **Estado:** aguardando_aceite
- **Objetivo e aceite:** fatia D da auditoria (#79): o proprietário corrige o nome e arquiva/reativa produto e preparação própria, com regra e auditoria no banco. Pedido de luis em 29/11/2026 ("prossiga com o recomendado, implementando testes, sem causar regressões").
- **Branch / worktree / base:** `claude/corrigir-cadastro-produto`, base `main` `b930ed9`
- **Arquivos e recursos em uso:** `supabase/migrations/20261129000000_product_corrections.sql`, `supabase/tests/product_corrections.test.sql`, `src/features/catalog/*`, `src/features/batches/components/BatchPanel.tsx` e `data/supabaseBatches.ts`, `src/features/production/components/ProductionPanel.tsx` e `domain/production.ts`, `src/features/history/domain/history.ts`, `tests/integration/product-corrections.test.mjs`, `tests/e2e/product-corrections.spec.mjs`, `docs/FASE_CORRIGIR_CADASTRO.md`, `docs/DECISOES.md` (D-080), `docs/IA_ESTADO.md`. Supabase local descartável usado só para testar.
- **Dependências e riscos:** #102 e #98 (fornecedores) tocam `src/features/catalog/*`, `DECISOES.md` e `IA_ESTADO.md`: conflito provável nesses arquivos, sem sobreposição de regra (esta fatia não mexe em fornecedor). Migração do #81 (Equipe) ainda pendente no hospedado: o `db push` deve listar as duas.
- **Próximo passo:** luis revisar o PR em rascunho; migração no hospedado e merge só com autorização (o merge publica o site).

## Checkpoints

### 29/11/2026 — Claude Code

- **Feito:** migração, pgTAP, gateway, tela, filtros em Receber/Produção, rótulos do Histórico, proteção para o banco sem a migração, testes de tela, gateway, integração e E2E.
- **Ambiente:** imagens do Supabase local baixadas por espelho (`mirror.gcr.io`) porque ghcr/ECR estavam bloqueados e o Docker Hub com limite; nada muda no repositório por isso.
