# Fatia E — Anulação de recebimentos: auditoria e desenho para decisão

**Estado:** proposta para revisão humana, 30/11/2026. Não há implementação, migração ou regra aprovada neste documento. Base examinada: `origin/main` **43503b4**. Não reserva número de decisão. O PR #111 de fornecedores está congelado; D-080 e D-081 seguem em trabalhos separados. A [auditoria de funcionalidades](AUDITORIA_FUNCIONALIDADES_SEM_TELA.md#5-propostas-de-fatias) descreve a Fatia E como anular lote **sem saídas**, com motivo e histórico, e pede desenho antes de implementar. Suas demais condições abaixo são propostas, não decisões já tomadas.

## 1. Diagnóstico: o que existe hoje

| Tema | Evidência no código | Consequência para esta proposta |
|---|---|---|
| Registro | [`receive_batch_core`](../supabase/migrations/20261113100000_receiving_occurrence_ui.sql) autoriza proprietário ativo, valida campos, escopo, fuso e conservação; usa `intent_id` e replay. `batch_receipts` tem produto, fornecedor, quantidade, validade, fuso, autor e vínculos compostos. | Um recebimento errado não pode ser simplesmente editado; correção precisa preservar registro e distinguir reenvio de nova operação. |
| Histórico imutável | [`history_append_only`](../supabase/migrations/20261113020000_history_append_only.sql) protege eventos; há FKs para recipientes e movimentações. | Não apagar lote, recipiente, movimentos ou ocorrência para fazê-los desaparecer. |
| Saldo | [`container_balance`](../supabase/migrations/20261113050000_container_balance.sql) recalcula a partir de quantidade inicial e eventos; [`container_balances`](../supabase/migrations/20261113060000_list_containers.sql) é projeção mantida por gatilho e tem guarda contra escrita direta e saldo negativo. | Um marcador isolado não zera saldo. Evento novo exige atualizar cálculo, projeção, invariantes, restrições e testes de conservação, atomicamente. |
| Saídas e estorno | `record_movement`/`record_container_movement` criam consumo ou descarte; `reverse_movement` estorna uma **saída**, não o recebimento. Ver [baixas e validade](../supabase/migrations/20261114030000_expired_consumption.sql) e [anulação de movimentação](FASE_05_PLANO.md). | Saldo igual à quantidade original não prova que nunca houve saída: pode ter existido saída estornada. |
| Abertura e porções | `handle_container` cria derivações; `void_handling` mantém anulação e movimentos de compensação. Ver [manipulação](../supabase/migrations/20261113070000_container_handling.sql) e [anulação](../supabase/migrations/20261113080000_handling_void.sql). | Uma manipulação já anulada continua sendo histórico; não inferir elegibilidade apenas pelo saldo atual ou ausência de derivados ativos. |
| Produção | `batch_receipts.origin` distingue `received` e `produced`; [`void_production`](../supabase/migrations/20261114050000_production_void.sql) opera só na produção própria e rejeita qualquer movimento, manipulação ou mudança de local. [Desenho 7](FASE_07_DESENHO.md) deixa vínculo de ingredientes e baixa automática de insumos como futuro. | Um lote produzido não deve entrar na RPC de recebimento. Hoje não existe vínculo que comprove automaticamente que um recebimento foi ingrediente de produção; não prometer rastreio inexistente. |
| Local | [`move_container`](../supabase/migrations/20261114010000_locations.sql) grava evento imutável e bloqueia o lote, sem mudar quantidade. | Local já transferido é diferente de saída de estoque; sua elegibilidade precisa de decisão explícita. |
| Ocorrência | `temperature_not_measured` nasce com o recebimento; decisões e eventos são preservados em [`conservation_occurrences`](../supabase/migrations/20261113090000_conservation_occurrences.sql). Uma ocorrência pode estar pendente, rejeitada ou liberada. | Presença de ocorrência não equivale a consumo; não apagar ou decidir automaticamente uma ocorrência ao anular. |
| Telas e operação | [`BatchPanel`](../src/features/batches/components/BatchPanel.tsx) e [`supabaseBatches`](../src/features/batches/data/supabaseBatches.ts) registram/listam recebimentos; `list_containers` e `container_expiry_summary` alimentam Validades. | O estado novo precisa ser apresentado de forma consistente em Recebimentos, ficha/Validades e listas que usam saldo. |
| Etiqueta / QR | [`supabaseLabels`](../src/features/labels/data/supabaseLabels.ts) consulta dados por recipiente e já trata anulação de manipulação/produção; [`labelContent`](../src/features/labels/application/labelContent.ts) recusa gerar PDF em alguns estados. O QR exige acesso à aplicação. | Estender os caminhos de consulta, prévia, PDF e QR; uma etiqueta física/PDF previamente gerado não pode ser recolhido ou invalidado remotamente. |
| Indicadores / histórico | `pilot_metrics` lê eventos e saldos; [`supabaseHistory`](../src/features/history/data/supabaseHistory.ts) monta fontes separadas, limita cada fonte a 500 e exporta o histórico apresentado. | Decidir como contar recebimentos e anulações; adicionar o evento ao histórico/CSV sem confundi-lo com descarte ou apagar registro anterior. |
| Segurança | RLS filtra leituras por organização; RPCs de escrita usam `private.has_membership(..., true)`, escopo e identidade autenticada. Funções públicas são fachadas `SECURITY INVOKER`; privadas de escrita têm permissões restritas. | Repetir autorização no banco, inclusive replay e acesso revogado; IDs da tela não autorizam. Validar FKs compostas e visibilidade por empresa/unidade. |

**Não é equivalente a descartar:** um descarte relata uma saída física com motivo. Anular um registro incorreto corrige a representação do estoque; não prova destino físico, condição sanitária ou descarte de alimento. A tela não deve sugerir uma avaliação sanitária.

## 2. Alternativas para decisão

| Alternativa | Como funcionaria | Vantagens | Limitações / riscos |
|---|---|---|---|
| **A — conservadora, proposta inicial** | Só proprietário anula recebimento sem movimentos, manipulações ou mudança de local; evento imutável e ajuste próprio de saldo. Etiqueta prévia e ocorrência são questões separadas abaixo. | Parecida com a regra estrita da produção; pequena superfície; evita desfazer cadeia operacional. | Bloqueia correção mesmo após eventos revertidos ou uma simples transferência; exige operação manual para casos complexos. |
| B — baseada no estado atual | Permitir quando saldo estiver íntegro e nenhuma consequência ativa, mesmo com eventos antigos revertidos. | Mais flexível. | Reconstituir cadeia de eventos e corrigir interações é mais difícil; saldo sozinho é insuficiente, com risco de histórico contraditório. |
| C — correção em cadeia | Propor anulação de consequências e recebimento, com revisão e dependências explícitas. | Atende mais casos. | Alta complexidade e risco de anular atividades reais; não recomendada como primeira fatia. |

**Recomendação para discussão:** iniciar pela A, sem implementá-la antes das respostas. A Fatia E original fala em “sem saídas”; incluir movimentação de local e eventos já revertidos é uma proposta mais estrita a aprovar, não uma regra existente.

## 3. Matriz de cenários propostos

| Cenário | Tratamento proposto na alternativa A | Pontos que exigem decisão |
|---|---|---|
| Recém-registrado, saldo integral e sem eventos operacionais | Permitir proprietário, com motivo e confirmação. Revalidar no servidor. | Prazo máximo para anular? Necessário ou dispensável? |
| Recebimento duplicado | Anular **um registro identificado**, sem concluir automaticamente que outro é duplicata. | A tela deve oferecer referência opcional ao outro recebimento? |
| Produto, quantidade, fornecedor ou validade incorretos | Anular o registro elegível; depois criar novo recebimento manualmente, com nova intenção e validade informada pelo responsável. | Deve existir atalho para preencher o novo formulário? Atalho não pode registrar sozinho. |
| Etiqueta impressa ou PDF obtido | Propor permissão se demais condições satisfeitas; advertir para localizar/retirar etiquetas físicas e tornar QR inequívoco. | A impressão de etiqueta de recebimento não é registrada de forma completa; não afirmar que não foi impressa. Exigir confirmação explícita da retirada? |
| Consumo ou descarte parcial, inclusive saída depois estornada | Bloquear na primeira fatia, mesmo que o saldo volte ao valor original. | Como a cozinha deve corrigir erro após uso? Encaminhar para revisão humana; não inventar compensação. |
| Abertura ou fracionamento, mesmo com anulação posterior | Bloquear; mostrar que há manipulação e histórico associado. | Permitir futuramente após anulação de toda cadeia requer desenho/testes próprios. |
| Recebimento usado em produção | Se houver registro de consumo/saída, bloquear pela regra acima. | Hoje a aplicação não liga ingredientes a produções; o uso físico sem registro não é detectável. Proprietário precisa confirmar a situação real. |
| Transferência de local | Propor bloqueio, embora não altere saldo, por coerência com a anulação de produção. | Pode ser seguro permitir preservando o evento de local? Necessita decisão e testes de histórico/local. |
| Ocorrência aberta, rejeitada ou decidida | Alternativas: permitir somente se não houver uso, preservando ocorrência e decisão; ou bloquear enquanto houver ocorrência aberta. | Que estados bloqueiam? Como mostrar ocorrência no histórico e retirá-la, se aplicável, de filas operacionais sem apagar decisão? |
| Anulação simultânea com consumo, manipulação, estorno, local ou decisão | Sob o mesmo lock, uma operação termina primeiro; a outra revalida estado e é aceita ou recusada conforme regra. | Definir política de ocorrência/replay; proteger contra deadlock e revalidar todos os caminhos. |
| Já anulado | Mesma intenção e mesmos dados/autor: propor replay do resultado sem novo evento, após reautorização. Outra intenção: informar “já anulado”; dados diferentes na mesma intenção: conflito. | Política de devolução do resultado e mensagens deve ser aprovada. |

O motivo deve ser obrigatório e específico o bastante para auditoria, sem coletar dados pessoais desnecessários. Limite de tamanho e enumeração/categorias são decisões de produto; seguir validação de texto visível já usada em `void_production` é uma opção, não norma nova automaticamente aprovada.

## 4. Interface proposta — wireframes textuais, não implementação

Local sugerido: na **ficha de um recipiente integral de origem recebida**, acessível a partir de Recebimentos e da lista/QR, com ação de proprietário “Anular recebimento”. Uma verificação inicial pode orientar, mas a RPC sempre decide; mostrar motivo de bloqueio quando consultável, sem esconder erros ou permitir inferir dados de outra empresa. Uma segunda alternativa é colocar a ação na lista de Recebimentos; escolher após validar o fluxo com o usuário.

**Desktop / tablet (ficha):**

```text
Recebimento  |  Produto: Arroz       [ATIVO]
Fornecedor: Exemplo  ·  Lote: A1  ·  Quantidade: 5 kg
Validade: informada pelo responsável  ·  Unidade: Cozinha
[Ver histórico]                            [Anular recebimento]
```

**Confirmação:**

```text
Anular este recebimento?
Produto: Arroz · Lote: A1 · 5 kg · Fornecedor: Exemplo
O registro ficará no histórico e o saldo será retirado do sistema.
Confirme a situação física do alimento e retire etiquetas antigas.
Motivo obrigatório: [________________________________________]
[Cancelar]                         [Confirmar anulação]
```

Foco inicial em **Cancelar**, retorno ao disparador ou ponto seguro, Escape para cancelar quando não há envio, bloqueio de clique duplo, mensagens associadas ao campo, diálogo acessível e preservação do texto em falha. No celular, conteúdo e botões em coluna com alvos acessíveis e sem rolagem horizontal; no tablet, manter layout responsivo sem esconder a identificação.

**Resultado proposto:** `Recebimento anulado. O histórico foi preservado.` Bloqueio: `Não é possível anular: este recebimento já possui movimentações ou manipulações. Consulte o histórico.` Falha de rede incerta: `Não foi possível confirmar o resultado. Confira a tentativa antes de reenviar.` Mensagens específicas de local/ocorrência somente depois de suas regras aprovadas; falha de autorização deve ser genérica.

**QR e etiquetas:** QR autenticado deve continuar identificando o registro e exibir **RECEBIMENTO ANULADO**, data e motivo conforme permissão, com ações operacionais desabilitadas. Proposta: impedir nova geração de etiqueta normal; decidir se será permitido gerar um comprovante claramente marcado. PDF/etiqueta já impressa permanece fisicamente utilizável: orientar retirada e não prometer invalidação. Proteger também chamada direta e carregamento em cache obsoleto; falha de consulta de estado deve falhar de forma segura.

## 5. Arquitetura candidata

### 5.1 Dados e escrita

- Tabela nova **proposta** `receipt_voids`: id, `organization_id`, `establishment_id`, `batch_id`, motivo normalizado, `intent_id`, autor, instante e fuso; FKs de escopo, unicidade por lote e por intenção no escopo, RLS de leitura coerente com a política aprovada; inserção somente por RPC. Eventos relevantes append-only, protegidos inclusive contra UPDATE/DELETE/TRUNCATE e acesso direto privilegiado conforme padrão atual. Não reservar nome/numeração definitiva.
- Evento de estoque distinto **proposto**, por exemplo `receipt_void`, ligado à anulação e ao recipiente integral, com quantidade exatamente igual à entrada; não classificar como `discard`. A criação do evento, do vínculo e da projeção ocorre em **uma transação**. Garantias: um evento por anulação, mesmo lote/recipiente/escopo, integral, sem saldo negativo, nenhuma dupla baixa, e restrições/guardas para escritas diretas.
- Atualizar os três lugares necessários: `private.container_balance`, gatilho de projeção `private.apply_movement_to_balance` e `private.stock_conservation_problems`, além das restrições de tipos, gatilhos de integridade e matriz de eventos. Verificar `private.container_balance_problems`, `private.assert_history_protected` e guardas existentes. Não acrescentar uma segunda FK ambígua de `stock_movements` para `containers`: a [Fase 6.4](FASE_06_4.md) documenta erro PostgREST causado por relações duplicadas; estudar FK composta ao evento e gatilho de coerência, com testes da API.
- Alternativa de **marcador sem evento de estoque** exige alterar cálculo/projeção, invariantes e filtros com semântica especial; é mais difícil auditar e manter duas fontes coerentes. Outra alternativa, recalcular saldo só na leitura, contraria a projeção criada por motivo de desempenho. Comparar custo e migração antes de escolha final.

### 5.2 Transação, autorização e reenvio

1. Reautorizar identidade e papel no banco; validar formato e motivo sem usar `organization_id` enviado como prova.
2. Encontrar lote no escopo e obter `FOR UPDATE`, seguindo ordem global de bloqueios. Verificar origem `received`; verificar replay autorizado e colisões de `intent_id` em todos os tipos, inclusive o novo.
3. No lock, consultar movimentos **inclusive estornados**, manipulações, locais, saldo, ocorrência e duplicidade segundo decisões aprovadas. Criar anulação e movimento de correção atômicos, ou não gravar nada.
4. Verificar que cada operação concorrente toma o mesmo lock e, **depois** dele, recusa lote anulado: saídas, estornos, abertura/porcionamento, anulação de manipulação, mudança de local, decisão de ocorrência e pontos adicionais encontrados em revisão. Evitar aceitar um novo uso via chamada antiga de RPC. Verificar explicitamente caminhos de reenvio: não transformar replay de uma operação previamente concluída em uma nova escrita nem informar erradamente que o lote continua ativo.
5. Ampliar `find_operation` e recuperação de tentativa pendente para a anulação; comparar lote, motivo e autor. Mesmo identificador e dados retornam o mesmo resultado após autorização, conforme decisão; colisão com outra operação ou dados diferentes falha. A geração de nova intenção ocorre apenas para nova ação explícita.

Esse fluxo é um desenho, não prova de serialização atual. Auditoria da implementação deverá confirmar a ordem real em todas as redefinições e gatilhos, risco de deadlock, nível de isolamento e condições de corrida em sessões reais.

### 5.3 Consultas, indicadores e segurança

- Expor estado de anulação pelo servidor em `list_containers`, resumo de validade, recebimentos e ficha/QR; definir como listar registros anulados sem misturá-los a “esgotados”. Se status não estiver disponível, não interpretar como ativo.
- Acrescentar evento separado ao `HistoryGateway`, `HistoryPanel` e CSV; preservar registro original e decisões. Considerar limite por fonte (500), paginação e período: evento aparece quando ocorreu, não necessariamente no período do registro original.
- `pilot_metrics`: propor **recebimentos brutos** e **anulações no período** separados, sem alterar números silenciosamente; se o usuário preferir número líquido, definir como tratar recebimento e anulação em períodos diferentes. Não registrar anulação como consumo ou descarte, nem fazer indicadores negativos por coincidência de período.
- Revisar guardas estáticas de tabelas/funções, RLS positiva e negativa, papéis, acesso revogado, escopo de unidade e vínculo com autor. Não usar `service_role` no navegador; não vazar valores de outra organização em erros. Registrar fuso e horário do lote, autoria e motivo, com retenção e dados pessoais mínimos.

## 6. Plano de testes previsto

| Nível | Casos mínimos propostos |
|---|---|
| Vitest / componentes | Validação de motivo, diálogo, foco, cancelamento, clique duplo, erro de rede/estado desconhecido, papel sem ação; selo anulado, listas, histórico, QR e geração/recusa de PDF; falha de leitura não vira ativo. |
| pgTAP / migração | Lote recebido sem eventos; origem produzida recusada; motivo vazio/limite; movimento único, saldo zero e invariantes; histórico imutável; FKs/constraints e escrita direta negada; sem duplicação de evento; replay/colisão; ocorrência aberta/decidida conforme escolha. |
| Permissões / RLS | Proprietário ativo próprio/unidade correta; membro, anônimo e revogado; organização cruzada, unidade cruzada, IDs forjados e junções; leitura e motivo conforme papel; sem vazamento por erro. |
| Integração API | Recebimento → anulação → conferir saldo, histórico e `find_operation`; resposta perdida e reenvio, reautorização, intent reutilizado com dados distintos, falhas intermediárias com rollback integral. |
| Concorrência | Duas anulações simultâneas iguais/diferentes; anulação × consumo/descarte/estorno, manipulação/porcionamento, transferência e decisão de ocorrência; lotes diferentes; bloqueios sem deadlock; exatamente um resultado válido e sem saldo negativo. |
| Playwright | Fluxo proprietário desktop/tablet/celular; modal, motivo/foco/cancelar, erro e recuperação; membro sem ação; lote bloqueado; histórico e QR após anulação; etiqueta já aberta/baixa concorrente; ausência de rolagem horizontal e rótulos acessíveis. |
| Regressões | FKs, guarda append-only e soma de saldos; reimpressão não gera estoque; validade e fuso intactos; produção própria e `production_void` inalterados; ocorrências e decisões, etiquetas/QR, indicadores, histórico/CSV e paginação preservados; testes de D-080, D-081 e #111 quando integrados. |

Executar lint, typecheck, formato, Vitest, build, pgTAP, integração, isolamento e E2E reais em ambiente descartável com dados fictícios, além de advisors locais. Testar instalação das migrações desde o zero e atualização com dados de exemplo. Não afrouxar testes existentes. Antes de migração hospedada futura, seguir D-081 homologada e aceite específico; este documento não autoriza implantação.

## 7. Riscos e dependências

1. **Etiqueta física e PDF antigo:** impossível recolher automaticamente; requer procedimento operacional e confirmação explícita a decidir.
2. **Histórico versus saldo:** retirar quantidade não é descarte; marcador sem evento ou só interface pode divergir de projeção, métricas e invariantes.
3. **Concorrência e replay:** cada RPC precisa revalidar sob lock; atenção à ordem de locks e a requisições que já ficaram pendentes antes da anulação.
4. **Dados de fornecedor/produto:** D-080 (#105) pode renomear/arquivar produto; #111 de fornecedor contém proteção de nome após recebimento e está congelado. Rótulos e histórico podem usar nomes atuais: decidir se é necessário snapshot, sem alterar regras já aprovadas antecipadamente.
5. **D-081:** Claude investiga divergência no ensaio de backup/restauração; não presumir homologação, versão de migração ou autorização de escrita. Esta fatia depende da conclusão desse trabalho antes de qualquer deploy.
6. **Ocorrências:** remoção de fila e retenção de decisões precisam de definição sem ocultar bloqueios sanitários. Ausência de rastreio automático de insumos usados em produção exige confirmação humana.
7. **Revisão normativa:** profissional responsável deve avaliar procedimento e validade; nenhuma regra deste documento declara conformidade sanitária.

## 8. Perguntas numeradas para luis

1. Aprova a alternativa A como primeira fatia: somente proprietário, lote recebido **sem qualquer movimento, manipulação ou transferência**, incluindo eventos já estornados?
2. Uma simples mudança de local deve bloquear, ou pode ser preservada no histórico e ainda permitir anulação?
3. Ocorrência pendente/rejeitada/decidida: quais estados impedem anulação? Caso permita, como a ocorrência deve aparecer nas filas operacionais?
4. Etiqueta previamente impressa ou PDF gerado impede anulação, ou basta confirmação obrigatória de localização/retirada? Como lidar com etiqueta perdida?
5. Depois da anulação, QR deve mostrar motivo a todos os usuários da empresa ou apenas ao proprietário? Deve ser possível imprimir um comprovante claramente marcado, ou nenhuma nova etiqueta?
6. Para duplicata, deseja associar opcionalmente o outro recebimento? Para dado incorreto, deseja apenas instruir novo cadastro manual ou oferecer pré-preenchimento **sem enviar automaticamente**?
7. Após consumo parcial ou manipulação, a primeira versão deve apenas bloquear e orientar revisão do proprietário, sem compensação automática?
8. O motivo será texto livre obrigatório? Qual tamanho mínimo/máximo e deseja categorias sem dados pessoais?
9. Para reenvio por falha de rede, aprova mesmo identificador + mesmos dados e autor devolver o mesmo resultado, com reautorização, e outra tentativa informar “já anulado”?
10. Nos indicadores, prefere recebimentos brutos e anulações separados por data de evento, ou outro critério? Como apresentar os dois eventos em períodos distintos?
11. Após a anulação, onde o item deve aparecer: somente Histórico, ou também Recebimentos/Validades com filtro próprio “Anulados”?
12. Existe limite temporal desejado para anular um registro ainda sem uso? Quem confirma que alimento/etiquetas não foram usados fora do sistema?

## 9. Incrementos futuros — sujeitos a aceite e ordem de dependências

1. **Decisões:** responder às perguntas, registrar alternativas escolhidas após coordenação sem reservar D antecipadamente; revisar requisitos sanitários e D-080/#111/D-081.
2. **Banco em ambiente descartável:** modelo de evento, saldo, RLS, concorrência e replay; testes negativos antes/junto da implementação; migração com versão definida somente após dependências; sem deploy.
3. **Aplicação e interface:** gateway, recuperação, ficha/modal, estado de anulado e mensagens; testes Vitest e responsividade.
4. **Consulta e rastreabilidade:** QR/PDF, Validades, Histórico/CSV, métricas e regressões interáreas; testes E2E com dados fictícios.
5. **Integração e homologação:** resolver conflitos com os PRs aceitos quando estiverem integrados; executar gates completos, auditoria de segurança e aceite humano. Somente depois considerar migração e publicação por D-081 com autorização específica.
