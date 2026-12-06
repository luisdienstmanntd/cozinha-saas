# Tarefa: validade automática, primeira fatia (cadastro de regras)

- **ID:** validade-regras-cadastro
- **Responsável / sessão:** Claude Code (thread "Planejar validade automática" do projeto)
- **Estado:** em_andamento
- **Objetivo e aceite:** cadastro e gerenciamento de regras de validade (regras, versões, liberação técnica) e categoria Pastosos/doces, **sem efeito nos fluxos operacionais**. Desenho e critérios em [PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md](../PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md) (§§1–7, na branch `claude/plano-validade-automatica`, PR #117), aprovado por luis em 06/12/2026 02:19 UTC (D-084 (D-083 está proposta no #127), limite único 1–8760 h = 365 dias, só proprietário).
- **Branch / worktree / base:** `claude/validade-regras-cadastro`, worktree de nuvem, base `main` `65b649e`
- **Arquivos e recursos em uso:** duas migrações novas (`202612060000xx`), `supabase/tests/expiry_rules*.test.sql`, `src/features/expiry-rules/*`, `src/features/catalog` (só a lista de categorias), `docs/DECISOES.md` (D-084), este registro e a entrada em `IA_ESTADO.md`
- **Dependências e riscos:** reserva do Codex em `src/features/catalog/*` (#98/#102 fornecedores, só contatos): conferir antes de tocar; migrações de fornecedores têm timestamps `20261203…`, as novas ficam depois. Aplicação no hospedado só pelo D-081 com autorização específica; sem merge, deploy nem subagentes.
- **Próximo passo:** revisão independente do SHA final.

## Estado atual

- **Status:** em_andamento
- **Branch / worktree / PR:** `claude/validade-regras-cadastro` / clone de nuvem / PR rascunho (ver GitHub)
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
