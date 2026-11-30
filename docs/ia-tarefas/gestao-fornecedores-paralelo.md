# Tarefa: gestão completa de fornecedores em paralelo

- **Responsável / estado:** Codex; em_andamento, sessão 30/11/2026.
- **Branch / worktree / base:** `codex/gestao-fornecedores-20261130`, `D:/codex-fornecedores-20261130`, main `0c9e364`.
- **Objetivo e aceite:** recuperar #98 e #102 sem duplicar código; contatos opcionais, edição e exclusão conforme regras já aprovadas, com auditoria, preservação do histórico e isolamento; testes completos e PR próprio em rascunho.
- **Limites:** não modificar main, PRs ou branches de terceiros, D-081, workflows, hospedado ou Cloudflare; não definir versão definitiva de migrações antes da D-080. Testes somente com dados fictícios e infraestrutura local isolada; não resetar bancos existentes.
- **Dependências / risco:** #105 (D-080) trabalha simultaneamente em `catalogGateway.ts`, `CatalogPanel.tsx`, `supabaseCatalog.ts`, `catalog.ts`, auditoria e `validate-isolation.test.mjs`. #107 já integrado; #108 ainda aberto; Claude é responsável pela D-081, restauração e #105. Não alterar a branch dele. Consultar commits e registrar interseções antes de editar.
- **Plano:** comparar #98 completo e #102; reproduzir e localizar falhas de FK, auditoria, limpeza e isolamento; aproveitar código existente em incrementos e testes de comportamento; preservar regras de nome e recebimentos; validar localmente e preparar PR rascunho. Migrações em versão provisória, não aplicáveis no hospedado até nova ordem ser decidida.
- **Próximo passo:** auditar diferenças, regras e testes, verificar disponibilidade de Docker e dependências, registrar estratégia antes de alterações funcionais.

## Checkpoint — 30/11/2026

- Docker disponível; banco `supabase_db_cozinha-saas` e serviço `calchub-postgres-1` pertencem a outras tarefas e serão preservados. Não acessar Supabase hospedado nem Cloudflare. Stash existente e demais worktrees preservados.
- #98 (`24f885c`) inclui contatos, edição, exclusão, RPCs e auditoria; #102 (`9763507`) reaplica somente contatos do #98 e informa falhas de FK/`validate-isolation` na parte de ações. #105 (`360cab8`) altera catálogo e testes de isolamento em paralelo; compartilhar diagnóstico sem editar sua branch. Gates e capturas ainda não executados nesta tarefa.
