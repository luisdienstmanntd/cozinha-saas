# Tarefa: Corrigir cadastro de produto (renomear, arquivar, reativar)

- **ID:** corrigir-cadastro-produto
- **Responsável / sessão:** Claude Code (thread do projeto)
- **Estado:** concluida (aceite definitivo de luis em 02/12/2026)
- **Objetivo e aceite:** fatia D da auditoria (#79): o proprietário corrige o nome e arquiva/reativa produto e preparação própria, com regra e auditoria no banco. Pedido de luis em 29/11/2026 ("prossiga com o recomendado, implementando testes, sem causar regressões").
- **Branch / worktree / base:** `claude/corrigir-cadastro-produto`, base `main` `b930ed9`
- **Arquivos e recursos em uso:** `supabase/migrations/20261129000000_product_corrections.sql`, `supabase/tests/product_corrections.test.sql`, `src/features/catalog/*`, `src/features/batches/components/BatchPanel.tsx` e `data/supabaseBatches.ts`, `src/features/production/components/ProductionPanel.tsx` e `domain/production.ts`, `src/features/history/domain/history.ts`, `tests/integration/product-corrections.test.mjs`, `tests/e2e/product-corrections.spec.mjs`, `docs/FASE_CORRIGIR_CADASTRO.md`, `docs/DECISOES.md` (D-080), `docs/IA_ESTADO.md`. Supabase local descartável usado só para testar.
- **Dependências e riscos:** #102 e #98 (fornecedores) tocam `src/features/catalog/*`, `DECISOES.md` e `IA_ESTADO.md`: conflito provável nesses arquivos, sem sobreposição de regra (esta fatia não mexe em fornecedor). Migração do #81 (Equipe) ainda pendente no hospedado: o `db push` deve listar as duas.
- **Próximo passo:** nenhum para a D-080. Melhorias futuras no `BACKLOG.md`, sem tarefa aberta.

## Checkpoints

### 29/11/2026 — Claude Code

- **Feito:** migração, pgTAP, gateway, tela, filtros em Receber/Produção, rótulos do Histórico, proteção para o banco sem a migração, testes de tela, gateway, integração e E2E.
- **Ambiente:** imagens do Supabase local baixadas por espelho (`mirror.gcr.io`) porque ghcr/ECR estavam bloqueados e o Docker Hub com limite; nada muda no repositório por isso.

### 02/12/2026 — Claude Code (retomada prioritária da D-080)

- **Estado do banco hospedado:** migração `20261129000000` já aplicada (execução 46664703550, pelo fluxo D-081). **Não reaplicar.** Arquivo SQL sha256 `af749fdefe661c29ca52a6642e1aaf005c3740dd5c339f29f7d6bad3ec5308f4`; pacote `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`; ambos iguais aos de `360cab8` e ao registrado em `MIGRACOES_CONTROLADAS_REGISTRO.md` §7.1.
- **Atualização com a main:** merge (sem rebase, sem push forçado) da `main` `ff403e0` em `cbfab77`. Desde `90e7f5e` a main só trouxe documentação, `AGENTS.md` e `CLAUDE.md` (#115); `git diff` de `src/`, `supabase/`, `tests/`, scripts, workflows e `package*.json` contra `58d4513`: vazio.
- **Falha da CI em `cbfab77` (`banco-api-e2e`, passo `test:db`), duas causas distintas, nenhuma na migração:**
  1. `container_balance.test.sql` (arquivo da main, não da D-080) usa validades fixas (`2026-12-01`…) que venceram em 02/12/2026: o consumo do derivado foi recusado e o arquivo falhou em cascata (10 de 64). Determinístico desde hoje. Correção no PR independente [#119](https://github.com/luisdienstmanntd/cozinha-saas/pull/119) (datas relativas ao relógio e ao fuso da unidade).
  2. `product_corrections.test.sql`, teste 52: a reativação e o arquivamento do mesmo produto saem na mesma transação (mesmo `changed_at`) com `id` aleatório; "a última por `changed_at, id`" variava (3 falhas em 12 rodadas locais). Corrigido neste PR em `a035606`: o teste confere o conjunto exato de transições; mesma quantidade de asserções e de eventos.
- **Verificação local (banco recriado com `db reset`):** `product_corrections` 40 de 40 após a correção; bateria pgTAP inteira com as duas correções juntas, 3 de 3 (30 arquivos, 1635 testes).
- **Enquanto o #119 não entrar na main:** `banco-api-e2e` do #105 continua vermelho só por `container_balance`. Ordem: #119 mesclado (autorização de luis) → merge da main no #105 → CI verde → merge do #105 (autorizado, condicionado aos checks).
- **Não feito (proibido nesta tarefa):** reaplicar migração, criar tag, validade automática, #111/#112/#114, dependências, investigar `restricoes-equivalencia`.
- **Próximo passo:** revisão independente; depois da autorização do merge do #119, atualizar a branch com a main e rodar a CI; só então o merge do #105, a homologação funcional e o registro definitivo D-080/D-081.

### 02/12/2026 (tarde) — Claude Code (integração)

- **Integrado com autorização de luis:** #119 (`ce06e47`, datas relativas no `container_balance`) mesclado na `main` em `5c4235a`, CI e Cloudflare verdes; main mesclada no #105 em `12de0ee` (sem rebase, sem push forçado; só entrou o #119); CI verde no commit exato (`quality`, `banco-api-e2e`, Cloudflare); #105 mesclado na `main` em `aa10ff1`.
- **Integridade da migração (inalterada):** arquivo sha256 `af749fdefe661c29ca52a6642e1aaf005c3740dd5c339f29f7d6bad3ec5308f4`; pacote `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`. Nada reaplicado, nenhuma tag criada, banco hospedado não acessado.
- **Documentação:** roteiro `HOMOLOGACAO_D080.md`; `FASE_CORRIGIR_CADASTRO.md`, D-080/D-081 em `DECISOES.md` e `IA_ESTADO.md` corrigidos (migração aplicada, camada 3 do D-081 homologada); backlog das datas fixas dos demais testes pgTAP.
- **Pendente:** homologação funcional por luis; aceite definitivo; revisão preventiva das datas fixas (backlog, sem tarefa aberta); `restricoes-equivalencia` fica para outra tarefa.

### 02/12/2026 (noite) — Claude Code (aceite definitivo)

- **Homologação funcional concluída por luis** no aplicativo publicado (contas e dados fictícios), acompanhada pelo ChatGPT por capturas e relatos; **aceite definitivo da D-080**, estado `concluida`. O [resultado](../HOMOLOGACAO_D080.md) separa o que foi demonstrado por capturas (cadastro, recebimento, produção, correção de nomes, arquivamento, reativação, duplicidade, conservação de saldo, etiquetas, histórico, ocorrências, permissões do colaborador, proteção das rotas, isolamento entre empresas, recusa de recebimento de arquivado em duas abas) do que luis confirmou em bloco ("testes restantes"). Capturas não publicadas no repositório; esta sessão não as viu.
- **Não declarado:** conformidade sanitária, homologação integral do piloto, impressão física de etiqueta/QR em papel, recuperação completa de um projeto Supabase.
- **Backlog (não implementado):** alinhar botões de correção e arquivamento na lista de produtos; melhorar a distribuição dos textos nas etiquetas; convite de colaborador por e-mail.
- **Não feito:** migração reaplicada, tag, alteração de código funcional, mudança em PR do Codex.
