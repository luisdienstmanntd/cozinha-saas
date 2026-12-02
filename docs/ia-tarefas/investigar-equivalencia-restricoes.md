# Investigação: intermitência da equivalência de restrições

## Estado atual

- **Responsável / estado:** Codex; em_andamento, 02/12/2026.
- **Branch / worktree / base:** `codex/investigar-equivalencia-restricoes-20261202`; `D:/codex-investigar-equivalencia-20261202`; `origin/main` `ff403e0`.
- **Objetivo:** comparar falha e reexecução em CI, auditar teste/mecanismo e reproduzir em recursos locais isolados se viável; recomendar correção sem implementar.
- **Recursos reservados:** este registro e própria entrada em `docs/IA_ESTADO.md`; leitura de `tests/hosted-db/restricoes-equivalencia.test.mjs` e mecanismo D-081 sem modificá-los. Ambiente descartável exclusivo se necessário; preservar Docker e bancos existentes.
- **Limites:** somente documentação; sem workflows remotos, hosted, tags, migrações, dependências, código ou testes alterados, merge/deploy. Não interferir nas datas fixas da main nem no #105, responsabilidade Claude; preservar #118/#114/#111/#112.
- **Coordenação:** painel #116 `3bf661e` lido; fonte da CI #117 identificada como run `46774493364`, tentativa 1 falha, tentativa 2 sucesso, mesmo SHA `37182cb`. Consolidador Claude edita painel; não modificá-lo.
- **Próximo:** comparar logs originais de cada job e examinar testes e helpers sem exibir segredos, depois registrar hipótese e planejamento de reprodução isolada.
