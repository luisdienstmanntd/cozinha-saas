# Tarefa: <nome>

- **ID:** <id-descritivo>
- **Responsável / sessão:** <assistente e identificação não sensível>
- **Estado:** em_andamento | aguardando_aceite | bloqueada | preservada | concluida
- **Objetivo e aceite:** <comportamento e critérios verificáveis>
- **Branch / worktree / base:** <referências e commit conhecido; evitar dados sensíveis>
- **Arquivos e recursos em uso:** <caminhos, tabelas, serviços, ou "a definir">
- **Dependências e riscos:** <tarefas concorrentes, autorização, dados e testes>
- **Próximo passo:** <uma ação concreta>

## Estado atual

<!-- Bloco curto que a própria IA mantém atualizado a cada checkpoint; é a fonte da entrada em IA_ATIVAS.md. -->

- **Status:** em_andamento | aguardando_aceite | bloqueada | preservada | concluida (ver "Estados das tarefas" em `COORDENACAO_IA.md`); acrescente **WIP** se o trabalho estiver incompleto, que não é estado
- **Branch / worktree / PR:** <referências>
- **Commit base:** <hash>
- **Último commit de código testado:** <hash em que os testes rodaram; "nenhum" se ainda não houve teste>
- **Alterações locais não publicadas:** <"nenhuma" ou o que ficou só local e onde>
- **Atualizado em:** <data e hora com fuso>
<!-- Não escreva o hash do commit que grava este arquivo. Último checkpoint publicado e HEAD remoto vêm do Git:
     git log -1 --format='%h %cI' origin/<branch> -- docs/ia-tarefas/<id>.md   e   git ls-remote origin refs/heads/<branch> -->
- **Arquivos e recursos reservados:** <caminhos, banco local, ambientes, tags>
- **Dependências:** <tarefas e PRs>
- **Último marco concluído:** <uma linha>
- **Próxima ação:** <uma ação concreta>
- **Bloqueios / autorizações pendentes:** <ou "nenhum">

## Checkpoints

### <data e hora com fuso, quando conhecida> — <assistente>
- **Planejado / feito:** <resumo objetivo, distinção entre intenção e execução>
- **Alterações e commits:** <arquivos, migrações, branch, hash e estado de push>
- **Testes:** <comando, resultado real e commit testado; não executados e motivo>
- **Estado do ambiente:** <somente o necessário para retomada, sem segredos>
- **Pendências / riscos:** <incluindo falhas, conflito, WIP, aceite e dependências>
- **Próximo passo:** <ação exata que outro assistente pode executar>

## Transferência

<!-- Usar somente quando outra IA for assumir; o novo responsável só vale depois da autorização de luis. -->

### <data e hora com fuso> — <assistente que sai>: transferência
- **Último estado comprovado:** <commit, CI, comandos e resultados>
- **Alterações locais e remotas:** <o que foi enviado; o que ficou só local e onde>
- **Testes:** aprovados <…>; reprovados <…>; não executados <… e motivo>
- **Operações em andamento:** <workflow, CI, migração, suíte; como verificar o desfecho>
- **Recursos ainda reservados:** <…>
- **Riscos conhecidos:** <…>
- **Próxima ação:** <ação exata>
- **Novo responsável:** <somente após autorização de luis; caso contrário "a definir">

## Recuperação sem transferência

<!-- Usar quando a tarefa foi interrompida sem checkpoint de transferência; assumir só com autorização de luis. -->

### <data e hora com fuso> — <assistente sucessor>: checkpoint de recuperação
- **Autorização de luis:** <data e onde>; antigo responsável <…>; novo responsável <…>
- **Reconstruído a partir de:** <HEAD remoto, commits desde o último checkpoint publicado, PR, checks, workflows, arquivos acessíveis>
- **Operações interrompidas:** <cada uma com desfecho confirmado ou "desconhecido"; nada presumido>
- **Não recuperado / não verificado:** <alterações locais de outra máquina, stashes, resultados sem evidência>
- **Próxima ação:** <ação exata>
