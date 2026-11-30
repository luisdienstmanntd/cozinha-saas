# Tarefa: gestão completa de fornecedores em paralelo

- **Responsável / estado:** Codex; em_andamento, sessão 30/11/2026.
- **Branch / worktree / base:** `codex/gestao-fornecedores-20261130`, `D:/codex-fornecedores-20261130`, main `0c9e364`.
- **Objetivo e aceite:** recuperar #98 e #102 sem duplicar código; contatos opcionais, edição e exclusão conforme regras já aprovadas, com auditoria, preservação do histórico e isolamento; testes completos e PR próprio em rascunho.
- **Limites:** não modificar main, PRs ou branches de terceiros, D-081, workflows, hospedado ou Cloudflare; não definir versão definitiva de migrações antes da D-080. Testes somente com dados fictícios e infraestrutura local isolada; não resetar bancos existentes.
- **Dependências / risco:** #105 (D-080) trabalha simultaneamente em `catalogGateway.ts`, `CatalogPanel.tsx`, `supabaseCatalog.ts`, `catalog.ts`, auditoria e `validate-isolation.test.mjs`. #107 já integrado; #108 ainda aberto; Claude é responsável pela D-081, restauração e #105. Não alterar a branch dele. Consultar commits e registrar interseções antes de editar.
- **Plano:** comparar #98 completo e #102; reproduzir e localizar falhas de FK, auditoria, limpeza e isolamento; aproveitar código existente em incrementos e testes de comportamento; preservar regras de nome e recebimentos; validar localmente e preparar PR rascunho. Migrações em versão provisória, não aplicáveis no hospedado até nova ordem ser decidida.
- **Próximo passo:** auditar diferenças, regras e testes, verificar disponibilidade de Docker e dependências, registrar estratégia antes de alterações funcionais.

## Checkpoint — 30/11/2026

- Docker disponível; banco `supabase_db_cozinha-saas` e serviço `calchub-postgres-1` pertencem a outras tarefas e serão preservados. Não acessar Supabase hospedado nem Cloudflare. Stash existente e demais worktrees preservados.
- #98 (`24f885c`) inclui contatos, edição, exclusão, RPCs e auditoria; #102 (`9763507`) reaplica somente contatos do #98 e informa falhas de FK/`validate-isolation` na parte de ações. #105 (`360cab8`) altera catálogo e testes de isolamento em paralelo; compartilhar diagnóstico sem editar sua branch. Gates e capturas ainda não executados nesta tarefa.

## Diagnóstico e estratégia — 30/11/2026

- #102 reaproveita os três primeiros commits do #98, só contatos; não somar duas implementações. #98 inclui ações já aprovadas e é a fonte do incremento completo; recuperar seus commits de código sobre main em vez de reescrever. Não mesclar as branches originais.
- CI #45929720535 no head #98 falhou em 2 testes de integração (66 passaram): `catalog.test.mjs` retorna 23503 ao excluir unidade com auditoria criada durante a limpeza; `validate-isolation.test.mjs` esperava mudança apenas de conteúdo, mas renomear fornecedor gerou evento e alterou contagem. E2E dessa execução não foi alcançado. #102 teve CI verde no head antigo, não equivale à validação da funcionalidade completa na main atual.
- A limpeza confere `entity_changes` antes de apagar fornecedores, mas a exclusão passa a criar auditoria: verificar novamente após essa etapa, preservar organização/vínculos/usuários se houver histórico e cobrir com teste de comportamento. Em isolamento, reproduzir alteração não auditada sem remover comparação de conteúdo nem tocar dados reais; #105 altera o mesmo teste para produtos e ainda precisará conciliar fornecedores.
- SQL #98 recria `entity_changes_field_check` sem `role`/`access` já usados por Equipe; #105 acrescenta `status` à mesma constraint, portanto reconstruções cegas podem falhar ou retirar valores. Ajustar para preservar a união e testar registros/concorrência com a D-080 na revisão conjunta futura. Migrações de fornecedor dependem de contatos antes de ações, versões somente provisórias para testes locais; reordenar/renumerar após D-080, respeitando D-081.
- Critério de aceite adicional: nome de fornecedor com recebimento imutável para não alterar etiquetas históricas; contatos editáveis; exclusão somente sem recebimentos, sob lock e FK; negação multiempresa/unidade e colaborador; auditoria append-only. Prever revisão de concorrência de mudança de nome versus recebimento e retenção de dados pessoais na auditoria.
- Próximo: reaplicar somente arquivos de código/teste dos commits conhecidos, com conflitos reconciliados em worktree próprio; testar falhas primeiro; empregar stack local separada para não tocar a base existente.
- Código recuperado de `7d44800` e `24f885c` com conflitos CSS conciliados; versões de migração `20991230000001/2` são **provisórias apenas para ambiente descartável**, não autorizam publicação nem estabelecem ordem definitiva da D-080. Banco local separado terá portas 5632x, sem acesso ao hospedado ou alterações em containers existentes.
