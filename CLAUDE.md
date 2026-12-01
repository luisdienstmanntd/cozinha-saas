# Instruções para Claude Code — Cozinha SaaS

Antes de alterar qualquer arquivo, leia `AGENTS.md` e `docs/COORDENACAO_IA.md` e siga a ordem de leitura do protocolo: `docs/IA_ATIVAS.md`, Git local e remoto, checkpoint da tarefa e, quando pertinentes, os demais documentos (`docs/IA_ESTADO.md` é o índice histórico; leia as entradas ligadas à tarefa). Siga o protocolo de coordenação, os gates de qualidade e as regras de domínio de `AGENTS.md`; eles se aplicam a todos os assistentes que trabalham neste repositório. Respeite instruções específicas mais recentes do usuário.

Registre o andamento em checkpoints durante a execução, inclusive testes que falharam, trabalho incompleto e próximo passo. Não presuma que outra conversa, máquina, worktree ou branch já recebeu suas alterações: confira o Git e o remoto. Nunca inclua credenciais, dados pessoais ou informações sensíveis no registro.

Registre checkpoints nos momentos listados em `docs/COORDENACAO_IA.md` (antes da primeira alteração, após cada incremento verificável, antes de operações longas ou de risco, antes de transferir e ao notar limite próximo) e, quando autorizado, faça commit e push da branch de trabalho como WIP. Nos documentos compartilhados, edite apenas a própria entrada (em `IA_ESTADO.md`) e o próprio registro de tarefa; o painel `docs/IA_ATIVAS.md` é atualizado só pelo consolidador designado.
