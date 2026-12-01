# Tarefa: <nome>

- **ID:** <id-descritivo>
- **Responsável / sessão:** <assistente e identificação não sensível>
- **Estado:** em_andamento | aguardando_aceite | concluida | bloqueada
- **Objetivo e aceite:** <comportamento e critérios verificáveis>
- **Branch / worktree / base:** <referências e commit conhecido; evitar dados sensíveis>
- **Arquivos e recursos em uso:** <caminhos, tabelas, serviços, ou "a definir">
- **Dependências e riscos:** <tarefas concorrentes, autorização, dados e testes>
- **Próximo passo:** <uma ação concreta>

## Estado atual

<!-- Bloco curto que a própria IA mantém atualizado a cada checkpoint; é a fonte da entrada em IA_ATIVAS.md. -->

- **Status:** em_andamento | aguardando_aceite | concluida | bloqueada (WIP quando incompleto)
- **Branch / worktree / PR:** <referências>
- **Commit base / último commit confirmado:** <hashes; "não enviado" se só local>
- **Último checkpoint:** <data e hora com fuso>
- **Arquivos e recursos reservados:** <caminhos, banco local, ambientes, tags>
- **Dependências:** <tarefas e PRs>
- **Último marco concluído:** <uma linha>
- **Próxima ação:** <uma ação concreta>
- **Bloqueios / autorizações pendentes:** <ou "nenhum">

## Checkpoints

### <data e hora com fuso, quando conhecida> — <assistente>
- **Planejado / feito:** <resumo objetivo, distinção entre intenção e execução>
- **Alterações e commits:** <arquivos, migrações, branch, hash e estado de push>
- **Testes:** <comando, resultado real; não executados e motivo>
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
