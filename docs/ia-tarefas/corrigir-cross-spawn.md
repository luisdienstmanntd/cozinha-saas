# Correção isolada de cross-spawn

## Estado atual

- **Responsável / estado:** Codex; em_andamento, 02/12/2026.
- **Branch / worktree / base:** `codex/corrigir-cross-spawn-20261202`; `D:/codex-corrigir-cross-spawn-20261202`; `origin/main` `ff403e02774c432e14db73a4ea1cbd30aba17519`.
- **Autorização:** luis aprovou o diagnóstico `687a315` e autorizou atualização isolada de `cross-spawn` 7.0.6 para 7.1.0, sem outras dependências, código, banco, deploy ou merge. PR rascunho; minimatch só diagnóstico.
- **Recursos reservados:** `package-lock.json`, este registro e entrada própria em `docs/IA_ESTADO.md`; sem alterar painel #116. D-080 e correções pgTAP são de Claude; não modificar seus arquivos.
- **Critérios:** lockfile limitado e reproduzível com metadados npm; `npm ci` normal, árvore/explain/audit, gates Windows e Linux, PR próprio e resultados reais. Falhas pgTAP conhecidas bloqueiam validação final até integração da correção da main.
- **Coordenação:** painel #116 `3bf661e` lido; #105 `cbfab77` aberto; #111/#112/#114/#117 preservados; `core.autocrlf=false` aplicado apenas ao criar worktree. Docker disponível, Supabase local já ocupado e preservado.
- **Próximo:** obter metadados oficiais e atualizar exclusivamente entrada do lock; conferir diff e publicar checkpoint antes dos gates.

## Checkpoint WIP — resolução isolada

- `npm view cross-spawn@7.1.0` forneceu versão, tarball e integridade oficiais; comparadas dependências e engine com 7.0.6, iguais e compatíveis com Node do projeto. O comando `npm update --package-lock-only` foi anteriormente interrompido sem resultado no laboratório; método alternativo reproduzível aplica os três campos diretamente dos metadados npm, com asserts de unicidade e comparação JSON integral. Somente `node_modules/cross-spawn`: versão, `resolved`, `integrity`; `package.json` intacto.
- Lock alterado ainda não validado por `npm ci` normal ou gates; WIP, não apresentar como pronto. Experimento anterior teve `npm ci --ignore-scripts` e audit, que não substituem a validação desta branch. Próximo: npm ci normal e auditoria, testes Windows e CI Linux, sem usar banco local compartilhado.
