# Tarefa: migrações controladas do banco hospedado (D-081)

- **ID:** migracoes-controladas
- **Responsável / sessão:** Claude Code (sessão de projeto na nuvem)
- **Estado:** mesclada (#106); infraestrutura ativada e leitura validada em 30/11; escrita, backup, restauração e aplicação NÃO homologados; nenhuma migração aplicada. Ver MIGRACOES_CONTROLADAS_REGISTRO.md
- **Objetivo e aceite:** workflow do GitHub Actions para aplicar migrações no Supabase hospedado pelo navegador, com disparo só manual, pré-validação separada, aprovação humana obrigatória, conferência de projeto, commit, CI, arquivos e sha256, dry-run exato, bloqueio de migração inesperada ou fora de ordem, sem `--include-all`, backup verificável e criptografado, logs sem dados, uma execução por vez, permissões mínimas, versões fixadas, código não revisado longe dos segredos, validação posterior e recuperação documentada. Testes de sucesso, falha e bloqueio em bancos descartáveis com dados fictícios. Nada ativado, configurado ou aplicado.
- **Branch / worktree / base:** `claude/migracoes-controladas`, base `main` `b930ed9`.
- **Arquivos e recursos em uso:** `.github/workflows/migracoes-hospedado.yml` (novo), `.github/workflows/quality.yml` (um passo novo no job `banco-api-e2e`), `scripts/hosted-db/*` (novo), `tests/ci/hosted-db-lib.test.mjs`, `tests/hosted-db/flow.test.mjs`, `package.json` (script `test:hosted-db`), `docs/MIGRACOES_CONTROLADAS.md`, `docs/DECISOES.md` (D-081), `docs/IA_ESTADO.md`. Sem migração, sem mudança de tela.
- **Dependências e riscos (29/11, antes da ativação):** ativação exigia merge (publica o site, autorização de luis) e configuração única no GitHub e no Supabase (seção 5 do documento). D-080 (#105) e Fornecedores (#102) não foram alterados; a ordem de versões entre eles está explicada no documento. Riscos e limitações na seção 8.
- **Próximo passo (atualizado 30/11):** ver a sequência da seção 5 de MIGRACOES_CONTROLADAS_REGISTRO.md. (Texto original de 29/11: luis revisar o PR e mesclar com autorização; primeira execução real só em `somente-prevalidar`; já cumprido.)

## Checkpoints

### 29/11/2026 ~23:30 UTC — Claude Code (histórico: antes da ativação)
- **Planejado / feito:** proposta anterior (`solucao-nuvem-migracoes/`) usada como base, com correções: o rascunho executava `npm ci` e a CLI a partir do commit pedido (código não revisado com segredos) — agora tudo vem da `main` e do commit só se lê `supabase/migrations`; a CLI 3.0 usa `--remote=<url>` (não `--db-url`) e `--skip-vault`/`--yes`; o rascunho não conferia projeto, origem do commit, proteção do ambiente nem marcador; backup agora é conferido por contagem de linhas e decifrado de volta. Comportamento da CLI 3.0.0 medido num Postgres descartável: dry-run em JSON, funciona com papel só de leitura, recusa versão anterior à última sem `--include-all`, desfaz a transação da migração que falha.
- **Alterações e commits:** ver PR.
- **Testes:** `node --test tests/ci/hosted-db-lib.test.mjs` 30/30; `npm run test:hosted-db` 19/19 (Supabase local, bancos descartáveis); bateria completa registrada no PR.
- **Estado do ambiente:** nada criado no GitHub (ambientes, segredos, variáveis) nem no Supabase hospedado.
- **Pendências / riscos:** aceite de luis; primeira execução real não testada (pooler, permissões de `pg_dump` em `private`/`auth`, leitura do ambiente pela API).
- **Próximo passo:** revisão de luis.

### 29/11/2026 ~23:55 UTC — Claude Code (revisão técnica pedida por luis, 7 pontos)
- **Planejado / feito:** (1) papel `ci_leitura` testado com o script real e a CLI real; (2) backup agora cobre todos os esquemas do aplicativo e separa "dados do CozziGo" de "recuperação do projeto" (seção 7.1); (3) ordem corrigida: backup → upload → download e conferência → só então aplicar (antes o upload vinha depois da aplicação); (4) TLS `verify-full`/`verify-ca` obrigatório com certificado do Supabase (`SUPABASE_SSL_CA`, `SSL_MODE`); (5) execução só por tag `migracoes-*` + regra de tags + política do ambiente + impressão digital + CODEOWNERS; (6) nome e conteúdo das migrações já aplicadas conferidos com o commit; (7) testes ampliados sem enfraquecer os existentes.
- **Testes:** `tests/ci/hosted-db-lib.test.mjs` 43/43; `npm run test:hosted-db` 32/32 (inclui servidor Postgres TLS real). Bateria completa registrada no PR.
- **Estado do ambiente:** nada criado no GitHub nem no Supabase hospedado; sem segredos; sem migração aplicada; #98, #102, #105 intocados.
- **Pendências / riscos:** configuração das seções 5.1–5.5; primeira execução `somente-prevalidar` (pooler, nome do certificado, permissões do `pg_dump`); ensaio de restauração; Storage/Vault/pg_cron fora do backup.
- **Próximo passo:** decisão de luis sobre o merge do PR (desligado).

### 30/11/2026 ~02:30 UTC — Claude Code
- **Planejado / feito:** #106 mesclado em 29/11 ~23:50 UTC (`10fcbee`). luis configurou ambientes, regra de tags, certificado, TLS e segredos; primeira pré-validação real com sucesso (execução 46336022391, tag `migracoes-2026-11-30-1`, única pendente `20261129000000_product_corrections.sql`). Registrado em `MIGRACOES_CONTROLADAS_REGISTRO.md`. PR separado atualiza as ações para Node 24 (#107); proposta de ensaio de backup/restauração e sequência até a D-080 no registro.
- **Testes:** só documentação neste PR; o PR das ações roda `test:ci-scripts` 72/72.
- **Estado do ambiente:** nenhuma migração aplicada; nenhuma tag nova; #105, #98 e #102 intocados.
- **Pendências / riscos:** backup, envio do artefato e restauração ainda sem prova no hospedado; #105 desatualizado (conflitos só em docs).
- **Próximo passo:** decisão de luis sobre a sequência da seção 5 do registro.
