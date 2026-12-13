# Plano: privacidade dos contatos de fornecedores pela API

**Situação:** só planejamento, aguardando aceite de luis. Nada aqui foi implementado: nenhum código, SQL, migração ou acesso ao banco hospedado. Base de leitura: `main` `65b649e` (04/12/2026). Origem: item de pré-piloto do [BACKLOG](BACKLOG.md) ("Restringir pela API o acesso a e-mail e contato de fornecedores", decisão de luis de 03/12/2026 na revisão do #125). Número de decisão proposto para a implementação: **D-083** (não reservado; ver decisão P6).

## Objetivo (pedido de luis, 04/12/2026)

- Proprietário com acesso completo aos fornecedores.
- Colaborador só com os identificadores e nomes necessários às operações autorizadas.
- E-mail e contato protegidos no banco e na API, não só na interface.
- Recebimentos, etiquetas, histórico, auditoria e isolamento multiempresa preservados.

## 1. Diagnóstico da situação atual

| Ponto | Onde | Situação |
| --- | --- | --- |
| Leitura da tabela | `20261106132705_catalog_by_establishment.sql` (`grant select on public.suppliers to authenticated`) e política `suppliers_read` (`20261113030000_rls_set_based.sql`: `organization_id in private.member_organizations()`) | Qualquer membro **ativo** da empresa, inclusive colaborador, lê **todas as colunas**, inclusive `email` e `contact` (colunas criadas em `20261203000100_supplier_contacts.sql`). RLS controla linhas, não colunas. |
| Cadastro | `grant insert (organization_id, establishment_id, name)` + `grant insert (email, contact)`; política `suppliers_insert` exige proprietário | Já restrito ao proprietário. |
| Edição e exclusão | RPCs `edit_supplier` / `delete_supplier` (`20261203000200_supplier_actions.sql`), `security definer`, exigem `has_membership(org, true)` | Já restritas ao proprietário. `edit_supplier` devolve e-mail e contato, mas só ao proprietário. |
| Auditoria | gatilho `private.log_supplier_changes` grava nome, e-mail e contato em `entity_changes`; política `entity_changes_read` exige proprietário | Valores antigos e novos de contato **já** só são lidos pelo proprietário. Cadastro não é auditado (item à parte no backlog). |
| Recebimento | RPCs de recebimento conferem o fornecedor com `exists (select 1 from public.suppliers …)` dentro de `security definer` | Não dependem dos privilégios do usuário sobre colunas. |
| Interface | `workspaceAreas.ts`: Fornecedores, Recebimentos e Histórico (com CSV) só aparecem ao proprietário | O colaborador não **vê** contatos na tela, mas a API entrega se ele pedir (`select=email,contact`). A proteção hoje é só visual. |
| Uso do nome pelo colaborador | `supabaseLabels.ts`: embed `suppliers(name)` nas etiquetas | Colaborador precisa do nome (e da linha) para etiquetas. |
| Uso pelo proprietário | `supabaseCatalog.ts`: lista com `id,name,email,contact` (com recuo para `id,name` se a coluna não existir, código 42703); cadastro com `insert … select(id,name,email,contact)` quando há contato | Leitura e retorno de contato **direto da tabela**. |
| Histórico | `supabaseHistory.ts`: `byIds('suppliers','id,name')` | Só id e nome. |
| Script de isolamento | `scripts/hosted/validate-isolation.mjs` lê `select('*')` e insere com `.select()` em todas as tabelas, inclusive `suppliers` | Vai receber 42501 depois da restrição; precisa ser ajustado junto. |
| Banco hospedado | D-082 e contatos aplicados em 03/12 (execução 47103333366), só dados fictícios das empresas de teste | A versão publicada lê contatos direto da tabela. |

**Ponto técnico decisivo:** proprietário e colaborador usam o **mesmo papel de banco** (`authenticated`). Privilégio de coluna vale para o papel, não para o papel do aplicativo. Logo, qualquer bloqueio de coluna atinge também o proprietário, que passa a ler contatos por uma função própria.

## 2. Alternativas técnicas

| | Alternativa | Prós | Contras |
| --- | --- | --- | --- |
| **A** | **Privilégio por coluna + função de leitura do proprietário.** `revoke select on public.suppliers from authenticated`; `grant select (id, organization_id, establishment_id, name) …`; nova `public.list_supplier_contacts(org, est)` (invoker, chama `private.…` `security definer`) que exige proprietário e devolve `id, name, email, contact` da unidade. | Mudança pequena; RLS, FKs, gatilhos, RPCs de recebimento e embed `suppliers(name)` intactos; nega por padrão colunas futuras; reversão em uma linha (`grant select`); mesmo padrão `public`→`private` já usado. | Proprietário também perde `select email` direto (lê pela função); `insert … returning email` deixa de funcionar e o cadastro passa a devolver só `id,name`; testes que leem contato direto precisam passar pela função. |
| B | Tabela separada `supplier_contacts` (1:1) com RLS só do proprietário | Isolamento “limpo” por RLS; colunas novas de contato ficam naturalmente privadas. | Migração de dados de uma tabela em uso, gatilho de auditoria e RPCs reescritos, mais junções; quebra a versão publicada sem camada de compatibilidade; reversão exige mover dados de volta. |
| C | Visão `suppliers_public (id, name, …)` e tabela fechada ao `authenticated` | Contrato explícito para o colaborador. | Quebra o embed `suppliers(name)` das etiquetas, o histórico e os scripts; exige trocar todas as leituras. Visões com `security definer` são apontadas pelo advisor do Supabase. |
| D | Visão mascarada (`case when proprietário then email end`) | Um único ponto de leitura. | Depende de visão `security definer` (advisor) ou de função por linha; mais difícil de testar e de manter. |
| E | Só esconder na interface | Nenhuma migração. | Não atende ao objetivo (a API continua entregando). |

**Recomendação: A.** É a menor mudança que move a proteção para o banco, preserva todo o resto (inclusive a versão publicada, ver § 4) e é reversível. A autorização fica em uma função única `private.can_read_supplier_contacts(org)` (hoje: proprietário ativo), para que uma futura permissão de “responsável por compras” mude um só lugar.

Desenho proposto (para a etapa de implementação, não feito agora):

- Colunas visíveis ao `authenticated`: `id, organization_id, establishment_id, name` (decisão P2 sobre `created_at`).
- `private.list_supplier_contacts(p_organization_id, p_establishment_id)` `security definer`, `search_path = ''`: nega com 42501 se não houver usuário, se não for proprietário ativo ou se a unidade não for da empresa; devolve as linhas da unidade ordenadas por nome. `public.list_supplier_contacts` `security invoker` com `grant execute` só a `authenticated` (mesmo padrão de `edit_supplier`).
- Privilégios de `insert` (inclusive `email, contact`), política `suppliers_insert`, gatilho, `edit_supplier`, `delete_supplier` e `entity_changes`: inalterados.

## 3. Impactos nos fluxos existentes

| Fluxo | Quem | Impacto |
| --- | --- | --- |
| Cadastros › Fornecedores (lista) | proprietário | Passa a usar `list_supplier_contacts`. |
| Cadastro de fornecedor | proprietário | `insert` devolve só `id,name`; e-mail e contato vêm da lista recarregada (ou do valor já validado no cliente; decisão P4). |
| Editar / excluir | proprietário | Sem mudança (RPCs já restritas). |
| Recebimentos (escolha do fornecedor e gravação) | proprietário | Escolha usa só `id,name`; gravação por RPC `security definer`, sem mudança. |
| Etiquetas e PDF | todos | Embed `suppliers(name)` continua permitido. |
| Histórico, CSV e auditoria | proprietário | Sem mudança: `id,name` e `entity_changes` (já só do proprietário). |
| Isolamento multiempresa | todos | RLS de linhas inalterada; a função confere empresa e unidade. |
| Colaborador pela API | colaborador | `select=email`, `select=contact`, `select=*` e a função de contatos passam a ser recusados (42501). |
| `validate-isolation.mjs` | operação | Trocar `select('*')`/`.select()` de `suppliers` por colunas permitidas e acrescentar a verificação de que o colaborador não lê contato. |
| Testes existentes | CI | Asserções pgTAP que leem `email`/`contact` direto como proprietário (`supplier_contacts.test.sql` 13–17, `supplier_actions.test.sql` 16 e 23) passam a ler pela função; ver P5. |

## 4. Estratégia de migração compatível com a versão publicada

Mesmo padrão já usado na D-080 e na D-082 (site tolerante aos dois estados do banco) e o fluxo D-081 para o hospedado:

1. **Um PR de implementação** com interface tolerante + migração + testes. O gateway do catálogo tenta `list_supplier_contacts`; se a função não existir (banco ainda antigo, PostgREST `PGRST202`), lê `id,name,email,contact` direto como hoje; se for recusada (42501, não proprietário), lê só `id,name`. O cadastro passa a pedir sempre `id,name` de volta, o que funciona nos dois estados.
2. **Merge com autorização de luis** (o merge publica o site no Cloudflare). O site novo funciona com o banco ainda sem a migração. Conferir no site publicado.
3. **Aplicação pelo D-081**, com autorização específica: tag nova `migracoes-*` sobre o commit da `main`, pré-validação, backup, aplicar, `notify pgrst` e conferência das migrações. Nada é aplicado fora do fluxo.
4. **Homologação funcional** no site publicado com as empresas de teste (roteiro curto: proprietário lista, cadastra, edita e recebe; colaborador imprime etiqueta; colaborador recebe 42501 ao pedir contato pela API, conferido por teste automatizado e não por pessoa colando credenciais).
5. **Registro** em `DECISOES.md` (D-083) e no registro da tarefa.

**Janela de risco:** abas abertas com o site **antigo** depois da etapa 3 perdem a lista de fornecedores do proprietário (42501) até recarregar. Mitigação: aplicar só depois de confirmar o site novo publicado, pedir recarga e aplicar fora de uso; só há dados fictícios.

**Reversão:** `grant select on public.suppliers to authenticated` (por nova migração pelo D-081) devolve o comportamento atual sem perda de dados; a função pode ficar, porque o site novo também funciona assim.

## 5. Testes

Todos com dados fictícios, no banco local e na CI. Nenhum teste existente é removido nem enfraquecido.

**pgTAP (novo arquivo, ex.: `supplier_privacy.test.sql`)**
- Positivos: proprietário de A lista contatos da unidade A1 pela função; colaborador de A lê `id, name` e conta linhas (`count(*)`); proprietário cadastra com e-mail e contato e recebe `id, name`; `edit_supplier` e `delete_supplier` seguem funcionando.
- Negativos: colaborador recebe 42501 em `select email`, `select contact`, `select *` e na função; proprietário de A recebe 42501 (ou nada) para a unidade de B e para unidade inexistente; membro revogado e anônimo são recusados; proprietário também não lê `email` direto da tabela (documenta o contrato).
- Permissões (catálogo do banco): `has_column_privilege` confirma que `authenticated` não tem `select` em `email`/`contact` e tem em `id, organization_id, establishment_id, name`; `anon` sem privilégio; função `private.…` sem `execute` para `public`/`anon`; `security definer` com `search_path` vazio.
- Regressão: recebimento por colaborador/proprietário com `supplier_id` válido segue aceito; FK e unicidade de nome inalteradas; gatilho de auditoria continua gravando e `entity_changes` continua só do proprietário.

**Integração (`tests/integration`, cliente Supabase real local)**
- Colaborador: `from('suppliers').select('email')` recusado; `select('id,name')` permitido; embed `suppliers(name)` das etiquetas funciona.
- Proprietário: `rpc('list_supplier_contacts')` devolve contatos só da própria unidade; `insert(...).select('id,name')` funciona com contato.

**Unidade (Vitest)**
- Gateway do catálogo nos três caminhos: função existe; função ausente (`PGRST202`, banco antigo) com recuo para colunas completas e depois para `id,name` (42703); recusa 42501 com recuo para `id,name`.
- Cadastro sempre pede `id,name`.

**E2E (Playwright) e regressão geral**
- `supplier-actions`, `catalog`, `history`, `history-d082`, recebimentos e etiquetas existentes, sem alteração de expectativa.
- Bateria completa verde (unidade, pgTAP, integração, E2E, lint, tipos) antes de pedir merge.
- `validate-isolation.mjs` ajustado e coberto por `tests/ci/hosted-db-lib.test.mjs` quando aplicável.

## 6. Riscos e decisões para luis

**Riscos**
- Abas antigas abertas após aplicar a migração (§ 4).
- Proprietário passa a depender da função para ver contatos; se ela falhar, a lista cai para só nomes (degradação aceitável, com aviso).
- Cache de esquema do PostgREST: sem `notify pgrst` a função pode aparecer como inexistente; o site recua para o caminho antigo, que então é recusado. A conferência pós-aplicação do D-081 precisa incluir isso.
- Colunas novas em `suppliers` ficarão invisíveis ao `authenticated` até um `grant` explícito (comportamento desejado, mas precisa constar no AGENTS/DECISOES).
- O valor antigo de contato em `entity_changes` (exclusão e edição) continua legível pelo proprietário; uma futura área de histórico para colaboradores teria de omiti-lo.

**Decisões que precisam da sua aprovação**

| # | Decisão | Recomendação |
| --- | --- | --- |
| P1 | Alternativa técnica | **A** (privilégio por coluna + função do proprietário) |
| P2 | Colunas visíveis ao colaborador | `id, organization_id, establishment_id, name`; `created_at` fica fechado (nenhum fluxo do colaborador usa) |
| P3 | Proprietário também lê contato só pela função (mesmo papel de banco) | Aceitar |
| P4 | Retorno do cadastro | `insert` devolve `id,name` e a lista é recarregada pela função (sem nova RPC de cadastro) |
| P5 | Ajustar as asserções pgTAP que leem contato direto como proprietário para ler pela função, e acrescentar a asserção de recusa direta | Aceitar (troca o caminho de leitura, não enfraquece) |
| P6 | Registrar como **D-083** e reservar arquivos ao iniciar | Aceitar |
| P7 | Um PR único (interface tolerante + migração + testes), merge e aplicação separados por autorizações | Aceitar |
| P8 | Responsável por compras com acesso a contatos | Fora deste escopo; deixar o ponto único `can_read_supplier_contacts` pronto |
| P9 | Juntar “auditar criação de fornecedores” e “nome somente leitura” | Não juntar; seguem tarefas próprias |

Autorizações que virão depois, cada uma na sua hora: implementar (fatia nova), merge (publica o site), tag e aplicação pelo D-081.
