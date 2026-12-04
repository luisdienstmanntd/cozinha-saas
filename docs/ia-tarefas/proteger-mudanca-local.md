# Proteção do rascunho de mudança de local

- **Responsável / estado:** Codex; aguardando_aceite, 02/12/2026; correção aceita, aguardando integração #105 e reconciliação antes de qualquer pedido de merge.
- **Base / isolamento:** `origin/main` `90e7f5e`; branch `codex/proteger-mudanca-local-20261201`; worktree `D:/codex-proteger-mudanca-local-20261201`.
- **Autorização:** auditoria `61502e3` aceita; reproduzir perda antes de corrigir, depois corrigir apenas `MoveContainer` e testes. Sem mudança global, nem `BatchPanel`, `CatalogPanel`, `ProductionPanel`, `App`, conta ou autenticação sem autorização adicional. Sem migração, hospedado, merge ou deploy.
- **Critérios:** confirmação no descarte alterado, preservação ao recusar, limpeza após sucesso/descarte, sem falso aviso, intenção e recuperação preservadas, testes e gates reais.
- **Coordenação:** Docker ativo; #105 `360cab8`, #111 `bdef11b`, #112 `b9e8750` rascunho; #110 `6bb2806` mesclado em `90e7f5e`. Diffs consultados; não há alteração concorrente de `MoveContainer` identificada. Preservar branches, stash e worktrees.
- **Próximo:** preparar teste de comportamento com tracker real, reproduzir falha e registrar evidência antes de codar.

## Reprodução TDD — 01/12/2026

- Teste `MoveContainerDraft.test.tsx` monta `MoveContainer` no escopo com o `useUnitDrafts` real; selecionar local e cancelar desmonta o formulário. `npm test -- --maxWorkers=1 src/features/locations/components/MoveContainerDraft.test.tsx`: **falhou como esperado**, confirmação esperada 1 vez e chamada 0 vezes. Nenhuma transferência foi solicitada.
- `npm ci` concluiu; npm relatou uma vulnerabilidade crítica na auditoria, não corrigida nesta tarefa (investigar sem atualizar dependências). Node do sistema é 22, abaixo do requisito 24; testes usarão runtime local Node 24.22.3.
- Próximo: associar chave por recipiente/escopo, limpar com sucesso e cancelamento, testar carregamento assíncrono e caminhos que desmontam inesperadamente; interromper se exigir hook global.

## Correção inicial e testes focados — 01/12/2026

- `MoveContainer`: chave de rascunho por recipiente, limpeza no sucesso e desmontagem, cancelamento pelo detector existente e opção estável para autor durante carregamento. Sem mudança em hook global ou arquivos proibidos.
- Testes: reprodução antes falhou como esperado; depois passou. Componente próprio cobre intacto, recusa, confirmação, retorno inicial, sucesso, rede e mesma intenção, desmontagem e outro recipiente; `locations`, `IdentityDrafts`, `IdentitySession` e componente: 43/43 passaram (execução anterior ao último acréscimo; componente próprio 7/7 após acréscimo). E2E recebeu percurso de recusar/aceitar em `locations.spec.mjs`, ainda não executado.
- Ambiente: Docker Desktop ligado, mas `supabase_db_cozinha-saas` usa portas padrão 54321/54322; propriedade e caráter descartável não confirmados. Não executar reset, integração ou E2E contra essa instância. Gates gerais e alternativa de ambiente isolado ainda pendentes.

## Gates e CI em andamento — 01/12/2026

- Node 24.22.3: lint e typecheck passaram; Vitest completo 850/850 em 75 arquivos; build passou com avisos de Vite/chunks. Prettier direcionado nos três arquivos alterados passou.
- `npm run format:check` global falhou em 210 arquivos, fora do escopo; executado também em arquivo extraído da `origin/main` `90e7f5e`, falhou em 211 arquivos, portanto não corrigir em massa nesta tarefa.
- `npm run test:ci-scripts` falhou no Windows em testes de shell com `ENOENT` para logs temporários; execução Linux independente em andamento, resultado não presumido. `npm ci` reportou advisory crítico `cross-spawn` (`GHSA-ghv9-86vm-4v8m`); atualizar dependências fora do escopo.
- CI manual [46641359566](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46641359566) no commit `d08ab66812964f49280ec64b47ac4ce067382bf8`, com Supabase descartável do runner; não tocou o Supabase local existente. Sem deploy. Aguarda integração e E2E; nenhum resultado ainda declarado.

## Falso positivo de autoria — 01/12/2026

- TDD: depois de salvar nome de exibição, cancelar sem outra edição produzia aviso indevido; teste específico falhou antes da correção. Após sucesso de `setDisplayName`, limpar somente campo local de nome, mantendo seleção de local e intenção; sem tocar hook ou autenticação.
- Testes focados: 4 arquivos, 44/44 passaram. CI `46641359566` cobre versão anterior `d08ab66`; será necessária nova CI para o commit que contém esta correção.

## Revisão independente — 01/12/2026

- PR #114 `50bd43b` aprovado preliminarmente; usuário solicita investigar formatação em checkouts limpos, concorrência de cancelamento e dependência `cross-spawn` sem modificar lockfile. Não alterar outros PRs, autenticação, infraestrutura global, hospedado ou workflows.
- Git: `core.autocrlf=true` em configuração de sistema, `core.eol` não definido; `git ls-files --eol` mostra arquivos da base `i/lf w/crlf` e arquivo alterado `i/lf w/lf`. Diagnóstico ainda requer comparação limpa.
- `npm explain` e `npm ls`: ESLint 10.14.0 usa `cross-spawn@7.0.6` por `^7.0.6`; `npm audit --json` relata GHSA-ghv9-86vm-4v8m crítica. Proposta separada, sem alterar dependências.
- Próximo: testes TDD com Promise controlada para cancelamento e resposta tardia; comparação de formato com checkouts limpos de base e HEAD e versões iguais.

### P2 — reprodução antes da correção

- Teste com Promise controlada falhou em dois pontos: Cancelar não ficava desabilitado durante envio e resposta após desmontagem chamava `onMoved` do formulário anterior, podendo limpar chave igual à de nova instância. A correção será local, mantendo recuperação da intenção pelo gateway existente.

### P1–P3 — evidências e correção local

- Checkouts limpos separados de base `90e7f5e` e PR `50bd43b`, com `git -c core.autocrlf=false worktree add --detach`, `git ls-files --eol` = `i/lf w/lf`; mesmos Node 24.22.3, npm 10.9.2 e Prettier 3.9.10. `npm run format:check` passou em ambos. Checkout original mostra `core.autocrlf=true` em Git de sistema e `core.eol` não definido; 210 avisos eram finais de linha CRLF no checkout, não dívida real demonstrada. Sem alteração de configuração global ou reformatar. A CI não roda `format:check`.
- P2: com Promise controlada ambos testes falharam antes; depois Cancelar fica desabilitado durante requisição e retorno após desmontagem não chama callback nem limpa rascunho da nova instância. Resultado incerto conserva intenção no gateway existente; testes de reenvio e pending mantidos. Testes focados 46/46 antes da última asserção; 21/21 após.
- P3: `npm explain`/`npm ls`: única cadeia `eslint@10.14.0 -> cross-spawn@7.0.6`, dependência de desenvolvimento; `npm ls --omit=dev` vazia. `npm audit --json`: GHSA-ghv9-86vm-4v8m, crítica, correção disponível. `npm view cross-spawn@7.1.0` confirma versão existente e Node >=8; proposta futura em PR separado: atualizar somente lockfile para 7.1.0 dentro de `^7.0.6`, verificar diff, `npm ci`, audit e gates, coordenar D-080. Não alterar package ou lockfile neste PR.
- Próximo: executar gates e CI do novo commit; PR #114 permanece rascunho, sem merge ou deploy.

## Aceite e preparação de integração — 02/12/2026

- luis informou aceite da revisão independente das correções P1/P2 no commit `20b0502f1a81c2f981edfe767a4c5cc62e991b38`, bem como do diagnóstico CRLF/LF. Auditoria documental anterior `61502e3b2ca80c74840d28b8f787714f900acb50` foi aprovada pela revisão independente conforme autorização expressa da correção. Divergência no painel #116 fica para o consolidador.
- Evidência confirmada no GitHub: CI manual [46645431867](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46645431867), no SHA aprovado: `quality` e `banco-api-e2e` passaram, Vitest 853/853, pgTAP, advisors, integração, testes de migrações descartáveis e E2E 59/59. Os checks manuais pertencem ao SHA efetivamente testado; commit deste registro não está testado por essa CI e checks pulados não são aprovação.
- Formatação: `git ls-files --eol` e `core.autocrlf=true` do sistema mostraram índice LF e checkout Windows CRLF; `core.eol` não definido. `npm run format:check` passou em worktrees limpos LF da base `90e7f5e`, PR revisado `50bd43b` e SHA funcional `20b0502`, com Node 24.22.3/npm 10.9.2/Prettier 3.9.10. Não há dívida de formatação demonstrada; `quality` não executa esse gate.
- GitHub em 02/12: #105 aberto no head `58d4513` (Claude), #114 rascunho; `origin/main` `ff403e0`; diffs #105/#114 compartilham `docs/IA_ESTADO.md`, mas não os arquivos funcionais de local. Sem merge simultâneo; aguardar integração do #105 antes de atualizar esta branch e reconciliar documentação. Não alterar branch do Claude.
- `cross-spawn` será diagnosticado separadamente em branch/worktree próprios, sem modificar package/lockfile do projeto, sem PR funcional nem atualização até autorização específica.
- Próximo: aguardar confirmação de integração #105; depois reconciliar a main, revisar escopo e executar gates no novo HEAD antes de solicitar revisão. Nenhum merge autorizado agora.
