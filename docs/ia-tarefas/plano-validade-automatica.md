# Tarefa: planejamento da validade automática por regras

- **ID:** plano-validade-automatica
- **Responsável / sessão:** Claude Code (thread "Planejar validade automática" do projeto, 01/12/2026)
- **Estado:** aguardando_aceite
- **Objetivo e aceite:** só análise e planejamento ([PLANO_VALIDADE_AUTOMATICA.md](../PLANO_VALIDADE_AUTOMATICA.md)); aceite = revisão de luis e respostas às decisões P-* (§16). Nenhuma implementação, migração, workflow, alteração no hospedado ou em PR ativo.
- **Branch / worktree / base:** `claude/plano-validade-automatica`, clone de nuvem, base `main` `ff403e0`
- **Arquivos e recursos em uso:** `docs/PLANO_VALIDADE_AUTOMATICA.md`, `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md`, este registro, a própria entrada em `IA_ESTADO.md`
- **Dependências e riscos:** a implementação futura depende do #111 (fornecedores) no catálogo (o #105/D-080 foi concluído em 02/12) e precisa ser sequenciada com a Fatia E (#112). D-082 citada só como referência, não reservada.
- **Próximo passo:** revisão do desenho da primeira fatia; a implementação (cadastro de regras sem efeito nos fluxos) só começa depois, em branch própria.

## Estado atual

- **Status:** aguardando_aceite
- **Branch / worktree / PR:** `claude/plano-validade-automatica` / clone de nuvem / PR rascunho (ver GitHub)
- **Commit base:** `ff403e0`; `main` `ff9cf66` incorporada por merge em 02/12
- **Último commit de código testado:** nenhum (só documentação; nenhum teste executado, pois não há código alterado)
- **Alterações locais não publicadas:** nenhuma após o push
- **Atualizado em:** 06/12/2026 02:25 UTC
- **Arquivos e recursos reservados:** `docs/PLANO_VALIDADE_AUTOMATICA.md`, `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md`, `docs/PLANO_VALIDADE_AUTOMATICA_FONTES.md`, `docs/PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md`, `docs/ia-tarefas/plano-validade-automatica.md`
- **Dependências:** #111, #112, #118/#120 (só para a implementação futura); #105 resolvido
- **Último marco concluído:** leitura da RDC 216/2004 mapeada para P0–P11 (P12 e P13 novas); P1 revisto pela D-082; `main` `65b649e` incorporada
- **Próxima ação:** luis revisa o desenho da primeira fatia; só depois a implementação, em branch e PR próprios; pendências P0, P2, P4–P8 e T1–T10 seguem abertas
- **Bloqueios / autorizações pendentes:** revisão do desenho da primeira fatia; aplicação no hospedado só pelo D-081 com autorização; sem merge nem deploy

## Checkpoints

### 01/12/2026 23:52 UTC — Claude Code
- **Planejado / feito:** lidos `AGENTS.md`, `CLAUDE.md`, `COORDENACAO_IA.md`, `IA_ATIVAS.md` (versão do PR #116), PRs abertos (#98, #102, #105, #111, #112, #114, #116) e `git ls-remote --heads origin`; auditadas D-004, D-019 a D-058, D-073 a D-081, desenhos das fases 6 e 7, migrações, testes e telas ligadas à validade. Antes da primeira alteração: branch criada a partir de `ff403e0`, sem outras mudanças.
- **Alterações e commits:** nenhuma ainda.
- **Testes:** não aplicável.
- **Estado do ambiente:** nenhum banco local ou hospedado usado; nenhum workflow consultado ou disparado.
- **Pendências / riscos:** nenhum.
- **Próximo passo:** escrever o plano e o registro, publicar em PR rascunho.

### 02/12/2026 00:05 UTC — Claude Code
- **Planejado / feito:** escrito `docs/PLANO_VALIDADE_AUTOMATICA.md` (estado atual, auditoria, mapa de impacto, modelo de dados, motor no banco, precedência, transições, modos e exceções, sem regra, etiquetas/QR, compatibilidade, conflitos, roadmap V0–V9, decisões P-* e T-*, riscos), este registro e a entrada em `IA_ESTADO.md`.
- **Alterações e commits:** só os três arquivos de documentação; commit e push da branch `claude/plano-validade-automatica` (hash no Git), sem `[skip ci]`.
- **Testes:** nenhum teste executado (sem código). A CI do PR roda normalmente.
- **Estado do ambiente:** nenhum banco usado; o painel `IA_ATIVAS.md` não foi editado (cabe ao PR de consolidação #116).
- **Pendências / riscos:** aceite de luis; decisões P-*; perguntas à RT.
- **Próximo passo:** aguardar revisão de luis no PR.

### 02/12/2026 16:45 UTC — Claude Code
- **Planejado / feito:** pedido de luis (16:43 UTC) para amadurecer só o planejamento do #117. Conferidos `main` `ff9cf66` (#119, #105 e #121 mesclados; D-080 concluída), PRs abertos (#98, #102, #111, #112, #114, #116, #117, #118, #120) e o painel do #116 (16:35 UTC). Antes de alterar: `main` incorporada por merge (sem conflito).
- **Próximo passo:** escrever o documento de decisões e atualizar o plano.

### 02/12/2026 17:10 UTC — Claude Code
- **Planejado / feito:** novo `docs/PLANO_VALIDADE_AUTOMATICA_DECISOES.md` (P0–P11 com situação atual, proposta, exemplo, alternativas, recomendação para discussão, impacto e dependências; separação entre decisões comerciais/operacionais e técnicas da RT; análise de categorias da empresa com particularidades por unidade, modelos M1–M4). Plano atualizado: estado da `main` e dos PRs, dependências, ponte para o novo documento. Nenhuma decisão tomada.
- **Alterações e commits:** só documentação, na branch `claude/plano-validade-automatica` (hash no Git), sem `[skip ci]`.
- **Testes:** nenhum (sem código).
- **Pendências / riscos:** discussão e escolhas de luis; RT.
- **Próximo passo:** aguardar a discussão de luis.

### 06/12/2026 01:50 UTC — Claude Code
- **Planejado / feito:** luis retomou a frente (06/12 01:29 UTC). Situação conferida: `main` `65b649e`; D-082 (categoria fixa no produto, #122/#123) mesclada e aceita, o que revê P1 e consome o número citado como exemplo (próximo livre D-083). Proposta da primeira fatia (cadastro de regras sem efeito) enviada a luis na thread, aguardando P1, P3, P9, P10 e aprovação. luis enviou a RDC 216/2004: novo `docs/PLANO_VALIDADE_AUTOMATICA_FONTES.md` com os itens que tocam a validade, parafraseados e citados por número, sem afirmar conformidade; P12 (manutenção a quente) e P13 (faixa de temperatura da guarda) novas, para discussão. `main` incorporada por merge (conflito só em `IA_ESTADO.md`, mantidas as duas entradas).
- **Testes:** nenhum (sem código).
- **Próximo passo:** respostas de luis às decisões e à proposta da primeira fatia.

### 06/12/2026 01:55 UTC — Claude Code
- **Feito:** registradas no documento de decisões as respostas de luis (05/12 22:39 BRT): P12 decidida (três condições); prazos após aberto informados por luis (norma do RS, manipulado pela de SP): refrigerado/manipulado 3 dias, seco 30 dias, congelado 90 dias, pastosos seguem o fabricante. Efeitos levantados para discussão: regra geral por conservação (P14), regra "manter validade de origem" (P15), pastosos fora da lista da D-082. Valores não entram em código nem migração.
- **Próximo passo:** respostas de luis às perguntas da thread.

### 06/12/2026 01:45 UTC — Claude Code
- **Feito:** registradas as respostas de luis (05/12 22:42 BRT): 3 dias vale para aberto refrigerado e preparações próprias; pastosos como categoria nova na lista da D-082; prazos só para o piloto no RS; contagem a partir da hora da abertura.
- **Próximo passo:** luis decidir P1, P3, P9, P10 e aprovar a primeira fatia.

### 06/12/2026 02:25 UTC — Claude Code
- **Planejado / feito:** luis adotou decisões (05/12 22:51 BRT): P1, P3, P9, P10, P12, P13, P14, P15, categoria Pastosos/doces e regras fundamentais; aprovou iniciar só o cadastro de regras, sem efeito nos fluxos. Conferidos `main` `65b649e`, PRs abertos (#98, #102, #112, #114, #116, #117, #118, #127) e `IA_ATIVAS`. Lida a Portaria SES/RS 799/2023 (itens 9.8, 9.9, 10.09 a 10.11): novo §6 em `PLANO_VALIDADE_AUTOMATICA_FONTES.md`, parafraseado, com a distinção entre industrializado aberto, preparado pelo estabelecimento e item sem condição especial; 30 dias para seco não consta e fica para validação técnica. Novo `docs/PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md` (decisões vigentes, pendências, reconciliação, desenho de banco, permissões, versionamento e critérios de aceite). Cabeçalhos dos três documentos antigos apontam para ele. Para ler a portaria foi liberado o host `saude.rs.gov.br` na rede do ambiente (aprovado por luis no cartão).
- **Alterações e commits:** só documentação, na branch `claude/plano-validade-automatica` (hash no Git), sem `[skip ci]`.
- **Testes:** nenhum (sem código).
- **Pendências / riscos:** revisão do desenho; implementação **não** iniciada (luis pediu apresentar o desenho antes); P0, P2, P4–P8, T1–T10 abertas.
- **Próximo passo:** revisão de luis e, se aprovado, branch `claude/validade-regras-cadastro` e PR rascunho próprio.

### 06/12/2026 02:15 UTC — Claude Code
- **Feito:** registrados os critérios de luis (05/12 23:00 BRT) sobre primeira abertura e consumos posteriores: novo §8 em `PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md` (como é hoje, critérios A1 a A8, pontos em aberto, testes de regressão RG-AB-1 a RG-AB-11) e remissão no §9.1 e na V6 do plano. Motor não entra na primeira fatia. Pendência nova: consumo de recipiente fechado com o motor ativo (§8.3).
- **Testes:** nenhum (sem código).
- **Próximo passo:** revisão do desenho; implementação só depois.

### 06/12/2026 02:35 UTC — Claude Code
- **Feito:** pedido de luis (05/12 23:09 BRT) de operação de reavaliação de validade (revisão da P6). Novo §9 em `PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md`: prazo de revisão x validade máxima, campos da regra, operação, tabela de revisões, distinção entre reavaliação, correção de cadastro e reimpressão, QR e etiquetas, impactos (P6, regras, painel, banco, auditoria), decisões R1–R8 e testes RV-1 a RV-12. P6 ganha a alternativa (d); plano ganha V7b (sem aceite). Fora da primeira fatia; nenhum fluxo alterado.
- **Testes:** nenhum (sem código).
- **Próximo passo:** discussão do desenho com luis.

### 06/12/2026 02:40 UTC — Claude Code
- **Feito:** registradas as decisões R1 a R8 e os ajustes de luis (05/12 23:14 BRT) sobre reavaliação: §9.0 e §9.4-A a E em `PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md` (suspensão/revogação por eventos, atomicidade e concorrência, herança da contagem, procedimento técnico item a item, preventiva e pendente), testes RV-1 a RV-20, plano V7b e P6 atualizados. Reavaliação segue fora da primeira fatia; #117 só documental.
- **Testes:** nenhum (sem código).
- **Próximo passo:** confirmar com luis o que falta para iniciar a primeira fatia (número D, limites de entrada, permissões) e, só então, abrir a branch de implementação.

