# Tarefa: painel operacional IA_ATIVAS e protocolo de retomada

## Estado atual

- **ID:** painel-ia-ativas
- **Responsável:** Claude Code (thread do projeto "Criar painel IA_ATIVAS de coordenação"); consolidador inicial do painel, designado por luis em 01/12/2026 17:15 UTC
- **Status:** concluida (implementação do painel encerrada; a consolidação continua como rotina)
- **Branch / worktree / PR:** `claude/painel-ia-ativas`; worktree de nuvem `/home/user/wt-ia-ativas` (efêmero); [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) rascunho
- **Commit base:** `main` `90e7f5e`
- **Último commit de código testado:** não se aplica (só documentação; verificações documentais nos checkpoints)
- **Alterações locais não publicadas:** nenhuma após o push deste checkpoint
- **Atualizado em:** 01/12/2026 18:20 UTC
- **Reservados:** `docs/IA_ATIVAS.md`, este registro, `docs/COORDENACAO_IA.md`, `docs/ia-tarefas/MODELO.md`, coordenação em `AGENTS.md` e `CLAUDE.md`, a própria entrada em `docs/IA_ESTADO.md`
- **Dependências:** nenhuma; não altera PRs ativos
- **Último marco:** ajustes da segunda revisão de luis (commit auditado `082155e`)
- **Próxima ação:** nenhuma desta tarefa; atualizações do painel seguem pelo PR de consolidação
- **Bloqueios / autorizações pendentes:** nenhum

## Objetivo e aceite

Pedido de luis em 01/12/2026: painel compacto das tarefas ativas, ordem de leitura enxuta, checkpoints resistentes a interrupção, transferência de tarefa, concorrência entre IAs e economia de tokens. Exclusivamente documental: sem código funcional, migração, dependência, workflow, agente especializado, acesso ao banco hospedado, merge ou deploy; sem interferir nos PRs ativos.

## Checkpoints

### 01/12/2026 13:02 UTC — Claude Code: antes da primeira alteração

- **Feito:** lidos `AGENTS.md`, `CLAUDE.md`, `COORDENACAO_IA.md`, `IA_ESTADO.md` (231 linhas), `ia-tarefas/MODELO.md` e `coordenacao-assistentes.md`. Levantados pela API do GitHub os PRs abertos (#98, #102, #105, #111, #112, #114), a branch sem PR `codex/auditoria-formularios-nao-salvos-20261201`, as pontas, bases (merge-base) e checks, e lidos os registros de tarefa de cada branch.
- **Alterações:** branch criada a partir de `90e7f5e`; só este registro.
- **Testes:** nenhum executado ainda; a tarefa é documental.
- **Próximo passo:** criar `docs/IA_ATIVAS.md` com os estados verificados.

### 01/12/2026 13:10 UTC — Claude Code: painel e protocolo (WIP, commit `c7ad5fc`)

- **Feito:** `docs/IA_ATIVAS.md` criado com 5 tarefas ativas e 4 preservadas, só com estados lidos no GitHub e nos registros das branches; campos sem evidência marcados "não registrado" ou "declarado". `COORDENACAO_IA.md` ganhou ordem de leitura, gatilhos de checkpoint, transferência, recuperação, consolidação do painel, sincronização entre branches e lista de economia de tokens; `MODELO.md` ganhou os blocos "Estado atual" e "Transferência"; `AGENTS.md`, `CLAUDE.md` e `IA_ESTADO.md` passaram a apontar para a nova ordem. Nenhuma regra existente removida: as 6 linhas trocadas foram reescritas mantendo o conteúdo.
- **Divergências encontradas e registradas no painel:** registro do #105 sem o checkpoint de 01/12 (está no corpo do PR); auditoria de formulários "aguardando_aceite" no registro, mas citada como aceita no #114; base declarada do #111 (`0c9e364`) difere do merge-base atual (`43503b4`).

### 01/12/2026 13:20 UTC — Claude Code: verificação

- **Testes (documental):** verificador de links locais e âncoras em 5 arquivos: 60 links, 0 problemas. 7 links para registros em outras branches conferidos pela API (todos existem); 7 PRs citados conferidos (estado e ponta iguais ao painel). `git diff --check origin/main`: sem erro. Diff só em `AGENTS.md`, `CLAUDE.md` e `docs/`. `format:check` não cobre `docs/` (só `docs/FASE_1.md`), então não se aplica. Testes de produto, banco e E2E não executados: nenhum código mudou.
- **Commits:** checkpoints com `[skip ci]` para não disparar banco de CI nem prévia do Pages; checks pulados não contam como aprovados.
- **Próximo passo:** revisão independente; merge só com autorização de luis (publica o site).

### 01/12/2026 14:22 UTC — Claude Code: revisão independente recebida (commit revisado `ac53509`)

- luis (revisão do ChatGPT): estrutura aprovada com ajustes P1 a P6. D-080 aplicada no hospedado após a criação do painel (execuções 46663910491 e 46664703550). Restrições: sem merge do #115 nem do #105, sem migração, banco hospedado, código, workflows ou outros PRs.

### 01/12/2026 14:45 UTC — Claude Code: ajustes P1 a P6

- **P1:** painel reconsultado no GitHub às 14:23 UTC; seção "Operações hospedadas" com as duas execuções (ambas `completed/success`, verificado pela API; jobs "Pré-validar" e "Aplicar" com sucesso), nenhuma execução em andamento ou aguardando, aviso de não reaplicar. O painel diz que não autoriza nada. Protocolo: "Antes de qualquer ação hospedada", também na retomada normal; `AGENTS.md` resume.
- **P2:** seção "Descoberta de tarefas sem PR ou fora do painel" (branches posteriores à consolidação, descarte das já na `main`, registro achado pelo diff, leitura só do "Estado atual"; ausência não libera recursos).
- **P3:** exceção removida; só o consolidador designado edita o painel; PR de consolidação localizado pelo título "Painel IA_ATIVAS"; atualização por commit na branch do PR, sem exigir merge; transferência só com autorização.
- **P4:** "Identidade dos checkpoints" no protocolo e no `MODELO.md` (base, último commit testado, último checkpoint publicado e HEAD remoto pelo Git, alterações locais, data com fuso); o documento não guarda o hash do próprio commit. Este registro deixou de ter "último commit confirmado".
- **P5:** "Recuperação sem registro de transferência" no protocolo e modelo correspondente no `MODELO.md`.
- **P6:** estados de #105, #114, #111, #112 e #115 refeitos com as cinco categorias; D-081 passou a concluída (camadas 1–3), com a camada 4 como pendência. Painel com 54 linhas.

### 01/12/2026 14:45 UTC — Claude Code: cenários de retomada executados (comandos reais, saída resumida)

- **A, retomada normal do #105:** `git log -1 --format='%h %cI' origin/claude/corrigir-cadastro-produto -- docs/ia-tarefas/corrigir-cadastro-produto.md` → `360cab8 2026-11-29T21:11:33+00:00`; `git ls-remote` → HEAD `58d4513`. Checkpoint publicado mais velho que o HEAD: `git diff --stat 360cab8..origin/claude/corrigir-cadastro-produto -- src supabase` vazio, ou seja, sem código novo desde o checkpoint; a divergência (registro sem 01/12 e sem a aplicação) fica anotada no painel.
- **B, descoberta sem PR:** `TZ=UTC git for-each-ref ...` desde 30/11 12:00 UTC, descartando as contidas na `main`, devolveu 6 branches; a única sem PR, `codex/auditoria-formularios-nao-salvos-20261201`, teve o registro achado por `git diff --name-only origin/main...origin/<branch> -- docs/ia-tarefas/`. Sem o filtro UTC, datas em `-03:00` saíam fora de ordem para o `awk`; o comando do protocolo já usa UTC.
- **C, antes de ação hospedada:** execuções não concluídas: 0; aguardando aprovação: 0; tags `migracoes-*` até `-5` (`90e7f5e`).
- **D, consolidação:** busca por título "Painel IA_ATIVAS" devolve só `115 claude/painel-ia-ativas`.
- **E, interrupção antes do push (este próprio trabalho):** `git status --short` listava 5 arquivos alterados e `git log origin/claude/painel-ia-ativas..HEAD` 0 commits: uma sucessora veria só o HEAD remoto `ac53509` e teria de registrar essas alterações locais como "não recuperadas", pois estão num worktree de nuvem efêmero.
- **F, ref remoto velho (encontrado ao publicar este checkpoint):** depois do push de `3890ab5`, `git log -1 origin/claude/painel-ia-ativas -- <registro>` ainda devolvia `ac53509`, mesmo após `git fetch origin claude/painel-ia-ativas`, porque o clone de nuvem só acompanha a `main`. Com o refspec explícito voltou `3890ab5 2026-12-01T14:25:27+00:00`, igual ao `git ls-remote`. Regra acrescentada em "Sincronização entre branches".
- **Testes:** só verificações documentais (próximo checkpoint); nenhum teste de produto, banco ou E2E, pois nada de código mudou.

### 01/12/2026 14:50 UTC — Claude Code: verificação documental

- Verificador de links locais e âncoras (script no scratchpad da sessão, não versionado) em 7 arquivos: 66 links, 0 problemas. Pela API: 7 PRs citados com estado e HEAD iguais ao painel; 4 execuções citadas `completed/success`; 7 links para registros em outras branches existem. `git diff --check`: sem erro. Contra a `main`, só `AGENTS.md`, `CLAUDE.md` e `docs/` mudam; as 7 linhas removidas são reescritas com o mesmo conteúdo, e nenhum histórico de `IA_ESTADO.md` ou de outro registro foi apagado.
- Checks: todos os commits do #115 usam `[skip ci]`; nenhuma execução de `Qualidade` nem prévia do Pages rodou, e nada disso conta como aprovado. `format:check` não cobre `docs/`.

### 01/12/2026 17:06 UTC — Claude Code: segunda revisão independente recebida (commit auditado `082155e`)

- luis: estrutura aprovada com ajustes P1 (sequência da D-080 sem dependência circular), P2 (descoberta por referências reais), P3 (estados ativos explícitos e desfecho desconhecido), P4 (estados unificados, `preservada`, WIP separado), P5 (consolidador indisponível) e P6 (reconciliação final). Mesmas restrições: sem merge, deploy, migração, código, workflows ou outros PRs.

### 01/12/2026 17:20 UTC — Claude Code: ajustes da segunda revisão

- **P1:** painel com a sequência restante do #105: autorização de merge → merge → publicação no Cloudflare → homologação funcional → registro definitivo; a homologação deixa de ser condição do merge.
- **P2:** descoberta reescrita: inventário por `git ls-remote --heads origin` e PRs abertos, separação pelo `compare` com a `main`, datas só para priorizar. Executada agora: 122 branches remotas, 16 fora da `main`; 8 delas não estavam no painel nem em PR aberto (3 com PR fechado sem merge) e entraram numa tabela "sem estado verificado".
- **P3:** consulta por estado (`queued`, `in_progress`, `waiting`, `requested`, `pending`, `action_required`) no repositório e no workflow de migrações, com paginação; desfecho desconhecido quando o GitHub não comprova; nunca repetir operação crítica incerta. Executada às 17:07 UTC: todas 0. A primeira leitura de `in_progress` devolveu `total_count` 2 com lista vazia; as repetições deram 0/0, e a regra de repetir e tratar discordância como desconhecido foi escrita a partir disso.
- **P4:** seção "Estados das tarefas" com os cinco estados, `preservada` incluída e a correspondência com os textos antigos de `IA_ESTADO.md`; WIP separado. `MODELO.md` e a entrada própria em `IA_ESTADO.md` atualizados; entradas antigas não reescritas.
- **P5:** consolidador indisponível não impede trabalho; checkpoints seguem nas branches; o painel velho não substitui o GitHub; transferência só com autorização.
- **P6:** painel reconciliado às 17:10 UTC (66 linhas): #105 aberto e não mesclado (`58d4513`), #111 `bdef11b`, #112 `b9e8750`, #114 `20b0502`, #115 `082155e` antes deste commit; nenhum mudou desde a consolidação anterior.
- **Verificação documental neste commit:** 68 links locais e âncoras em 7 arquivos, 0 problemas; pela API, 7 PRs, 4 execuções, 7 registros nas branches de tarefa e 6 registros nas branches antigas existem e batem com o painel; PRs #35, #68 e #70 fechados sem merge; `git diff --check` sem erro; contra a `main`, só `AGENTS.md`, `CLAUDE.md` e `docs/`, com 7 linhas removidas, todas reescritas. Checks do #115 pulados por `[skip ci]`: não executados e não aprovados.

### 01/12/2026 17:40 UTC — Claude Code: aceite e designação do consolidador

- **Aceite:** luis (17:15 UTC) informou que a revisão independente aprovou os ajustes no commit `48148e373df531c2b97095a74107fa5ff705c57c`, sem novos bloqueios documentais; designou Claude Code como consolidador inicial do painel (transferência futura só com autorização dele) e autorizou o merge só do #115.
- **Tentativa de merge do `48148e3`:** CI disparada manualmente sobre ele ([46701091040](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46701091040): `quality` e `banco-api-e2e` verdes), mas a regra da `main` recusou ("2 of 2 required status checks are expected"). Sem contornar a proteção.
- **Decisão de luis (17:35 UTC):** opção A, este commit só de registro, sem `[skip ci]`, CI normal do PR; merge do novo HEAD autorizado se a diferença para `48148e3` for só este registro e todos os checks obrigatórios estiverem verdes.
- **CI do `db1d457`:** não rodou. A mensagem daquele commit citava a marca de pular CI no texto ("sem ... para a CI rodar"), e o GitHub a reconhece em qualquer parte da mensagem. Este commit seguinte repete só o registro, com mensagem sem a marca, para a CI do PR rodar.

### 01/12/2026 18:20 UTC — Claude Code: encerramento da implementação

- **Merge:** CI do PR no HEAD `99811cf245eb1b85af523cad450430ded5006be0` verde (execução [46707274085](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46707274085): `quality`, `banco-api-e2e`; prévia Cloudflare ok). Diferença para o aprovado `48148e3` só nos registros de aceite e consolidador. Merge do #115 por luis autorizado, feito com o SHA fixado: `main` `ff403e02774c432e14db73a4ea1cbd30aba17519`.
- **Depois do merge:** CI da `main` [46711252415](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46711252415) verde (`quality`, `banco-api-e2e`); check "Cloudflare Pages" da `main` com sucesso (publicação). O site não foi acessado daqui (a rede da sessão recusa o domínio). Os 7 documentos estão na `main`. As 8 branches antigas sem estado verificado seguem no remoto, intocadas. #105, #111, #112 e #114 não foram alterados.
- **Retomada sem esta conversa:** painel em `docs/IA_ATIVAS.md` na `main`; atualizações posteriores ficam no PR de consolidação aberto (título "Painel IA_ATIVAS"); registros nas branches de cada tarefa.

### 02/12/2026 12:55 UTC — Claude Code: consolidação pedida por luis no #116

- **Gatilho:** comentário de luis no #116 registrando a tarefa Codex `codex/corrigir-utf8-d081-20261202` (base `ff403e0`, reservas declaradas). Antes de escrever, o GitHub foi relido: 8 PRs abertos além do #116, 3 branches novas do Codex sem PR (UTF-8, diagnóstico e investigação), HEADs novos em #105 (`a035606`), #114 (`b2856f2`) e na branch UTF-8 (`a76f920`, depois de registrar), `main` ainda `ff403e0`.
- **Painel:** nova seção de dependência (`banco-api-e2e` vermelho por data fixa, correção no #119), tarefas em tabela, execuções ativas (2 `Qualidade`, nenhuma de `Migrações`), #111 e #112 recalculados contra a `main` atual (21 atrás). 60 linhas.
- **Divergências anotadas, sem corrigir nos PRs alheios:** #119 sem registro de tarefa na branch; registro do #105 sem checkpoint desde 29/11; auditoria de formulários ainda `aguardando_aceite` no próprio registro.
- **Fora do escopo:** #105 e #119 pertencem a outra sessão Claude e não foram tocados; nada alterado no código, nos workflows, no banco nem em outros PRs.
- **Verificação documental:** links locais e âncoras: 0 problemas (7); os PRs, execuções e branches citados foram lidos pela API nesta consolidação; `git diff --check` abaixo. Este commit não usa a marca de pular CI.

### 02/12/2026 13:12 UTC — Claude Code: edição de outra sessão na branch do painel

- **Fato:** às 13:03 UTC a sessão Claude que cuida do #105 e do #119 publicou `0fe5ae8` direto na branch do #116, alterando 3 linhas de `docs/IA_ATIVAS.md`. A regra diz que só o consolidador edita o painel; a edição não foi combinada comigo.
- **Conferência no GitHub (13:12 UTC):** #105 com HEAD `260f055` (registro, `quality` e Cloudflare ok, `banco-api-e2e` vermelho), merge da `main` em `cbfab77` e teste 52 corrigido em `a035606`; #119 com `quality`, `banco-api-e2e` e Cloudflare verdes em `ce06e47` (execução 46883682379), ainda aberto e em rascunho. Tudo bate; a frase do painel sobre "só `container_balance`" no `banco-api-e2e` do #105 é declarada pela outra sessão e não conferi no log.
- **Decisão:** mantive a edição (exata), fiz fast-forward da minha branch sobre ela e registrei a origem no painel. Sem nova rodada de regras: a regra existente cobre o caso, e o aviso fica registrado aqui. Sem push em outros PRs.
- **CI do #116:** `6d053e6` ficou vermelho no `banco-api-e2e` por `container_balance` com validade fixa (comentário no PR). Com o #119 verde, a CI deste PR deve passar depois que ele entrar na `main` e a branch receber a `main`.

