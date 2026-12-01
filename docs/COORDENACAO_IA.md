# Coordenação entre assistentes

Este protocolo permite que Codex, Claude Code e outros assistentes retomem trabalho com contexto verificável. [`IA_ATIVAS.md`](IA_ATIVAS.md) é o painel operacional resumido das tarefas atuais; [`IA_ESTADO.md`](IA_ESTADO.md) continua como índice histórico; `docs/ia-tarefas/` contém um arquivo por tarefa, criado a partir do [modelo](ia-tarefas/MODELO.md). Os registros são evidências datadas, não garantem que uma sessão continue ativa nem substituem o estado real do Git.

## Ordem de leitura em toda sessão

1. Regras permanentes: `AGENTS.md` (e `CLAUDE.md` para Claude Code) e este protocolo.
2. [`IA_ATIVAS.md`](IA_ATIVAS.md): quem trabalha em quê, recursos reservados e autorizações pendentes. Leia a versão do PR de consolidação aberto, quando existir (seção [Consolidação do painel](#consolidação-do-painel)); senão, a da `main`. O painel não autoriza nenhuma ação.
3. Git local e remoto, branches e PRs (passo 2 da seção seguinte), branches novas fora do painel ([Descoberta](#descoberta-de-tarefas-sem-pr-ou-fora-do-painel)) e, se a tarefa puder tocar o banco hospedado ou outro serviço, as execuções ativas ([Operações hospedadas](#antes-de-qualquer-ação-hospedada)). O GitHub prevalece sobre o painel.
4. O registro da tarefa selecionada, na branch dela, a partir do bloco "Estado atual" e do último checkpoint publicado; depois o diff desde esse checkpoint (`git diff <commit do checkpoint>..origin/<branch>`; o commit vem do Git, ver [Identidade dos checkpoints](#identidade-dos-checkpoints)).
5. Os demais documentos só quando relevantes ou exigidos pela tarefa: decisões (`DECISOES.md`) e regras de teste (`TESTES_QUALIDADE.md`) que a mudança toca, o prompt da fase e as entradas de `IA_ESTADO.md` ligadas à tarefa. Não carregue o histórico inteiro em toda sessão; isso não dispensa ler as decisões, regras e testes pertinentes, nem a leitura exigida por `AGENTS.md` antes de implementar.

## Antes de alterar qualquer coisa

1. Siga a ordem de leitura acima: `AGENTS.md`, este protocolo, `IA_ATIVAS.md`, os registros das tarefas relacionados e a documentação exigida pela fase; consulte em `IA_ESTADO.md` as entradas ligadas à tarefa. Claude Code também lê `CLAUDE.md`. Se o usuário nomear uma tarefa anterior, localize sua branch, PR e último checkpoint.
2. Consulte `git status --short --branch`, `git worktree list`, `git log` e `git stash list`; preserve alterações e stashes existentes. Confira o remoto com `git fetch origin`, `git branch -r` e, quando disponível, `gh pr list --state open`. Uma branch ou um PR pode conter trabalho ausente da `main`. Compare commits e arquivos relevantes antes de agir; não presuma que um documento ou conversa está atualizado.
3. Identifique tarefas que possam tocar os mesmos arquivos, banco, migrações, ambiente ou testes. Se houver proprietário ativo, intenção conflitante, resultado incerto ou estado impossível de reconciliar, não sobrescreva nem continue a mesma parte em paralelo. Coordene com o responsável ou peça orientação ao usuário; trabalho comprovadamente independente pode continuar. Não trate silêncio ou um registro antigo como liberação automática.
4. Divida a tarefa em incrementos pequenos e verificáveis. Anote objetivo, critérios, riscos, responsável/sessão identificável sem dados sensíveis, branch/worktree, base, arquivos previstos, dependências e próximo passo. Crie `docs/ia-tarefas/<id-descritivo>.md` antes da primeira mudança funcional, com o bloco "Estado atual" do modelo, e registre o início em `IA_ESTADO.md`. A entrada no painel `IA_ATIVAS.md` é feita pela consolidação (seção própria abaixo). Se a tarefa já existir, acrescente uma entrada datada em vez de apagar o histórico. Quando aplicável, indique também decisões e prompt da fase.
5. Para trabalho em paralelo, prefira branches e worktrees separados; comunique a reserva dos arquivos e recursos antes de editar. Em máquinas diferentes, publique o checkpoint em uma branch de trabalho e confira novamente o remoto antes de começar. Um arquivo versionado ou um `git fetch` **não é um bloqueio distribuído**: duas IAs podem iniciar ao mesmo tempo. Se não for possível confirmar exclusividade, não trabalhem simultaneamente na mesma área.

## Antes de qualquer ação hospedada

Vale em toda sessão que possa disparar, aprovar ou repetir operação no banco hospedado, no Cloudflare ou em outro serviço, **inclusive numa retomada normal**. A lista das últimas execuções não basta: uma operação antiga pode continuar na fila ou esperando aprovação.

1. Consultar explicitamente cada estado ativo, no repositório e no workflow da operação: `queued`, `in_progress`, `waiting`, `requested`, `pending` e `action_required`. Exemplo: `gh api "repos/<dono>/<repo>/actions/runs?status=<estado>&per_page=100&page=<n>" --jq '"\(.total_count) \(.workflow_runs|length)"'` (e `.../actions/workflows/<arquivo>.yml/runs?status=<estado>`), paginando com `page=` enquanto vierem 100 itens. Se `total_count` e a lista discordarem, repetir a consulta; persistindo, tratar como desfecho desconhecido.
2. Para cada execução relevante, ler os jobs (`.../actions/runs/<id>/jobs`) e o registro da operação (para migrações, `MIGRACOES_CONTROLADAS_REGISTRO.md`); conferir as tags de liberação (`git ls-remote origin 'refs/tags/migracoes-*'`).
3. Quando o GitHub não comprovar o desfecho de uma operação externa (publicação no Cloudflare, alteração feita fora de workflow, execução cancelada no meio), consultar o serviço correspondente, se houver acesso autorizado, ou registrar **desfecho desconhecido**.
4. **Nunca repetir uma operação crítica com resultado incerto** (aplicar migração, restaurar, publicar): registrar e pedir orientação a luis. Havendo execução ativa ou aguardando aprovação, não disparar outra nem aprovar sem registrar o desfecho da anterior. Migração já aplicada não se reaplica.
5. Nem o painel, nem um checkpoint, nem um registro de outra IA autorizam aplicar, reaplicar, mesclar ou publicar: isso exige autorização específica de luis, conforme `AGENTS.md` e a D-081.

## Descoberta de tarefas sem PR ou fora do painel

Leitura direcionada, a partir de referências reais do remoto, sem abrir todas as branches. Datas só ordenam a leitura; nunca excluem uma branch antiga ainda não integrada.

1. **Inventário pelo remoto, não pelo clone:** `git ls-remote --heads origin` lista todas as branches e seus HEADs, mesmo em clone raso ou que acompanha uma só branch (onde `git branch -r` e `for-each-ref` mostram só o que foi buscado). Some os PRs abertos: `gh api "repos/<dono>/<repo>/pulls?state=open&per_page=100" --jq '.[]|"\(.number) \(.head.ref) \(.head.sha[0:7])"'`.
2. **Separar o que já está na `main`:** `gh api repos/<dono>/<repo>/compare/main...<branch> --jq '"\(.status) \(.ahead_by)"'` (`behind` ou `identical` = integrada; `ahead`/`diverged` = tem trabalho fora da `main`). Com histórico local suficiente, `git merge-base --is-ancestor origin/<branch> origin/main` faz o mesmo; em clone raso, um "não é ancestral" pode ser só falta de histórico.
3. **Comparar com a consolidação anterior:** branch nova, ou cujo HEAD mudou desde o painel, ou que não aparece no painel nem em PR aberto, entra na fila de leitura. Para priorizar, ordene por data (`TZ=UTC git for-each-ref --sort=-committerdate refs/remotes/origin --format='%(committerdate:iso-strict-local) %(refname:short)'`, depois de buscar as branches com refspec explícito), sem descartar as antigas.
4. **Achar e ler só o registro:** `gh api repos/<dono>/<repo>/compare/main...<branch> --jq '.files[].filename'` filtrando `docs/ia-tarefas/` (ou `git diff --name-only origin/main...origin/<branch> -- docs/ia-tarefas/` com histórico); depois só o bloco "Estado atual" (`git show origin/<branch>:docs/ia-tarefas/<id>.md`) e, se a área puder coincidir com a sua, a lista de arquivos alterados. Branch sem registro: anotar como "sem registro" e considerar os arquivos alterados como possivelmente reservados.
5. Ausência no painel ou falta de PR aberto **não** significa recursos livres. Se não for possível verificar exclusividade, não iniciar trabalho concorrente naquela área; registrar e perguntar.

## Estados das tarefas

Os mesmos cinco estados valem no registro (`MODELO.md`), no painel e nas entradas novas de `IA_ESTADO.md`:

| Estado | Significado | Equivalentes antigos em `IA_ESTADO.md` |
| --- | --- | --- |
| `em_andamento` | desenvolvimento ativo | "em andamento", "ativo" |
| `aguardando_aceite` | aguardando revisão, aceite ou autorização (merge, aplicação, publicação) | "aguardando aceite", "aguarda aval", "em rascunho, sem merge" |
| `bloqueada` | impedida por dependência ou falta de acesso; registrar qual | "bloqueado", "aguarda migração" |
| `preservada` | congelada de propósito em rascunho, sem trabalho previsto; não fechar sem pedido de luis | "congelado", "preservado" |
| `concluida` | critérios de aceite, gates e aceite humano cumpridos; integrada quando aplicável | "concluída", "mesclado", "integrada" |

**WIP** não é estado: marca commit ou checkpoint de trabalho incompleto (testes faltando ou falhando) e pode acompanhar `em_andamento` ou `bloqueada`; nunca acompanha `concluida`. As entradas antigas de `IA_ESTADO.md` não são reescritas; a coluna acima serve para lê-las.

## Checkpoints durante a tarefa

- Registre antes de cada mudança relevante o que será feito e atualize depois de cada marco pequeno: arquivos e migrações realmente alterados, decisões, estado da branch/commit, comandos executados com resultado real, falhas, bloqueios e próximo passo concreto. Inclua efeitos no banco local ou em serviços que outra sessão precise conhecer, sem dados ou segredos. Registre também mudança de escopo, interrupção e dependências de outra tarefa.
- Faça checkpoints com frequência suficiente para sobreviver à interrupção; em trabalho longo, atualize ao menos a cada marco verificável e antes de iniciar uma operação demorada, arriscada ou difícil de interromper. Não dependa de escrever tudo ao encerrar: limites de créditos, interrupção e perda de conexão podem ocorrer sem aviso.
- Quando precisar compartilhar progresso entre máquinas, faça commit e push da branch de trabalho depois de verificar seu conteúdo. Se o trabalho estiver incompleto, identifique o checkpoint como **WIP**, informe testes que falham ou não foram executados e não o apresente como pronto. Não integre WIP à `main` nem avance a fase com testes falhando ou bloqueados. Preserve a política do usuário sobre commit/push e não inclua segredos, tokens, dados reais ou saída de ferramentas que os contenha.
- Se não for possível publicar por falta de conexão ou permissão, deixe o registro e as alterações locais preservados, informe explicitamente que outra máquina ainda não os verá e forneça branch/worktree e próximo passo. Não use `git reset`, `checkout`, `clean`, `stash drop`, force-push ou exclusão de worktree para apagar trabalho de outra sessão.

### Quando registrar checkpoint

Registre um checkpoint, e atualize o bloco "Estado atual" do registro, nestes momentos:

1. antes da primeira alteração;
2. após cada incremento verificável;
3. após reproduzir uma falha (com o comando e a saída que a demonstra);
4. após implementação relevante;
5. após resultados de testes, aprovados ou reprovados;
6. antes de operações demoradas ou de risco (suíte completa, workflow, aplicação de migração, merge autorizado);
7. antes de transferir a responsabilidade;
8. ao notar sinal de que o limite de créditos ou de contexto pode estar próximo.

O item 8 depende de sinais que nem sempre existem: nenhuma IA consegue detectar ou antecipar todos os limites, por isso os itens 1 a 7 não podem esperar por ele. Sempre que autorizado, faça commit e push da branch de trabalho logo após o checkpoint; trabalho incompleto leva **WIP** na mensagem do commit e no registro. Não espere o fim da tarefa para registrar progresso. Checkpoints só documentais podem usar `[skip ci]` quando o usuário não quiser execução automática; checks pulados não contam como aprovados.

### Identidade dos checkpoints

Cada checkpoint distingue, sem misturar:

| Campo | Como obter |
| --- | --- |
| Commit base | `git merge-base origin/main origin/<branch>` ou o registrado na criação |
| Último commit de código efetivamente testado | hash em que os testes rodaram; toda evidência de teste cita esse hash |
| Último checkpoint publicado | pelo Git, não pelo documento: `git log -1 --format='%h %cI' origin/<branch> -- docs/ia-tarefas/<id>.md` |
| HEAD remoto | `git ls-remote origin refs/heads/<branch>` |
| Alterações locais não publicadas | `git status --short` e `git log origin/<branch>..HEAD`; declarar "nenhuma" ou o que ficou só local |
| Data e hora | sempre com fuso (ex.: `01/12/2026 14:25 UTC`) |

Um documento não precisa conter o hash do próprio commit que o grava; esse hash é obtido do Git. Resultados de teste nunca são atribuídos a um commit diferente do testado.

## Ao retomar ou encerrar

1. Leia o último checkpoint e compare-o com `git status`, commits, branch remota e PR. Verifique se o responsável anterior ainda está trabalhando quando possível. Se houver diferenças, registre-as e investigue; não anuncie trabalho como concluído apenas porque o registro diz isso.
2. Retome do próximo passo demonstrado. Se houver testes falhando, bloqueados ou migração parcialmente aplicada, resolva ou registre o bloqueio antes de avançar. Execute novamente os testes exigidos pela mudança e indique resultados reais e lacunas. Não transforme teste não executado em sucesso.
3. Ao terminar, interromper ou transferir, marque a tarefa com um dos [estados](#estados-das-tarefas) (`em_andamento`, `aguardando_aceite`, `bloqueada`, `preservada` ou `concluida`); registre o motivo, testes, commits/PR, riscos e próximo passo. Atualize `IA_ESTADO.md` de forma concisa. `concluida` exige os critérios de aceite e gates do projeto; parada ao fim de fase exige aceite humano conforme `AGENTS.md`.
4. Sincronize o registro com o GitHub conforme autorizado e confira o estado após o push. Informe ao usuário o que ficou local, remoto, em rascunho ou pendente de aceite. Não faça merge, deploy ou publicação apenas porque um checkpoint existe.

## Transferência de tarefa entre IAs

Quando uma IA precisa parar e outra pode assumir, a IA que sai registra um checkpoint de transferência (modelo em [`MODELO.md`](ia-tarefas/MODELO.md#transferência)) com:

- último estado comprovado (commit, CI, comandos e resultados);
- alterações locais e remotas, inclusive o que não foi enviado e onde está;
- testes aprovados, reprovados e não executados, com o motivo;
- operações eventualmente em andamento (workflow, migração, CI, suíte longa) e como verificar o desfecho;
- recursos ainda reservados (arquivos, banco local, ambientes, tags);
- riscos conhecidos;
- próxima ação concreta;
- novo responsável, **somente depois da autorização de luis**.

A IA sucessora confronta o checkpoint com o Git real (passos de recuperação abaixo) antes de continuar, e registra as divergências. Silêncio, interrupção ou ausência de atualização **não** autorizam assumir a tarefa de outra IA: sem a autorização, registre o que observou e pergunte.

## Recuperação após interrupção

1. Ler o bloco "Estado atual" e o último checkpoint do registro na branch remota (`git fetch origin <branch>` e `git show origin/<branch>:docs/ia-tarefas/<id>.md`).
2. Comparar com o real: `git log origin/<branch> -5`, `git status` do worktree (se acessível), checks do último commit e estado do PR. Um commit mais novo que o checkpoint indica trabalho não registrado: leia o diff desde o commit do checkpoint antes de qualquer outra coisa.
3. Conferir operações que podiam estar em andamento (execução de workflow, CI, migração) pelo GitHub, como em [Antes de qualquer ação hospedada](#antes-de-qualquer-ação-hospedada), antes de repetir qualquer uma; não reaplique nem redispare sem confirmar o desfecho anterior.
4. Registrar um checkpoint de retomada com as divergências encontradas e só então seguir a próxima ação, refazendo os testes exigidos pela mudança.

### Recuperação sem registro de transferência

Interrupções abruptas (limite de créditos, perda de conexão, encerramento inesperado) deixam a tarefa sem checkpoint de transferência. Nesse caso:

1. Só com autorização de luis a IA sucessora assume e reconstrói um **checkpoint de recuperação** a partir de Git (branch, HEAD remoto, commits desde o último checkpoint), arquivos disponíveis, PRs, resultados de teste e execuções de workflow.
2. Operações interrompidas não são presumidas concluídas nem bem-sucedidas: confirme o desfecho de cada uma no GitHub ou no serviço; se não for possível, registre "desfecho desconhecido" e não repita a operação sem autorização.
3. Trabalho local alheio (worktree, stash, arquivos não publicados em outra máquina) não é modificado nem descartado; se não estiver acessível, registre que não foi recuperado.
4. O checkpoint de recuperação lista explicitamente o que **não** pôde ser recuperado ou verificado e registra a transferência (antigo responsável, novo responsável, autorização de luis com data).

## Concorrência entre IAs

- Cada IA modifica somente o próprio registro de tarefa (bloco "Estado atual" e checkpoints) na própria branch, e a própria entrada em `IA_ESTADO.md`. O registro é a "entrada própria"; o painel é uma cópia resumida dele.
- O painel guarda referências (branch, PR, caminho do registro, commits) e poucos campos; não copie relatórios. O detalhe vive em um lugar só, o que evita sincronização duplicada.
- O painel **não é mecanismo de bloqueio distribuído**: duas IAs podem ler a mesma versão ao mesmo tempo. A reserva de arquivos é um aviso, que precisa ser confirmado nos PRs abertos e na descoberta de branches.
- Se o painel divergir do GitHub, vale o GitHub: registre a divergência no próprio registro e o consolidador reconcilia.

## Consolidação do painel

- **Só o consolidador designado edita `IA_ATIVAS.md`.** PRs de tarefa não alteram o painel, nem para incluir a própria tarefa: o consolidador a encontra pela descoberta de branches.
- **PR de consolidação:** existe no máximo um aberto, identificado por título iniciado por "Painel IA_ATIVAS" e branch `<ia>/painel-ia-ativas[-<data>]`; o cabeçalho do painel nomeia o consolidador e o PR. Para localizar: `gh api "repos/<dono>/<repo>/pulls?state=open&per_page=100" --jq '.[]|select(.title|startswith("Painel IA_ATIVAS"))|"\(.number) \(.head.ref)"'`. Mais de um aberto é divergência: avise luis, não escolha sozinho.
- **Atualizar sem merge:** o consolidador publica cada atualização como commit na branch do PR de consolidação; quem lê usa `git show origin/<branch>:docs/IA_ATIVAS.md`. Merge na `main` (que publica o site) só ocasionalmente e com autorização de luis; depois dele, o consolidador abre o próximo PR de consolidação.
- **Ao consolidar:** reler o GitHub (PRs, HEADs, checks, workflows, branches novas) e os blocos "Estado atual"; atualizar cada entrada sem apagar entradas de outras IAs; tarefa encerrada sai só depois de confirmada no GitHub (merge ou fechamento) e permanece no histórico de `IA_ESTADO.md`.
- **Consolidador indisponível:** não impede trabalho independente; cada IA continua publicando checkpoints na própria branch; o painel desatualizado não substitui o GitHub, e quem precisa de informação publicada a recupera direto das branches, PRs e execuções (seções de descoberta e sincronização), sem esperar a consolidação. A transferência da consolidação continua dependendo de autorização humana.
- **Transferir a consolidação:** só com autorização de luis. O consolidador atual registra um checkpoint de transferência no próprio registro e atualiza o cabeçalho do painel; o novo consolidador continua no mesmo PR (se puder publicar na branch) ou abre o seguinte depois que o anterior for fechado ou mesclado.

## Sincronização entre branches

As branches de trabalho podem ficar dias fora da `main`, e o merge publica o site, por isso o checkpoint mais recente quase nunca está na `main`. Para encontrá-lo sem merge:

- a [descoberta de tarefas](#descoberta-de-tarefas-sem-pr-ou-fora-do-painel) lista as branches mais recentes ainda fora da `main`;
- `git log -1 origin/<branch> -- docs/ia-tarefas/<id>.md` mostra quando o registro mudou pela última vez;
- `git show origin/<branch>:docs/ia-tarefas/<id>.md` lê o registro sem checkout; sem clone, `gh api repos/<dono>/<repo>/contents/docs/ia-tarefas/<id>.md?ref=<branch>` faz o mesmo;
- o painel aponta para o registro na branch, não para uma cópia na `main`;
- em clone raso ou de uma só branch (`git config --get-all remote.origin.fetch` mostra só a `main`), `git fetch origin <branch>` atualiza apenas `FETCH_HEAD` e `origin/<branch>` continua velho: use `git fetch origin '+refs/heads/<branch>:refs/remotes/origin/<branch>'` e confira com `git ls-remote origin refs/heads/<branch>` antes de confiar em `origin/<branch>`.

## Economia de contexto e créditos

Leia primeiro o índice e apenas os registros, diffs e arquivos relevantes; agrupe consultas independentes, evite repetir exploração e use subagentes conforme as regras do projeto. Prefira mudanças pequenas, testes significativos e documentação objetiva. Não reduza segurança, revisão ou gates para economizar tokens.

Antes de iniciar uma etapa grande, avalie se é divisível em um marco que possa ser testado e registrado; se houver indicação de limite próximo, conclua ou registre um checkpoint seguro antes de iniciar outra parte. Nem todas as ferramentas expõem créditos ou tokens restantes e uma interrupção pode ser inesperada: não invente orçamento disponível nem prometa impedir toda interrupção. Se a capacidade restante for desconhecida, use incrementos menores e checkpoints frequentes.

Para economizar tokens sem perder qualidade:

- leitura direcionada: comece pelo painel e pelo registro da tarefa, não pelo histórico inteiro;
- resumos incrementais: cada checkpoint diz o que mudou desde o anterior, sem repetir relatórios;
- referências em vez de cópias: aponte para arquivos, PRs, execuções de CI e commits;
- reaproveite evidências já registradas (comandos, resultados, execuções) e não repita investigações concluídas, salvo se o código mudou desde então;
- analise o diff desde o último checkpoint em vez de reler arquivos inteiros;
- não repita relatórios extensos em cada conversa.

Nunca reduza testes, segurança ou qualidade para economizar tokens.
