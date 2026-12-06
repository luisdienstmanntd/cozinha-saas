# Tarefa: validade automática, primeira fatia (cadastro de regras)

- **ID:** validade-regras-cadastro
- **Responsável / sessão:** Claude Code (thread "Planejar validade automática" do projeto)
- **Estado:** em_andamento
- **Objetivo e aceite:** cadastro e gerenciamento de regras de validade (regras, versões, liberação técnica) e categoria Pastosos/doces, **sem efeito nos fluxos operacionais**. Desenho e critérios em [PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md](../PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md) (§§1–7, na branch `claude/plano-validade-automatica`, PR #117), aprovado por luis em 06/12/2026 02:19 UTC (D-083, limites 1–2160 h e 1–365 dias, só proprietário).
- **Branch / worktree / base:** `claude/validade-regras-cadastro`, worktree de nuvem, base `main` `65b649e`
- **Arquivos e recursos em uso:** duas migrações novas (`202612060000xx`), `supabase/tests/expiry_rules*.test.sql`, `src/features/expiry-rules/*`, `src/features/catalog` (só a lista de categorias), `docs/DECISOES.md` (D-083), este registro e a entrada em `IA_ESTADO.md`
- **Dependências e riscos:** reserva do Codex em `src/features/catalog/*` (#98/#102 fornecedores, só contatos): conferir antes de tocar; migrações de fornecedores têm timestamps `20261203…`, as novas ficam depois. Aplicação no hospedado só pelo D-081 com autorização específica; sem merge, deploy nem subagentes.
- **Próximo passo:** migração 1 (categoria Pastosos/doces) e testes.

## Estado atual

- **Status:** em_andamento
- **Branch / worktree / PR:** `claude/validade-regras-cadastro` / clone de nuvem / PR rascunho (ver GitHub)
- **Commit base:** `65b649e`
- **Último commit de código testado:** nenhum
- **Alterações locais não publicadas:** nenhuma
- **Atualizado em:** 06/12/2026 02:30 UTC
- **Arquivos e recursos reservados:** ver acima; banco local descartável da própria sessão
- **Dependências:** #117 (só documental), D-081 para o hospedado
- **Último marco concluído:** conferência de `main` `65b649e`, PRs abertos (#98, #102, #112, #114, #116, #117, #118, #127) e ambiente local (Docker, dependências)
- **Próxima ação:** escrever e testar a migração da categoria
- **Bloqueios / autorizações pendentes:** nenhum para a implementação local; hospedado e merge dependem de luis

## Checkpoints

### 06/12/2026 02:30 UTC — Claude Code
- **Planejado / feito:** luis aprovou o desenho (cartão de decisão). Antes da primeira alteração: `main` `65b649e`, PRs abertos e painel conferidos; branch e worktree criados; dependências instaladas; Docker iniciado.
- **Alterações e commits:** só este registro.
- **Testes:** nenhum ainda.
- **Estado do ambiente:** banco local descartável ainda não iniciado.
- **Pendências / riscos:** imagens do Supabase local podem exigir espelho (registro da D-081).
- **Próximo passo:** migração 1, testes, migração 2.
