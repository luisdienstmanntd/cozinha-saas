# Auditoria de proteção de formulários não salvos

- **Responsável / estado:** Codex; aguardando_aceite, 01/12/2026; somente auditoria e planejamento, sem implementação autorizada.
- **Branch / worktree / base:** `codex/auditoria-formularios-nao-salvos-20261201`; `D:/codex-auditoria-formularios-20261201`; `origin/main` `04b6cef`.
- **Objetivo:** inventariar perda real, solução existente, riscos de sessão e conflitos com #105/#110/#111/#112; propor arquitetura e testes para revisão independente.
- **Limites:** nenhum código funcional, migração, banco, hospedado, workflow, configuração, merge ou deploy; não alterar trabalho Claude ou outros PRs. Preservar stash e worktrees.
- **Arquivos previstos:** este registro, entrada específica de `IA_ESTADO.md` e documento de auditoria próprio.
- **Checkpoint inicial:** PRs #75 e #76 já integraram proteção de rascunhos e #77 corrigiu falso positivo; investigar a implementação antes de propor nova infraestrutura. PR #105 toca `BatchPanel`, `CatalogPanel` e `ProductionPanel`; #111 toca `CatalogPanel`; #110 e #112 compartilham documentos de coordenação. Não considerar arquivo compartilhado reservado por este registro.
- **Próximo passo:** inspecionar código, testes e PRs existentes; documentar comportamento observado versus hipótese, sem executar banco ou CI funcional.

## Checkpoint de auditoria — 01/12/2026

- A main já contém `useUnitDrafts` (#75), com correção de falso aviso #77; a descrição em `BACKLOG.md` é anterior e não representa todos os caminhos atuais. Não criar rastreador paralelo.
- Base inspecionada `04b6cef`: áreas de recebimento/produção/locais permanecem montadas; Equipe e Conta são montadas condicionalmente, e `MoveContainer` fecha sem marcador de descarte. Revogação e logout não devem ser interceptados. Descobertas são de leitura estática, não execução.
- PR #105 toca catálogo/recebimento/produção, #111 catálogo/fornecedores, #110 e #112 documentação compartilhada. Próximo: matriz de formulários e navegação, alternativas isoladas, testes e limites.

## Checkpoint para revisão — 01/12/2026

- [Auditoria e proposta](../AUDITORIA_FORMULARIOS_NAO_SALVOS.md) escritas: inventário, matriz dos caminhos, evidências estáticas, limitações de navegador, segurança de sessão, reaproveitamento do hook existente e alternativa de infraestrutura isolada apenas se justificada, arquivos e testes futuros. Sem alteração funcional; não integrar aos formulários antes de autorização.
- Diffs revisados: #105 introduz renomeação com cancelamento; #111 adiciona formulário de contatos e diálogo de edição; #110 e #112 são documentais com sobreposição no índice. Nenhuma branch ou PR destes alterado.
- Aguardando revisão independente e autorização específica para implementar; não houve execução de testes funcionais, E2E, banco ou CI nesta auditoria. Verificar links e `git diff --check` antes do commit; publicar apenas branch documental.
