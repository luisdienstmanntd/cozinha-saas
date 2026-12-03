# Roteiro de homologação funcional da D-080 (corrigir cadastro de produto)

Executado por luis em 02/12/2026 (resultado abaixo), no site publicado (https://cozinha-saas.pages.dev), **só com dados fictícios** e as empresas de teste (`CozziGo Teste A` e `CozziGo Teste B`). Nada aqui toca o banco por SQL, workflow ou tag: a migração `20261129000000` já está aplicada e **não deve ser reaplicada**. Não use nome, foto ou texto de cliente real; este repositório é público. Os resultados abaixo são preenchidos por quem executa; este roteiro **não declara conformidade sanitária**.

## Contas e dados

| Papel | Conta (fictícia) | Uso |
| --- | --- | --- |
| Proprietário | proprietário da Teste A | corrige, arquiva e reativa |
| Colaborador | colaborador da Teste A | não deve ver Cadastros |
| Outra empresa | proprietário da Teste B | não deve ver nem alterar nada da Teste A |

Nomes de apoio (todos fictícios): produto `HOM Arroz tipo 1` (kg), segundo produto `HOM Feijão` (kg), preparação `HOM Molho base` (kg). Anote o código curto e o endereço de um QR do lote para o passo 4.

## Passos

| # | Ação (conta) | Resultado esperado | OK? / obs. |
| --- | --- | --- | --- |
| 1 | Proprietário: Cadastros > Produtos, cadastrar `HOM Arroz tipo 1` e `HOM Feijão`; Receber 5 kg de arroz e baixar a etiqueta | Lote criado, etiqueta com QR e nome `HOM Arroz tipo 1`; guarde o arquivo | |
| 2 | Corrigir nome do arroz para `HOM Arroz parboilizado` | Aviso de que o nome novo aparece nas telas, no histórico e nas próximas etiquetas; nome gravado | |
| 3 | Tentar nome vazio, nome com 121 caracteres e nome igual ao do feijão com outras maiúsculas | Vazio e 121 recusados antes de gravar; duplicado volta com a mensagem do banco **sem perder o texto digitado** | |
| 4 | Abrir o QR/endereço do lote guardado no passo 1; conferir Painel e Histórico | Recipiente abre com o nome **novo**; saldo e validade iguais; Histórico mostra "Alteração do produto: nome" com anterior e novo. A etiqueta **já baixada** continua com o nome antigo (esperado) | |
| 5 | Arquivar o arroz | Pede confirmação (some de Receber/Produção, não aceita lote novo, saldo/etiqueta/QR/histórico não mudam); some da lista; aparece "Mostrar arquivados (n)" com " — arquivado" | |
| 6 | Com o arroz arquivado: tentar Receber; consumir 1 kg do lote existente; abrir o QR | Receber e Produção não oferecem o item; consumo, descarte, manipulação e mudança de local do que já existe continuam funcionando; QR abre | |
| 7 | Duas abas: arquivar numa, tentar receber na outra | Mensagem explicando que o produto foi arquivado e não aceita recebimento novo; nada gravado | |
| 8 | Preparação `HOM Molho base`: produzir, corrigir nome, arquivar, tentar produzir | Mesmo comportamento: arquivada não produz; lote já produzido segue utilizável | |
| 9 | Reativar o arroz (e o molho) | Sem confirmação; voltam às listas; Receber/Produção voltam a funcionar; Histórico mostra "Alteração do produto: situação" (Ativo/Arquivado) nas duas mudanças | |
| 10 | Colaborador: entrar | Não existe a área Cadastros nem os botões Corrigir nome/Arquivar | |
| 11 | Proprietário da Teste B: entrar | Não vê produtos nem histórico da Teste A | |
| 12 | Celular (cerca de 390 px) e tablet: repetir 2, 5 e 9 | Botões acessíveis, barra inferior sem sobrepor, sem rolagem lateral | |
| 13 | Histórico: exportar CSV após a correção de nome | CSV traz o nome atual; arquivos exportados antes mantêm o nome antigo (esperado) | |

## O que NÃO deve acontecer

- Nenhum lote, recipiente, saldo, QR ou registro de histórico some ou muda ao arquivar ou renomear.
- Colaborador, outra empresa ou pessoa sem sessão nunca consegue renomear ou arquivar.
- Unidade de medida, tipo (produto/preparação) e conservação não são editáveis.

## Resultado da homologação (02/12/2026)

Executada por luis no aplicativo publicado, com contas e dados fictícios. **Resultado: aprovada; luis deu o aceite definitivo da D-080.** O registro separa duas origens de evidência. As capturas de tela **não estão neste repositório** (público; podem conter e-mails, identificadores ou dados de fornecedores) e quem escreve este registro não as viu: ele reproduz o relato de luis.

| Origem da evidência | O que cobre | Passos do roteiro |
| --- | --- | --- |
| **Demonstrado por capturas de tela e relatos** (acompanhado pelo ChatGPT durante os testes) | cadastro, recebimento, produção, correção de nomes, arquivamento, reativação, duplicidade de nome, conservação de saldo, etiquetas, histórico, ocorrências, permissões do colaborador, proteção das rotas e isolamento entre empresas na interface; o teste de duas abas confirmou a **recusa de recebimento de produto arquivado** | 1 a 11 (mapeamento aproximado pelos assuntos citados) |
| **Confirmado por luis, sem captura citada** | "a conclusão dos testes restantes" do roteiro, em bloco, sem lista por passo | o que não consta na linha acima (por exemplo 12 e 13: celular/tablet e CSV) e qualquer detalhe não itemizado |

O que **não** foi dito e não se deve inferir: que cada passo tenha captura própria; que haja homologação de impressão física de etiqueta ou leitura de QR em papel (pendência do piloto); que o piloto, a conformidade sanitária ou a recuperação completa de um projeto Supabase estejam homologados.

Melhorias observadas na homologação, **não implementadas** (estão em `BACKLOG.md`): alinhar os botões Corrigir nome e Arquivar na lista de produtos; melhorar a distribuição dos textos nas etiquetas; fluxo de convite de colaborador por e-mail.

## Registro do resultado


Preencha a coluna "OK? / obs." e registre em `docs/ia-tarefas/corrigir-cadastro-produto.md` (checkpoint) e na decisão D-080. Falha em qualquer linha: **pare**, anote o passo, a conta e a mensagem, e não corrija dados à mão no banco. A reversão da migração só é considerada antes de uso real e exige autorização própria de luis (bloco "Reversão" no fim do SQL).
