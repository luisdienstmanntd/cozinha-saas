# Tarefa: Cartões de categoria com ícones em Produtos, Produção e Recebimentos

- **ID:** cadastro-producao-cartoes
- **Responsável / sessão:** Claude Code (thread do projeto)
- **Estado:** concluida (aceite funcional de luis em 03/12/2026 (data local), na `main` `b4e1a83`, com ressalvas de evidência; PR mesclado, reservas liberadas; seções antigas abaixo são histórico)
- **Objetivo e aceite:** pedido de luis em 02/12/2026: Produtos, Produção e Recebimentos (uso do almoxarifado) com seleção por **cartões de categoria em grade**, cada um com **ícone minimalista do tipo de alimento**, nome e contagem; fluxo em etapas (categoria → item) com busca; bom no celular e no tablet; acessível; regras atuais e testes intactos. A captura de referência é só de estilo (repositório público): ícones, textos e identidade são próprios do CozziGo.
- **Decisão de luis (02/12/2026, cartão de decisão):** a categoria é **salva no produto** (nova coluna opcional), em vez de deduzir pelo nome ou agrupar por conservação.
- **Branch / base:** `claude/cadastro-producao-cartoes`, base `main` `ff9cf66`
- **Arquivos e recursos em uso:** `supabase/migrations/20261203000000_product_category.sql`, `supabase/tests/product_category.test.sql`, `src/features/catalog/*` (domínio, gateway, `CatalogPanel.tsx`, novos `CategoryIcon.tsx`, `CategoryCards.tsx`, `ItemPicker.tsx`), `src/features/batches/components/BatchPanel.tsx` (só a inclusão do `ItemPicker`), `src/features/production/components/ProductionPanel.tsx` (idem), `src/shared/ui/ui.css`, testes de tela e `tests/e2e/category-cards.spec.mjs`. Supabase local descartável.
- **Dependências e riscos:** o #111 (Codex, fornecedores) também altera `CatalogPanel.tsx`, `catalog.ts`, `supabaseCatalog.ts`, `catalogGateway.ts` e `styles.css`: conflito provável, sem sobreposição de regra; quem entrar depois resolve. Migração **não aplicada** no hospedado (só por D-081, com autorização de luis). A lista de produtos tolera o banco sem a coluna (volta sem categorias, mantendo a situação da D-080), então publicar antes da migração não derruba as telas.
- **Próximo passo:** nenhum nesta tarefa. Pendências no `BACKLOG.md`.

## Estado atual

- **Status:** concluida
- **Branch / worktree / PR:** `claude/cadastro-producao-cartoes`; PR em rascunho
- **Commit base:** `ff9cf66`
- **Último commit de código testado:** ver o PR (bateria completa rodou localmente antes do commit)
- **Alterações locais não publicadas:** nenhuma depois do push
- **Arquivos e recursos reservados:** os listados acima
- **Último marco concluído:** implementação, testes e capturas antes/depois
- **Próxima ação:** aceite de luis
- **Bloqueios / autorizações pendentes:** aprovação de luis; migração e merge exigem autorização própria

## Checkpoints

### 03/12/2026 — Claude Code

- **Feito:** categoria no produto (13 categorias fixas + "sem categoria"; só o proprietário define; troca auditada em `entity_changes`; não muda nenhuma regra sanitária); ícones SVG próprios em traço; `CategoryCards` (botões de alternância, 44 px, nome em texto); `ItemPicker` em duas etapas sobre o `<select>` existente (o campo continua e guarda o valor, então formulários e testes antigos não mudam); Produtos com filtro por cartões, categoria no cadastro e troca na linha; Recebimentos e Produção escolhem por categoria → item, e a busca mostra direto os itens.
- **Testes:** vitest 880+ verdes (novos: domínio, gateway, `ItemPicker`/`CategoryCards`, `CatalogPanel`, Recebimentos, Produção); pgTAP `product_category` e `product_corrections` verdes; E2E: 61 existentes verdes e 3 novos (desktop, tablet, celular).
- **Ambiente:** Supabase local pelos espelhos `mirror.gcr.io`; `pg_prove` baixado do Docker Hub.

### 03/12/2026 — aplicação no hospedado

- Migração `20261203000000` aplicada(s) pelo D-081 ([47103333366](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47103333366)); substitui as indicações anteriores de "não aplicada". Código na `main` (`049cbe1`). **Aceite funcional** registrado em [HOMOLOGACAO_D082.md](../HOMOLOGACAO_D082.md#resultado). Não reaplicar. Detalhes em [migracao-d082-fornecedores.md](migracao-d082-fornecedores.md).
