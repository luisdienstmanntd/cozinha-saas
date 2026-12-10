# Correção isolada de cross-spawn

## Estado atual

- **Responsável / estado:** Codex; em_andamento, 04/12/2026; main 65b649e integrada, validação completa do novo HEAD pendente.
- **Branch / worktree / base:** `codex/corrigir-cross-spawn-20261202`; `D:/codex-corrigir-cross-spawn-20261202`; `origin/main` `65b649ee8efe138001936860c077eda0e418f669`.
- **Autorização:** luis aprovou o diagnóstico `687a315` e autorizou atualização isolada de `cross-spawn` 7.0.6 para 7.1.0, sem outras dependências, código, banco, deploy ou merge. PR rascunho; minimatch só diagnóstico.
- **Recursos reservados:** `package-lock.json`, este registro e entrada própria em `docs/IA_ESTADO.md`; sem alterar painel #116. D-080 e correções pgTAP são de Claude; não modificar seus arquivos.
- **Critérios:** lockfile limitado e reproduzível com metadados npm; `npm ci` normal, árvore/explain/audit, gates Windows e Linux, PR próprio e resultados reais. Falhas pgTAP conhecidas bloqueiam validação final até integração da correção da main.
- **Coordenação:** painel #116 `3bf661e` lido; #105 `cbfab77` aberto; #111/#112/#114/#117 preservados; `core.autocrlf=false` aplicado apenas ao criar worktree. Docker disponível, Supabase local já ocupado e preservado.
- **Próximo:** obter metadados oficiais e atualizar exclusivamente entrada do lock; conferir diff e publicar checkpoint antes dos gates.

## Checkpoint WIP — resolução isolada

- `npm view cross-spawn@7.1.0` forneceu versão, tarball e integridade oficiais; comparadas dependências e engine com 7.0.6, iguais e compatíveis com Node do projeto. O comando `npm update --package-lock-only` foi anteriormente interrompido sem resultado no laboratório; método alternativo reproduzível aplica os três campos diretamente dos metadados npm, com asserts de unicidade e comparação JSON integral. Somente `node_modules/cross-spawn`: versão, `resolved`, `integrity`; `package.json` intacto.
- Lock alterado ainda não validado por `npm ci` normal ou gates; WIP, não apresentar como pronto. Experimento anterior teve `npm ci --ignore-scripts` e audit, que não substituem a validação desta branch. Próximo: npm ci normal e auditoria, testes Windows e CI Linux, sem usar banco local compartilhado.

## Instalação e diagnóstico — 02/12/2026

- `npm ci` normal, Node 24.22.3/npm 10.9.2, Windows: exit 0, 314 pacotes e scripts habilitados. `npm ls` e `npm explain` confirmam `eslint@10.14.0 -> cross-spawn@7.1.0`; `npm ls cross-spawn minimatch --omit=dev` árvore vazia. Diff integral do lock: somente versão, URL e integridade de `node_modules/cross-spawn`; package.json intacto.
- `npm audit --json`: 0 críticos, 9 altos (exit não zero porque permanecem achados). Comparação de baseline experimental com árvores instaladas: antes 1 crítico + 9 altos, depois 0 críticos + 9 altos.
- `minimatch@11.0.1` é transitiva de desenvolvimento de ESLint (via `@eslint/config-array` e diretamente) e `typescript-eslint` (via `@typescript-eslint/typescript-estree`), fixada por override existente em `package.json`. Dois advisories distintos originam os nove pacotes afetados, não nove vulnerabilidades independentes: [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw), fix em 11.0.7, e [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), fix em 11.0.8. Maior custo de compilação de padrões e correspondência incorreta de literais são riscos condicionados ao uso; exploração no aplicativo não foi demonstrada. `11.0.8` cobre os dois conforme advisories, sujeito a verificar registro e novos avisos. Alternativas futuras: revisar override e compatibilidade da versão corrigida, ou atualizar cadeia ESLint/TypeScript ESLint com testes; nenhum ajuste de minimatch está autorizado aqui.
- Gates locais: lint, typecheck e format:check passaram no worktree LF; Vitest/build em execução. CI Linux [46880559128](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46880559128) iniciada em `77d1aee`; não confundir seu resultado com outro SHA. Supabase local já existente preservado. Correções pgTAP em main/#105 continuam com Claude; se CI falhar por isso, bloquear e repetir após integração.

## CI bloqueada por teste da main — 02/12/2026

- CI [46880669789](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46880669789), SHA testado `7f2bcc25e6bf3843b9cae4b2cc9195eef109dbe5`: `banco-api-e2e` falhou em `npm run test:db` no arquivo `container_balance.test.sql`; 10 subtestes 42–45, 54–57, 62–63 falharam; a mensagem aponta validade fixa 01/12/2026 vencida. Integração, advisors posteriores e E2E não executados nesta CI; não declarar aprovados. Job `quality` ainda em andamento ao registrar.
- Bloqueio corresponde ao problema da main sob responsabilidade de Claude; não alterar teste nesta branch. Revalidar no novo HEAD depois de a correção ser integrada à main, sem integrar nada automaticamente ou modificar o #105.
- `minimatch@11.0.8` confirmado disponível no registro npm, engine `20 || >=22`; avaliação da compatibilidade do override e do comportamento fica fora desta tarefa. JSON completo da resolução atual é idêntico ao laboratório independente; nenhuma dependência extra alterada.
- PR #118 está em rascunho; próximos passos: concluir resultados locais já iniciados, registrar CI quality, aguardar correção pgTAP e nova autorização/revisão quando necessário.

## Resultado para revisão — 02/12/2026

- Windows, com lock correspondente ao commit `7f2bcc25e6bf3843b9cae4b2cc9195eef109dbe5`: `npm ci` normal passou; lint, typecheck, `format:check`, Vitest 843/843 (74 arquivos) e build passaram. Build informou avisos Vite/chunks já existentes.
- CI Linux [46880669789](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46880669789), nesse mesmo SHA: `quality` passou incluindo `npm ci`, lint, typecheck, Vitest 843/843, scripts CI e build; `banco-api-e2e` falhou por validade fixa vencida no `container_balance.test.sql`. Advisors, integração e E2E da CI não chegaram a executar; resultados não aprovados.
- `origin/main` continua `ff403e0` ao conferir depois do bloqueio; a correção pgTAP ainda não está integrada. PR #118 permanece rascunho e estado bloqueada. Reconciliar a correção da main e repetir gates completos em HEAD exato após sua integração; não alterar o teste ou mexer no trabalho de Claude.
- Confirmação de reprodutibilidade: JSON do lock nesta branch igual ao lock independente do laboratório; base do laboratório igual ao lock em `origin/main`; apenas a entrada cross-spawn e os campos versão/URL/integridade divergiram. `npm ci` normal verifica integridade do pacote. Dados dos testes fictícios; banco local compartilhado e hospedado preservados.
- Reservas para consolidação: `package-lock.json`, `docs/ia-tarefas/corrigir-cross-spawn.md`, entrada própria em `docs/IA_ESTADO.md`; o painel é do consolidador. Próxima ação: revisão independente e, após correção integrada da main, nova validação em CI exata.

## Retomada após integração da D-080, D-082 e #120 — 03/12/2026

- `em_andamento`: luis autorizou atualizar #118; main `427d49b7c11b8627791e712b8fb920157ed3f9db`, HEAD inicial `6f037542bc36de425f70658447a5e4457019cb2a`, painel #116 `256c028` lido; worktree limpo e stash preservado. #119 resolveu pgTAP; #120 UTF-8, categorias e fornecedores já integrados. #125 é do Claude, sem alteração nesta tarefa.
- Reservas `package-lock.json`, checkpoint e entrada própria em `IA_ESTADO.md`; manter diff de dependências exclusivo cross-spawn 7.0.6→7.1.0. Próximo: merge main nesta branch, sem rebase/force, preservar registros; npm ci normal, árvores/explain e audit comparável, format LF, CI completa no HEAD e bancos isolados. `db push` autorizado exclusivamente em testes descartáveis; sem hospedado, tags, merge ou deploy. Minimatch não será alterado.

## Main incorporada — 03/12/2026

- Conflito em `IA_ESTADO.md` conciliado preservando entrada UTF-8 #120 e atualizando apenas entrada própria de cross-spawn. Alterações de categorias, fornecedores, migrações e #120 vieram da main intactas; sem intervenção no #125. Próximo: publicar merge, npm ci normal, audit comparável e CI manual de qualidade em ambiente descartável. Sem hospedado ou deploy.

## Segurança e gates após atualização da main — 03/12/2026

- Node 24.22.3/npm 10.9.2 no Windows: `npm ci` normal com scripts passou nas duas árvores comparáveis, main `427d49b` e branch `c566221`. Primeiras tentativas usaram Node 22 pela resolução de npm no Windows e não contam para o gate; repetidas com Node 24 explicitamente. Audit JSON: main 1 crítico + 9 altos, branch 0 críticos + 9 altos; ausência do advisory cross-spawn na branch. `npm ls` e `npm explain`: eslint 10.14.0 → cross-spawn 7.1.0; `npm ls cross-spawn --omit=dev` árvore vazia (exit 1 por ausência). `npm audit` exit não zero por 9 alertas altos persistentes; minimatch não alterado.
- `format:check` passou em checkout LF limpo do SHA `c566221`. Diff do lockfile contra main: somente version, resolved e integrity de `node_modules/cross-spawn`; package.json e demais pacotes intactos.
- CI [47143535616](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47143535616), SHA `c566221da1b5be722cf384c064e9ac1ecd428e6c`: jobs quality e banco-api-e2e concluíram com sucesso; inclui npm ci, lint, typecheck, Vitest, scripts CI, build, pgTAP, advisor, integração, D-081 e E2E. Banco descartável isolado com dados fictícios; db push somente nos testes descartáveis autorizados. Sem banco hospedado nem local compartilhado.
- Próximo: publicar este checkpoint documental, repetir CI no HEAD exato e registrar resultado final no PR e #116. Não há autorização de merge ou deploy; tarefa terminará aguardando revisão independente.

## Retomada com D-082 encerrada — 04/12/2026

- luis autorizou atualizar #118: main confirmada `65b649ee8efe138001936860c077eda0e418f669`, HEAD `d371b66399b07182afc9e50221e07f991a8814fa`, CI [47148352732](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47148352732) concluída com sucesso, painel #116 `44e2441` lido. D-082 encerrada; timeout de 45 minutos integra a main. Sem alterações de package.json ou lock na main desde base.
- Próximo: integrar main nesta branch, sem rebase/force; preservar D-082 e timeout, confirmar lock exclusivo cross-spawn e repetir npm ci, audit, ls, explain, format LF e CI completa no HEAD. db push apenas em bancos descartáveis de testes já autorizados. Nenhum hospedado, merge, deploy ou alterações nos PRs preservados.

## Integração da nova main — 04/12/2026

- Main `65b649e` incorporada automaticamente sem conflitos; D-082 e workflow com timeout 45 minutos preservados. Após merge, verificar diferença do lockfile, `npm ci`, auditoria, árvores e CI em runner descartável. Nenhuma operação no hospedado; sem deploy.

## Gates com main D-082 — 04/12/2026

- Main `65b649ee8efe138001936860c077eda0e418f669` integrada sem conflitos; workflow idêntico à main, com timeout do job de banco de 45 minutos. Diff de dependência somente `node_modules/cross-spawn`: versão 7.0.6→7.1.0, URL e integridade; `package.json` e minimatch intactos.
- `npm ci` normal com scripts, Node 24.22.3/npm 10.9.2: sucesso no SHA `a1f5aa0f249ab661f39e8cdd692782984630b06f`. `npm ls`/`explain`: eslint 10.14.0 → cross-spawn 7.1.0 dev; `npm ls cross-spawn --omit=dev` árvore vazia (exit 1 por ausência). `format:check` passou em checkout LF limpo do mesmo SHA.
- `npm audit --json`, mesma versão de Node/npm e mesmo lock base: main 1 crítico + 10 altos; branch 0 críticos + 10 altos. Os relatórios foram repetidos em arquivos separados; a base anterior `427d49b` tem mesmo package-lock e package.json da main atual. Além dos nove altos já conhecidos, `dompurify@3.4.17` aparece como alto nas duas árvores, via jspdf 4.2.1 em produção; advisories GHSA-qm7q-q8h9-jg8q e GHSA-hrxw-jjj6-2g2j; exploração na aplicação não avaliada. Audit retorna não zero pelos 10 altos persistentes. Registrar para investigação separada; não alterar dependências fora do escopo.
- CI [47395220138](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47395220138) no SHA `a1f5aa0`: quality e banco-api-e2e verdes, incluindo npm ci, lint, typecheck, Vitest (80 arquivos), scripts, build, pgTAP, advisors, integração, D-081 65/65 e E2E 67/67. PostgreSQL descartável, dados fictícios; db push somente nos testes autorizados, sem hospedado. Próximo: publicar checkpoint e executar CI no HEAD final; atualizar PR e #116 com resultados exatos. Sem merge/deploy.
