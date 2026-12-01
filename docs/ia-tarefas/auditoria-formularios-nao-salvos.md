# Auditoria de proteção de formulários não salvos

- **Responsável / estado:** Codex; em_andamento, 01/12/2026; somente auditoria e planejamento, sem implementação autorizada.
- **Branch / worktree / base:** `codex/auditoria-formularios-nao-salvos-20261201`; `D:/codex-auditoria-formularios-20261201`; `origin/main` `04b6cef`.
- **Objetivo:** inventariar perda real, solução existente, riscos de sessão e conflitos com #105/#110/#111/#112; propor arquitetura e testes para revisão independente.
- **Limites:** nenhum código funcional, migração, banco, hospedado, workflow, configuração, merge ou deploy; não alterar trabalho Claude ou outros PRs. Preservar stash e worktrees.
- **Arquivos previstos:** este registro, entrada específica de `IA_ESTADO.md` e documento de auditoria próprio.
- **Checkpoint inicial:** PRs #75 e #76 já integraram proteção de rascunhos e #77 corrigiu falso positivo; investigar a implementação antes de propor nova infraestrutura. PR #105 toca `BatchPanel`, `CatalogPanel` e `ProductionPanel`; #111 toca `CatalogPanel`; #110 e #112 compartilham documentos de coordenação. Não considerar arquivo compartilhado reservado por este registro.
- **Próximo passo:** inspecionar código, testes e PRs existentes; documentar comportamento observado versus hipótese, sem executar banco ou CI funcional.
