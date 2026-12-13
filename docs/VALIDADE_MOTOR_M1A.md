# Motor de validade, M1a: parte aditiva (D-085)

**Situação (12/12/2026, UTC):** M1a do [planejamento do motor](PLANO_MOTOR_VALIDADE.md), autorizada por luis em 12/12/2026 (cartão de decisão da thread "Definir próximo passo do desenvolvimento"). PR rascunho, **sem merge, sem deploy, sem migração no hospedado**. O motor **não está ativo**: nenhuma operação está pronta no catálogo, nenhum fluxo lê o que esta fatia cria e nenhum prazo, regra, categoria ou ativação é inserido. Não declara conformidade sanitária. A D-085 só entra em `DECISOES.md` quando a fatia for aceita.

Migração: `supabase/migrations/20261212000000_expiry_engine_additive.sql` (reversível antes de uso: bloco "Reversão" no fim do arquivo).

## 1. O que entra

| Item | O que é | Quem usa hoje |
| --- | --- | --- |
| `containers.expires_at`, `first_opened_at`, `expiry_calc_id` | colunas **anuláveis e aditivas** (sem preenchimento retroativo; `containers` segue append-only) | ninguém grava; só o gatilho de coerência lê |
| `expiry_calculations`, `expiry_calculation_items` | histórico append-only: um cálculo por operação, um item por recipiente; o banco recusa prazo final além do calculado e além da origem | ninguém grava (as fatias M2 e M3 gravarão) |
| `expiry_engine_activations` | histórico append-only de ligar e desligar (chave geral da unidade e por operação) | só `set_expiry_engine_activation` |
| `private.local_day_end`, `private.container_deadline` (duas formas), `private.expiry_date_of` | **única definição** de "até quando vale" e a projeção para `expiry_date` | só testes e `compute_expiry` |
| `private.compute_expiry` | cálculo puro (só leitura): resolução, tipo, modo, teto da origem, limite do fabricante | só `preview_expiry` e testes |
| `public.preview_expiry` | prévia com comprovante; só leitura, qualquer membro ativo | ainda sem tela |
| `private.expiry_engine_operation_status` | catálogo escrito **só por migração**; as quatro operações estão `not_implemented` | `expiry_engine_state` |
| `private.expiry_engine_state`, `public.get_expiry_engine`, `public.set_expiry_engine_activation` | estado efetivo (chave geral + operação + catálogo `ready`) e ativação pelo proprietário | ligar uma operação não pronta é **recusado pelo banco** |
| `private.lock_expiry_target_exclusive`, `private.lock_expiry_candidates` e a mesma chave em `create_expiry_rule` e `release_expiry_rule_version` | bloqueio consultivo do §3.7 (criação e liberação tomam o exclusivo do alvo; o registro tomará o compartilhado das três chaves candidatas) | só as duas funções da D-084 e o teste de concorrência |

Nenhuma função de recebimento, produção, manipulação, consumo, listagem, resumo, `find_operation`, saldo ou `pilot_metrics` foi alterada. As únicas funções existentes recriadas são `create_expiry_rule` e `release_expiry_rule_version` (D-084), **inteiras** (nunca por substituição de texto), só com o bloqueio consultivo acrescentado; mais `assert_history_protected` e `reset_test_environment`, que ganharam as tabelas novas nas listas (mesma técnica da D-084, com conferência de que o texto mudou).

## 2. Achado: a fórmula do prazo do plano falha em 54 casos

O plano (§3.1) define `((expiry_date + 1)::timestamp at time zone fuso)`. Isso reproduz o legado em todos os fusos **exceto** quando a meia-noite local se **repete** (fim do horário de verão à meia-noite): o PostgreSQL devolve a **segunda** ocorrência da meia-noite e o recipiente valeria **1 hora a mais** que no legado. Varredura de 2017 a 2026 em todos os fusos do banco: **54 combinações (zona, dia)** falham (America/Havana, Atlantic/Azores, America/Scoresbysund, Asia/Amman, Asia/Gaza, Asia/Hebron), por exemplo Havana em 02/11/2024 (prazo certo 04:00Z, fórmula direta 05:00Z).

Correção (`private.local_day_end`): o prazo é o **primeiro instante cuja data local já é a seguinte**; caminho rápido (uma conversão a mais) quando a meia-noite não se repete e busca binária exata, só no caso raro. Casos que já saíam certos e continuam: meia-noite **inexistente** (America/Sao_Paulo 2018, America/Asuncion, America/Havana na primavera, Pacific/Apia 2011) e hora repetida às 23h (America/Sao_Paulo 2019). Prova: 4163 dias de transição em 232 fusos, no prazo já venceu e um microssegundo antes ainda vale; grade de 1 minuto (3 h antes a 3 h depois) nos casos nomeados pela revisão de 08/12/2026. A projeção `expiry_date = data local de (prazo − 1 µs)` foi testada nos limites `23:59:59,999999`, `00:00:00` e `00:00:00,000001`.

## 3. Desvio consciente do plano (decisão de luis pedida)

O plano §3.5 prevê a chave geral como coluna `establishment_settings.expiry_engine_enabled`. Esta fatia **não** a cria: a chave geral é a última linha (`operation_kind` nulo) do histórico `expiry_engine_activations`. Motivo: evitar tocar `set_establishment_settings`, `establishment_settings_of` e a auditoria da unidade, que os fluxos de produção usam (o plano diz que a M1a não altera função existente). Efeito idêntico para o motor (a chave continua por unidade, desligada por padrão, auditada e append-only). Se luis preferir a coluna, é uma migração pequena e independente.

## 4. Decisões de projeto dentro do plano

- `compute_expiry` **não consulta a ativação**: devolve sempre o cálculo; o estado do motor vem de `expiry_engine_state`. A escrita das fatias futuras só usa o resultado quando o estado é `on`. Assim todo o cálculo é testável com o motor desligado.
- Recusas de negócio voltam como `{"ok": false, "code": ...}` (`manufacturer_limit_required`, `manufacturer_limit_out_of_range`, `source_expired`, `exceeds_source`, `cannot_extend`, `shortening_reason_required`, `informed_not_allowed`, `informed_before_basis`, `basis_in_future`); argumento inválido levanta erro (`22023`) e referência de outra empresa ou unidade levanta `23503`.
- Tipo e modo separados: `fixed_duration` respeita o limite do fabricante quando informado; `follow_manufacturer` sem o prazo é recusado, **sem** cair em outra regra; `manual_reference` não calcula; `confirm` aceita confirmar ou **encurtar com justificativa**, nunca alongar; `mandatory` não aceita validade informada.
- O comprovante da prévia guarda regra, versão, origem da resolução, categoria lida, hora-base, prazo final, teto, estado e versão da ativação; `expiry_proof_matches` compara tudo (menos `decided_at`). O registro das fatias futuras recalcula e recusa com `expiry_preview_stale` se algo diferir.
- Liberar ou criar regra em paralelo com um registro: ou a regra é confirmada antes (e o registro a enxerga) ou depois (e a vigência futura não vale o `decided_at`); provado com duas sessões reais.

## 5. Testes

- `supabase/tests/expiry_engine_m1a.test.sql` (179 verificações): equivalência do prazo nos fusos, resolução, vigência no instante exato, 48 h = 2 dias, limite do fabricante, teto da origem por instante, `manufacturer_limit_required` sem alternativa, matriz tipo × modo, centenas de combinações em que o prazo final nunca passa da origem nem do calculado, prévia só leitura, comprovante, ativação (motor continua desligado), isolamento entre empresas, permissões, cálculos e itens (restrições e append-only).
- `tests/integration/expiry-engine-concurrency.test.mjs`: duas sessões reais (registro × criação, registro × liberação, dois registros, alvos diferentes). **Verificado por mutação:** com o bloqueio exclusivo trocado por nada, os dois primeiros testes falham; restaurado, passam.
- Guardas existentes **atualizadas de propósito** (cada uma passou a registrar o novo estado, sem enfraquecer o que já provava): `expiry_legacy_regression.test.sql` (as 11 funções de fluxo e leitura seguem exatamente as da M0; as 3 novas leitoras estão listadas; 3 tabelas, 3 colunas e o catálogo todo `not_implemented`), `expiry_rules.test.sql`, `hosted_provisioning.test.sql` (listas do reset), `rls_set_based.test.sql` (2 políticas de leitura), `tests/ci/validate-isolation.test.mjs`.
- `scripts/hosted/validate-isolation.mjs`: conferência do motor (leitura da empresa alheia devolve 0 linhas, ativações negam leitura direta, função recusa a empresa alheia) com a declaração `--esquema-anterior-d085`, como na D-084. **Enquanto a migração não estiver aplicada no hospedado, rode com `--esquema-anterior-d085`.** Não há tentativa de escrita nas tabelas novas (negação provada por pgTAP).

## 6. Fora desta fatia

Religar leitores (`list_containers`, `container_expiry_summary`, `find_operation`, saldo, `pilot_metrics`): M1b, só depois de combinar a ordem com a Fatia E (#112). Gravar cálculos e itens, `expires_at`, `first_opened_at`: M2 e M3. Tela, etiqueta e QR com hora: M2. Ativar qualquer operação (`ready` no catálogo): migração da fatia que a termina. Aplicação no hospedado: só pelo fluxo D-081, com autorização de luis.
