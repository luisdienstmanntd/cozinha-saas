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
