# Fatia E — anulação de recebimentos: E.0 consolidada

**Situação:** as decisões de produto **E01–E12 foram aprovadas por Luis em 30/11/2026**, após revisão independente. Esta é a consolidação documental e o desenho técnico proposto para revisão; **nenhuma implementação, migração, merge, deploy, acesso ao banco ou etapa funcional foi autorizada**. Base de código auditada: `origin/main` `43503b4`. E01–E12 são referências locais, não números oficiais D. Não reservar número D nem versão de migração sem coordenação. Histórico da proposta anterior está nos commits do PR #112 e em [seu checkpoint](ia-tarefas/planejamento-anulacao-recebimento.md).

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
| E12 | Sem prazo máximo inicial. Elegibilidade depende das regras e confirmação expressa de situação física compatível e ausência de uso fora do sistema; isso não garante conformidade sanitária. Avaliação da nutricionista antes do piloto real. | RF02–03; RNF05–06 |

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
| `receipt_voids` (estado compartilhável) | id, org/unidade/lote/recipiente, intenção técnica ou referência protegida conforme contrato, autor, instante e fuso; unicidade de lote e intenção; **não contém categoria, texto, dados da duplicata ou confirmação descritiva**. Quantidade original vem do lote e saldo indisponível deriva do estado. | SELECT somente usuários autenticados de organização/unidade autorizadas, em sessão válida. Inserção somente pela transação autorizada; nunca cliente direto. |
| `receipt_void_details` (restrita) | vínculo 1:1 à anulação, categoria, justificativa normalizada, referência opcional ao outro recebimento, evidência mínima das confirmações; escopo composto. Sem armazenamento de relato pessoal desnecessário. | SELECT apenas proprietário ativo em sessão válida, verificado no banco/API; anônimo, colaborador, revogado e organização/unidade cruzada negados, inclusive acesso direto. |

O movimento de estoque novo proposto `receipt_void` vincula evento/lote/recipiente/escopo e quantidade original; campos de motivo em `stock_movements` e respostas de RPC legadas **não podem carregar categoria, justificativa ou referência**, já que movimentos são legíveis por outros perfis. Se a modelagem atual exigir texto de motivo em movimento, adaptar suas constraints para um valor neutro ou nullable, sem copiar detalhe privado; escolha exata será validada. Nenhum `entity_changes`, log, erro, evento de tempo real, arquivo de rastreamento ou CSV para perfil não autorizado pode duplicar conteúdo restrito. Política RLS deve conferir também autorização de unidade e sessão, sem presumir que `organization_id` informado autoriza. O cliente comum não recebe serviço privilegiado.

**Alternativa B:** uma tabela de detalhes toda restrita ao proprietário e um conjunto de colunas mínimas expostas por função/view pública segura; exige provar que view não contorna RLS (preferir `security_invoker`/função com checagem explícita) e que junções diretas não revelam detalhe. **Alternativa C:** apenas marcador de interface ou em `batch_receipts` é rejeitada como insuficiente: não cria evento auditável nem garante projeção/saldo. A escolha A/B depende da revisão independente de segurança e desempenho; a regra E05, não a estrutura física, já está aprovada.

Relações: FKs compostas da anulação ao lote e integral, e dos detalhes/movimento ao mesmo escopo; unicidade por lote e por intenção no escopo; validação de que lote é `received`, integral pertence ao lote e quantidade coincide. Proteger `UPDATE`, `DELETE`, `TRUNCATE` inclusive caminhos privilegiados conforme guards append-only existentes. Avaliar gatilho para ligação a recipiente **sem criar segunda FK ambígua** em `stock_movements`: [Fase 6.4](FASE_06_4.md) documenta falha de relacionamento PostgREST por FK duplicada.

### 3.2 Entrada, confirmação e tentativa: contrato proposto

| Operação de API proposta | Entrada / pré-condições | Resultado e erro observável |
|---|---|---|
| `preview_receipt_void(scope, receipt_id)` | Leitura autenticada, escopo permitido. Opcional e informativa; não reserva ou garante elegibilidade. | Estado mínimo/razão genérica de bloqueio autorizada; indisponibilidade é erro visível, nunca “elegível”. O servidor revalida na escrita. |
| `void_receipt(scope, receipt_id, intent_id, category_id, justification, related_receipt_id?, physical_confirm, no_external_use_confirm, labels_handled_confirm)` | Proprietário ativo; `physical_confirm`, `no_external_use_confirm` e `labels_handled_confirm` verdadeiros; motivo normalizado 10–300; referência opcional só duplicidade; lote recebido elegível. Confirmações representam declaração humana, não prova física/sanitária. | Transação retorna id da anulação e estado mínimo. Mesmo intento + escopo + autor + **todos** dados canônicos retorna id anterior após reautorização; mesmo intento com diferença retorna conflito; nova intenção para lote já anulado retorna estado já anulado sem nova escrita. Códigos exatos e forma JSON são propostas e devem manter convenções do projeto. |
| `get_receipt_void_summary(scope, receipt_id)` | Usuário autorizado no escopo; leitura ou resposta equivalente segura. | Identificação, `voided`, quantidade original, saldo indisponível e data; nenhum detalhe privado. Diferenciar indisponível de zero disponível. |
| `get_receipt_void_details(scope, receipt_id)` | Proprietário ativo no escopo, sessão válida. | Categoria, justificativa e referência autorizada; outros perfis negados pelo banco. Erro genérico em escopo alheio; não testar autorização apenas no front. |
| `find_operation(scope, intent_id)` | Autorização de leitura conforme mecanismo existente. | Ampliar para tipo de anulação e identificador mínimo, sem detalhe privado; recuperar resultado incerto com checagem de acesso e estado. |

Normalização técnica recomendada: Unicode consistente, remover espaços exteriores inclusive espaços invisíveis reconhecidos, recusar conteúdo apenas de espaço, manter quebras/espaços internos razoáveis e conferir 10–300 **na mesma unidade de contagem no cliente e PostgreSQL**. Definir explicitamente NFC/code points versus grafemas antes de codar; não presumir que JS `length` e `char_length` são equivalentes. Exemplos de limites e caracteres combinantes entram nos testes. Categoria inválida e referência indevida recusadas no banco.

Na duplicidade: alvo deve existir na **mesma organização e unidade**, ser outro recebimento identificado, com origem compatível e acesso do proprietário; não inferir duplicação pelo nome ou lote. Se é válido apontar para outro recebimento já anulado ou para produto diferente, é **questão residual de coerência**, não decisão tomada aqui. Não tornar obrigatória a referência quando o usuário a desconhece.

### 3.3 Transação, concorrência e replay

Proposta: autenticar e reautorizar; validar formato/escopo; localizar e bloquear `batch_receipts` da origem recebida; sob o lock verificar intenção e conteúdo canônico, status, ausência de operações impeditivas, integral, saldo e confirmações; criar evento compartilhável, detalhe restrito e movimento integral em transação única. Projeção só muda pelo mecanismo de estoque; falha em qualquer passo reverte tudo. Definir ordem global de locks por tipo e ID antes de implementar; a ordem atual inclui locks de unidade/produto e lote em caminhos diferentes e **não foi provada para a operação nova**.

Sob o mesmo protocolo, inventariar e adequar `receive_batch`/replay, `record_movement`, `record_container_movement`, `reverse_movement`, `handle_container`, `void_handling`, `move_container`, `decide_occurrence`, `find_operation`, gravação de etiquetas de produção quando aplicável, triggers, manutenção de saldo e chamadas legadas. Depois do lock, **novas operações** sobre lote anulado são negadas. Um replay de operação anterior já confirmada deve preservar sua identidade e não criar nada; ao reenviar um recebimento já anulado, não apresentar simplesmente “ativo”: obter e exibir estado atual sem mudar contrato legado silenciosamente. Antes de decidir a ordem replay-versus-bloqueio em cada RPC, mapear suas garantias anteriores e testar autor revogado, intenção cruzada e estado desatualizado.

Corridas: duas anulações; anulação × consumo/descarte/estorno; abertura/porcionamento; anulação de manipulação; transferência; decisão de ocorrência; mesma intenção e intenções diferentes; lote não relacionado; leitura/QR/etiqueta em paralelo. Só uma sequência serial válida vence; nenhuma operação parcial, saldo negativo ou dupla anulação. Travas por lote são proposta inicial, não justificam segurar chamadas de rede dentro da transação. Confirmar índices, planos, escalabilidade, timeout, deadlocks e ordem de aquisição com sessões reais.

### 3.4 Conservação, leitura e privacidade

- Estender `private.container_balance`, gatilho `private.apply_movement_to_balance`, `private.stock_conservation_problems` e `private.container_balance_problems`, tipos/constraints, guardas de histórico, catálogo de permissões e testes de schema. No caso elegível, a entrada original permanece e o movimento de anulação deduz exatamente sua quantidade uma vez; a projeção zera na mesma transação. Provar a igualdade **saldo inicial − saídas válidas − anulação + estornos autorizados**, sem somar transferências internas duas vezes; preservar demais invariantes já implementadas.
- `list_containers`, `container_expiry_summary`, listas de validade, consultas de QR/etiqueta e visão geral devem excluir anulado das categorias operacionais e distinguir ANULADO de ESGOTADO. `list_occurrences`/filas operacionais e `container_blocks` precisam distinguir anulação do resultado sanitário: a ocorrência e as decisões permanecem visíveis no histórico, sem gerar pendência operacional sobre item anulado. Nenhuma decisão automática nova deve ser gravada.
- Histórico/CSV mostram recebimento e anulação em datas de evento reais, sem confundir com saída. As consultas e `HistoryEvent` devem tratar dados restritos conforme papel; como a tela atual é orientada a proprietário, verificar também acesso direto/CSV e possíveis novos perfis. Tratar os limites por fonte, paginação e eventos de períodos diferentes.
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

**Novo recebimento:** opção após resultado confirmado abre formulário editável pré-preenchido, sem envio. Mostrar campos críticos de produto, fornecedor, quantidade, lote, validade/origem, conservação e temperatura para **revisão explícita**, exigir confirmação humana e nova intenção; dados ausentes, arquivados ou inválidos exigem correção. Não inventar validade nem usar a intenção do registro original. Como comprovar a revisão de cada campo e compatibilidade com D-080/#111 é questão de projeto; não presumir que só abrir o formulário basta.
