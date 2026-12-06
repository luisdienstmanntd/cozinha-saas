# Validade automática: leitura da RDC 216/2004 para o planejamento

> **Atualização (06/12/2026):** acrescentada a [Portaria SES/RS 799/2023](#6-portaria-sesrs-nº-7992023-indicada-por-luis-em-06122026) (§6), com a distinção entre industrializado aberto e preparado pelo estabelecimento. As decisões vigentes estão em [PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md](PLANO_VALIDADE_AUTOMATICA_PRIMEIRA_FATIA.md). Onde a §3 diz "para discussão", P12 já está decidida e P13 foi decidida na forma (a) pela primeira versão.
>
> **Situação (06/12/2026, texto original):** documento de **planejamento**, no PR rascunho #117. Lista quais itens da RDC 216/2004 (Anvisa, boas práticas para serviços de alimentação), enviada por luis em 06/12/2026, tocam o motor de validade e as decisões P0 a P11. **Não é avaliação de conformidade** do CozziGo nem de nenhum estabelecimento, e não substitui a responsável técnica (Q10 continua pendente). Os itens são **parafraseados e citados pelo número**, sem reprodução do texto. Nada aqui vira regra, valor padrão ou sugestão no sistema.

Complementa o [plano](PLANO_VALIDADE_AUTOMATICA.md) e as [decisões P0–P11](PLANO_VALIDADE_AUTOMATICA_DECISOES.md).

## 1. Conclusão em uma frase

A RDC define **condições e exigências de identificação**, e traz **um único prazo numérico** relacionado à validade de alimento preparado refrigerado (item 4.8.17). Ela também permite que estados e municípios a complementem (art. 2º). Isso **reforça** o desenho proposto: os prazos são regras do estabelecimento, cadastradas e liberadas por quem responde tecnicamente, com referência ao documento técnico (POP ou manual). O sistema não deve trazer prazos prontos.

## 2. Itens que tocam a validade

| Item | Assunto (paráfrase) | Como o sistema trata hoje | Efeito no planejamento | Decisões |
|---|---|---|---|---|
| Art. 2º | A resolução pode ser complementada por normas estaduais, distrital e municipais | Nada no sistema cita norma (teste 16) | Prazos e condições variam por local: **regras por estabelecimento**, nunca prazos de fábrica no produto. Reforça a rejeição do "prazo genérico do sistema" | P0, P4, R1 |
| 4.7.3 | Na recepção, conferir integridade e temperatura dos insumos que exigem conservação especial | Recebimento com conservação e temperatura medida, sem classificar (D-027, D-041) | Nenhuma mudança: a validade do fabricante continua informada no recebimento | — |
| 4.7.4 | Lote com validade vencida é devolvido ou identificado e separado | Consumo de vencido recusado; só descarte (D-048) | Nenhuma mudança. Com hora na validade, "vencido" passa a ser por instante (plano §7.4) | P8, P11 |
| 4.7.5 | Uso respeita a validade; para itens dispensados de validade, vale a ordem de entrada | Lista ordenada por validade; não há ordem de entrada para itens sem validade do fabricante | Pergunta técnica T7 (itens sem validade do fabricante) ganha contexto: pode ser regra de recebimento **ou** ordenação por entrada. Decisão separada | T7 |
| 4.8.6 | Insumo aberto e não usado por inteiro é identificado com designação, data de fracionamento e validade após abertura | Etiqueta de produto aberto/fracionado com esses campos (D-044); validade digitada | É exatamente o evento **abertura** do motor. O sistema já tem os três campos; o motor só passa a calcular a validade quando houver regra liberada | P0, P2, P8 |
| 4.8.12–4.8.13 | Descongelar antes da cocção, sob refrigeração abaixo de 5 °C ou em micro-ondas com cocção imediata | Não há operação de descongelar | Descongelamento tem **método e condição**, não só prazo. A operação proposta (P7) registra a condição resultante; o método (refrigeração ou micro-ondas seguido de cocção) pode ser um campo da operação. O horário-base do descongelamento é técnico (T3, T4) | P7, T3, T4 |
| 4.8.14 | O descongelado fica refrigerado se não for usado logo e **não é recongelado** | Não modelado | Apoia a proposta de P7: **recongelar descongelado é recusado** (não só "sem regra"). Passa a ser candidato a **bloqueio fixo**, sem configuração, a confirmar com luis e a RT | P7, T4 |
| 4.8.15 | Conservação a quente acima de 60 °C por até 6 horas; antes de refrigerar ou congelar, o preparado passa pelo resfriamento | Não há estado "mantido a quente"; a conservação só tem ambiente, refrigerado e congelado | **Lacuna nova**: a manutenção a quente (balcão térmico, buffet, pass) tem prazo em horas e não cabe nas três condições atuais. Ver P12 abaixo | P12 (nova), P1 |
| 4.8.16 | Resfriamento do preparado de 60 °C a 10 °C em até 2 horas, depois guarda abaixo de 5 °C ou congelado a −18 °C ou menos | Temperatura opcional de fim de resfriamento registrada, sem classificar (D-058) | Relaciona-se ao **horário-base da produção** (T3; luis definiu "fim do preparo / início do resfriamento"). Não é prazo de validade; o sistema continua sem classificar temperatura | T3, P3 |
| 4.8.17 | Prazo máximo de consumo do preparado refrigerado a 4 °C ou menos; entre 4 °C e 5 °C, prazo reduzido | Validade da produção digitada, sem limite | Único prazo numérico. **Não vira valor padrão** (D-004, R1): só entra se o estabelecimento cadastrar a regra, com referência técnica. Mostra também que a **temperatura da guarda muda o prazo**, e o sistema só conhece "refrigerado". Ver P13 abaixo | P0, P1, P13 (nova), T1 |
| 4.8.18, 4.9.1 | Preparado guardado refrigerado ou congelado é identificado com designação, data de preparo e validade; temperatura de armazenamento monitorada e registrada | Etiqueta "Preparação própria" com esses campos (D-053); temperatura de equipamento fora do sistema | Etiqueta já atende os campos citados; com hora, a validade ganha hora (P8). Registro de temperatura de equipamento segue fora do escopo (backlog) | P8 |
| 4.11.1–4.11.2 | Manual de Boas Práticas e POPs, com responsáveis, datados e assinados pelo responsável do estabelecimento | Não há referência a documento técnico | Apoia P10: a liberação de uma regra **com referência ao documento técnico** (ex.: "POP de armazenamento, revisão 2") e nome de quem responde por ele | P10, T8 |
| 4.11.3 | Registros mantidos por no mínimo 30 dias a partir do preparo | Histórico append-only, sem prazo de retenção definido (pendência pré-piloto) | Regras, versões, liberações e cálculos ficam pelo menos enquanto houver recipiente que os referencie; retenção continua decisão própria | P10, P11 |

## 3. Novas questões que a leitura levanta (para discussão)

Nenhuma é decidida aqui.

- **P12 — Manutenção a quente.** *(Decidida por luis em 05/12/2026: só ambiente, refrigerado e congelado.)* Hoje a conservação tem só ambiente, refrigerado e congelado. A RDC trata a manutenção a quente como condição com prazo em horas (4.8.15), comum em restaurantes, bufês, padarias com balcão térmico e bares com cozinha. Alternativas: (a) quarta condição "quente" para regras e operação; (b) deixar fora da validade e tratar como controle de exposição, sem etiqueta; (c) adiar. Recomendação para discussão: **(c) adiar**, porque mexe na conservação de recebimento, locais e telas, e não é necessária para a primeira fatia; registrar como etapa própria. Decisão de produto (luis), com prazo e condições pela RT.
- **P13 — Faixa de temperatura da guarda.** O item 4.8.17 mostra que o prazo pode depender da temperatura de guarda (até 4 °C ou entre 4 °C e 5 °C), e o sistema só sabe "refrigerado". Alternativas: (a) a regra é sempre definida para a condição como o estabelecimento a pratica (a RT escolhe o prazo considerando os equipamentos dele); (b) o local de armazenamento ganha uma faixa de temperatura e a regra pode variar por faixa; (c) a pessoa informa a faixa na operação. Recomendação para discussão: **(a) na primeira versão**, deixando explícito na tela de regras que o prazo deve corresponder à forma real de guarda; (b) como evolução, junto com o registro de temperatura de equipamentos. Decisão mista: o desenho é de luis; se a faixa importa, é da RT.

## 4. O que muda nas recomendações P0–P11

- **P0, P4:** reforçadas. A norma pode ser complementada localmente e só traz um prazo numérico; "prazo genérico do sistema" continua rejeitado.
- **P7:** reforçada e mais estrita: recongelar o descongelado passa a ser candidato a **bloqueio fixo**, sem configuração; o método de descongelamento pode ser um campo da operação.
- **P10:** reforçada: a referência ao documento técnico (POP ou manual) é o elo natural com o que a RDC pede.
- **P1, P13:** a regra é por condição de guarda; se a faixa de temperatura importar, entra como evolução.
- **P8:** os campos mínimos de identificação já existem nas etiquetas; a hora é acréscimo.
- **Demais (P2, P3, P5, P6, P9, P11):** sem mudança.

## 5. Limites desta leitura

- Só a RDC 216/2004 enviada foi lida. Normas estaduais e municipais (art. 2º), outras resoluções e orientações de fabricantes não foram consultadas.
- Nada aqui afirma que o CozziGo ou um estabelecimento atende à resolução. A interface continua proibida de citar norma ou órgão (teste 16).
- Prazos e condições de cada estabelecimento seguem com a responsável técnica (T1–T10).

## 6. Portaria SES/RS nº 799/2023 (indicada por luis em 06/12/2026)

Segunda fonte, **estadual**, lida em 06/12/2026 a pedido de luis (indicada após revisão independente). Itens parafraseados, citados pelo número. Não é avaliação de conformidade, não vale para outros estados e a leitura continua sujeita à responsável técnica (RT). Na numeração da portaria, o item 10.09 é o mesmo que costuma aparecer como 10.9 em outras versões.

| Item | Assunto (paráfrase) | Efeito no planejamento |
|---|---|---|
| 9.8 | Matéria-prima sem condição especial de conservação na rotulagem, usada só em parte: se fica na embalagem original, deve ser bem fechada, com as informações de procedência; se sai dela, vai a recipiente próprio para alimento com as informações obrigatórias da embalagem | A norma **não fixa prazo** aqui. Seco aberto não ganha prazo legal por este item |
| 9.9 | Matéria-prima que exige conservação especial na rotulagem, ou que se altera depois de aberta: mantém procedência, **data de abertura** e o **prazo de validade após aberto indicado pelo fabricante** | Base da regra P15 (respeitar a validade do fabricante após aberto). O prazo é do fabricante, não do estabelecimento nem da portaria |
| 10.09 | Pré-preparado e preparado: recipiente fechado ou coberto, refrigerado a 5 °C ou menos, **por até 3 dias**, identificado com designação, data de pré-preparo ou preparo e validade | Os 3 dias valem para **pré-preparados e preparados pelo estabelecimento**, com condição de temperatura. **Não se estendem sozinhos** a alimento industrializado aberto |
| 10.10 | Pré-preparado e preparado congelado: a −18 °C ou menos, **por até 90 dias** | Mesma distinção: o teto de 90 dias é de preparação própria congelada, com a condição de temperatura |
| 10.11 | Descongelado: mantido refrigerado, usado de imediato e **não recongelado** | Reforça o bloqueio fixo de recongelar descongelado (P7) |

### O que isso muda para os prazos informados por luis

- **Industrializado aberto** (refrigerado, seco, congelado, pastoso): a base normativa lida é a **validade após aberto indicada pelo fabricante** (9.9). Um prazo fixo de 3 ou 90 dias para esse grupo **não** decorre da portaria; só vale como regra mais curta cadastrada pelo estabelecimento e liberada pela RT, nunca acima do que o fabricante indica.
- **Preparado ou pré-preparado pelo estabelecimento**: 3 dias refrigerado e 90 dias congelado têm base nos itens 10.09 e 10.10, **com as condições de temperatura** (5 °C ou menos; −18 °C ou menos). O sistema ainda não registra temperatura de equipamento (P13), então a RT define o prazo sabendo disso.
- **30 dias para seco aberto**: **não consta** nos itens lidos e **não deve ser apresentado como prazo legal universal**. É um valor informado para o piloto e precisa de validação técnica da RT antes da liberação.
- O mapa fica em três grupos de regra: industrializado aberto, pré-preparado ou preparado pelo estabelecimento, e produto sem rótulo de conservação especial. A modelagem está em [Decisões](PLANO_VALIDADE_AUTOMATICA_DECISOES.md).
- Nenhum desses valores entra em código, seed ou migração.
