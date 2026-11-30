# D-081: registro de ativação e próximos passos

Registro vivo da ativação do fluxo de [migrações controladas](MIGRACOES_CONTROLADAS.md). Sem segredos, senhas, certificados ou dados do hotel piloto. Última atualização: 30/11/2026.

## 0. Estado atual em três camadas

| Camada                                       | Situação em 30/11/2026                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Infraestrutura ativada**                   | Sim: ambientes, revisor, regra de tags, certificado e TLS verificado, segredos de leitura, escrita e backup, variável de ativação e tag `migracoes-2026-11-30-1`.                                       |
| **Leitura validada**                         | Sim: pré-validação real com sucesso (execução 46336022391), sem alterar o banco.                                                                                                                        |
| **Escrita, backup, restauração e aplicação** | **NÃO homologados.** Conexão de escrita, `pg_dump`, envio e conferência do artefato, restauração, `db push` e validação posterior nunca rodaram no hospedado. Nenhuma migração foi aplicada pelo fluxo. |

## 1. Linha do tempo

| Quando (UTC) | Fato                                                                                                                                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29/11 21:46  | luis autoriza implementar o fluxo (branch própria, PR em rascunho, desligado).                                                                                                                                                                                                              |
| 29/11 ~23:55 | Revisão técnica dos 7 pontos no PR #106 (parecer na seção 10 do documento principal).                                                                                                                                                                                                       |
| 29/11 23:50  | luis autoriza o merge do #106 como infraestrutura desligada; `main` em `10fcbee`, CI e Cloudflare verdes.                                                                                                                                                                                   |
| 30/11 ~01:00 | luis configura à mão: ambientes `banco-testes-leitura` e `banco-testes-escrita`, revisor obrigatório, restrição por tag, ruleset `tags-migracoes`, certificado e `verify-full`, segredos de leitura, escrita e backup; redefine a senha administrativa (nada no repositório dependia dela). |
| 30/11 01:37  | Primeira pré-validação real (`somente-prevalidar`), com sucesso.                                                                                                                                                                                                                            |

## 2. Evidência da primeira pré-validação

- Execução: https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46336022391 (conferido pela API: `workflow_dispatch`, concluída com `success`, iniciada 01:37:52 e encerrada 01:38:35).
- Tag: `migracoes-2026-11-30-1`. Commit confiável (código do fluxo): `10fcbee6cd9aaecaa7829640db772cd0d81b2b51`, igual ao SHA do commit da execução.
- Entradas: projeto autorizado; commit `360cab849a422b912d2e5cca490f75559323a0c3` (ponta do PR #105); migração `20261129000000_product_corrections.sql`; sha256 `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`.
- Resultados relatados por luis a partir do resumo da execução:
  - job de pré-validação com 36 s; conexão `ci_leitura` aprovada; TLS com verificação da identidade do servidor aprovado;
  - proteções do ambiente e aprovação humana verificadas; sha256 aprovado; marcador do banco `testes`;
  - histórico remoto com 31 migrações, última `20261126000000`; **única pendente** `20261129000000_product_corrections.sql`; dry-run aprovado, sem `--include-all`;
  - advisors sem avisos; nenhuma alteração no banco; job de aplicação ignorado (operação era só pré-validar).
- Consequência: o ponto 1 do parecer ("`ci_leitura` consegue rodar pré-validação e dry-run no hospedado") foi **confirmado em produção de testes**, e a dúvida do nome do certificado no pooler (`verify-full`) está resolvida. Também confirma que a migração Equipe (`20261126000000`) já está aplicada.
- Aviso do GitHub: depreciação do Node.js 20 nas ações `checkout` e `setup-node` (rodando com Node 24 pelo workflow). Tratado no PR #107 (mesclado em 30/11, `main` `0c9e364`, seção 11 do documento principal); a tag `migracoes-2026-11-30-1` não foi alterada e continua usando o workflow antigo.

## 3. O que continua sem prova real

- Fase de **backup** (`pg_dump` como `postgres` nos esquemas do aplicativo e dados de `auth`), cifragem, **envio e download do artefato** e conferência: só rodam na aplicação e **ainda nunca foram exercitados no hospedado**.
- A **restauração** de um backup (em qualquer lugar) nunca foi ensaiada.
- Leitura da regra de tags pela API no hospedado (se o resumo mostrou aviso de `TAGS_PROTEGIDAS_CONFIRMADO`, registrar aqui).

## 4. Proposta: ensaio isolado de conexão administrativa, backup e restauração (sem aplicar migração)

**Objetivo:** provar no hospedado tudo o que a aplicação exigiria antes do `db push`, e provar que o backup restaura, sem tocar no esquema nem nos dados.

Desenho (nova operação `ensaio-backup` do mesmo workflow, em PR próprio, nova tag depois do merge):

1. **Mesmas travas da aplicação:** tag, regra de tags, aprovação do ambiente `banco-testes-escrita`, projeto, marcador `testes`, TLS verificado, segredos só depois da aprovação.
2. **Conexão administrativa:** abre a conexão de escrita e roda só `select` (identidade do papel, versão, histórico). Prova a senha nova, o pooler e o certificado.
3. **Backup, cifragem, envio, download, conferência (fases A a C):** o mesmo código da aplicação. Confirma permissões do `pg_dump` nos esquemas `private` e `auth`, contagens por tabela, sumário, gpg e hashes do artefato.
4. **Restauração num banco descartável do executor** (contêiner Postgres fixado por digest, na própria máquina do GitHub, nunca no Supabase): decifra, restaura primeiro os dados de `auth`, depois o dump do aplicativo; compara contagem de linhas por tabela com o manifesto, RLS ligada por tabela e número de políticas, e que as funções do aplicativo existem. Falha se qualquer número divergir.
5. **Garantias de que não aplica nada:** a operação não chama `supabase db push` nem a fase D; um teste estático recusa `db push` e `--include-all` nesse caminho; a conexão administrativa é aberta apenas para leitura (`default_transaction_read_only = on` na sessão); o resumo mostra "nenhuma migração aplicada".
6. **Artefato:** só `*.gpg` e manifesto, 14 dias, como hoje; o banco descartável e a cópia aberta somem ao fim do job.
7. **Testes:** o ensaio roda também nos testes locais contra bancos descartáveis (sucesso e as falhas já cobertas), mais um teste do restore (contagens e RLS iguais depois de restaurar) e a verificação estática acima.

Limites honestos: restaurar em contêiner prova que o **backup é válido e completo para os dados do CozziGo**, não que um **projeto Supabase novo** volta a funcionar (isso exige recriar configuração, chaves, Storage e provedores à mão; ver seção 7.1 do documento principal). O restauro real em projeto novo continua sendo um ensaio manual separado.

## 5. Sequência recomendada

Cada passo depende de autorização específica de luis. Merge na `main` publica o site.

1. ~~Merge do PR de atualização das ações (Node 24)~~ **feito em 30/11** (#107, `0c9e364`); falta mesclar este registro (#108). Criar tag nova (ex.: `migracoes-2026-11-30-2`) sobre a `main` resultante e repetir `somente-prevalidar` com os mesmos valores, para provar que o workflow novo funciona. Nenhuma alteração no banco.
2. **Implementar o ensaio de backup e restauração** (seção 4), com revisão e testes, merge, nova tag e execução no hospedado. Se o `pg_dump` ou o upload falharem, é aqui que se descobre, **sem** migração em jogo.
3. **Atualizar o PR #105 (D-080) com a `main`**: o #105 foi feito sobre `b930ed9` e hoje conflita **só** em `docs/DECISOES.md` e `docs/IA_ESTADO.md` (ambos acrescentam um bloco no mesmo ponto: D-080 e D-081). Proposta segura: _merge_ da `main` dentro da branch do #105 (sem rebase e sem forçar push, preservando o histórico), mantendo **os dois blocos**, D-080 antes de D-081, sem apagar nenhuma linha; os arquivos de código e a migração entram sem conflito e o SQL da migração permanece **byte a byte igual** (sha256 `49b1…3d9d`). Depois, CI verde.
4. **Novo commit = novos valores:** a ponta do #105 muda, então o campo `commit` do formulário muda; `migracoes` e `sha256` permanecem iguais **somente se** o arquivo `20261129000000_product_corrections.sql` não mudar (conferir com `node scripts/hosted-db/hash.mjs`). Repetir `somente-prevalidar` com o commit novo.
5. **Aplicar a D-080:** `prevalidar-e-aplicar` com a tag vigente, depois de revisar o SQL e aprovar o ambiente `banco-testes-escrita`. Conferir o resumo (backup preservado, aplicação, validação posterior).
6. **Só então** luis autoriza o merge do #105 (publica o site); conferir `main`, Cloudflare e o aplicativo (renomear, arquivar e reativar produto com conta fictícia).
7. **Depois:** Fornecedores (#98 e #102, versão `20261127012833` anterior à D-080): precisam de versão nova antes de entrar; tratar em fatia própria.

Pendências de longo prazo da D-081: ensaio de restauração em projeto novo, MFA obrigatório, segundo revisor, cifragem com chave pública, retenção.
