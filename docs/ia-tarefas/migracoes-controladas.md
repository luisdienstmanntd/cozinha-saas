# Tarefa: migrações controladas do banco hospedado (D-081)

- **ID:** migracoes-controladas
- **Responsável / sessão:** Claude Code (sessão de projeto na nuvem)
- **Estado:** aguardando_aceite
- **Objetivo e aceite:** workflow do GitHub Actions para aplicar migrações no Supabase hospedado pelo navegador, com disparo só manual, pré-validação separada, aprovação humana obrigatória, conferência de projeto, commit, CI, arquivos e sha256, dry-run exato, bloqueio de migração inesperada ou fora de ordem, sem `--include-all`, backup verificável e criptografado, logs sem dados, uma execução por vez, permissões mínimas, versões fixadas, código não revisado longe dos segredos, validação posterior e recuperação documentada. Testes de sucesso, falha e bloqueio em bancos descartáveis com dados fictícios. Nada ativado, configurado ou aplicado.
- **Branch / worktree / base:** `claude/migracoes-controladas`, base `main` `b930ed9`.
- **Arquivos e recursos em uso:** `.github/workflows/migracoes-hospedado.yml` (novo), `.github/workflows/quality.yml` (um passo novo no job `banco-api-e2e`), `scripts/hosted-db/*` (novo), `tests/ci/hosted-db-lib.test.mjs`, `tests/hosted-db/flow.test.mjs`, `package.json` (script `test:hosted-db`), `docs/MIGRACOES_CONTROLADAS.md`, `docs/DECISOES.md` (D-081), `docs/IA_ESTADO.md`. Sem migração, sem mudança de tela.
- **Dependências e riscos:** ativação exige merge (publica o site, autorização de luis) e configuração única no GitHub e no Supabase (seção 5 do documento). D-080 (#105) e Fornecedores (#102) não foram alterados; a ordem de versões entre eles está explicada no documento. Riscos e limitações na seção 8.
- **Próximo passo:** luis revisar o PR; se aprovar, mesclar com autorização explícita e fazer a configuração da seção 5; primeira execução real só em `somente-prevalidar`.

## Checkpoints

### 29/11/2026 ~23:30 UTC — Claude Code
- **Planejado / feito:** proposta anterior (`solucao-nuvem-migracoes/`) usada como base, com correções: o rascunho executava `npm ci` e a CLI a partir do commit pedido (código não revisado com segredos) — agora tudo vem da `main` e do commit só se lê `supabase/migrations`; a CLI 3.0 usa `--remote=<url>` (não `--db-url`) e `--skip-vault`/`--yes`; o rascunho não conferia projeto, origem do commit, proteção do ambiente nem marcador; backup agora é conferido por contagem de linhas e decifrado de volta. Comportamento da CLI 3.0.0 medido num Postgres descartável: dry-run em JSON, funciona com papel só de leitura, recusa versão anterior à última sem `--include-all`, desfaz a transação da migração que falha.
- **Alterações e commits:** ver PR.
- **Testes:** `node --test tests/ci/hosted-db-lib.test.mjs` 30/30; `npm run test:hosted-db` 19/19 (Supabase local, bancos descartáveis); bateria completa registrada no PR.
- **Estado do ambiente:** nada criado no GitHub (ambientes, segredos, variáveis) nem no Supabase hospedado.
- **Pendências / riscos:** aceite de luis; primeira execução real não testada (pooler, permissões de `pg_dump` em `private`/`auth`, leitura do ambiente pela API).
- **Próximo passo:** revisão de luis.
