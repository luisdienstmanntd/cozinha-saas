# Roteiro de homologação funcional da D-082 (categorias, cartões e fornecedores)

**Situação:** aplicação técnica das migrações **concluída** em 03/12/2026 ([execução 47103333366](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47103333366)), correção do Histórico ([#125](https://github.com/luisdienstmanntd/cozinha-saas/pull/125)) integrada (`main` `b4e1a83`) e **D-082 funcionalmente aceita por luis**, com as ressalvas do [Resultado](#resultado). O aceite não comprova cada subteste individualmente, não é homologação sanitária e não autoriza piloto comercial. O roteiro abaixo fica como foi proposto. Executar no site publicado (https://cozinha-saas.pages.dev), recarregando a página antes de começar, **só com dados fictícios** e as empresas de teste (`CozziGo Teste A` e `CozziGo Teste B`). Nada aqui usa SQL, workflow ou tag, e as migrações **não devem ser reaplicadas**. O repositório é público: não anexe capturas nem arquivos CSV com e-mails reais, identificadores ou dados de cliente. Este roteiro não declara conformidade sanitária.

## Contas e dados

Proprietário da Teste A (cadastra e altera), colaborador da Teste A (sem Cadastros) e proprietário da Teste B (não vê nada da Teste A). Dados: produtos `HOM82 Frango` (kg) e `HOM82 Arroz` (kg), preparação `HOM82 Molho` (kg), fornecedores `HOM82 Fornecedor Um` e `HOM82 Fornecedor Dois`, e-mail `contato@exemplo.test`, contato `(00) 00000-0000`. Os passos 6 e 9 usam os valores novos indicados neles, para o passo 12 poder conferir o antes e o depois. Se já existirem registros `HOM82` de uma tentativa anterior, troque o prefixo.

## Passos

| #   | Área e ação (conta: proprietário A, salvo indicação)                                                                                                                                                      | Resultado esperado                                                                                                                                | OK? / obs. |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Produtos: cadastrar `HOM82 Frango` com o cartão **Aves** e `HOM82 Arroz` sem categoria                                                                                                                    | "Produto cadastrado."; o frango aparece como Aves e o arroz como Sem categoria                                                                    |            |
| 2   | Produtos: na lista, trocar a categoria do arroz para **Grãos e massas**, recarregar a página                                                                                                              | "Categoria de HOM82 Arroz salva."; a categoria permanece após recarregar                                                                          |            |
| 3   | Produtos: tocar nos cartões de categoria; tocar de novo ou em **Ver todas as categorias**                                                                                                                 | A lista filtra, a contagem do cartão bate com a lista e o filtro é desfeito                                                                       |            |
| 4   | Produtos: voltar o arroz para **Sem categoria** e depois para Grãos e massas                                                                                                                              | Os cartões e as contagens acompanham                                                                                                              |            |
| 5   | Fornecedores: cadastrar `HOM82 Fornecedor Um` com e-mail e contato, e `HOM82 Fornecedor Dois` só com nome                                                                                                 | Os dois salvos; e-mail e contato aparecem no primeiro                                                                                             |            |
| 6   | Fornecedores: editar o Fornecedor Dois: nome `HOM82 Fornecedor Dois B`, e-mail `dois@exemplo.test`, contato `(00) 00000-0002`; depois tentar dar a ele o nome do Fornecedor Um                            | "Fornecedor atualizado."; nome duplicado é recusado sem perder o texto digitado                                                                   |            |
| 7   | Recebimentos: escolher categoria **Aves** > frango; usar **Voltar às categorias**; usar **Filtrar produtos**                                                                                              | O cartão preenche o campo Produto; a busca mostra os itens direto                                                                                 |            |
| 8   | Recebimentos: registrar 5 kg de frango do Fornecedor Um (dados fictícios) e conferir etiqueta e Painel                                                                                                    | Recebimento gravado; saldo, validade, etiqueta e QR como antes                                                                                    |            |
| 9   | Fornecedores: no Fornecedor Um, tentar mudar o nome; depois mudar só o e-mail para `um.novo@exemplo.test`                                                                                                 | Nome recusado ("deve ser preservado"); e-mail salvo                                                                                               |            |
| 10  | Fornecedores: excluir o Fornecedor Um; depois excluir o `HOM82 Fornecedor Dois B` (cancelar uma vez antes)                                                                                                | O Um não é excluído ("possui recebimentos"); o Dois B é excluído após confirmar                                                                   |            |
| 11  | Preparações próprias: cadastrar `HOM82 Molho` com **Molhos e caldos**; Produção: escolher pelo cartão e registrar                                                                                         | Preparação salva; produção registrada com o item escolhido. Com uma categoria só entre as preparações, a tela pula a etapa de categorias          |            |
| 12  | Histórico: deixar marcado o tipo **Cadastro e acesso**, período de 30 dias, e conferir as linhas da tabela "Passo 12" abaixo; buscar por `Fornecedor Dois B`; tocar em **Exportar CSV** e abrir o arquivo | Todas as linhas esperadas, com data e autor, em português e sem códigos internos nem JSON; a busca filtra; o CSV leva exatamente a lista mostrada |            |
| 13  | Colaborador A: entrar; abrir Recebimentos e Produção se tiver acesso                                                                                                                                      | Sem Cadastros (não define categoria, não edita nem exclui fornecedor) e sem Histórico                                                             |            |
| 14  | Proprietário B: entrar                                                                                                                                                                                    | Não vê produtos, fornecedores nem histórico da Teste A                                                                                            |            |
| 15  | Celular (cerca de 390 px) e tablet: repetir 2, 3, 6, 7 e 11                                                                                                                                               | Cartões legíveis e tocáveis, diálogos utilizáveis, sem rolagem lateral nem barra inferior sobrepondo                                              |            |

## Passo 12: o que o Histórico deve mostrar

| Origem       | Título do registro                               | Produto ou detalhe esperado                                                                                   | OK? |
| ------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | --- |
| Passo 1      | Alteração do produto: categoria                  | `HOM82 Frango`: Sem categoria → Aves                                                                          |     |
| Passos 2 e 4 | Alteração do produto: categoria (três registros) | `HOM82 Arroz`: Sem categoria → Grãos e massas; Grãos e massas → Sem categoria; Sem categoria → Grãos e massas |     |
| Passo 11     | Alteração do produto: categoria                  | `HOM82 Molho`: Sem categoria → Molhos e caldos                                                                |     |
| Passo 6      | Alteração do fornecedor: nome                    | Fornecedor: HOM82 Fornecedor Dois B · HOM82 Fornecedor Dois → HOM82 Fornecedor Dois B                         |     |
| Passo 6      | Alteração do fornecedor: e-mail                  | Fornecedor: HOM82 Fornecedor Dois B · — → dois@exemplo.test                                                   |     |
| Passo 6      | Alteração do fornecedor: contato                 | Fornecedor: HOM82 Fornecedor Dois B · — → (00) 00000-0002                                                     |     |
| Passo 9      | Alteração do fornecedor: e-mail                  | Fornecedor: HOM82 Fornecedor Um · contato@exemplo.test → um.novo@exemplo.test                                 |     |
| Passo 10     | Fornecedor excluído                              | Fornecedor: HOM82 Fornecedor Dois B · E-mail: dois@exemplo.test · Contato: (00) 00000-0002                    |     |

Não devem aparecer registros das tentativas recusadas (passos 6, 9 e 10). No CSV, os mesmos textos estão nas colunas **Evento**, **Produto** e **Detalhe**; o arquivo contém e-mail e contato em texto, então apague-o depois de conferir.

## Limitações conhecidas (não reprovam este roteiro)

- O **cadastro** de fornecedor não é auditado: o Histórico não mostra quando nem por quem ele foi criado (pendência no [backlog](BACKLOG.md)).
- Nas alterações, o fornecedor é identificado pelo nome atual (ou pelo último, se excluído); o antes e o depois do nome ficam no detalhe.
- E-mail e contato de fornecedores ainda podem ser lidos pela API por qualquer membro ativo da empresa. A restrição é prioridade obrigatória pré-piloto no [backlog](BACKLOG.md) e não está nesta homologação. O Histórico e o CSV são só do proprietário.

## O que NÃO deve acontecer

- Categoria mudar validade, conservação, saldo, etiqueta ou regra de produção.
- Fornecedor com recebimento ser excluído ou renomeado.
- Colaborador, outra empresa ou pessoa sem sessão alterar categoria ou fornecedor.

## Resultado

**D-082 funcionalmente aceita por luis.** Rodada dos 15 passos concluída por luis, com acompanhamento do ChatGPT, no site publicado; data local 03/12/2026; `main` homologada `b4e1a83f4c5accb5f3f8a12087f98d9816fbc207`. **Nenhum defeito funcional confirmado.** Registro feito a partir do relato de luis; o Claude não executou os passos nem viu as capturas.

Os cadastros `HOM82` foram feitos na unidade denominada **Valle Dincanto**; as verificações de acesso também usaram a **Unidade Teste A**. Não se presume que esses nomes correspondam exatamente às empresas previstas no roteiro (`CozziGo Teste A` e `CozziGo Teste B`), e as capturas não demonstram isolamento pela API. Capturas com e-mails, identificadores ou outros dados pessoais não são anexadas a este repositório.

| Passo | O que foi verificado                                                                                                         | Resultado e evidência                                                         | Ressalva                                                                       |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1     | Cadastro de produtos com e sem categoria                                                                                     | Confirmado por captura                                                        | —                                                                              |
| 2     | Alteração de categoria                                                                                                       | Confirmada por captura                                                        | Recarregamento não comprovado isoladamente                                     |
| 3     | Filtros e contagens                                                                                                          | Confirmados                                                                   | —                                                                              |
| 4     | Remoção e restabelecimento de categoria                                                                                      | Confirmados                                                                   | —                                                                              |
| 5     | Cadastro de fornecedores com e sem contatos                                                                                  | Confirmado por captura                                                        | —                                                                              |
| 6     | Edição e bloqueio de duplicidade                                                                                             | Confirmados                                                                   | Preservação dos campos digitados não verificada separadamente                  |
| 7     | Seleção por categorias no recebimento                                                                                        | Confirmada por captura                                                        | Pesquisa textual não demonstrada separadamente                                 |
| 8     | Recebimento de 5 kg, etiqueta, validade e saldo                                                                              | Confirmados por captura                                                       | QR gerado; leitura não demonstrada                                             |
| 9     | Bloqueio de alteração do nome do fornecedor utilizado e atualização de e-mail                                                | Confirmados                                                                   | —                                                                              |
| 10    | Exclusão bloqueada para fornecedor utilizado e permitida para fornecedor sem recebimentos                                    | Confirmadas                                                                   | Cancelamento não confirmado separadamente                                      |
| 11    | Cadastro de preparação e produção de 2 kg                                                                                    | Confirmados por captura                                                       | Download efetivo do PDF não demonstrado                                        |
| 12    | Histórico corrigido, fornecedor excluído identificado, alterações legíveis e exportação de quatro registros filtrados em CSV | Confirmados por capturas                                                      | Nem todos os detalhes e eventos do roteiro foram inspecionados individualmente |
| 13    | Permissões do colaborador                                                                                                    | Restrições visuais confirmadas por captura                                    | Só as telas                                                                    |
| 14    | Isolamento entre empresas                                                                                                    | Painel separado demonstrado; conclusão confirmada por luis                    | Não comprova isolamento pela API                                               |
| 15    | Responsividade                                                                                                               | Visão geral no celular por capturas; demais verificações confirmadas por luis | —                                                                              |

### O que este aceite não é

- Comprovação individual de todos os subtestes do roteiro (as colunas "OK?" acima ficaram sem preenchimento por item).
- Homologação sanitária.
- Autorização de piloto comercial.

### Pendências e melhorias

No [backlog](BACKLOG.md): restrição pela API dos contatos de fornecedores (obrigatória pré-piloto), recuperação completa do projeto Supabase (antes do piloto), auditoria da criação de fornecedores, nome do fornecedor somente leitura após o primeiro recebimento e espaçamento inferior das telas no celular.
