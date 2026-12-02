# Correção de decodificação UTF-8 da D-081

## Estado atual

- **Responsável / estado:** Codex; em_andamento, 02/12/2026.
- **Branch / worktree / base:** `codex/corrigir-utf8-d081-20261202`; `D:/codex-corrigir-utf8-d081-20261202`; `origin/main` `ff403e0`.
- **Autorização:** luis aprovou investigação `b2e9ef0`; corrigir exclusivamente coleta textual em `run`, `openSnapshot`, `countRowsInDump`, com TDD, sem alterar comparação, banco hospedado, SQL, workflows ou dependências. Causa da CI original permanece hipótese.
- **Reserva:** `scripts/hosted-db/tools.mjs`, novo teste específico `tests/ci/hosted-db-streams.test.mjs`, este registro e entrada própria em `IA_ESTADO.md`. Não editar painel #116. Claude responsável por #119 pgTAP e #105; sem alterações concorrentes identificadas nos recursos reservados.
- **Teste:** fragmentação determinística em fronteiras UTF-8, stdout/stderr, truncamento/inválidos, JSON/histórico, binário, códigos, stdin e confidencialidade; gates e regressões com banco descartável isolado. Supabase local existente é compartilhado e proibido. CI com data fixa pode falhar até #119 integrar.
- **Próximo:** notificar consolidador no #116; criar testes que falham antes, checkpoint, corrigir e validar. Nenhum merge/deploy.

## TDD antes da correção — 02/12/2026

- `node --test tests/ci/hosted-db-streams.test.mjs`: 5 testes, 3 falharam antes da correção: stdout UTF-8 fragmentado gerou substituições; UTF-8 incompleto gerou substituição extra; JSON de histórico igual foi falsamente bloqueado. Binário/stdin/código e sanitização passaram. Teste divide cada Buffer recebido em bytes via wrapper temporário de Readable, verifica que fragmentou e não depende de sleeps.
- Próximo: corrigir somente decodificação textual `run`, `openSnapshot`, `countRowsInDump`, preservando stdoutFile binário; reforçar cobertura dos caminhos.

## Correção local e regressão focada — 02/12/2026

- `tools.mjs`: `setEncoding('utf8')` em stdout textual e stderr de `run`, e stderr de `openSnapshot` e `countRowsInDump`; `stdoutFile` mantém pipeline binário. Hash binário de `decryptedSha256` mantido; stdout dos dois outros caminhos já usava decodificação contínua. Nenhuma comparação, SQL, workflow, dependência ou regra alterada.
- Depois: `node --test tests/ci/hosted-db-streams.test.mjs` passou 6/6; inclui fragmentação forçada por byte (2/3/4 bytes), inválido/incompleto/EOF, histórico igual e mudança bloqueada, arquivo binário, stdin/exit, sanitização e subprocessos simulados para erros dos dois fluxos. Antes, 3/5 falharam conforme checkpoint. Correção inicial de script de edição gerou AssertionError antes de gravar arquivo; corrigido e repetido sem ocultar falha.
- Próximo: npm ci e gates; CI com banco descartável, sem Supabase local compartilhado. A validação pode bloquear em #119; não alterar seus testes.

## Ajuste de lint — 02/12/2026

- CI [46884761119](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46884761119) no SHA `a76f920` encontrou 9 erros `no-undef` no novo teste por imports Node ausentes. Inseridos imports explícitos e substituído `queueMicrotask` por `process.nextTick`; teste focado voltou a passar 6/6. Lint local passou após correção; CI anterior não é sucesso do novo commit.
- `npm ci` normal passou, relatou 1 crítico e 9 altos preexistentes (dependência #118 não integrada); typecheck e format:check locais passaram, Vitest/build em andamento.
