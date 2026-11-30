# Planejamento da Fatia E — anulação de recebimentos

- **Responsável / estado:** Codex; aguardando_aceite, planejamento exclusivamente documental, 30/11/2026.
- **Branch / worktree / base:** `codex/plano-anulacao-recebimento`, `D:/codex-planejar-anulacao-recebimento`, `origin/main` `43503b4`.
- **Objetivo:** levantar o comportamento implementado e desenhar alternativas, regras propostas, wireframes, riscos, matriz de testes e perguntas numeradas para decisão humana. Não implementar funcionalidade nem aprovar regras ou reservar decisão D.
- **Arquivos previstos:** `docs/PLANO_ANULACAO_RECEBIMENTOS.md`, este registro e entrada específica em `docs/IA_ESTADO.md`; nenhum outro arquivo funcional. PR próprio em rascunho.
- **Limites e coordenação:** PR #111 congelado e aceito preliminarmente; Claude investiga D-081/backup e depois D-080 (#105). Não modificar #98, #102, #105, #110 ou #111, banco, Supabase hospedado, workflows, tags, Cloudflare ou dados reais. Preservar stash e worktrees. Não fazer merge.
- **Riscos / dependências:** fluxo de recebimento e histórico é append-only, estoque e derivações podem existir; verificar mecanismos reais de saldo, bloqueio, etiquetas, ocorrências e permissões. D-080, D-081 e #111 devem ser acompanhadas sem assumir integração ou numeração.
- **Próximo passo:** mapear código e migrations existentes, decisões e backlog; publicar checkpoints e produzir proposta com hipóteses explicitadas e opções para luis.

## Checkpoint de auditoria — 30/11/2026

- Fatos da base `43503b4`: Fatia E da auditoria propõe lote sem saídas com motivo, mas não define todos os casos. `batch_receipts` é append-only e representa origem recebida ou produzida; a produção própria usa origem `produced` e não há consumo automático de insumos. Existe `production_void`, porém sua função aceita só lote produzido e recusa qualquer movimento, manipulação ou transferência; não anula recebimento.
- `container_balances` é projeção protegida atualizada por gatilho a partir de `stock_movements`; a conservação soma quantidades. Baixas, manipulações, anulação de manipulação, movimentação de local e decisão de ocorrência usam bloqueio do lote em operações relevantes; novas regras exigem auditar todos os caminhos, ordem de locks e replays, não apenas a UI.
- Histórico D-079 e métricas têm fontes e filtros próprios; etiquetas existentes podem já ter sido impressas. QR é consulta autenticada de recipiente, não pode recolher etiqueta física; novo estado exigiria defesa tanto no servidor quanto na exibição e nos caminhos de PDF/QR.
- Próximo: concluir conferência das funções atuais e fluxos de interface, distinguir replays, eventos anteriores e ocorrências, e escrever propostas com alternativas e perguntas sem reservar decisão.
- Documento `docs/PLANO_ANULACAO_RECEBIMENTOS.md` preparado: diagnóstico com referências à base, alternativas, matriz dos 11 cenários, proposta de UI/wireframes, dados e invariantes, autorização/concorrência/replay, indicadores/QR, matriz de testes, riscos, 12 perguntas e incrementos. Não representa decisões aprovadas nem reserva número D.
- Verificação documental: links locais referenciados existem; `git diff --check` sem erros. Nenhum teste de produto ou banco foi executado porque a tarefa só altera documentos; nenhum banco foi acessado ou modificado. Faltam leitura final, estado Git remoto e PR em rascunho.
- Revisão final: `origin/main` continua `43503b4`; diff contém apenas três documentos; PR #111 continua rascunho no head `bdef11b`. Plano aguarda decisões de luis e PR em rascunho; sem implementação, banco ou execução de testes funcionais. Esta tarefa não autoriza merge, migração ou próxima fase.
