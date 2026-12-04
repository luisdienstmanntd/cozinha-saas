# Histórico: apresentação das alterações de categoria e fornecedor (D-082)

## Estado atual

- **Responsável / estado:** Claude Code; `concluida`; D-082 com aceite funcional de luis em 03/12/2026 (data local), na `main` `b4e1a83`, com ressalvas de evidência. Autorizado por luis em 03/12/2026, antes da homologação funcional.
- **Branch / base:** `claude/historico-d082-rotulos`; `main` `2f227ef` (integrada por merge). PR funcional separado do #124 (documental), em rascunho.
- **Reservas:** liberadas na conclusão técnica (código, testes, entrada no `BACKLOG.md` e no `IA_ESTADO.md`).
- **Próximo passo:** nenhum nesta tarefa. Passo 12 aceito com a ressalva registrada no [resultado](../HOMOLOGACAO_D082.md#resultado). A criação de fornecedor sem auditoria segue no `BACKLOG.md`.

## Decisões

- Só apresentação na leitura: nada gravado, banco, RLS, migrações e regras intactos.
- Categoria pelo nome em português; nula = "Sem categoria". Fornecedor identificado no detalhe ("Fornecedor: …"), sem coluna nova na tela ou no CSV; excluído é identificado pelos dados da própria auditoria de exclusão. Nome exibido é o atual (ou o último, se excluído).
- A auditoria **não tem evento de criação de fornecedor** (o gatilho cobre alteração e exclusão); nada foi inventado.
- Valores desconhecidos ou em formato antigo voltam como vieram.
- E-mail e contato aparecem na tela e no CSV, que continuam só do proprietário, como antes.

## Testes — 03/12/2026 (Windows, local)

- lint, typecheck, build e Prettier (cópia LF dos arquivos alterados): ok. Vitest 900/900 (80 arquivos), incluindo 5 novos.
- `test:ci-scripts`: 84/86 na cópia CRLF (2 conferências textuais do YAML falham); `hosted-db-lib.test.mjs` em cópia LF: 57/57.
- pgTAP, advisor, integração, D-081 e E2E: não executados localmente (o Supabase local desta máquina é compartilhado); ficam na CI do PR, em bancos descartáveis.
- Exemplos visuais: componente real com dados fictícios em página temporária, sem banco; não versionada.

## Finalização — 03/12/2026

- Autorizada por luis: `main` `427d49b` (#120, UTF-8) integrada por merge, sem rebase nem push forçado; registros do Codex preservados. Sem banco, SQL, RLS ou migrações; #118 e #114 intocados.
- Fornecedor excluído: com o período atual (termina agora) a exclusão é posterior às alterações; ainda assim, se ela não vier na leitura (período, limite ou relógio do aparelho atrasado), a auditoria é consultada só para os identificadores sem nome. Teste unitário novo.
- Privacidade: `entity_changes` é legível só pelo proprietário (RLS `member_organizations(true)`); tela e CSV do Histórico idem. O CSV leva e-mail e contato em texto, para o aparelho de quem exporta. Observação anterior a este PR: a tabela `suppliers` (com e-mail e contato atuais) é legível por qualquer membro ativo pela RLS `suppliers_read`.
- Criação de fornecedor sem auditoria: registrada no `BACKLOG.md`.
- `main` `2f227ef` (#126, limite de 45 min no `banco-api-e2e`) integrada por merge em 03/12/2026, sem rebase nem push forçado; as duas entradas novas do `IA_ESTADO.md` mantidas.
- Gates do HEAD final: ver o corpo do PR #125.

## Integração — 04/12/2026

- Revisão independente (ChatGPT, informada por luis) e aceite de luis no SHA `9a0b1fd`; #125 mesclado em `b4e1a83` (árvore idêntica à do SHA aceito), o que publica o site. Sem acesso ao banco hospedado.
- CI do PR: [47232967631](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/47232967631) aprovada. CI da `main` após a integração: no painel `IA_ATIVAS.md` (PR #116).
