# Proteção do rascunho de mudança de local

- **Responsável / estado:** Codex; em_andamento, 01/12/2026.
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
