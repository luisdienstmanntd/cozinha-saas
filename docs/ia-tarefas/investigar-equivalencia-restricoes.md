# Investigação: intermitência da equivalência de restrições

## Estado atual

- **Responsável / estado:** Codex; aguardando_aceite, 02/12/2026; investigação documental encerrada, alteração funcional não autorizada.
- **Branch / worktree / base:** `codex/investigar-equivalencia-restricoes-20261202`; `D:/codex-investigar-equivalencia-20261202`; `origin/main` `ff403e0`.
- **Objetivo:** comparar falha e reexecução em CI, auditar teste/mecanismo e reproduzir em recursos locais isolados se viável; recomendar correção sem implementar.
- **Recursos reservados:** este registro e própria entrada em `docs/IA_ESTADO.md`; leitura de `tests/hosted-db/restricoes-equivalencia.test.mjs` e mecanismo D-081 sem modificá-los. Ambiente descartável exclusivo se necessário; preservar Docker e bancos existentes.
- **Limites:** somente documentação; sem workflows remotos, hosted, tags, migrações, dependências, código ou testes alterados, merge/deploy. Não interferir nas datas fixas da main nem no #105, responsabilidade Claude; preservar #118/#114/#111/#112.
- **Coordenação:** painel #116 `3bf661e` lido; fonte da CI #117 identificada como run `46774493364`, tentativa 1 falha, tentativa 2 sucesso, mesmo SHA `37182cb`. Consolidador Claude edita painel; não modificá-lo.
- **Próximo:** comparar logs originais de cada job e examinar testes e helpers sem exibir segredos, depois registrar hipótese e planejamento de reprodução isolada.

## Checkpoint: logs e hipótese — 02/12/2026

- Run [46774493364](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46774493364), mesmo SHA `37182cb`: tentativa 1 falhou, job [143096305294](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46774493364/job/143096305294), `test:hosted-db` 64/65; tentativa 2 job [143104430000](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46774493364/job/143104430000), 65/65.
- Falha do subteste linha 335 ocorreu em `ensaioBackup`/`preflight`, antes da restauração e das asserções de equivalência: comparação de conteúdo da migração `20261114060000_production_portioning.sql`. Diagnóstico adicional relido logo depois relatou `DIAG 6557 6557 6557`, textos normalizados iguais nessa segunda leitura. Diferente de falha provada na comparação de CHECK.
- Hipótese em análise: `tools.run` concatena cada chunk de stdout Buffer a string (`stdout += d`), decodificando chunks UTF-8 isoladamente; caractere multibyte dividido entre chunks poderia corromper uma consulta, não outra. É hipótese até reprodução. O teste usa `scratch`/`mkdtemp`; porta 54322 é banco preexistente e não será usada. Próximo: reprodução sintética sem banco e verificação dos caracteres da migração.

## Reprodução controlada — 02/12/2026

- Node 24.22.3 em processo filho fictício, usando `run` real de `scripts/hosted-db/tools.mjs`: bytes de `ção` divididos entre dois `stdout.write` com 150 ms transformaram um caractere em dois `U+FFFD` (`prefixo-Ação` → `prefixo-A��ão`), sem erro de saída. Nenhum banco, Docker ou arquivo do mecanismo foi modificado.
- Reproduzido com o texto da migração `20261114060000_production_portioning.sql` e saída tabulada com JSON no formato de `dbState`, corte controlado entre `c3` e `a3` do `ã` em literal SQL. JSON continuou válido, comparação real `checkAppliedMatchesCommit` gerou exatamente a mesma mensagem da CI; sem divisão, zero erros. Repetição 5/5 bloqueios com corte e controle 0 erros.
- **Inferência, não prova retrospectiva:** o log da tentativa 1 não preserva os bytes/chunks, portanto não comprova que aquela execução teve divisão UTF-8. O mecanismo é defeito reproduzido e explica a assinatura observada (primeira consulta diverge, segunda `DIAG 6557 6557 6557` coincide); outras causas não são eliminadas sem evidência adicional.
- Próximo: documentar comparação, hipóteses concorrentes, limites e proposta para revisão sem modificar a implementação.

## Entrega para revisão independente — 02/12/2026

- [Relatório](../INVESTIGACAO_EQUIVALENCIA_RESTRICOES.md) registra logs das duas tentativas, reprodução 5/5 do defeito de chunks, limitações da evidência original, hipóteses de concorrência/estado/relógio/portas/temporários e proposta de teste/correção sem afrouxar comparação.
- Nenhum teste PostgreSQL completo executado: helper cria/remove bancos e papel; banco da porta padrão é compartilhado e sua exclusividade não foi confirmada. Reprodução controlada com Node 24 não acessou banco nem hospedado. Sem mudanças funcionais, workflow ou dependências.
- Próximo: revisão independente e coordenação D-081 antes de qualquer implementação; preservar #118/#114/#111/#112.
