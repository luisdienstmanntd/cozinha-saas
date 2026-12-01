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

### 30/11/2026 ~17:00 UTC — Claude Code (ensaio de backup e restauração)

- **Planejado / feito:** autorização de luis às 13:48 UTC. #107 e #108 mesclados (`main` `ee87264`); tag `migracoes-2026-11-30-2` criada por luis; segunda pré-validação real com sucesso (46431569818; proteção de tags lida pela API). Implementada a operação `ensaio-backup` em branch própria `claude/ensaio-backup-d081`: backup por snapshot único (`pg_dump --snapshot`), catálogo comparável (`scripts/hosted-db/catalog.mjs`), modo ensaio (`scripts/hosted-db/ensaio.mjs`), job `ensaio` no workflow, restauração num PostgreSQL descartável sem rede. A restauração real acusou dois problemas no primeiro teste (esquema `public` já existente e privilégios do `public`); resolvidos listando o dump sem a criação de `public`.
- **Testes:** `tests/hosted-db` 43/43 (11 novos do ensaio, 32 anteriores sem alteração); `tests/ci/hosted-db-lib.test.mjs` 52/52. Bateria completa registrada no PR.
- **Estado do ambiente:** nenhuma tag, segredo ou configuração alterados; nada rodou no hospedado; nenhuma migração aplicada; #98, #102 e #105 intocados.
- **Pendências / riscos:** incógnitas só resolvidas no hospedado (snapshot no pooler, dump completo de `auth`, versão do PostgreSQL); precisa revisão independente, merge autorizado e **tag nova** antes da primeira execução.
- **Próximo passo:** revisão independente e decisão de luis.

### 30/11/2026 ~19:00 UTC — Claude Code (revisão independente P1 a P5 do PR #109)

- **Planejado / feito:** P1 diagnósticos controlados em vez de saída bruta (`diagnose`/`describeError`/`Safe`); P2 catálogo ampliado (donos, SECURITY DEFINER, configuração de funções, views, grant option, gatilhos, tipos, sequências, privilégios de coluna e padrão) sem normalizar espaços, restauração agora mantém donos; P3 `auth` no catálogo e testes com a estrutura real do `auth` local (inclui recuperação em projeto novo via dump só de dados); P4 aplicação só aceita manifesto e conferência `aplicacao`; P5 retenção 3 dias no ensaio e 14 na aplicação.
- **Testes ajustados:** em `flow.test.mjs`, a expectativa do erro de `pg_dump` deixou de esperar o texto bruto do stderr (agora espera o diagnóstico controlado) e a falha simulada de criptografia passou a lançar `Safe` (como o código real). Nenhuma expectativa foi enfraquecida.
- **Estado do ambiente:** nada rodou no hospedado; sem tags, segredos ou migrações; #98, #102 e #105 intocados.
- **Próximo passo:** nova revisão independente.

### 30/11/2026 ~16:30 UTC — Claude Code (integração do PR #109)

- **Planejado / feito:** revisão independente aprovou o commit `94e0a38` (CI run 46452247878). Com autorização de luis: HEAD e checks conferidos, descrição do PR atualizada, PR #109 integrado na `main` (`43503b4184b08646aa653392ff08fd218b0aaff6`). Registro com as instruções de homologação na seção 6.2 do registro.
- **Estado do ambiente:** nenhuma tag criada por mim, workflow não executado, nada aplicado, hospedado intocado; #98, #102 e #105 intocados.
- **Próximo passo:** luis cria a tag `migracoes-2026-11-30-3` e roda `ensaio-backup` (aprovação do ambiente).

### 30/11/2026 ~23:00 UTC — Claude Code (primeiro ensaio real: 14 restrições CHECK)

- **Planejado / feito:** primeiro ensaio real (tag `-3`, execução 46523591797) passou até o catálogo e bloqueou em 14 CHECKs. Causa: AND aninhado do BETWEEN reescrito pelo parser no restore (mesma lógica). Reproduzido localmente com o esquema real. Correção em `claude/equivalencia-restricoes-d081`: equivalência provada reanalisando o texto de origem no banco descartável; mudança real continua bloqueando. Aviso do Vault virou informativo. Evidência parcial registrada no PR #110 (sem merge).
- **Testes:** `tests/hosted-db/restricoes-equivalencia.test.mjs` (primeira versão: equivalência, divergências reais, esquema real das migrações); `tests/ci/hosted-db-lib.test.mjs` 56.
- **Estado do ambiente:** nada rodou no hospedado; sem tags, segredos ou migrações; #98, #102, #105 e #111 (Fornecedores) intocados.
- **Próximo passo:** revisão independente; depois do merge, nova tag (`-4`) para repetir o ensaio.

### 01/12/2026 — Claude Code (revisão independente P1 a P3 do PR #113)

- **Planejado / feito:** P1 prova de equivalência amarrada à evidência (md5 do texto = catálogo de origem, chave/esquema/tabela/nome coerentes, mesmo `search_path`, mesmas dependências via `pg_depend`, transação com rollback). P2 textos das CHECKs em arquivo próprio 0600, só no ensaio, apagado ao fim e na limpeza do job (única mudança no workflow). P3 extensão indisponível × erro de criação; referência direta bloqueia; sem afirmar recuperação funcional.
- **Testes:** `restricoes-equivalencia.test.mjs` com 6 testes (17 hipóteses: 4 mudanças semânticas coerentes e 13 provas inválidas); mutação confirmou que o teste de dependências falha sem o gate.
- **Estado do ambiente:** nada no hospedado, sem tag, merge, segredo ou migração; #98, #102, #105 e #111 (Fornecedores) intocados.

### 01/12/2026 — Claude Code (segundo ensaio homologado e plano da D-080)

- **Planejado / feito:** `ensaio-backup` repetido por luis (tag `migracoes-2026-12-01-4`, execução 46571722755, `main` `04b6cef`): sucesso; backup e restauração homologados (51 tabelas, 1569 objetos, 14 CHECKs provadas). Registro definitivo no #110 (seção 6.5), com as quatro camadas separadas: infraestrutura/pré-validação; backup/restauração; aplicação e validação posterior (não homologadas); recuperação completa de projeto Supabase (pendência distinta). Plano de retomada da D-080 na seção 7 do registro; merge de ensaio do #105 feito só num diretório descartável (conflitos só em `DECISOES.md` e `IA_ESTADO.md`, nada enviado).
- **Estado do ambiente:** branch do #105 intocada; sem tags, workflows, migrações, segredos; #98, #102, #111 (Fornecedores) e #112 (Fatia E) intocados; #110 segue rascunho.
- **Próximo passo:** revisão independente; depois autorização de luis para atualizar o #105 conforme a seção 7.
