# Tarefa: validade automática, primeira fatia (cadastro de regras)

- **ID:** validade-regras-cadastro
- **Responsável / sessão:** Claude Code (thread "Planejar validade automática" do projeto)
- **Estado:** concluida (aceite funcional preliminar de luis em 08/12/2026)
- **Objetivo e aceite:** cadastro e gerenciamento de regras de validade (regras, versões, liberação técnica) e categoria Pastosos/doces, **sem efeito nos fluxos operacionais**. Desenho e critérios em [PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md](../PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md) (§§1–7, na branch `claude/plano-validade-automatica`, PR #117), aprovado por luis em 06/12/2026 02:19 UTC (D-084 (D-083 está proposta no #127), limite único 1–8760 h = 365 dias, só proprietário).
- **Branch / worktree / base:** `claude/validade-regras-cadastro`, worktree de nuvem, base `main` `65b649e`
- **Arquivos e recursos em uso:** nenhum. Reservas **liberadas** em 08/12/2026: `src/features/expiry-rules/*`, `src/features/catalog` (lista de categorias e ícone), migrações `20261206000000` e `20261206000100`, `supabase/tests/expiry_rules.test.sql`, `tests/integration/expiry-rules-concurrency.test.mjs`, `tests/e2e/expiry-rules.spec.mjs`, mudanças em `validate-isolation.mjs`, `scripts/local-supabase.mjs` e `scripts/catalog-fixture.mjs`. Qualquer mudança futura nelas é nova tarefa.
- **Dependências e riscos:** reserva do Codex em `src/features/catalog/*` (#98/#102 fornecedores, só contatos): conferir antes de tocar; migrações de fornecedores têm timestamps `20261203…`, as novas ficam depois. Aplicação no hospedado só pelo D-081 com autorização específica; sem merge, deploy nem subagentes.
- **Próximo passo:** nenhum nesta tarefa (aceite funcional preliminar de luis registrado em 08/12/2026 UTC). O motor segue em tarefas próprias: planejamento no #130 e M0 no #131 (registro da M0 em `docs/ia-tarefas/validade-motor-m0.md`, no #131). Datas deste registro em UTC.

## Estado atual

- **Status:** concluida
- **Branch / worktree / PR:** `claude/validade-regras-cadastro` / clone de nuvem / [#128](https://github.com/luisdienstmanntd/cozinha-saas/pull/128) mesclado
- **Commit base:** `65b649e`
- **Último commit de código testado:** nenhum
- **Alterações locais não publicadas:** nenhuma
- **Atualizado em:** 06/12/2026 02:30 UTC
- **Arquivos e recursos reservados:** ver acima; banco local descartável da própria sessão
- **Dependências:** #117 (só documental), D-081 para o hospedado
- **Último marco concluído:** migrações, pgTAP (34 arquivos, 1841 testes), interface e testes (vitest 920), lint, tipos, formatação, build e `test:ci-scripts` verdes
- **Próxima ação:** commit, PR rascunho e revisão independente
- **Bloqueios / autorizações pendentes:** nenhum para a implementação local; hospedado e merge dependem de luis

## Checkpoints

### 06/12/2026 02:30 UTC — Claude Code

- **Planejado / feito:** luis aprovou o desenho (cartão de decisão). Antes da primeira alteração: `main` `65b649e`, PRs abertos e painel conferidos; branch e worktree criados; dependências instaladas; Docker iniciado.
- **Alterações e commits:** só este registro.
- **Testes:** nenhum ainda.
- **Estado do ambiente:** banco local descartável ainda não iniciado.
- **Pendências / riscos:** imagens do Supabase local podem exigir espelho (registro da D-081).
- **Próximo passo:** migração 1, testes, migração 2.

### 06/12/2026 — Claude Code (fechamento da fatia)

- **Planejado / feito:** migrações, testes de banco, script de isolamento, interface (área "Regras de validade", só proprietário) e testes. D-084 escrita.
- **Alterações e commits:** WIP `c44e75d` e commit final desta sessão; `src/features/catalog/*` tocado só na lista de categorias e no ícone (área reservada pelo Codex, #98/#102).
- **Testes:** pgTAP 1841 ok; vitest 920 ok; lint, typecheck, prettier, build, test:ci-scripts ok. Não executados nesta sessão: `test:integration` e Playwright.
- **Pendências / riscos:** sem teste de concorrência com duas sessões; nada aplicado no hospedado; sem merge nem deploy.
- **Próximo passo:** revisão independente.

### 06/12/2026 — Claude Code (correções da revisão independente, SHA anterior `cd00be0`)

- **Planejado / feito:** P1 (identidade conferida também na corrida do create), P2 (vigência na comparação da liberação repetida), P3 (9 testes com duas sessões psql no banco local descartável), P4 (testes de reset operacional e completo com regras, lista da proteção do histórico conferida nas duas listas, isolamento tolerante a migração ainda não aplicada), P5 (`service_role` sem nenhum acesso às três tabelas; limpeza da fixture de testes consulta pelo banco local).
- **Testes:** pgTAP 1855; vitest 920; ci-scripts 93; integração 84 (inclui concorrência); hosted-db 65; Playwright 69 (rodado com o Chromium pré-instalado, sem rastros); advisors de segurança sem alertas. A CI do SHA anterior falhou só no e2e `bottom-nav` (lista do menu Mais sem a nova área): expectativa atualizada e e2e novo da área.
- **Pendências / riscos:** nada aplicado no hospedado; sem merge nem deploy.
- **Próximo passo:** nova revisão independente.

### 06/12/2026 — Claude Code (segunda revisão independente, SHA anterior `6951fac`)

- **Planejado / feito:** (1) `validate-isolation.mjs` exige as tabelas e a função das regras por padrão e só tolera ausência com `--esquema-anterior-d084` (e falha se a declaração estiver errada); (2) o teste de concorrência lê os IDs de linhas `ID=` das operações, não da saída do `set_config`; (3) `docker exec`/`psql` só no contêiner do projeto local (nome e porta de `supabase/config.toml`), provado como o mesmo banco da API local; (4) a liberação grava `effective_immediate` e a repetição compara o pedido, então data explícita igual ao instante da liberação não vale como imediata; (5) corpo do PR atualizado.
- **Testes:** pgTAP 1863; ci-scripts 95; integração 84; hosted-db 65; Playwright (subconjunto de área, menu e equipe) 7; advisors sem alertas; lint, tipos e formatação ok.
- **Pendências / riscos:** nada aplicado no hospedado; sem merge nem deploy.
- **Próximo passo:** nova revisão independente.

### 06/12/2026 22:44 UTC (BRT 19:44) — Claude Code (integração autorizada por luis)

- **Planejado / feito:** luis informou a aplicação concluída e autorizou o merge do #128 sob 7 conferências. Conferido de forma independente (API do GitHub): execução [47711287464](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47711287464) (#11, `prevalidar-e-aplicar`, sucesso; pré-validar e aplicar verdes, ensaio pulado) sobre a tag `migracoes-2026-12-06-1` no commit `65b649e` da `main`; entradas `commit` `b25b0239f9106c18d11a1ff9d6523fd032cafba8`, migrações `20261206000000_category_pastosos_doces.sql,20261206000100_expiry_rules.sql`, sha256 `f5036ebf6f308a1d933e573bcdba2a1edb3d06d6fe93c808a5c07744465ed893`; no log: CI do commit exato verde, ambiente com aprovação, marcador `testes`, histórico 35 (última `20261203000200`), dry-run só com os arquivos aprovados, backup de 51 tabelas conferido, artefato 16013846559 (181229 bytes, não expirado) baixado de volta e idêntico, validação posterior: 37 migrações, nada pendente, contagens iguais em 51 tabelas, nenhuma tabela nova sem RLS, nenhum advisor novo.
- **Alterações e commits:** PR #128 estava com HEAD exato `b25b023`, base `main` `65b649e`, limpo, CI verde; marcado como pronto e mesclado com commit de merge `c5c868b` (pai 1 `65b649e`, pai 2 `b25b023`); árvore da `main` `54e9b3e` idêntica à do SHA aprovado. Migrações **não reaplicadas**; outros PRs e tarefas do Codex intocados.
- **Testes:** CI do PR verde no SHA aprovado; CI da `main` no merge `c5c868b` **verde**: `quality` e `banco-api-e2e` ([execução 47712063576](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47712063576)) e Cloudflare Pages com "Deploy successful" para `c5c868b` (a sessão de nuvem não alcança o site publicado; a verificação visual fica na homologação).
- **Pendências / riscos:** homologação funcional por luis; motor de cálculo e reavaliação seguem fora; D-083 do #127 segue livre.
- **Próximo passo:** luis executa o roteiro de homologação.

### 08/12/2026 00:30 UTC — Claude Code (aceite funcional preliminar)

- **Planejado / feito:** luis informou que a homologação dos 15 passos foi executada e, a princípio, todos passaram, sem problemas. Registrado como **confirmação informada por luis**, distinta das evidências automatizadas (CI, testes locais, execução D-081); sem resultado por passo nem capturas conferidos por Claude. Reservas de arquivos da D-084 liberadas (acima).
- **Alterações e commits:** só documentação (`HOMOLOGACAO_D084.md`, `DECISOES.md`, `IA_ESTADO.md`, este registro); painel no #116.
- **Testes:** nenhum novo; CI do #128 e da `main` verdes (ver checkpoints anteriores).
- **Pendências / riscos:** aceite preliminar, não sanitário; motor de cálculo e reavaliação fora, aguardam desenho e autorização; D-083 livre (#127).
- **Próximo passo:** luis revisa o planejamento técnico do motor de cálculo.

### 08/12/2026 00:50 UTC — Claude Code (planejamento do motor revisado)

- **Planejado / feito:** luis aprovou a direção do motor (revisão independente do SHA `df25bdd`), decidiu D1 a D10 e pediu dez ajustes; `docs/PLANO_MOTOR_VALIDADE.md` foi revisado com todos (§0 mostra onde cada um entrou). D-085 conferida livre na `main`, nas branches e nos PRs abertos. Só a M0 foi autorizada, em branch e PR próprios.
- **Alterações e commits:** só documentação neste PR (#130); a M0 vai em outro PR rascunho.
- **Testes:** nenhum (documental); `prettier --check` do arquivo passou.
- **Pendências / riscos:** conferência documental do novo SHA por luis antes do merge; M1 em diante não autorizada; o motor não está ativado nem implementado.
- **Próximo passo:** luis confere o SHA; a M0 segue em PR próprio.

### 08/12/2026 01:05 UTC — Claude Code (ajustes da revisão independente do planejamento)

- **Planejado / feito:** luis aprovou a direção revisada e pediu ajustes documentais ao planejamento: `fixed_duration` também respeita o limite do fabricante (§3.2 e testes da M1a); proteção contra **criação** concorrente de regra mais específica por bloqueio consultivo (§3.7); testes da M1a em fusos com meia-noite inexistente e repetida, verificando se a fórmula preserva a semântica legada (§3.8); T3 e T9 registradas (§7, D7); distinção física aberto/lacrado fica para a M3 (§4). Corrigido o "próximo passo" desatualizado do cabeçalho deste registro. Datas em UTC.
- **Alterações e commits:** só documentação (`PLANO_MOTOR_VALIDADE.md`, este registro).
- **Testes:** nenhum (documental); `prettier --check` dos arquivos passou.
- **Pendências / riscos:** o #130 só é mesclado com CI verde no SHA exato, por autorização específica de luis (publica o site). M1a **não** autorizada.
- **Próximo passo:** CI verde no SHA do #130, merge autorizado, depois atualização do #131 pela `main`.
