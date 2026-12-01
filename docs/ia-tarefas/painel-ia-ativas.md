# Tarefa: painel operacional IA_ATIVAS e protocolo de retomada

## Estado atual

- **ID:** painel-ia-ativas
- **Responsável:** Claude Code (thread do projeto "Criar painel IA_ATIVAS de coordenação")
- **Estado:** aguardando_aceite (revisão independente)
- **Branch / worktree:** `claude/painel-ia-ativas`; worktree de nuvem `/home/user/wt-ia-ativas` (efêmero)
- **PR:** [#115](https://github.com/luisdienstmanntd/cozinha-saas/pull/115) rascunho
- **Commit base:** `main` `90e7f5e`
- **Último commit confirmado:** ver `git log origin/claude/painel-ia-ativas -1`
- **Último checkpoint:** 01/12/2026 13:20 UTC
- **Arquivos reservados:** `docs/IA_ATIVAS.md` (novo), este registro, `docs/COORDENACAO_IA.md`, `docs/ia-tarefas/MODELO.md`, `AGENTS.md` (só a seção de coordenação), `CLAUDE.md`, uma entrada nova em `docs/IA_ESTADO.md`
- **Dependências:** nenhuma; não altera PRs ativos
- **Último marco:** painel e protocolo escritos; links e consistência verificados
- **Próxima ação:** revisão independente; corrigir o que ela apontar
- **Bloqueios:** nenhum
- **Autorizações pendentes:** revisão independente; merge (publica o site) só com autorização de luis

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
