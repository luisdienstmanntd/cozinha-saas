# Auditoria: proteção contra perda de formulários não salvos

**Estado:** diagnóstico estático e proposta para revisão independente, em 01/12/2026. Base `origin/main` `04b6cef`; branch `codex/auditoria-formularios-nao-salvos-20261201`. Nenhuma alteração funcional, migração ou acesso a banco foi autorizado. Resultados abaixo indicam o comportamento derivado do código, não testes executados nesta auditoria. Não declarar cobertura completa até validação dos fluxos reais.

## 1. Descoberta: existe infraestrutura na main

O backlog, escrito em 16/11, diz que troca de unidade, atualização e recarga perdem rascunhos sem aviso. Essa redação é anterior às entregas: PR #75, merge `5f0ca12`, introduziu proteção; #76 registrou conclusão; #77, merge `74a0863`, corrigiu aviso falso após recebimento salvo. [Registro original](ia-tarefas/proteger-rascunhos-completo.md) e [correção](ia-tarefas/corrige-rascunho-falso-e2e.md). Não alterar nem marcar o backlog concluído sem revisão da cobertura e aceite.

[useUnitDrafts](../src/features/identity/application/useUnitDrafts.ts) percorre formulários dentro de `data-unit-draft-scope`, captura valores iniciais de controles DOM, compara com valores atuais, rastreia etapas desmontadas com `data-unit-draft-key`, trata evento de limpeza após sucesso, certos botões explícitos `data-draft-discard` e `beforeunload`. [unitDrafts](../src/features/identity/application/unitDrafts.ts) exclui hidden, file e botões; marcação de formulário limpo precisa ocorrer no ponto de sucesso correto. Não existe garantia para formulários fora de escopo, campos que não são controles DOM, estado React desmontado, nem todos os botões de fechar. Formulário sem chave removido do DOM é descartado do rastreamento (#77): evita falso positivo após sucesso, mas não impede perda se uma ação o desmontar antes de guardar. O hook lê valores de controles em memória, inclusive potenciais senhas; nenhuma proposta deve gravá-los, exibi-los em mensagem, telemetria, logs ou armazenamento.

## 2. Inventário de formulários e caminhos

| Área / arquivo | Estado atual inferido e risco a verificar |
|---|---|
| Recebimentos — [BatchPanel](../src/features/batches/components/BatchPanel.tsx) | Formulário de recebimento no escopo da unidade; painel de Receber/Validade permanece montado entre áreas. Sucesso substitui formulário, caso de falso positivo corrigido no #77. Campos e tentativa de reenvio exigem regressão específica. |
| Produtos, fornecedores, preparações — [CatalogPanel](../src/features/catalog/components/CatalogPanel.tsx) | Cadastro em diálogo, com `drafting` preservado após fechar ou Escape; não confundir fechar com descartar. #105 e #111 modificam catálogo; edição futura exige revisão após integração. |
| Produção, manipulação, estornos, ocorrências, configurações — [ProductionPanel](../src/features/production/components/ProductionPanel.tsx), [HandlingForm](../src/features/handling/components/HandlingForm.tsx), [MovementPanel](../src/features/movements/components/MovementPanel.tsx), [OccurrencePanel](../src/features/occurrences/components/OccurrencePanel.tsx), [SettingsPanel](../src/features/settings/components/SettingsPanel.tsx) | Controles em escopo; alguns fluxos usam chave de revisão, marcação de sucesso e cancelamento de descarte. Não assumir que todos os subformulários seguem o contrato: auditar eventos e desmontagens por fluxo. |
| Locais e transferência — [LocationsPanel](../src/features/locations/components/LocationsPanel.tsx), [MoveContainer](../src/features/locations/components/MoveContainer.tsx) | Cadastro de local oculto permanece montado. Em transferência, botão Cancelar chama `onClose` sem `data-draft-discard`; [BatchPanel](../src/features/batches/components/BatchPanel.tsx) define `moveId` nulo e desmonta. Seleção não enviada pode ser descartada sem aviso; confirmar por teste. |
| Equipe — [TeamPanel](../src/features/team/components/TeamPanel.tsx) | Adicionar e editar pessoa usam estado React e formulários; [App](../src/app/App.tsx) monta Equipe apenas na área ativa. Trocar de área pode desmontar e perder alterações sem confirmação. Cancelar edição desmonta formulário e nova abertura reinicializa nome; distinguir de fechar cadastro, que mantém o componente/estado até desmontar. Validar todos os caminhos. |
| Conta — [AccountPanel](../src/features/account/components/AccountPanel.tsx) | Senha e códigos MFA; componente montado apenas na área ativa. Troca de tela pode descartar entrada. Não persistir nem reter segredo para proteger rascunho; avaliar separadamente tratamento de credenciais/expiração e o compromisso entre aviso e limpeza. Não alterar autenticação. |
| Organização/unidades — [IdentityHome](../src/features/identity/components/IdentityHome.tsx), [EstablishmentTools](../src/features/establishments/components/EstablishmentTools.tsx) | Ferramentas dentro da unidade pertencem ao escopo; quando nenhuma unidade existe, ferramentas podem aparecer fora dele, portanto não entram no rastreador atual. Testar criação inicial, mudança de área, atualização e falha; não tratar busca, filtros ou login como cadastros automaticamente. |
| Busca de etiquetas, demonstração e login/MFA — [LabelDirectory](../src/features/labels/components/LabelDirectory.tsx), [DemoHome](../src/features/demo/components/DemoHome.tsx), [IdentityHome](../src/features/identity/components/IdentityHome.tsx) | Existem formulários de consulta e autenticação, mas seus valores não são necessariamente trabalho de cadastro não salvo. Definir inclusão explícita após revisão; não capturar senhas/códigos como dados persistentes nem interferir na sessão. |

## 3. Matriz de navegação e perda

| Ação | Comportamento derivado da base | Avaliação e teste futuro |
|---|---|---|
| Trocar tela/área | App mantém Receber, Produção, Locais e Configuração de unidade montadas/ocultas; Equipe e Conta são condicionais. Catálogo preserva diálogo aberto anteriormente. | Não avisar se o conteúdo fica na memória; Equipe/Conta podem perder entrada ao desmontar. Testar cada área e fluxo de ficha/QR. |
| Trocar unidade | No shell operacional, `visitedUnits` conserva unidades visitadas montadas, com chave usuário/empresa/unidade; a unidade oculta não é destruída na troca normal. No caminho não operacional `closeUnit` verifica e confirma. | Sem aviso se não descarta; provar retorno com valores isolados e revogação. Não transferir dados para a nova unidade. |
| Atualizar acesso | `refresh` consulta antes de atualizar; para rascunhos do escopo, pede confirmação antes de recriar com `accessEpoch`. Revogação parcial remove escopo revogado independentemente da confirmação; podem permanecer rascunhos dos escopos autorizados se recusar. | Confirmar com testes reais; `rows.length === 0` limpa sem aviso e a semântica de acesso não deve ser enfraquecida. Formulários fora de escopo não entram no aviso. |
| Recarregar / fechar aba / navegação externa | O hook aciona `beforeunload` para rascunho detectado; se a saída ocorrer, estado em memória se perde. | Aviso nativo genérico sujeito ao navegador e interação prévia; pode não acontecer, especialmente fechamento/encerramento de app móvel. Nenhuma recuperação garantida após descarte. |
| Voltar/avançar | `popstate` atualiza unidade e área, sem interceptação própria; áreas preservadas podem manter valores, enquanto condicionais como Equipe/Conta são desmontadas. Sair do documento depende de `beforeunload`. | Testar histórico interno e externo, incluindo múltiplos passos; não presumir que `preventDefault` em `popstate` cancela navegação já realizada. Preservar histórico e URLs; evitar loops. |
| Fechar modal/cancelar | Diálogo de cadastro guarda conteúdo quando fechado. Botões com `data-draft-discard` podem pedir confirmação; outros, como transferência, não são interceptados. | Tratar cada caminho conforme preserve ou destrua estado; Escape, botão e clique fora quando aplicável; teclado e foco. |
| Perda de conexão | Falha de `load` em `refresh` ocorre antes de substituir acesso; falha de envio depende do formulário, da identificação de operação e do tratamento de resultado incerto. | Falha não equivale a logout nem a sucesso; preservar dados quando possível e testar. Nunca prometer que persistem após encerramento do processo. |
| Logout / expiração / revogação | `clearSession` limpa rascunhos e estado antes de logout remoto; expiração usa o mesmo caminho; `refresh` limpa escopos revogados. | Não interceptar nem adiar limpeza obrigatória, mesmo com confirmação aberta. Testar sessão expirada durante diálogo e resposta assíncrona tardia. |

O navegador define o texto do aviso e pode exigir interação anterior; não dispara de forma confiável em todos os encerramentos móveis. `beforeunload` não é substituto de persistência nem de segurança: [MDN beforeunload](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event); [MDN popstate](https://developer.mozilla.org/en-US/docs/Web/API/Window/popstate_event).

## 4. Proposta de arquitetura, sem implementação

**Recomendação:** aproveitar e aperfeiçoar a infraestrutura existente, não criar outro detector global ou duplicar listeners. O mínimo viável futuro pode separar, em um módulo puro sem integração, a decisão `sem alteração / alterado / salvo / descarte` por identificador opaco e escopo, sem capturar valores sensíveis; adapter posterior integra a infraestrutura existente, com um único ponto de confirmação por ação destrutiva. O módulo isolado só é justificável se um teste provar lacuna de lógica compartilhada: por si só não protege telas. Alternativa ainda menor é estender o hook atual diretamente com testes de comportamento, eliminando novo módulo caso a revisão mostre que extração apenas duplica lógica. Ambas dependem de autorização específica; nenhuma alteração foi iniciada.

Contrato proposto a validar antes de codar:

1. Formulário se registra explicitamente no escopo de usuário/empresa/unidade e com instância estável; estado inicial dos campos e edição de valores existentes distinguem intacto de modificado, incluindo retorno ao valor inicial. Controles dinâmicos e carregamento assíncrono precisam de baseline definido. Evitar incluir filtros por padrão.
2. Mudança voluntária recebe intenção de navegação e identifica apenas os formulários realmente destruídos. Se nada se perde, prosseguir sem alerta. Se há alteração, confirmação acessível permite **continuar editando** ou **descartar e prosseguir**. Uma decisão não apaga outro formulário, unidade ou empresa. Confirmar descarte não toca servidor.
3. Sucesso confirmado atualiza somente o formulário salvo; falha/resultado incerto mantém entrada e tentativa até resolução. Reenvio usa mecanismo já existente, sem substituir intenção/payload ou presumir que resposta perdida seja falha. Confirmar descarte não deve apagar uma tentativa pendente de resultado incerto. Diferenciar erro de validação, falha de rede e escrita confirmada.
4. Revogação, expiração, logout e limpeza obrigatória têm prioridade absoluta sobre qualquer diálogo ou transição pendente; invalidar callbacks antigos por geração e limpar estado privado no mesmo fluxo de sessão existente. Não introduzir espera ou confirmação nessas rotas.
5. Para senha e MFA, não armazenar texto nem cópia de valor inicial; discutir uso de indicador efêmero sem conteúdo ou manter limpeza atual antes de integrar. Não mudar autenticação. Nenhum novo localStorage/sessionStorage para conteúdo de formulário; mecanismos de tentativas já existentes são distintos e devem permanecer intactos.
6. `beforeunload` usa apenas evento nativo sem texto personalizado, habilitado quando necessário, com limpeza do listener; avaliar uso temporário versus listener existente. Navegação interna via `pushState` requer ponto de decisão próprio. Para voltar, preferir preservar componentes; se realmente for necessário impedir perda, desenhar coordenação de estado/histórico e testar recusa/aceite, entradas externas e back/forward repetidos. Não tratar `popstate` como cancelável nem criar armadilha de histórico. Não interferir nas transições de segurança.
7. Comunicação em português; confirmação com foco inicial seguro, retorno de foco e navegação por teclado/leitor; desktop, tablet e celular. `window.confirm` existente tem acessibilidade e comportamento definidos pelo navegador; troca por diálogo customizado é alternativa de interface sujeita à revisão e implica lidar com segurança assíncrona.

**Arquivos candidatos em implementação futura, sujeitos à conciliação:** `src/features/identity/application/{useUnitDrafts,unitDrafts}.ts`, testes correspondentes, `IdentityHome.tsx` e `src/app/App.tsx` para decisões de transição; integração específica posterior em `TeamPanel`, `MoveContainer`, `AccountPanel` e eventualmente outros formulários após auditoria. `CatalogPanel`, `BatchPanel` e `ProductionPanel` somente após coordenação com #105/#111. Um módulo puro de estado em `src/shared` e seus testes pode ser isolado fisicamente, mas um novo arquivo sozinho não atende o objetivo; decidir após revisão. Sem dependências externas, banco ou mudança de autenticação.

## 5. Sobreposição e coordenação

| PR / head consultado | Arquivos relevantes / consequência |
|---|---|
| #105 `360cab8` | `CatalogPanel.tsx`, `BatchPanel.tsx`, `ProductionPanel.tsx`, testes e catálogo de produtos. Claude responsável; diff acrescenta formulário de renomeação com cancelamento por `setMode`, que exige avaliação de descarte. Não alterar sua branch e reavaliar baseline após D-080. |
| #110 `6bb2806` | Documental D-081, incluindo `IA_ESTADO.md`; conciliar apenas entradas próprias, sem tocar workflow e infraestrutura. |
| #111 `bdef11b` | `CatalogPanel.tsx`, `SupplierActions.tsx`, catálogo e testes; congelado. Diff acrescenta e-mail/contato e diálogo de edição com `onCancel`/fechamento; revisar estado e descarte após integração autorizada. |
| #112 `b9e8750` | Documental E.0 e `IA_ESTADO.md`; preservado. Futura correção de recebimento tem confirmações próprias e deve consumir solução apenas depois de aprovada e coordenada. |

As listas são diffs consultados em 01/12; podem mudar. PR #75/#77 já integram base. A documentação compartilhada exige conciliação na eventual integração; esta branch altera apenas sua entrada. A branch de planejamento E.0 não está na main e não deve ser modificada.

## 6. Matriz de testes previstos (não executados)

| Nível | Cenário / resultado verificável |
|---|---|
| Vitest | Novo e edição intactos não avisam; alteração parcial avisa; voltar ao valor inicial remove aviso; checkbox/select, campos dinâmicos e baselines assíncronos. |
| Vitest/componente | Cancelar navegação preserva exatamente valores e foco; confirmar descarta apenas afetados e conclui ação uma vez; fechar painel que mantém estado não avisa. |
| Vitest/componente | Sucesso confirmado limpa somente a instância salva; erro, falha de envio e resultado incerto preservam conteúdo e estado; etapa de revisão desmontada e correção #77 não geram falso positivo. |
| Vitest/componente | Logout, expiração e revogação durante formulário e diálogo descartam/ocultam dados imediatamente, não esperam resposta, invalidam callbacks tardios e não vazam a outra sessão. |
| Vitest/componente | Troca entre usuários/empresas/unidades preserva somente escopo autorizado; cancelamento da atualização não reintroduz unidade revogada. |
| Integração de gateways fictícios | Resultado perdido, reenvio idêntico e recuperação existente: mesma intenção, sem duplicação e sem limpar a tentativa em caso de simples descarte do formulário. |
| Playwright desktop / tablet / celular | Recebimento, produto e fornecedor depois da conciliação; Equipe e transferência: navegação, cancelamento, confirmação, Escape, fechamento, foco e teclado. |
| Playwright navegadores compatíveis | Recarregar/fechar, sair do documento e back/forward interno/externo; verificar aviso nativo quando suportado e documentar limitações móveis. Não simular sucesso automático para navegador que não dispara evento. |
| Regressão | Fluxos de autenticação, expiração, revogação, RLS existente, navegação, #77, sucesso de cadastro e recuperação de tentativas; verificar ausência de conteúdo novo em storage/logs. Dados exclusivamente fictícios. |

No futuro usar TDD e gates aplicáveis: lint, typecheck, format, Vitest, build e E2E/integração conforme alteração; testes de banco somente se um escopo autorizado realmente os exigir. Não enfraquecer testes. Nenhum desses gates foi executado nesta auditoria exclusivamente documental.

## 7. Critérios e sequência para revisão

- Cobertura declarada por formulário e por transição, com evidência real de perda ou preservação; nunca criar alarme genérico ao esconder conteúdo mantido em memória.
- Confirmação sempre anterior a descarte voluntário detectável; cancelamento preserva entrada; sucesso, falha e resultado incerto são distintos.
- Logout, expiração e revogação nunca são bloqueados; dados e callbacks de sessão anterior não reaparecem.
- Sem novo armazenamento de conteúdo sensível; sem dependências, banco ou alteração de autenticação.
- Trabalhar primeiro em infraestrutura isolada somente se revisão indicar necessidade e houver autorização; depois integrar por grupos e reconciliar #105/#111, com testes e checkpoints. Não iniciar integração antes do aceite.
- Limitação explícita: encerramento abrupto, falta de suporte e morte do processo podem perder memória, sem garantia de aviso.

**Encerramento:** aguardar revisão independente e autorização específica para qualquer implementação. Não há implementação ou PR funcional nesta tarefa.
