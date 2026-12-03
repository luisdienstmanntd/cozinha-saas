# Roteiro de homologação funcional da D-082 (categorias, cartões e fornecedores)

**Situação:** aplicação técnica das migrações **concluída** em 03/12/2026 ([execução 47103333366](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47103333366)); homologação funcional **pendente**. Executar no site publicado (https://cozinha-saas.pages.dev), **só com dados fictícios** e as empresas de teste (`CozziGo Teste A` e `CozziGo Teste B`). Nada aqui usa SQL, workflow ou tag, e as migrações **não devem ser reaplicadas**. O repositório é público: não anexe capturas com e-mails reais, identificadores ou dados de cliente. Este roteiro não declara conformidade sanitária.

## Contas e dados

Proprietário da Teste A (cadastra e altera), colaborador da Teste A (sem Cadastros) e proprietário da Teste B (não vê nada da Teste A). Dados: produtos `HOM82 Frango` (kg) e `HOM82 Arroz` (kg), preparação `HOM82 Molho` (kg), fornecedores `HOM82 Fornecedor Um` e `HOM82 Fornecedor Dois`, e-mail `contato@exemplo.test`, contato `(00) 00000-0000`.

## Passos

| #   | Área e ação (conta: proprietário A, salvo indicação)                                                              | Resultado esperado                                                                                                                       | OK? / obs. |
| --- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Produtos: cadastrar `HOM82 Frango` com o cartão **Aves** e `HOM82 Arroz` sem categoria                            | "Produto cadastrado."; o frango aparece como Aves e o arroz como Sem categoria                                                           |            |
| 2   | Produtos: na lista, trocar a categoria do arroz para **Grãos e massas**, recarregar a página                      | "Categoria de HOM82 Arroz salva."; a categoria permanece após recarregar                                                                 |            |
| 3   | Produtos: tocar nos cartões de categoria; tocar de novo ou em **Ver todas as categorias**                         | A lista filtra, a contagem do cartão bate com a lista e o filtro é desfeito                                                              |            |
| 4   | Produtos: voltar o arroz para **Sem categoria** e depois para Grãos e massas                                      | Os cartões e as contagens acompanham                                                                                                     |            |
| 5   | Fornecedores: cadastrar `HOM82 Fornecedor Um` com e-mail e contato, e `HOM82 Fornecedor Dois` só com nome         | Os dois salvos; e-mail e contato aparecem no primeiro                                                                                    |            |
| 6   | Fornecedores: editar o Fornecedor Dois (nome, e-mail, contato); tentar o nome do Fornecedor Um                    | "Fornecedor atualizado."; nome duplicado é recusado sem perder o texto digitado                                                          |            |
| 7   | Recebimentos: escolher categoria **Aves** > frango; usar **Voltar às categorias**; usar **Filtrar produtos**      | O cartão preenche o campo Produto; a busca mostra os itens direto                                                                        |            |
| 8   | Recebimentos: registrar 5 kg de frango do Fornecedor Um (dados fictícios) e conferir etiqueta e Painel            | Recebimento gravado; saldo, validade, etiqueta e QR como antes                                                                           |            |
| 9   | Fornecedores: no Fornecedor Um, mudar o nome; depois mudar só o e-mail                                            | Nome recusado ("deve ser preservado"); e-mail salvo                                                                                      |            |
| 10  | Fornecedores: excluir o Fornecedor Um; depois excluir o Fornecedor Dois (cancelar uma vez antes)                  | O Um não é excluído ("possui recebimentos"); o Dois é excluído após confirmar                                                            |            |
| 11  | Preparações próprias: cadastrar `HOM82 Molho` com **Molhos e caldos**; Produção: escolher pelo cartão e registrar | Preparação salva; produção registrada com o item escolhido. Com uma categoria só entre as preparações, a tela pula a etapa de categorias |            |
| 12  | Histórico (grupo Cadastro e acesso): conferir as mudanças de categoria e de fornecedor                            | As mudanças aparecem com data e autor. **Defeito conhecido:** rótulos e valores saem com códigos internos (ver abaixo)                   |            |
| 13  | Colaborador A: entrar; abrir Recebimentos e Produção se tiver acesso                                              | Sem Cadastros (não define categoria, não edita nem exclui fornecedor) e sem Histórico                                                    |            |
| 14  | Proprietário B: entrar                                                                                            | Não vê produtos, fornecedores nem histórico da Teste A                                                                                   |            |
| 15  | Celular (cerca de 390 px) e tablet: repetir 2, 3, 6, 7 e 11                                                       | Cartões legíveis e tocáveis, diálogos utilizáveis, sem rolagem lateral nem barra inferior sobrepondo                                     |            |

## Defeito conhecido, encontrado na preparação deste roteiro (leitura do código, não testado na tela)

`src/features/history/domain/history.ts` não tem rótulos para as novidades. O Histórico deve mostrar, por exemplo, "Alteração do produto: category" com `— → graos`, "Alteração do cadastro: email" para fornecedor e, na exclusão, "Alteração do cadastro: deleted" com os dados em formato JSON; a coluna de produto não identifica o fornecedor. A correção é pequena, mas não foi feita: depende de autorização de luis.

## O que NÃO deve acontecer

- Categoria mudar validade, conservação, saldo, etiqueta ou regra de produção.
- Fornecedor com recebimento ser excluído ou renomeado.
- Colaborador, outra empresa ou pessoa sem sessão alterar categoria ou fornecedor.

## Resultado

Pendente. Registrar data, quem executou, passos aprovados e reprovados.
