# Planejamento da Fatia E — anulação de recebimentos

- **Responsável / estado:** Codex; em_andamento, planejamento exclusivamente documental, 30/11/2026.
- **Branch / worktree / base:** `codex/plano-anulacao-recebimento`, `D:/codex-planejar-anulacao-recebimento`, `origin/main` `43503b4`.
- **Objetivo:** levantar o comportamento implementado e desenhar alternativas, regras propostas, wireframes, riscos, matriz de testes e perguntas numeradas para decisão humana. Não implementar funcionalidade nem aprovar regras ou reservar decisão D.
- **Arquivos previstos:** `docs/PLANO_ANULACAO_RECEBIMENTOS.md`, este registro e entrada específica em `docs/IA_ESTADO.md`; nenhum outro arquivo funcional. PR próprio em rascunho.
- **Limites e coordenação:** PR #111 congelado e aceito preliminarmente; Claude investiga D-081/backup e depois D-080 (#105). Não modificar #98, #102, #105, #110 ou #111, banco, Supabase hospedado, workflows, tags, Cloudflare ou dados reais. Preservar stash e worktrees. Não fazer merge.
- **Riscos / dependências:** fluxo de recebimento e histórico é append-only, estoque e derivações podem existir; verificar mecanismos reais de saldo, bloqueio, etiquetas, ocorrências e permissões. D-080, D-081 e #111 devem ser acompanhadas sem assumir integração ou numeração.
- **Próximo passo:** mapear código e migrations existentes, decisões e backlog; publicar checkpoints e produzir proposta com hipóteses explicitadas e opções para luis.
