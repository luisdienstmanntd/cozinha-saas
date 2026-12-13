# Inventário de validade (D-085, M0)

**Situação (08/12/2026, UTC):** M0 do [planejamento do motor](PLANO_MOTOR_VALIDADE.md), autorizada por luis em 08/12/2026. **Só inventário e testes de regressão; nenhum código funcional foi alterado.** O motor não existe e não está ativado. Gerado a partir do banco local descartável (`supabase db reset` da `main` `95a3524`) e do código em `src/`. Sem acesso ao banco hospedado.

## 1. Semântica atual (o que os testes fixam)

- A validade é uma **data** (`expiry_date`), com "vale até o fim do dia" no fuso da unidade (D-048): **vencido** quando `expiry_date < (now() at time zone fuso)::date`. Não existe validade com hora, `expires_at`, regra lida por fluxo nem cálculo automático.
- Equivale a "vence no instante `((expiry_date + 1)::timestamp at time zone fuso)`, exclusivo". A propriedade foi verificada em dez fusos, inclusive com salto de horário de verão, `+14h` e `-11h` (`expiry_legacy_regression.test.sql`).
- Teto: derivado nunca passa da validade da origem, comparado **por data** (restrição `container_handlings_expiry_not_after_source_check` e verificação em `handle_container`). Recebido: `original` (igual ao do fabricante) ou `responsible` (menor ou igual).
- Os recipientes e os lotes são append-only; `containers.expiry_date` e a FK `(id, expiry_date)` prendem a herança.

## 2. Banco: funções que leem a validade do legado (11)

| Função                                                                          | O que faz com a validade                                                                                                                                                                                                                  | Muda com o motor?                     |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `private.receive_batch_core` (via `receive_batch`)                              | Grava `expiry_date`, `expiry_origin`, `original_expiry_date` do lote; reenvio compara os campos (23505 se diferem)                                                                                                                        | Não (D8: recebimento segue informado) |
| `private.register_production` (via `register_production`)                       | Exige `expiry_date` informada; recusa anterior à data da produção e à data do registro; reenvio compara                                                                                                                                   | M2                                    |
| `private.handle_container` (via `handle_container`)                             | Recusa origem vencida na data da manipulação; recusa validade acima da origem (por data) e anterior a `greatest(data da manipulação, hoje)`; porção de preparação igual à origem quando a regra é `equal`; grava a validade nos derivados | M3 (coordenar com a Fatia E)          |
| `private.apply_stock_exit` (via `record_movement`, `record_container_movement`) | Recusa **consumo** de recipiente vencido (data local da unidade do recipiente); **descarte** e anulação continuam permitidos                                                                                                              | Leitor (M1b)                          |
| `private.prepare_container`, `private.init_container_balance`                   | Copiam `expiry_date` do lote/derivado para o recipiente e o saldo (gatilhos)                                                                                                                                                              | M1a/M1b                               |
| `private.container_balance_problems`, `private.stock_conservation_problems`     | Verificações de consistência: `container_balances.expiry_date = containers.expiry_date`, validade do derivado e da origem                                                                                                                 | M1b                                   |
| `public.list_containers`                                                        | Ordena e pagina por `(expiry_date, container_id)`; devolve `expiry_date`, `expiry_origin`                                                                                                                                                 | Leitor (M1b; **Fatia E**)             |
| `public.container_expiry_summary`                                               | Conta vencidos (`<`), hoje (`=`), amanhã (`=+1`), depois (`>+1`) contra a data de referência recebida                                                                                                                                     | Leitor (M1b; **Fatia E**)             |
| `public.pilot_metrics`                                                          | Conta manipulações com validade igual ou menor que a origem e recipientes vencidos com saldo (data local)                                                                                                                                 | Leitor (M1b)                          |

Não leem validade (confirmado pela busca no corpo): `find_operation`, `private.container_balance`, `private.guard_container_balances`, `void_*`, as funções de regras da D-084. As funções públicas `receive_batch`, `register_production` e `handle_container` só delegam às privadas.

Índices e restrições por data: `containers_id_expiry_key`, `containers_handling_expiry_fk`, `containers_expiry_date_check`, `container_handlings_id_expiry_key`, `container_handlings_source_expiry_fk`, `container_handlings_expiry_not_after_source_check`, `container_balances_live_idx`, `container_balances_scope_expiry_idx`, `containers_handling_expiry_idx`, `container_handlings_source_expiry_idx`.

## 3. Interface e etiquetas (`src/`, arquivos que leem validade)

| Área                | Arquivos                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Estado e filtro     | `batches/domain/expiryStatus.ts` (`getExpiryStatus`, `localCivilDate`: vencido/hoje/amanhã/depois pela data civil do fuso), `batches/domain/expiryFilter.ts`                                                 |
| Lotes e recipientes | `batches/domain/batch.ts`, `batches/domain/container.ts`, `batches/data/supabaseBatches.ts`, `batches/data/supabaseContainers.ts`, `batches/components/BatchPanel.tsx`                                       |
| Manipulação         | `handling/domain/handling.ts`, `handling/domain/family.ts`, `handling/data/supabaseHandling.ts`, `handling/components/HandlingForm.tsx`                                                                      |
| Produção            | `production/domain/production.ts`, `production/data/supabaseProduction.ts`, `production/components/ProductionPanel.tsx`                                                                                      |
| Etiquetas e QR      | `labels/domain/label.ts`, `labels/application/labelContent.ts`, `labels/data/supabaseLabels.ts`, `labels/components/LabelDirectory.tsx`, `labels/components/LabelView.tsx` (a etiqueta mostra **só a data**) |
| Painéis e histórico | `overview/components/OperationsOverview.tsx`, `history/data/supabaseHistory.ts`, `pending/application/trackGateways.ts`                                                                                      |

Apoio de teste (não é fluxo): `test/fakeContainers.ts`. Os caminhos acima são relativos a `src/features/`; a guarda `tests/ci/expiry-inventory.test.mjs` varre **todo `src/`** (arquivos que não são de teste) e exige que esta lista e o código coincidam.

## 4. Testes de regressão (o que fixa o comportamento atual)

| Comportamento                                                                                                                                                             | Onde                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Consumo recusado no vencido, aceito no dia, descarte permitido, fusos de 25 h de diferença                                                                                | `expired_consumption.test.sql`                                                          |
| Origem vencida, teto da origem, anterior à data da manipulação e do registro (`handle_container`)                                                                         | `container_handling.test.sql`                                                           |
| Anterior à data da produção e do registro (`register_production`); porção igual/menor                                                                                     | `production.test.sql`, `production_portioning.test.sql`, `production_settings.test.sql` |
| Filtros, ordem e contagens por validade                                                                                                                                   | `list_containers.test.sql`, `pilot_metrics.test.sql`, `container_balance.test.sql`      |
| Regras da D-084 sem efeito nos fluxos (T-NAO-EFEITO)                                                                                                                      | `expiry_rules.test.sql`                                                                 |
| **Novo (M0):** inventário (funções, colunas, restrições), motor ausente, fórmula do limite do dia em 10 fusos, instantes exatos de meia-noite                             | `expiry_legacy_regression.test.sql`                                                     |
| **Novo (M0):** ordem total `(expiry_date, id)` com datas iguais, paginação sem repetir nem pular, baldes do resumo, consumo no dia e no dia seguinte, descarte do vencido | `expiry_legacy_order.test.sql`                                                          |
| Estado de validade e filtros na tela                                                                                                                                      | `expiryStatus.test.ts`, `expiryFilter.test.ts`                                          |
| **Novo (M0):** arquivos de `src/` que leem validade coincidem com o inventário                                                                                            | `tests/ci/expiry-inventory.test.mjs`                                                    |

## 5. Lacunas conhecidas (sem teste novo na M0, de propósito)

- O limite exato **no instante** da meia-noite não pode ser exercitado em pgTAP (`now()` fixo na transação); fica caracterizado por fórmula e instantes literais, e o comportamento por fusos de 25 h de diferença.
- Desempate e paginação com validade **com hora** não existem ainda; entram na M1b.
- Datas literais antigas em `batches`, `history_append_only`, `list_containers`, `movements`, `security_guard` e `timezone_audit` (backlog preventivo do painel) não foram tocadas.

## 6. Acréscimo da M1a (12/12/2026)

A M1a ([VALIDADE_MOTOR_M1A.md](VALIDADE_MOTOR_M1A.md)) **não alterou** nenhuma das 11 funções do §2 nem os arquivos de interface do §3. Acrescentou 3 funções do motor que leem as colunas de validade (`private.container_deadline`, `private.compute_expiry`, `private.check_container_expires_at`), `containers.expires_at`, `containers.first_opened_at`, `containers.expiry_calc_id` e a FK `containers_expiry_calc_fk`. A guarda `expiry_legacy_regression.test.sql` registra as duas listas separadas: as 11 do legado seguem exatamente as da M0.
