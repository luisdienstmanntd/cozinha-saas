# Correção de decodificação UTF-8 da D-081

## Estado atual

- **Responsável / estado:** Codex; em_andamento, 03/12/2026; revisão independente aprovada; CI completa verde no SHA 78766994a1963acf066a1d2eb0f6ddfb38708236; aguardando gates do novo checkpoint documental antes do merge autorizado.
- **Branch / worktree / base:** `codex/corrigir-utf8-d081-20261202`; `D:/codex-corrigir-utf8-d081-20261202`; `origin/main` `049cbe1f26d3738bf32adbe64b035ebdc855ca22`.
- **Autorização:** luis aprovou investigação `b2e9ef0` e revisão independente do SHA `7876699`; autorizou db push exclusivamente em testes descartáveis e merge/publicação após novo HEAD documental, checks verdes e main compatível. Sem acesso ao banco hospedado ou reaplicação de migrações. Causa da CI original permanece hipótese.
- **Reserva:** `scripts/hosted-db/tools.mjs`, novo teste específico `tests/ci/hosted-db-streams.test.mjs`, este registro e entrada própria em `IA_ESTADO.md`. Não editar painel #116; comunicar consolidador e liberar reservas após integração e publicação confirmadas. #124 e #125 compartilham IA_ESTADO, editar apenas entrada própria.
- **Teste:** fragmentação determinística em fronteiras UTF-8, stdout/stderr, truncamento/inválidos, JSON/histórico, binário, códigos, stdin e confidencialidade; gates e regressões com banco descartável isolado. Supabase local existente é compartilhado e proibido. #119 resolveu o bloqueio de datas; CI [47106874073](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47106874073) passou no SHA aprovado, D-081 65/65 e E2E 66/66.
- **Próximo:** executar checks no novo HEAD exclusivamente documental; confirmar main e operações e, se verdes e compatíveis, mesclar #120 conforme autorização, verificar CI e Cloudflare e avisar consolidador.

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

## Bloqueio da CI — 02/12/2026

- CI [46885014313](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46885014313), commit testado `b30b65ac176902d688e383fc4d2590457a044c69`: `quality` passou, incluindo lint, typecheck, Vitest 843/843, scripts CI 92/92 e build. `banco-api-e2e` falhou no pgTAP `container_balance.test.sql`: subtestes 42–45, 54–57, 62–63, validade fixa 01/12/2026 vencida. Advisors, integração, testes D-081 com PostgreSQL e E2E não foram executados nesta CI. Não apresentar gates como completos.
- Correção das datas no #119 pertence ao Claude; ainda não integrada na `main` ao iniciar CI. Aguardar integração, conciliar em branch própria e repetir gates completos com PostgreSQL descartável; sem tocar o banco local compartilhado nem hospedado.
- Verificação local de streams/biblioteca D-081 63/63; npm ci, lint, typecheck, format:check passaram. Vitest/build locais ainda rodavam ao registrar. Testes de banco completos não realizados localmente.
- PR #120 rascunho; consolidador comunicado no #116. Nenhum merge, deploy, SQL, workflow ou dependência modificado. Próximo: aguardar correção e revisão; ao retomar conferir main, estado do #119 e CI do novo HEAD.

## Gates locais concluídos — 02/12/2026

- A suíte local iniciada antes do bloqueio terminou: Vitest 843/843 (74 arquivos) e build passaram no Windows; npm ci, lint, typecheck e format:check já tinham passado. Build registrou avisos existentes de Vite/chunk.
- CI Linux do commit funcional `b30b65ac176902d688e383fc4d2590457a044c69`: quality verde; banco-api-e2e falhou no pgTAP de datas e não rodou regressões D-081 com PostgreSQL nem E2E. #119 ainda aberto ao conferir.
- Estado permanece bloqueada, sem declarar pronto: aguardar integração #119, reconciliar em branch própria e repetir os gates sobre o HEAD exato; os commits seguintes a `b30b65a` são apenas checkpoints documentais.

## Retomada após #119 e #105 — 02/12/2026

- luis confirmou e autorizou atualizar esta branch e repetir gates. GitHub confirmou #119 em `5c4235a`, #105 em `aa10ff1d1e6be5bdbab23ac5576699dafd10e5f1`; HEAD remoto #120 inicial `25c8341` e worktree limpo. Painel #116 `d862484` lido. #118/#114/#111/#112 continuam preservados.
- Antes da atualização: somente `IA_ESTADO.md` pode sobrepor; preservar entradas de ambas as tarefas. Os arquivos funcionais `tools.mjs` e `hosted-db-streams.test.mjs` não mudaram na main. Sem rebase, força, alteração de comparações/SQL/workflow ou banco hospedado. Próximo: merge da main exclusivamente nesta branch, revisão do diff, testes de isolamento e CI manual em banco descartável, sem deploy.

## Validação após integração da main — 02/12/2026

- Main `aa10ff1d1e6be5bdbab23ac5576699dafd10e5f1` integrada nesta branch pelo commit `0135b61c85de2bc95ff7a849cdfd07b194fb834a`; o diff dos arquivos funcionais aprovados em `25c8341` permaneceu vazio. PR #120 continua em rascunho; sem merge na main ou deploy.
- Execução manual [46904630868](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46904630868), no SHA `0135b61`: quality e banco-api-e2e passaram, incluindo npm ci, lint, typecheck, Vitest (76 arquivos), scripts CI (92 testes), build, pgTAP, advisor de segurança, integração, D-081 (65/65) e E2E (61/61). D-081 usou bancos descartáveis e dados fictícios, sem acesso ao Supabase compartilhado ou hospedado; cobriu histórico, catálogo, equivalência CHECK, backups, segurança e bloqueios negativos.
- Isolamento: teste de seis casos executado no mesmo processo confirmou após os testes a identidade original de `Readable.prototype.push`, `childProcess.spawn` e da exportação ESM sincronizada; 63/63 testes de streams e biblioteca passaram com concorrência entre arquivos. As substituições temporárias são restauradas em `finally`; não permitem concorrência arbitrária dentro de um mesmo processo enquanto estiverem ativas.
- `npm run format:check` no worktree principal apontou 13 arquivos após o merge, com índice LF e cópia CRLF. Em checkout separado do mesmo SHA, com `core.autocrlf=false` apenas no comando de criação e mesmas dependências, `npm run format:check` passou. Nenhum arquivo foi reformatado ou configuração global alterada.
- Este checkpoint é documental; repetir a CI completa no HEAD resultante e informar sua execução final no PR antes da revisão. Causa do incidente original segue hipótese forte, não comprovada. Sem alterações nas comparações, SQL, dependências ou workflows.

## Retomada após homologação D-080 — 02/12/2026

- Estado: `em_andamento`; luis autorizou atualizar a branch #120, preservar o escopo e repetir todos os gates no HEAD final. Painel #116 `b60a037` lido; `origin/main` confirmado em `ff9cf6613208615f3ac994c56905aadaf7d1df89`, #121 apenas documental. HEAD inicial `c4463075dda596954ba1aad6b4c4c730701ddd1a`: [CI completa verde](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46908301823), D-081 65/65, E2E 61/61. Worktree limpo; stash e PRs #118/#114/#111/#112 preservados.
- Próximo: incorporar main por merge nesta branch, sem rebase/force push; reconciliar somente eventuais conflitos documentais e confirmar diff dos dois arquivos funcionais contra `25c8341`. Validar isolamento, format em checkout LF e CI manual no HEAD resultante com PostgreSQL descartável; atualizar corpo do PR com resultados reais. Sem merge do PR, deploy, banco hospedado, alterações em SQL, dependências ou workflows. Causa original permanece hipótese forte, não comprovada.

## Integração documental da main — 02/12/2026

- Merge da main `ff9cf66` nesta branch: sem conflitos; diferenças trazidas por #121 somente documentais, inclusive registro da D-080 preservado. `git diff c446307 -- scripts/hosted-db/tools.mjs tests/ci/hosted-db-streams.test.mjs` vazio. Nenhuma mudança de comportamento, SQL, dependências ou workflow.
- Antes da execução longa: enviar merge com `[skip ci]` e disparar apenas workflow de qualidade manual no HEAD exato; runner isolado e PostgreSQL descartável, sem deploy nem Supabase local compartilhado. Os resultados finais e SHA serão registrados no corpo do PR, evitando commit posterior ao teste. A CI anterior no SHA `c446307` passou ([46908301823](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46908301823)); não atribuir esse resultado ao novo SHA.

## Gates após atualização da main — 02/12/2026

- CI [46928081321](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46928081321) no commit `b3e69957cc4b86445671d8774ee6db3824e8b14b`: quality e banco-api-e2e passaram. npm ci, lint, typecheck, Vitest (76 arquivos), 92 testes de scripts, build, pgTAP, advisors de segurança e integração passaram; D-081 65/65 e E2E 61/61. D-081 cobre histórico, catálogo, equivalência CHECK, backups, segurança e bloqueios, com PostgreSQL descartável e dados fictícios.
- No mesmo SHA, `npm run format:check` passou em worktree LF limpo; mocks restaurados após 6/6 testes no mesmo processo e 63/63 testes de streams/biblioteca com concorrência entre arquivos. Mocks não garantem concorrência arbitrária dentro do mesmo processo durante sua vigência.
- Próximo: publicar este checkpoint puramente documental e repetir CI no HEAD que o contém; registrar o resultado exato e estado `aguardando_aceite` no corpo do PR sem novo commit após os gates. Causa original segue hipótese, não prova.

## Retomada após D-082 e fornecedores — 03/12/2026

- `em_andamento`, Codex: luis autorizou incorporar a main `049cbe1f26d3738bf32adbe64b035ebdc855ca22` ao #120 sem rebase ou força; HEAD inicial `4d640aefaf0ee1d9b41bdb6606b5a0154439050e`, aprovado tecnicamente e [CI verde](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46931002874). Painel #116 `cd24a08` lido; #111 confirmado MERGED pelo GitHub em `049cbe1`, preservado. #124 reserva documentação da migração; editar somente entrada própria em IA_ESTADO. Worktree limpo, stash preservado.
- Main altera categorias, fornecedores e três migrações; não altera arquivos funcionais reservados. Preservar integralmente suas mudanças. Sem db push, banco hospedado, migrações novas, merge de PR ou deploy. Validar as três migrações e testes de categorias/fornecedores no runner descartável; repetir gates no HEAD final e analisar #118/#114 sem alterá-los. Causa original permanece hipótese forte não comprovada.

## Impedimento da bateria completa — 03/12/2026

- Merge de `049cbe1` automático sem conflitos; arquivos funcionais da correção permanecem idênticos a `4d640ae`. Corrigida apenas a entrada própria de IA_ESTADO: #119 já resolveu as datas fixas. Categorias, fornecedores, migrações e #124 não foram alterados.
- Investigação antes de disparar CI: `tests/hosted-db/flow.test.mjs` usa `realTools.supabase(['db','push',...])` de verdade contra PostgreSQL descartável (incluindo linhas 1112 e 1155); a etapa `npm run test:hosted-db` do workflow obrigatório executa esse arquivo. O usuário proibiu db push sem ressalva; não disparar o workflow completo sob essa instrução. Nenhuma tentativa realizada. Gates sem db push podem ser executados separadamente; D-081 completa, CI banco-api-e2 e validação de todas as migrações no HEAD permanecem bloqueadas até autorização explícita de db push exclusivamente em banco descartável ou alternativa que não o execute. Não avançar ao P2 enquanto P1 permanecer sem validação completa.

## Verificações locais e bloqueio — 03/12/2026

- No commit `0c64038aec8fb50c0b6ff656c9f9967b8182e789`: lint, typecheck, Vitest 895/895 (79 arquivos), build e format:check em checkout limpo LF passaram. Node `--test --test-concurrency=4` dos testes de streams/biblioteca D-081: 63/63. Build e jsdom produziram avisos sem falha. Categorias e fornecedores têm testes de componente incluídos no Vitest; testes de banco, integração e E2E não foram executados nesta retomada.
- `tests/hosted-db/flow.test.mjs` (setup scratch e teste TLS) efetivamente chama CLI real `supabase db push` em bancos descartáveis; por restrição expressa não executar db push, CI completa não foi disparada. A verificação das três migrações e a bateria D-081 completas permanecem bloqueadas, assim como análise P2 condicionada à conclusão de P1. Necessária autorização específica para o comando exclusivamente em banco descartável, ou solução alternativa aprovada que não o execute. Nunca apontar para banco compartilhado/hospedado.
- Estado: `bloqueada` para revisão e instrução; PR #120 permanece rascunho. Sem testes verdes atribuídos a commits posteriores, sem merge, deploy ou operação hospedada. O consolidadores será avisado no #116.

## Autorização para testes descartáveis — 03/12/2026

- luis informou conclusão da aplicação das três migrações no hospedado; GitHub indica sucesso da execução [47103333366](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47103333366), HEAD `049cbe1`. Não houve acesso ao banco hospedado nesta retomada. Main e branch conferidas; sem atualizações concorrentes nos arquivos reservados.
- luis autorizou expressamente `supabase db push` **somente nos testes descartáveis**. Retomar CI completa através do workflow de qualidade no HEAD resultante, runner isolado e dados fictícios; nunca usar Supabase local compartilhado, banco hospedado ou workflow de migração hospedada. Validar pgTAP, advisor, integração, D-081 e E2E; após resultado favorável, analisar #118 e #114 somente leitura. PR #120 continua rascunho, sem merge ou deploy.

## Gates completos e análise de compatibilidade — 03/12/2026

- CI [47104449887](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47104449887), SHA `621d78e16196f2f302f103128e5977d6357a46db`: quality e banco-api-e2e verdes; npm ci, lint, typecheck, Vitest 895/895 (79 arquivos), scripts 92, build, pgTAP, advisor, integração, D-081 65/65 e E2E 66/66. PgTAP `product_category`, `supplier_contacts`, `supplier_actions` passaram nos bancos da CI; start local aplicou as migrações do repositório no runner isolado. Categoria e fornecedores mantidos nos testes. `npm run format:check` passou em checkout LF limpo do mesmo SHA. Sem acesso ao hospedado ou banco local compartilhado. `db push` usado exclusivamente nos testes descartáveis, conforme autorização.
- Subprocessos: no SHA anterior `0bc85ba`, seis testes e verificação de restauração de `Readable.prototype.push`, `childProcess.spawn` e exportação ESM passaram; diff funcional até `621d78e` é vazio. Suíte de scripts também passou no SHA testado. A causa original é hipótese forte, não comprovada.
- P2 somente leitura: `git merge-tree --write-tree origin/main origin/codex/corrigir-cross-spawn-20261202` e equivalente de `codex/proteger-mudanca-local-20261201` produziram árvores sem conflitos. #118 HEAD `6f03754`: lockfile e documentação; main não modificou lockfile desde base. Dependência dev cross-spawn exige repetir npm ci/audit/gates, especialmente banco com categorias e fornecedores; GitHub indica BLOCKED, não significa CI atual verde. #114 HEAD `b2856f2`: MoveContainer, seus testes e E2E de locais; main não modificou esses arquivos desde a base. Após integrar, testar rascunhos, troca de unidade, requisições pendentes, isolamento de recipiente, integração com novas telas e E2E; GitHub indica BLOCKED, exigindo revisão de proteção e CI atual. `IA_ESTADO.md` é compartilhado; preservar entradas e conferir conteúdo, ainda que merge textual seja automático. Nenhuma alteração nas branches/PRs.
- Próximo: publicar checkpoint documental e repetir CI no HEAD resultante; atualizar PR e comunicar consolidador após resultado. Sem merge, deploy, tags novas ou operação hospedada.

## Aceite técnico e preparação de integração — 03/12/2026

- luis comunicou aprovação técnica independente do SHA `78766994a1963acf066a1d2eb0f6ddfb38708236`, arquivos funcionais idênticos aos aprovados e CI completa [47106874073](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47106874073) verde. Autorizou merge e publicação decorrente somente após correção documental, diff exclusivamente documental, checks verdes no novo HEAD e main compatível.
- Main conferida em `049cbe1f26d3738bf32adbe64b035ebdc855ca22`; painel #116 `9dafe05` lido. Apenas entrada própria em `IA_ESTADO.md` e resumo/checkpoint desta tarefa alterados. `db push` autorizado exclusivamente nos testes descartáveis; sem hospedado nem reaplicação de migrações. Causa da intermitência segue hipótese forte não comprovada.
- Próximo: commit sem skip ci, push e aguardar checks obrigatórios; conferir novamente estado das operações, main e HEAD antes de integrar. Após merge confirmar CI e Cloudflare, avisar consolidador e liberar reservas. #124/#125/#118/#114 preservados.
