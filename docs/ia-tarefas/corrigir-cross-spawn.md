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

## Instalação e diagnóstico — 02/12/2026

- `npm ci` normal, Node 24.22.3/npm 10.9.2, Windows: exit 0, 314 pacotes e scripts habilitados. `npm ls` e `npm explain` confirmam `eslint@10.14.0 -> cross-spawn@7.1.0`; `npm ls cross-spawn minimatch --omit=dev` árvore vazia. Diff integral do lock: somente versão, URL e integridade de `node_modules/cross-spawn`; package.json intacto.
- `npm audit --json`: 0 críticos, 9 altos (exit não zero porque permanecem achados). Comparação de baseline experimental com árvores instaladas: antes 1 crítico + 9 altos, depois 0 críticos + 9 altos.
- `minimatch@11.0.1` é transitiva de desenvolvimento de ESLint (via `@eslint/config-array` e diretamente) e `typescript-eslint` (via `@typescript-eslint/typescript-estree`), fixada por override existente em `package.json`. Dois advisories distintos originam os nove pacotes afetados, não nove vulnerabilidades independentes: [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw), fix em 11.0.7, e [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), fix em 11.0.8. Maior custo de compilação de padrões e correspondência incorreta de literais são riscos condicionados ao uso; exploração no aplicativo não foi demonstrada. `11.0.8` cobre os dois conforme advisories, sujeito a verificar registro e novos avisos. Alternativas futuras: revisar override e compatibilidade da versão corrigida, ou atualizar cadeia ESLint/TypeScript ESLint com testes; nenhum ajuste de minimatch está autorizado aqui.
- Gates locais: lint, typecheck e format:check passaram no worktree LF; Vitest/build em execução. CI Linux [46880559128](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46880559128) iniciada em `77d1aee`; não confundir seu resultado com outro SHA. Supabase local já existente preservado. Correções pgTAP em main/#105 continuam com Claude; se CI falhar por isso, bloquear e repetir após integração.
