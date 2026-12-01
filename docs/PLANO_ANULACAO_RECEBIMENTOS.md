# Fatia E — anulação de recebimentos: E.0 consolidada

**Situação:** as decisões de produto **E01–E12 foram aprovadas por Luis em 30/11/2026**, após revisão independente. Esta é a consolidação documental e o desenho técnico refinado após revisão conceitual independente; **nenhuma implementação, migração, merge, deploy, acesso ao banco ou etapa funcional foi autorizada**. Base de código auditada: `origin/main` `43503b4`. E01–E12 são referências locais, não números oficiais D. Não reservar número D nem versão de migração sem coordenação. Histórico da proposta anterior está nos commits do PR #112 e em [seu checkpoint](ia-tarefas/planejamento-anulacao-recebimento.md).

**Legenda:** “aprovado” refere-se às regras E01–E12; nomes de tabela, RPC, campos, fluxos técnicos e divisão E.1–E.7 abaixo são **propostas para revisão**, não decisões técnicas já executadas. Recomendações e questões residuais não ampliam a autorização recebida.

## 1. Base atual e escopo

- [`receive_batch_core`](../supabase/migrations/20261113100000_receiving_occurrence_ui.sql) registra `batch_receipts` com escopo, autor, dados e intenção; há replay. [`history_append_only`](../supabase/migrations/20261113020000_history_append_only.sql) protege o histórico. O recibo dá origem ao recipiente integral. `batch_receipts.origin` distingue `received` e `produced`.
- [`container_balance`](../supabase/migrations/20261113050000_container_balance.sql) calcula saldo pelos eventos; [`container_balances`](../supabase/migrations/20261113060000_list_containers.sql) é projeção protegida atualizada por gatilho. Consumo, descarte, estornos e manipulações não podem ser apagados para obter saldo desejado.
- [`void_production`](../supabase/migrations/20261114050000_production_void.sql) serve apenas a produção própria; não é anulação de recebimento. [`handle_container`/`void_handling`](../supabase/migrations/20261113080000_handling_void.sql), [`move_container`](../supabase/migrations/20261114010000_locations.sql) e [`decide_occurrence`](../supabase/migrations/20261113090000_conservation_occurrences.sql) têm efeitos e locks próprios. Revisar todas as versões finais, gatilhos e chamadas antes de implementar; um saldo integral não demonstra ausência de operações.
- O sistema atual **não relaciona automaticamente os insumos consumidos a produções**; [desenho de produção](FASE_07_DESENHO.md) deixa essa ligação para o futuro. A confirmação física do proprietário é necessária, não prova sanitária.
- [`BatchPanel`](../src/features/batches/components/BatchPanel.tsx), [`supabaseBatches`](../src/features/batches/data/supabaseBatches.ts), `list_containers`, `container_expiry_summary`, [`supabaseLabels`](../src/features/labels/data/supabaseLabels.ts), [`labelContent`](../src/features/labels/application/labelContent.ts), [`supabaseHistory`](../src/features/history/data/supabaseHistory.ts) e `pilot_metrics` são pontos afetados. O histórico atual lê fontes separadas e limita cada fonte a 500; PDF ou etiqueta física existente não pode ser recolhido automaticamente.

A anulação corrige um registro incorreto; não significa que houve consumo, desperdício ou descarte físico. A aplicação não deve declarar conformidade sanitária. O procedimento deverá ser avaliado pela nutricionista responsável antes do piloto real.

## 2. Matriz das decisões aprovadas

| ID | Decisão de produto aprovada em 30/11/2026 | Rastreio |
|---|---|---|
| E01 | Somente proprietário ativo, autenticado e autorizado na empresa/unidade; apenas recebimento sem operações posteriores impeditivas. Consumo, descarte, abertura, porcionamento, manipulação e outras ações que comprometam a cadeia bloqueiam inclusive se estornadas/anuladas; saldo integral não prova elegibilidade. | RF01–02; RNF01–03 |
| E02 | Qualquer transferência de local posterior bloqueia na primeira versão; eventual flexibilização depende de decisão própria. | RF02; RNF02–03 |
| E03 | Ocorrência pendente, rejeitada, liberada ou decidida não impede por si só a anulação elegível. Preservar ocorrência e decisões; deixar de exigir ação operacional sem classificá-la automaticamente como resolvida, liberada ou regularizada. | RF07; RNF02 |
| E04 | Etiqueta impressa/PDF não bloqueia automaticamente. Proprietário confirma expressamente situação física e retirada das etiquetas indevidas; não alegar recolhimento/invalidação automática. Falta de confirmação suficiente bloqueia, inclusive em caso de etiqueta perdida sem certeza. | RF03, RF09; RNF05 |
| E05 | QR continua identificando recebimento anulado; usuários autorizados no escopo veem identificação, ANULADO, quantidade original, saldo indisponível, data e aviso. Categoria e justificativa detalhada só ao proprietário **no servidor/API**. Bloquear novas operações e etiquetas normais. Sem novo comprovante PDF específico nesta versão. | RF06, RF09, RF10; RNF01–03 |
| E06 | Categoria de duplicidade permite, opcionalmente, associar outro recebimento coerente e no mesmo escopo. Após anulação oferecer novo formulário pré-preenchido, para revisão humana de dados críticos e confirmação explícita; não criar automaticamente nem reutilizar intenção anterior. | RF04, RF11; RNF03–04 |
| E07 | Uso posterior impeditivo bloqueia. Não implementar compensação automática, anulação em cadeia, exclusão, estorno artificial, alteração direta de saldo ou liberação administrativa que contorne regra. Correção após uso depende de desenho e aceite próprios. | RF02, RF05; RNF02–03 |
| E08 | Categoria e justificativa obrigatórias; 10–300 caracteres após normalização, validados no front e banco; identificadores estáveis e rótulos em português; minimizar dados pessoais. Categorias: duplicado, produto, quantidade, fornecedor, validade, conservação/temperatura incorretos e outros. | RF03; RNF01, RNF05 |
| E09 | Mesmo intento, autor, escopo e dados retorna resultado anterior após reautorização, sem duplicar eventos; divergência recusa; nova intenção sobre lote já anulado informa estado; integrar recuperação de resposta perdida. | RF05, RF08; RNF03–04 |
| E10 | Indicadores separados de recebimentos, anulações, consumo e descarte; datas reais dos eventos. Não subtrair indiscriminadamente eventos do mesmo período; métricas líquidas exigem aprovação própria. | RF13; RNF02 |
| E11 | Recebimentos oferece Todos/Ativos/Anulados; original e anulação aparecem no Histórico e CSV conforme permissão. Anulado não é disponível, vencido, próximo do vencimento nem apenas esgotado; consulta por Recebimentos, Histórico e QR autorizado. | RF10, RF12–13; RNF01, RNF05 |
| E12 | Sem prazo máximo inicial. Elegibilidade depende das regras e confirmação expressa de situação física compatível e ausência de uso fora do sistema; isso não garante conformidade sanitária. Avaliação da nutricionista antes do piloto real. | RF02–03; RNF05 |

### Categorias: contrato estável proposto

| Identificador proposto | Rótulo aprovado |
|---|---|
| `duplicate` | Recebimento duplicado |
| `wrong_product` | Produto incorreto |
| `wrong_quantity` | Quantidade incorreta |
| `wrong_supplier` | Fornecedor incorreto |
| `wrong_expiry` | Validade incorreta |
| `wrong_storage_temperature` | Conservação ou temperatura incorreta |
| `other` | Outros |

Rótulos são produto aprovado; os *identificadores exatos* acima são proposta técnica e precisam de revisão antes de estabilizar contrato. Categoria e justificativa não ficam em resposta comum de QR, histórico para colaborador ou tabela acessível a este. Associação é opcional **somente** para duplicidade; não inferir duplicidade apenas por campos semelhantes.

## 3. Modelo e arquitetura propostos — revisão necessária

### 3.1 Separação pública e privada

**Proposta A, recomendada para revisão:** duas estruturas append-only com escopo e RLS; nomes e detalhes definitivos ainda não escolhidos.

| Estrutura | Conteúdo proposto | Acesso |
|---|---|---|
| `receipt_voids` (estado compartilhável) | somente identificadores de escopo e do recebimento necessários à leitura, estado e instante; a unicidade de lote e intenção é imposta internamente. **Não expor identificadores de intenção, confirmações, categoria, texto ou referência da duplicata na leitura comum**; autoria só quando necessária e autorizada. Quantidade original vem do lote e saldo indisponível deriva do estado. | SELECT somente usuários autenticados de organização/unidade autorizadas, em sessão válida. Inserção somente pela transação autorizada; nunca cliente direto. |
| `receipt_void_details` (restrita) | vínculo 1:1 à anulação, categoria, justificativa normalizada, referência opcional ao outro recebimento, evidência mínima das confirmações; escopo composto. Sem armazenamento de relato pessoal desnecessário. | SELECT apenas proprietário ativo em sessão válida, verificado no banco/API; anônimo, colaborador, revogado e organização/unidade cruzada negados, inclusive acesso direto. |

O movimento de estoque novo proposto `receipt_void` vincula evento/lote/recipiente/escopo e quantidade original; campos de motivo em `stock_movements` e respostas de RPC legadas **não podem carregar categoria, justificativa ou referência**, já que movimentos são legíveis por outros perfis. Se a modelagem atual exigir texto de motivo em movimento, adaptar suas constraints para um valor neutro ou nullable, sem copiar detalhe privado; escolha exata será validada. Nenhum `entity_changes`, log, erro, evento de tempo real, arquivo de rastreamento ou CSV para perfil não autorizado pode duplicar conteúdo restrito. Política RLS deve conferir também autorização de unidade e sessão, sem presumir que `organization_id` informado autoriza. O cliente comum não recebe serviço privilegiado.

**Alternativa B:** uma tabela de detalhes toda restrita ao proprietário e um conjunto de colunas mínimas expostas por função/view pública segura; exige provar que view não contorna RLS (preferir `security_invoker`/função com checagem explícita) e que junções diretas não revelam detalhe. **Alternativa C:** apenas marcador de interface ou em `batch_receipts` é rejeitada como insuficiente: não cria evento auditável nem garante projeção/saldo. A escolha A/B depende de validação adicional de segurança e desempenho; a regra E05, não a estrutura física, já está aprovada.

Relações: FKs compostas da anulação ao lote e integral, e dos detalhes/movimento ao mesmo escopo; unicidade por lote e por intenção no escopo; validação de que lote é `received`, integral pertence ao lote e quantidade coincide. Proteger `UPDATE`, `DELETE`, `TRUNCATE` inclusive caminhos privilegiados conforme guards append-only existentes. Avaliar gatilho para ligação a recipiente **sem criar segunda FK ambígua** em `stock_movements`: [Fase 6.4](FASE_06_4.md) documenta falha de relacionamento PostgREST por FK duplicada.

### 3.2 Entrada, confirmação e tentativa: contrato proposto

| Operação de API proposta | Entrada / pré-condições | Resultado e erro observável |
|---|---|---|
| `preview_receipt_void(scope, receipt_id)` | Leitura autenticada, escopo permitido. Opcional e informativa; não reserva ou garante elegibilidade. | Estado mínimo/razão genérica de bloqueio autorizada; indisponibilidade é erro visível, nunca “elegível”. O servidor revalida na escrita. |
| `void_receipt(scope, receipt_id, intent_id, category_id, justification, related_receipt_id?, physical_confirm, no_external_use_confirm, labels_handled_confirm)` | Proprietário ativo; `physical_confirm`, `no_external_use_confirm` e `labels_handled_confirm` verdadeiros; motivo normalizado 10–300; referência opcional só duplicidade; lote recebido elegível. Confirmações representam declaração humana, não prova física/sanitária. | Transação retorna id da anulação e estado mínimo. Mesmo intento + escopo + autor + **todos** dados canônicos retorna id anterior após reautorização; mesmo intento com diferença retorna conflito; nova intenção para lote já anulado retorna estado já anulado sem nova escrita. Códigos exatos e forma JSON são propostas e devem manter convenções do projeto. |
| `get_receipt_void_summary(scope, receipt_id)` | Usuário autorizado no escopo; leitura ou resposta equivalente segura. | Identificação, `voided`, quantidade original, saldo indisponível e data; nenhum detalhe privado. Diferenciar indisponível de zero disponível. |
| `get_receipt_void_details(scope, receipt_id)` | Proprietário ativo no escopo, sessão válida. | Categoria, justificativa e referência autorizada; outros perfis negados pelo banco. Erro genérico em escopo alheio; não testar autorização apenas no front. |
| `find_operation(scope, intent_id)` | Autorização de leitura conforme mecanismo existente. | Ampliar para tipo de anulação e identificador mínimo, sem detalhe privado; recuperar resultado incerto com checagem de acesso e estado. |

**Recomendações técnicas da revisão independente, não novas decisões de produto:** normalizar em Unicode NFC, remover espaços exteriores Unicode de modo idêntico nas duas fronteiras e contar pontos de código após normalização: `Array.from(texto).length` no TypeScript e `char_length` no PostgreSQL. Verificar previamente que a instância PostgreSQL UTF-8 suporta `normalize(..., NFC)` e que as implementações concordam; `String.length` conta unidades UTF-16, não é equivalente. Rejeitar NUL, sequências Unicode inválidas e controles C0/C1, com definição explícita e idêntica sobre tabulação e quebras de linha; rejeitar conteúdo composto apenas de espaços ou caracteres invisíveis. Não remover indiscriminadamente caracteres internos significativos, como marcas combinantes e ZWJ: definir uma lista/versionamento comum de espaços e invisíveis e testar paridade. Preservar o texto interno significativo. Os limites E08 são 10–300 pontos de código normalizados; testes incluem acentos, caracteres combinantes, suplementares e fronteiras 9/10/300/301. O tratamento técnico específico está sujeito à validação antes de codar.

**Duplicidade opcional:** recomendar referência apenas a outro recebimento `received` ativo (não anulado), do mesmo produto, organização e unidade; bloquear autorreferência, origem `produced` e escopo cruzado. Quantidade, validade e demais campos não precisam ser idênticos. Bloquear ambos os recebimentos em ordem determinística por identificador, revalidar autorização, origem, produto e estado sob os locks e preservar o vínculo no detalhe restrito. Se o alvo for anulado primeiro, a nova associação falha; se a associação for registrada primeiro, uma anulação posterior do alvo não apaga nem altera o vínculo histórico. Testar A→B e B→A concorrentes, anulação simultânea do alvo, replays e isolamento, sem divulgar o vínculo na leitura comum. Não exigir referência quando desconhecida.

### 3.3 Transação, concorrência e replay

Proposta: autenticar e reautorizar; validar formato/escopo; localizar e bloquear `batch_receipts` da origem recebida; sob o lock verificar intenção e conteúdo canônico, status, ausência de operações impeditivas, integral, saldo e confirmações; criar evento compartilhável, detalhe restrito e movimento integral em transação única. Projeção só muda pelo mecanismo de estoque; falha em qualquer passo reverte tudo. Definir ordem global de locks por tipo e ID antes de implementar; a ordem atual inclui locks de unidade/produto e lote em caminhos diferentes e **não foi provada para a operação nova**.

Sob o mesmo protocolo, inventariar e adequar `receive_batch`/replay, `record_movement`, `record_container_movement`, `reverse_movement`, `handle_container`, `void_handling`, `move_container`, `decide_occurrence`, `find_operation`, gravação de etiquetas de produção quando aplicável, triggers, manutenção de saldo e chamadas legadas. Depois do lock, **novas operações** sobre lote anulado são negadas em todos os caminhos legados, RPCs, gravações diretas, gatilhos e gateways; falha de confirmação de estado deve bloquear a operação. Inventariar todos os caminhos antes da implementação e comprovar a cobertura com testes negativos. Um replay de operação anterior já confirmada deve preservar sua identidade e não criar nada; ao reenviar um recebimento já anulado, não apresentar simplesmente “ativo”: obter e exibir estado atual sem mudar contrato legado silenciosamente. Antes de decidir a ordem replay-versus-bloqueio em cada RPC, mapear suas garantias anteriores e testar autor revogado, intenção cruzada e estado desatualizado.

Corridas: associação A→B versus B→A e anulação do alvo antes/depois da associação; duas anulações; anulação × consumo/descarte/estorno; abertura/porcionamento; anulação de manipulação; transferência; decisão de ocorrência; mesma intenção e intenções diferentes; lote não relacionado; leitura/QR/etiqueta em paralelo. Só uma sequência serial válida vence; nenhuma operação parcial, saldo negativo ou dupla anulação. Travas por lote são proposta inicial, não justificam segurar chamadas de rede dentro da transação. Confirmar índices, planos, escalabilidade, timeout, deadlocks e ordem de aquisição com sessões reais.

### 3.4 Conservação, leitura e privacidade

- Estender `private.container_balance`, gatilho `private.apply_movement_to_balance`, `private.stock_conservation_problems` e `private.container_balance_problems`, tipos/constraints, guardas de histórico, catálogo de permissões e testes de schema. No caso elegível, a entrada original permanece e o movimento de anulação deduz exatamente sua quantidade uma vez; a projeção zera na mesma transação. Provar a igualdade **saldo inicial − saídas válidas − anulação + estornos autorizados**, sem somar transferências internas duas vezes; preservar demais invariantes já implementadas.
- `list_containers`, `container_expiry_summary`, listas de validade, consultas de QR/etiqueta e visão geral devem excluir anulado das categorias operacionais e distinguir ANULADO de ESGOTADO. `list_occurrences`/filas operacionais e `container_blocks` precisam distinguir anulação do resultado sanitário: a ocorrência e as decisões permanecem visíveis no histórico, sem gerar pendência operacional sobre item anulado. Nenhuma decisão automática nova deve ser gravada.
- Histórico/CSV preservam a política de acesso atual e mostram recebimento e anulação em datas de evento reais, sem confundir com saída. As consultas e `HistoryEvent` devem tratar dados restritos conforme papel; como a tela atual é orientada a proprietário, verificar também acesso direto/CSV e possíveis novos perfis. Tratar os limites por fonte, paginação e eventos de períodos diferentes.
- `pilot_metrics`: recebimentos registrados e anulações realizadas separados por data de cada evento; consumo e descarte independentes. Não subtrair eventos arbitrariamente entre períodos. Definição de número líquido ou taxa é fora das decisões e precisa de novo aceite.
- O QR autenticado permanece, com resumo mínimo seguro para usuários autorizados; o detalhe de categoria/justificativa vem apenas da API do proprietário. Normalização e erros falham fechados quando estado não puder ser confirmado; carregamento em cache antigo não oferece uso ou impressão normal sem consulta atual. Um PDF ou impressão já obtidos não podem ser revogados: até mesmo uma checagem imediatamente antes de gerar não elimina todas as corridas de impressão local. O procedimento físico é essencial.
- A associação opcional e confirmação podem afetar dados pessoais/segredo comercial; reter só o mínimo, não colocar detalhes em listas comuns, logs ou analytics, e revisar política de retenção/privacidade antes do piloto. Não prometer que RBAC de tela é suficiente.

## 4. Wireframes de referência

**Recebimentos — desktop / tablet (proposta de localização):**

```text
Recebimentos       [ Todos | Ativos | Anulados ]       [Novo recebimento]
Arroz  ·  Lote A1  ·  5 kg  ·  [ATIVO]               [Abrir ficha]
Arroz  ·  Lote A2  ·  5 kg  ·  [ANULADO]             [Abrir ficha]
```

**Ficha e confirmação do proprietário:**

```text
Arroz · Lote A1 · 5 kg · Fornecedor Exemplo · Validade informada
[Histórico]                                  [Anular recebimento]

Anular recebimento?
Categoria*: [Recebimento duplicado ▼]
Outro recebimento relacionado (opcional): [Selecionar no mesmo local]
Justificativa* (10 a 300 caracteres): [__________________________]
[ ] Confirmei a situação física compatível com a anulação.
[ ] Confirmei que não houve uso do alimento fora do sistema.
[ ] Retirei as etiquetas indevidas e confirmei a situação das cópias.
Uma etiqueta/PDF já obtido não é recolhido automaticamente.
[Cancelar]                                      [Confirmar anulação]
```

Caixas são proposta de representação das confirmações E04/E12; sem confirmação suficiente, incluindo etiqueta perdida cuja situação não pode ser assegurada, **bloquear** sem liberação automática. Foco inicial em Cancelar, rotulagem programática, foco devolvido ao controle ou ponto seguro, Escape quando não há envio e mensagem de erro sem apagar texto. Envio desabilitado enquanto pendente, sem depender apenas do botão para idempotência.

**QR — colaborador autorizado:**

```text
ARROZ · LOTE A1                [ANULADO]
Quantidade original: 5 kg
Saldo: indisponível · Anulado em: data/hora
Esta etiqueta não deve ser utilizada.
[Ver histórico disponível]
```

Proprietário autorizado pode abrir categoria e justificativa pelo endpoint protegido. O colaborador não deve recebê-las na resposta nem no DOM oculto. Não oferecer nova etiqueta normal ou comprovante PDF nesta versão. Na falha de consulta, mostrar erro e não presumir estado ativo.

**Celular:** cartões e diálogo em coluna, alvo de toque adequado, texto e confirmações sem corte ou rolagem horizontal; ações e erro próximos, leitor de tela com ordem lógica. Em tablet, testar navegação disponível e tamanhos reais; evitar depender de cor ou ícone isolados. Após sucesso: `Recebimento anulado. O histórico foi preservado.` Sem confirmação suficiente: `Confirme a situação do alimento e das etiquetas antes de continuar.` Erro de rede incerto: `Confira o resultado antes de tentar novamente.` Mensagens finais e detalhes de acessibilidade são proposta técnica sujeita a revisão.

**Correção — esboço dos grupos:**

```text
Corrigir recebimento (revisão obrigatória)
[ ] Produto e fornecedor revisados
[ ] Quantidade e lote revisados
[ ] Datas e validade revisadas
[ ] Conservação e temperatura verificadas
[Cancelar]                         [Registrar novo recebimento]
```

Ao alterar um campo, a confirmação do respectivo grupo volta a pendente. Não preencher uma nova medição de temperatura com a leitura anterior.

**Novo recebimento:** opção após resultado confirmado abre formulário editável pré-preenchido, sem envio. Mostrar campos críticos de produto, fornecedor, quantidade, lote, validade/origem, conservação e temperatura para **revisão explícita**, exigir confirmação humana e nova intenção; dados ausentes, arquivados ou inválidos exigem correção. Não inventar validade nem usar a intenção do registro original. Reutilizar o formulário existente em modo de correção, com quatro confirmações de grupo que são invalidadas por alteração no grupo correspondente. Valores de temperatura antigos não são novas medições nem preenchem automaticamente campos que exijam nova verificação física; validar compatibilidade com D-080/#111.

## 5. Matriz de requisitos funcionais rastreáveis

**Convenção:** “pré” é condição anterior; “principal/alternativo” descreve o comportamento; “pós/aceite” é efeito observável obrigatório. Caminhos listados são candidatos de impacto, não escopo aprovado para edição nesta etapa. RFs são a tradução técnica proposta das regras aprovadas, sem antecipar nome definitivo de objeto ou tela.

| ID / origem | Descrição e justificativa | Pré; fluxo principal e alternativo | Pós-condições e critérios de aceite objetivos | Componentes e testes previstos |
|---|---|---|---|---|
| **RF01** / E01, E05 | Autorizar anulação e leitura com identidade, papel e escopo. Evita confiar em IDs do navegador. | Pré: sessão válida e vínculo ativo. Principal: proprietário do escopo solicita. Alternativo: membro, anônimo, revogado ou IDs de outra empresa/unidade. | Proprietário pode solicitar apenas seu lote; demais escritas negadas no servidor; erro não revela objeto alheio; leituras mínimas apenas a usuários do escopo e detalhes somente proprietário. | `private.has_membership`, RLS e fachadas; pgTAP+API T01/T07, E2E T16. |
| **RF02** / E01, E02, E07, E12 | Determinar elegibilidade pelo histórico, não pelo saldo isolado. Protege rastreabilidade. | Pré: origem `received`. Principal: nenhum consumo, descarte, manipulação, abertura, porcionamento, transferência ou outra operação impeditiva. Alternativo: evento anterior mesmo anulado/estornado, produzido, ausente ou fora de escopo. | Lote elegível segue para confirmação; qualquer evento impeditivo bloqueia sem escrita; não existe atalho administrativo, prazo máximo ou compensação automática. | `batch_receipts`, `stock_movements`, `container_handlings`, `handling_voids`, `location_moves`, RPC proposta; T02/T03/T08/T12. |
| **RF03** / E04, E08, E12 | Capturar categoria, justificativa e confirmações físicas. Evita anulação sem revisão humana. | Pré: proprietário e lote elegível. Principal: categoria válida, texto normalizado de 10–300 e três confirmações. Alternativo: ausência, texto apenas espaços, limite inválido, cópias perdidas sem confirmação suficiente. | Banco e cliente recusam dados inválidos, não criam evento; erro preserva entrada; autor confirma situação física, ausência de uso externo e tratamento das etiquetas sem alegar regularidade sanitária. | domínio/validação, modal, RPC e detalhes restritos; T01/T04/T15/T18. |
| **RF04** / E06 | Permitir vínculo opcional de duplicidade, sem identificação automática. | Pré: categoria duplicado. Principal: nenhum alvo ou outro recebimento coerente no mesmo escopo. Alternativo: alvo próprio, inexistente, fora do escopo, tipo/categoria inválida. | Associação não é obrigatória; alvo incoerente é recusado genericamente e nenhuma escrita ocorre. Recomendação Q01: alvo ativo, recebido, do mesmo produto e escopo; validação sob locks e vínculo histórico preservado. | DTO, RPC, FKs/validação, campo modal; T04/T07/T15. |
| **RF05** / E01, E07–09, E12 | Registrar anulação e correção de estoque como uma única operação auditável. | Pré: RF01–04 passam sob lock. Principal: inserir evento público, detalhe restrito e movimento próprio de valor integral. Alternativo: falha em qualquer etapa ou concorrência que invalide elegibilidade. | Exatamente uma anulação e um movimento específico; lote original intocado, saldo operacional indisponível e projeção íntegra; rollback completo em erro; não é consumo/descarte nem edição direta de saldo. | tabelas/RPC propostas, gatilho de saldo, `stock_conservation_problems`, constraints; T02/T05/T08/T09. |
| **RF06** / E05, E11 | Oferecer resumo compartilhável e detalhe restrito. | Pré: usuário em sessão ativa e escopo autorizado. Principal: todos autorizados veem resumo; proprietário obtém detalhes em rota/consulta protegida. Alternativo: membro tenta tabela, RPC, joins, CSV ou token revogado. | Resumo contém identificação, estado ANULADO, quantidade original, saldo indisponível, data e aviso; nenhuma categoria, justificativa ou referência de duplicata em leitura comum; acesso direto a detalhes negado no banco. | RLS, API, `supabaseLabels`, `labelContent`, gateway de anulação; T06/T07/T16/T18. |
| **RF07** / E03 | Preservar ocorrências, sem tratá-las como resolução sanitária. | Pré: lote com ocorrência em qualquer estado, mas sem operação impeditiva. Principal: anular lote; histórico segue acessível. Alternativo: anulação falha ou ocorrência possui decisão concorrente. | Ocorrência, decisões, motivo, autoria e datas permanecem idênticos; deixa de gerar ação operacional pendente por derivação de estado; nenhuma decisão de liberação/resolução é criada automaticamente. | `occurrences`, `occurrence_decisions`, `container_blocks`, `list_occurrences`, painel/histórico; T05/T08/T11/T18. |
| **RF08** / E09 | Recuperar confirmação e respostas perdidas. | Pré: intenção de anulação com payload canônico. Principal: replay idêntico e reautorizado ou consulta de resultado. Alternativo: payload/autor diferente, operação já anulada com outra intenção, acesso revogado. | Mesmo intento+dados+autor+escopo retorna mesmo ID e não cria novo movimento; alteração gera conflito; novo intento informa já anulado; revogado não recebe resultado; `find_operation` não expõe detalhe. | `find_operation`, estado de tentativa pendente, gateways/RPC; T04/T08/T10/T17. |
| **RF09** / E04–05, E12 | Manter identificação no QR e bloquear etiqueta normal após anulação. | Pré: resumo atual autorizado. Principal: QR identifica lote anulado e indica não utilizar; novas operações/PDF normais recusadas. Alternativo: consulta de estado falha, etiqueta física/PDF anterior já existe. | Nenhuma operação nova ou etiqueta normal pela aplicação após confirmação da anulação; falha de estado não vira ativo; QR mínimo sem detalhe privado; não afirma revogação de cópia física e não cria comprovante PDF nesta versão. | `supabaseLabels`, `LabelView`, `labelContent`, download/preview/QR; T06/T11/T18. |
| **RF10** / E11 | Distinguir ativo, anulado e esgotado na apresentação e consulta. | Pré: consulta autorizada e dados atuais. Principal: filtro Todos/Ativos/Anulados em Recebimentos, onde Ativos significa recebimentos não anulados, inclusive esgotados; disponibilidade de saldo em Validades é conceito distinto; alternativa: lista vazia, falha, lote só no histórico. | Anulado é consultável em Recebimentos/Histórico/QR, com estado distinto; não aparece como disponível, vencido, próximo do vencimento ou simplesmente esgotado em Validades; filtro funciona com paginação. | `BatchPanel`, `supabaseBatches`, `list_containers`, `container_expiry_summary`, navegação; T11/T16/T18. |
| **RF11** / E06, E08, E12 | Oferecer correção manual pré-preenchida após anulação. | Pré: anulação confirmada; usuário escolhe corrigir. Principal: formulário com dados disponíveis e nova intenção, exige revisão explícita de campos críticos e confirmação. Alternativo: item ausente/arquivado/inválido, desistência, queda de conexão. | Nenhum recebimento criado até envio explícito; dados críticos revisados ou corrigidos, nenhuma validade inventada, ID antigo não reutilizado; registro original preservado. Reutilizar o formulário existente em modo de correção: confirmação explícita por grupo de produto/fornecedor, quantidade/lote, datas/validade e conservação/temperatura; qualquer alteração invalida a confirmação do grupo. Temperatura antiga não é medição nova e não deve preencher dado que exija nova verificação física. | `BatchPanel`, schema/gateway, catálogo D-080/#111, mecanismo de intenção; T04/T10/T16. |
| **RF12** / E03, E05, E11 | Mostrar histórico e CSV sem alterar acontecimentos. | Pré: usuário pode consultar fonte. Principal: recebimento e evento de anulação em suas datas, ocorrência/decisão preservadas. Alternativo: fonte acima do limite, paginação, período em que só um dos eventos aparece. | Original e evento não são apagados nem classificados como descarte; exportação corresponde à lista/permissões e preserva estado; categorias/justificativas somente ao proprietário; limite/paginação explícitos. | `HistoryGateway`, `supabaseHistory`, `HistoryPanel`, CSV; T06/T11/T16. |
| **RF13** / E10–11 | Indicadores e validades preservam semântica de eventos. | Pré: consulta no escopo e intervalo. Principal: recebimentos, anulações, consumo e descarte independentes por data real. Alternativo: recebimento em período anterior e anulação no atual. | Nenhuma anulação contada como consumo ou descarte; não subtrair indiscriminadamente períodos; nenhum indicador líquido introduzido sem novo aceite; anulado excluído de validade operacional. | `pilot_metrics`, `UnitMetricsPanel`, `container_expiry_summary`; T11/T13/T18. |

## 6. Requisitos não funcionais rastreáveis

| ID / origem | Requisito e justificativa | Pré; fluxo principal / alternativo | Pós-condição / critério verificável | Componentes e testes |
|---|---|---|---|---|
| **RNF01 Segurança** / E01, E05, E11 | Autorização e confidencialidade no servidor para cada leitura/escrita e replay. | Pré: identidade/escopo; caminho principal autorizado, alternativos anônimo, membro e revogado. | Acesso cruzado, acesso direto a detalhes e escalada por ID são negados; nenhum detalhe vaza por SQL/API, `stock_movements`, erro, histórico, CSV, cache ou logs. | RLS/funções/grants, gateways; T06–07/T10/T18. |
| **RNF02 Integridade** / E01–03, E07, E10–11 | Histórico e soma de estoque coerentes e imutáveis. | Pré: lote e eventos consistentes; transação concluída ou abortada. | Uma anulação gera um movimento integral; projeção = cálculo; nenhuma quantidade negativa, dupla contagem, modificação ou exclusão histórica; ocorrência preservada. | constraints, triggers, `container_balance`, guards; T02/T05/T09/T13. |
| **RNF03 Confiabilidade** / E01–02, E07, E09 | Garantir serialização e idempotência sob disputa. | Pré: ações simultâneas e/ou rede incerta; ordem de locks definida. | Resultado equivale a uma ordem serial válida; falha reverte tudo; replay idêntico produz um resultado; colisões e operações novas em lote anulado recusadas. | RPCs/locks, intenção, triggers; T08–10/T17. |
| **RNF04 Recuperabilidade** / E06, E09 | Permitir conferência sem duplicar após perda de resposta. | Pré: envio com resultado incerto; reabertura de sessão autorizada. | `find_operation` identifica resultado sem escrita extra; usuário pode conferir e reenviar apenas explicitamente; nenhuma nova intenção reutiliza a anterior automaticamente. | mecanismo de tentativas, `find_operation`, cliente; T10/T17. |
| **RNF05 Usabilidade e acessibilidade** / E04–06, E08, E11–12 | Confirmações compreensíveis, prevenção de erro e leitura por diferentes dispositivos. | Pré: UI disponível; interação por teclado, leitor de tela e toque; alternativa com erro ou etiqueta perdida. | Modal identificado, foco e retorno corretos, campos/erros associados, confirmação suficiente obrigatória, sem cor como única indicação, sem rolagem horizontal nas larguras testadas; não promete recolhimento de etiqueta nem regularidade sanitária. | ficha, formulário, diálogo, QR e mensagens; T15–18. |
| **RNF06 Desempenho** / E11 | Consultas seguras devem preservar comportamento da paginação, sem inventar meta. | Pré: conjunto grande de lotes/recipientes e eventos; comparar antes/depois em ambiente descartável. | Plano/índices, contagens e latência documentados para consultas reais; verificar ausência de repetição/perda e regressão material. Limite numérico só com evidência e aprovação. | índices, `list_containers`, resumo, histórico/CSV; T13/T14. |
| **RNF07 Manutenibilidade / migração** / E01–E12 | Manter monólito modular, mudanças versionadas e reconciliação com outras tarefas. | Pré: D-080/#111/D-081 estabilizadas; migração futura reproduzível e revisão de contratos. | Regras puras e gateways testáveis; sem branches/trabalho de terceiros alterados; migrar do zero e sobre dados fictícios existentes; versão definitiva só após coordenação; não publicar nesta etapa. | migrações, domínio, guards, integração e docs; T02/T19. |
| **RNF08 Privacidade** / E04–06, E08, E11 | Coletar e reter dados mínimos de autoria/motivo. | Pré: motivo e referência registrados; alternativa perfil sem autorização e exportação. | Segredos, dados pessoais não necessários e motivo privado não chegam a logs, QR, métricas ou exportação não autorizada; retenção e descarte sujeitos a revisão antes do piloto. | estrutura restrita, histórico/CSV, auditoria; T06/T07/T18. |

## 7. Matriz de testes e critérios de aceite

Todos abaixo são **planejados**, não resultados. Usar dados fictícios; testes de banco somente em instância descartável quando uma etapa funcional futura for autorizada. TDD: reproduzir cada falha antes ou junto da implementação; não remover, pular ou enfraquecer testes existentes.

| ID | Nível | Entradas e cenários | Resultado verificável / requisitos |
|---|---|---|---|
| T01 | Vitest + pgTAP/API | proprietário ativo, sessão válida; anônimo, membro, proprietário revogado e acesso de outra org/unidade | escrita só no escopo autorizado; sem vazamento em erros; RF01/RNF01. |
| T02 | pgTAP | recebido intacto, origem produzida, referência ausente, integral errado e lote já anulado | apenas recebido elegível; evento e movimento únicos, quantidade exata; bloqueios sem escrita; RF02/RF05. |
| T03 | pgTAP + API | consumo/descarte, cada um após estorno; abertura, porção, manipulação anulada, transferência e outras operações impeditivas | bloqueio mesmo com saldo restaurado e em qualquer idade; nenhum caminho administrativo de bypass; RF02. |
| T04 | Vitest + pgTAP/API | categorias, justificativas vazias/9/10/300/301, NFC, acentos, combinantes, suplementares, espaços/invisíveis e controles; duplicata opcional, própria, inexistente, outro produto, alvo anulado, produzida, outra empresa/unidade; confirmações ausentes | regras E06/E08/E12 iguais no front e banco; nenhum evento parcial; fronteira Unicode explicitamente testada; RF03–04/RF11. |
| T05 | pgTAP | ocorrência aberta, rejeitada e liberada; anulação elegível com cada estado; verificações de falha transacional | textos, autoria, datas e decisões imutáveis; fila operacional não pede ação; nenhuma resolução automática; RF05/RF07. |
| T06 | pgTAP + API + E2E | QR por proprietário e colaborador; Histórico/CSV conforme acesso atual; SELECT/joins diretos e API por perfil | perfis autorizados veem apenas o resumo permitido nos canais que podem acessar; só proprietário obtém categoria, motivo e vínculo; nenhum vazamento de campos em movimentos/erros/cache; RF06/RNF08. |
| T07 | pgTAP + API | RLS por organização/unidade, IDs forjados, tentativa de INSERT/UPDATE/DELETE/TRUNCATE em eventos e detalhes | isolamento positivo/negativo, sessão revogada negada, histórico sem escrita direta; RF01/RNF01–02. |
| T08 | Integração com sessões SQL reais | anulação × consumo, descarte, estorno, abertura, porção, transferência, decisão e anulação de manipulação; ordem invertida | revalidação sob locks; uma sequência serial válida, sem resultado parcial/deadlock, sem estoque negativo; RF02/RF05/RNF03. |
| T09 | pgTAP + API + integração com sessões SQL reais concorrentes | anulação simultânea mesma e diferentes intenções; A→B versus B→A e alvo anulado antes/depois da associação; quebra simulada após cada gravação interna | um evento/movimento no máximo, projeção confere recálculo; rollback atômico; RF05/RNF02–03. |
| T10 | Integração/API | replay idêntico, dados/autor/escopo divergentes, identidade revogada, colisão com outra operação, resposta perdida | um resultado e um movimento; conflito ou negação apropriados; `find_operation` seguro; RF08/RNF04. |
| T11 | Integração/E2E | anular, abrir Recebimentos/Validades/Histórico/CSV/QR; ocorrência e decisão preservadas; período cruzado | filtros corretos; recebimento não anulado esgotado permanece em Ativos, mas não disponível em Validades; anulado distinto de esgotado, nenhum detalhe indevido, histórico sem apagar; RF07/RF10/RF12. |
| T12 | pgTAP + integração | lote com etiqueta prévia, PDF anterior ou local transferido; alimento em produção com e sem registro de uso | etiqueta prévia não bloqueia por si só; confirmação insuficiente bloqueia; transferência/uso registrado impedem; não afirmar que uso físico não registrado foi detectado; RF02–03/RF09. |
| T13 | pgTAP + integração | somas, datas/fuso e períodos: recebimento num mês, anulação no seguinte | projeção = cálculo; indicadores independentes por data, anulação não é consumo/descarte; RF13/RNF02. |
| T14 | Integração/performance | volumes fictícios crescentes, comparação antes/depois de consultas e índices, planos e paginação com inserção/ação concorrente | medir e comparar planos/latência e consistência, sem inventar limite numérico; RF10/RNF06. |
| T15 | Vitest/componentes | validação, modal, teclas/foco, cancelamento, duplo clique, erro e campos preservados | acessível e sem submissão automática; RF03/RNF05. |
| T16 | Playwright desktop/tablet/mobile | filtros, fluxo proprietário e membro, QR, histórico, CSV, pré-preenchimento e ausência de overflow | quatro grupos confirmados, alteração invalida grupo, nenhuma temperatura antiga como medição nova nem criação automática; controle/estado visíveis de modo acessível; RF06/RF10–12. |
| T17 | Playwright + API | queda depois do commit, repetição após reautenticação, reenvio de recebimento anterior já anulado | conferência do resultado atual, sem duplicação/novas operações ou falso estado ativo; RF08/RNF04. |
| T18 | Integração + Playwright | PDF já aberto/gerado, QR, cache obsoleto e erro de status antes/durante anulação | bloquear geração normal após estado confirmado, não prometer invalidar cópia anterior; sem detalhe privado para membro; RF06/RF09/RNF08. |
| T19 | Regressão e migração | restauração local vazia e com dados fictícios; D-080 antes/depois conforme ordem final, fornecedores, produção, estoque, histórico, etiquetas e D-081 | migração reproduzível, sem perda de eventos/dados nem quebra de invariantes; CI, advisor e gates completos em sequência; RNF07. |

## 8. Dependências, sobreposições e riscos

| Dependência / área | Possível sobreposição e tratamento |
|---|---|
| **D-080 — PR #105** | Claude altera produtos, `BatchPanel`, gateways e catálogo, arquivamento e `validate-isolation`. Futuro pré-preenchimento deve validar produto ativo e preservar o histórico; conciliar após aplicação/integração da D-080, sem alterar sua branch. Não congelar hoje nomes de arquivos/funções nem assumir que a D-080 já está homologada. |
| **Fornecedores — PR #111** | Congelado até dependências; altera catálogo/gateway, ações e auditoria de fornecedores. Pré-preenchimento precisa tratar fornecedor ausente ou alterado e dados mínimos; preservar o nome/histórico segundo estado efetivamente integrado. Não tocar #98/#102/#111. |
| **D-081 — PR #110 e infraestrutura** | Claude investiga ensaio de backup e divergências. Nenhum banco foi acessado nesta tarefa. Não alterar scripts/workflow/segredos, criar tags ou numerar migração; implementação futura deve esperar homologação e usar o fluxo controlado com autorização própria. |
| **Histórico/CSV** | `supabaseHistory`, `HistoryPanel`, limites de 500 por fonte, escopo e visibilidade de motivos; introduzir evento sem quebrar exportação nem dados históricos. |
| **Estoque e manipulação** | `batch_receipts`, `containers`, `stock_movements`, projeção e invariantes; consumo, estorno, abertura, porção, anulação de manipulação e locais compartilham lote/locks. Evitar corridas e FKs adicionais ambíguas. |
| **Produção** | Lotes de origem `produced` têm sua própria anulação e métricas. Não misturar funções nem assumir rastreamento de insumo inexistente; validar que produção própria continua funcionando. |
| **Etiquetas / QR** | `supabaseLabels`, `LabelView`, prévia, `labelContent`, PDF e rotas autenticadas; um arquivo já recebido pelo navegador ou papel não é revogável. Necessário testar leitura obsoleta e comunicação operacional. |
| **Ocorrências** | Ocorrência/decisões e filas/`container_blocks`; suprimir ação pendente para lote anulado sem apagar nem criar decisão. Confirmação física não substitui decisão sanitária. |
| **Validades e indicadores** | Saldo, categorias, cursor, totalizadores e períodos; anulado não é esgotado/consumo/descarte. Histórico original continua. |
| **Privacidade** | Categoria e justificativa somente proprietário no banco/API; motivo, vínculo de duplicata e confirmações não podem vazar por tabela legada, evento, RLS, retorno, CSV, logs ou cache. Retenção precisa de revisão. |

## 9. Avaliação do plano incremental

As fatias propostas por Luis são úteis como sequência de **desenvolvimento e revisão em ambiente isolado**, mas não são serviços independentes nem autorizações automáticas. Um núcleo E.1 incompleto pode expor uma RPC capaz de violar histórico, segurança ou concorrência; portanto E.1 e E.2 devem constituir um **marco atômico de segurança**, com restrições, autorização, replay e bloqueios operacionais testados antes de qualquer disponibilização. E.3–E.6 devem compartilhar o contrato de resumo/detalhe e estado, e não publicar parcialmente QR/etiqueta/filtros com comportamento incoerente. Isso é recomendação de coordenação técnica, não nova regra de negócio.

| Etapa | Entrega futura proposta | Critério mínimo para encerrar e dependência |
|---|---|---|
| **E.0 — Planejamento** | Este documento, decisões E01–E12, RF/RNF, modelo/contratos, wireframes, riscos, testes e questões residuais. | Revisão independente e aceite do planejamento; nenhum banco ou código alterado. |
| **E.1 — Núcleo de banco** | Eventos, estoque, integridade, RPC/RLS e pgTAP. | Testes positivos/negativos, histórico e conservação; **não expor/publicar isoladamente** sem E.2. Dependências D-080/#111 e numeração coordenadas. |
| **E.2 — Concorrência e recuperação** | Locks de todas as operações, idempotência e recuperação. | Sessões reais, corridas, replay, revogação e `find_operation` aprovados junto com E.1. |
| **E.3 — Interface** | Ficha, modal, categoria, justificativa, confirmações, acessibilidade e mensagens. | Vitest/E2E, sem prévia de elegibilidade tratada como autorização; acesso aos detalhes protegido pelo servidor. |
| **E.4 — Consulta e correção** | Filtros, estado, vínculo opcional de duplicidade, formulário pré-preenchido sem envio. | Revisão crítica explícita, nova intenção, catálogo e segurança verificados. |
| **E.5 — QR, etiquetas e ocorrências** | Resumo por perfil, bloqueio de PDF normal, filas sem resolução fictícia, histórico. | Nenhum vazamento de motivo, nenhuma ação nova; limites de etiqueta prévia comunicados e testados. |
| **E.6 — Histórico e indicadores** | Eventos, CSV, datas reais, filtros de Validades e métricas separadas. | Contagens/períodos corretos, nenhuma dupla soma e regressões interáreas/paginação aprovadas. |
| **E.7 — Homologação** | Reproduzir migração com dados fictícios, gates completos, revisão independente e aceite humano. | D-081 homologada e D-080/#111 conciliados; qualquer aplicação remota ou publicação exige autorização específica e procedimento controlado. |

A aprovação das regras não autoriza implementação. Proposta para autorização futura: um **único PR funcional próprio em branch e worktree separados** para o marco indivisível E.1 + E.2, com checkpoints internos. Seu escopo mínimo compreende modelo append-only, evento de anulação, movimento integral, projeção consistente, autorização, RLS, restrições, atomicidade, locks, idempotência, recuperação de tentativa, testes negativos e regressões de todos os caminhos legados. Nome, base e criação da branch/worktree/PR ficam para a retomada, depois da coordenação; não foram criados nesta revisão. Esse PR não disponibiliza a funcionalidade parcialmente: QR, etiquetas, ocorrências, histórico, estoque e indicadores devem estar integrados coerentemente e homologados antes de exposição ou publicação.

Ordem de dependências: homologar D-081; aplicar e integrar D-080 pelo fluxo autorizado; conciliar e integrar fornecedores #111; só então retomar Fatia E mediante autorização específica, revisar a base e coordenar numeração de migrações. Desenvolvimento em checkpoints não altera essa ordem nem transfere trabalho do Claude.

## 10. Matriz de consolidação da revisão independente

As entradas abaixo são **recomendações técnicas da revisão independente**, não novas decisões de produto nem ampliação de E01–E12. Os testes e verificações continuam planejados, não executados.

| Item | Ajuste documentado | Verificação ou pendência futura |
|---|---|---|
| Q01 | Referência opcional ativa, mesmo produto/empresa/unidade, origem recebida; sem igualdade de quantidade ou validade; locks ordenados e vínculo histórico preservado. | Testar concorrência, alvo posteriormente anulado e isolamento; validar ordem com demais RPCs. |
| Q02 | Formulário existente em modo correção, quatro grupos de confirmação; mudanças invalidam o grupo; sem apresentar temperatura anterior como nova medição. | Testar edição, verificações físicas e catálogo integrado. |
| Q03 | NFC, pontos de código, política de espaços/invisíveis/controles e equivalência TS/PostgreSQL. | Confirmar suporte PostgreSQL UTF-8 e paridade com vetores Unicode. |
| Q04 | Preservar acesso atual ao Histórico/CSV; detalhes apenas ao proprietário em banco, API, movimentos e exportações. | Inventariar e testar consultas diretas e todos os canais, inclusive cache e logs. |
| Q05 | Retenção de dados pessoais e procedimento físico permanecem obrigatórios antes do piloto real. | Responsáveis devem revisar retenção e nutricionista avaliar procedimento; não presumir prazos legais ou conformidade. |
| Q06 | Medir consultas, índices, planos e paginação antes/depois com volumes fictícios crescentes. | Registrar resultados e eventual regressão sem inventar meta comercial. |
| Q07 | Ordem D-081, D-080, fornecedores e Fatia E; migrações a coordenar. | Confirmar estado real das dependências e reconciliar arquivos na retomada. |
| Privacidade | Intenções, confirmações e vínculo mantidos fora da leitura comum; categoria e justificativa restritas ao proprietário. | Exercitar SQL direto, APIs, erros, movimentos, histórico e CSV por perfil. |
| Concorrência | T09 inclui sessões SQL reais concorrentes além de pgTAP; associação de duplicidade tem locks determinísticos. | Testar ordens opostas, alvo anulado e rollback. |
| Ativos | Recebimentos ativos são os não anulados, inclusive esgotados; Validades trata disponibilidade. | Testar filtros, paginação e saldo zero. |
| Rastreabilidade | E12 aponta para RNF05; RNF06 permanece desempenho. | Conferir matriz após futuras alterações. |
| Caminhos legados | Nenhuma nova operação sobre recebimento anulado, inclusive acesso direto; replay anterior reautorizado não cria evento e consulta estado atual. | Inventariar todos os caminhos e testar negação e regressões. |
| Marco e exposição | Um PR futuro para E.1 + E.2; sem exposição parcial antes da integração coerente das áreas dependentes. | Branch/worktree/PR ainda não criados; integração e autorização posteriores. |

**Divergências fundamentadas:** nenhuma divergência de produto identificada. A normalização e a ordem de locks dependem de comprovação técnica na base futura; são propostas de execução e não antecipam alteração de E01–E12. A manutenção de um vínculo quando o alvo é anulado posteriormente preserva o histórico e não concede permissão para uma nova associação a alvo já anulado.

## 11. Encerramento de E.0

O planejamento recebeu aprovação conceitual independente no commit `9a25c6d24b4d61761977a874ac231ffaf4dd75eb` e esta revisão consolida suas recomendações. E.0 está encerrada como planejamento; o PR #112 permanece documental e em rascunho. E01–E12 permanecem aprovadas, e a implementação exige autorização específica após as dependências. Nenhum teste funcional, banco, migração, merge ou publicação foi executado nesta revisão. Retenção e procedimento físico continuam pendentes antes do piloto real.
