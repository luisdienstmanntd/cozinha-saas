# D-081: registro de ativação e próximos passos

Registro vivo da ativação do fluxo de [migrações controladas](MIGRACOES_CONTROLADAS.md). Sem segredos, senhas, certificados ou dados do hotel piloto. Última atualização: 30/11/2026 (fim da tarde).

## 0. Estado atual em três camadas

| Camada                                       | Situação em 30/11/2026                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Infraestrutura ativada**                   | Sim: ambientes, revisor, regra de tags, certificado e TLS verificado, segredos de leitura, escrita e backup, variável de ativação e tag `migracoes-2026-11-30-1`.                                       |
| **Leitura validada**                         | Sim: duas pré-validações reais com sucesso (execuções 46336022391 e 46431569818), sem alterar o banco.                                                                                                  |
| **Escrita, backup, restauração e aplicação** | **NÃO homologados.** Conexão de escrita, `pg_dump`, envio e conferência do artefato, restauração, `db push` e validação posterior nunca rodaram no hospedado. Nenhuma migração foi aplicada pelo fluxo. |

## 1. Linha do tempo

| Quando (UTC) | Fato                                                                                                                                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 29/11 21:46  | luis autoriza implementar o fluxo (branch própria, PR em rascunho, desligado).                                                                                                                                                                                                              |
| 29/11 ~23:55 | Revisão técnica dos 7 pontos no PR #106 (parecer na seção 10 do documento principal).                                                                                                                                                                                                       |
| 29/11 23:50  | luis autoriza o merge do #106 como infraestrutura desligada; `main` em `10fcbee`, CI e Cloudflare verdes.                                                                                                                                                                                   |
| 30/11 ~01:00 | luis configura à mão: ambientes `banco-testes-leitura` e `banco-testes-escrita`, revisor obrigatório, restrição por tag, ruleset `tags-migracoes`, certificado e `verify-full`, segredos de leitura, escrita e backup; redefine a senha administrativa (nada no repositório dependia dela). |
| 30/11 01:37  | Primeira pré-validação real (`somente-prevalidar`), com sucesso.                                                                                                                                                                                                                            |
| 30/11 ~13:30 | #107 (ações em Node 24) e #108 (este registro) mesclados com autorização de luis; `main` em `ee87264`, CI e Cloudflare verdes. luis cria a tag `migracoes-2026-11-30-2`.                                                                                                                    |
| 30/11 13:45  | Segunda pré-validação real, com sucesso (execução 46431569818, ver abaixo).                                                                                                                                                                                                                 |
| 30/11 13:48  | luis autoriza a implementação isolada do ensaio de backup e restauração (PR próprio, rascunho). Ver seção 6.                                                                                                                                                                                |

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

### 2.1 Segunda pré-validação (workflow atualizado, Node 24)

- Execução: https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46431569818 (conferido pela API: `workflow_dispatch`, `success`; tag `migracoes-2026-11-30-2`, commit `ee87264e99067d9285109436d4afb263314a3b35`; pré-validação 13:45:16 a 13:45:56; job de aplicação `skipped`).
- Mesmas entradas da primeira. O log confirma: conexão `ci_leitura` ao projeto autorizado, TLS com identidade verificada, CI verde, ambiente de escrita com revisor e só tags, sha256 conferido, marcador `testes`, 31 migrações (última `20261126000000`), única pendente a aprovada, dry-run exato, advisors com 0 avisos, nada alterado.
- Prova de que o workflow atualizado (ações em Node 24) funciona.

### 2.2 Como a proteção de tags foi validada

Pela **API**, não pela variável manual. O log da execução 46431569818 mostra a linha de liberação sem o aviso que o caminho alternativo (`TAGS_PROTEGIDAS_CONFIRMADO=sim`) emitiria, e a API do repositório mostra a regra ativa `tags-migracoes` (alvo `tag`, padrão `refs/tags/migracoes-*`, regras de criação, atualização e exclusão). A leitura da regra pela API foi conferida nas duas execuções reais.

## 3. O que continua sem prova real

- Fase de **backup** (`pg_dump` como `postgres` nos esquemas do aplicativo e dados de `auth`), cifragem, **envio e download do artefato** e conferência: só rodam na aplicação e **ainda nunca foram exercitados no hospedado**.
- A **restauração** de um backup (em qualquer lugar) nunca foi ensaiada.
- Leitura da regra de tags pela API no hospedado (se o resumo mostrou aviso de `TAGS_PROTEGIDAS_CONFIRMADO`, registrar aqui).

## 4. Ensaio isolado de conexão administrativa, backup e restauração (sem aplicar migração): proposta original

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

1. ~~Merge do PR de atualização das ações (Node 24)~~ **feito em 30/11** (#107, `0c9e364`); ~~registro~~ **mesclado** (#108, `ee87264`); ~~tag `migracoes-2026-11-30-2` e segunda pré-validação~~ **feitas** (execução 46431569818, sucesso).
2. **Ensaio de backup e restauração** (seção 4): **implementado em PR rascunho**, aguardando revisão independente (seção 6). Depois: merge (autorização de luis), nova tag e execução no hospedado. Se o `pg_dump` ou o upload falharem, é aqui que se descobre, **sem** migração em jogo.
3. **Atualizar o PR #105 (D-080) com a `main`**: o #105 foi feito sobre `b930ed9` e hoje conflita **só** em `docs/DECISOES.md` e `docs/IA_ESTADO.md` (ambos acrescentam um bloco no mesmo ponto: D-080 e D-081). Proposta segura: _merge_ da `main` dentro da branch do #105 (sem rebase e sem forçar push, preservando o histórico), mantendo **os dois blocos**, D-080 antes de D-081, sem apagar nenhuma linha; os arquivos de código e a migração entram sem conflito e o SQL da migração permanece **byte a byte igual** (sha256 `49b1…3d9d`). Depois, CI verde.
4. **Novo commit = novos valores:** a ponta do #105 muda, então o campo `commit` do formulário muda; `migracoes` e `sha256` permanecem iguais **somente se** o arquivo `20261129000000_product_corrections.sql` não mudar (conferir com `node scripts/hosted-db/hash.mjs`). Repetir `somente-prevalidar` com o commit novo.
5. **Aplicar a D-080:** `prevalidar-e-aplicar` com a tag vigente, depois de revisar o SQL e aprovar o ambiente `banco-testes-escrita`. Conferir o resumo (backup preservado, aplicação, validação posterior).
6. **Só então** luis autoriza o merge do #105 (publica o site); conferir `main`, Cloudflare e o aplicativo (renomear, arquivar e reativar produto com conta fictícia).
7. **Depois:** Fornecedores (#98 e #102, versão `20261127012833` anterior à D-080): precisam de versão nova antes de entrar; tratar em fatia própria.

Pendências de longo prazo da D-081: ensaio de restauração em projeto novo, MFA obrigatório, segundo revisor, cifragem com chave pública, retenção.

## 6. Ensaio de backup e restauração: implementação (30/11/2026, PR em rascunho)

- Nova operação `ensaio-backup` do mesmo workflow. Arquitetura, como rodar, limites e comparação com a recuperação completa do Supabase: seção 12 de [MIGRACOES_CONTROLADAS.md](MIGRACOES_CONTROLADAS.md).
- **Situação (atualizada):** PR #109 aprovado pela revisão independente (commit `94e0a38`, run de CI 46452247878) e **mesclado na `main` em 30/11** (merge `43503b4184b08646aa653392ff08fd218b0aaff6`, com autorização de luis). **Nunca rodou no hospedado.** Para rodar é preciso uma **tag nova** (`migracoes-2026-11-30-3`, criada por luis sobre esse commit): as tags anteriores apontam para o workflow sem a operação.
- **Complemento da D-081**, sem decisão nova (ver D-081 em `DECISOES.md`).
- Incógnitas que só a primeira execução real responde: se o pooler aceita snapshot exportado (`pg_export_snapshot` + `pg_dump --snapshot`); se o dump completo de `auth` restaura num PostgreSQL comum; diferenças de versão do PostgreSQL ao comparar políticas. Falha do ensaio por esses motivos é **resultado esperado do ensaio**, não regressão: nada é aplicado.

### 6.1 Revisão independente de 30/11/2026 (P1 a P5), mesma branch e mesmo PR

Revisão feita sobre o commit `fcde7ef`. Correções e testes na seção 12.8 do documento principal. Resumo: logs públicos só com diagnósticos controlados (P1); catálogo ampliado e sem normalização de espaços (P2); `auth` coberto e testado com estrutura real do Supabase local (P3); aplicação recusa manifesto de ensaio (P4); retenção correta no resumo (P5). Nota registrada: **manter o ambiente sem uso durante futuras aplicações**, porque contagens iguais não provam conteúdo igual. Continua sem rodar no hospedado.

### 6.2 Como homologar o ensaio (ação manual de luis)

1. Criar a tag **`migracoes-2026-11-30-3`** sobre o commit `43503b4184b08646aa653392ff08fd218b0aaff6` da `main` (Releases > Draft a new release > Choose a tag > criar > alvo = esse commit > Publish, pode ser pré-lançamento). Não alterar tags anteriores.
2. Actions > **Migrações do banco hospedado (manual)** > Run workflow > _Use workflow from_ = a tag `-3`; preencher:
   - `projeto`: o projeto autorizado (`wtscafnacsmyfmqcaffy`);
   - `commit`: `360cab849a422b912d2e5cca490f75559323a0c3`;
   - `migracoes`: `20261129000000_product_corrections.sql`;
   - `sha256`: `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`;
   - `operacao`: **`ensaio-backup`**.
3. Depois da pré-validação, o job **Ensaio** pede aprovação: Review deployments > marque `banco-testes-escrita` > Approve and deploy. **Nenhuma migração é aplicada**, nem a aprovada.
4. Resultado esperado no resumo do job Ensaio: sessão somente leitura com snapshot exportado; backup conferido; artefato `ensaio-backup-criptografado-<run>` (3 dias); artefato baixado de volta e conferido; PostgreSQL descartável sem rede; restauração concluída; contagem de linhas igual à origem; catálogo equivalente; "NÃO prova a recuperação de um projeto Supabase inteiro"; job de aplicação ignorado.
5. Falhas possíveis e o que significam (nada é alterado em nenhuma): snapshot recusado pelo pooler; dump completo do `auth` com permissão negada ou restauração diferente; diferença de catálogo por versão do PostgreSQL. As mensagens são classificações controladas (sem dados). Cole o resumo na conversa para análise.
6. **Não autoriza** a aplicação da D-080 nem a homologação de `prevalidar-e-aplicar`.

### 6.3 Primeira homologação real do ensaio (30/11/2026): evidência parcial, bloqueada no catálogo

- **Execução:** tag `migracoes-2026-11-30-3` (commit confiável `43503b4`), [run 46523591797](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46523591797), job `142219103993`.
- **Passou:** pré-validação; aprovação humana; conexão administrativa com TLS `verify-full`; snapshot; backup de 51 tabelas; criptografia AES-256; envio do artefato `15427789461`; download e conferência de hash; descriptografia; PostgreSQL descartável sem rede; restauração sem erros; contagem de linhas igual nas 51 tabelas; limpeza; job de aplicação ignorado; nenhuma migração aplicada.
- **Bloqueou:** comparação do catálogo, categoria `restricoes`: 14 restrições CHECK com definição diferente (a lista começa em `batch_productions_handled_by_name_check`, `batch_productions_note_check`, `batch_receipts_source_code_check`, `container_handlings_handled_by_name_check`, `container_handlings_note_check`). O aviso sobre `supabase_vault` não impediu a restauração.
- **Causa:** o PostgreSQL reescreve, ao reanalisar o texto do dump, o AND aninhado que o BETWEEN produz; mesma lógica, texto impresso diferente (seção 12.9 do documento principal). Reproduzido localmente com o esquema real.
- **Correção:** PR próprio em rascunho (equivalência provada no banco descartável; divergência real continua bloqueando), ainda sem merge nem revisão independente. A homologação só se completa com uma **tag nova** depois desse merge; a tag `-3` fica como está.

### 6.4 Correção das 14 restrições mesclada e preparação do segundo ensaio (01/12/2026)

- **PR #113** (equivalência das restrições CHECK provada no banco descartável) aprovado pela revisão independente no commit `de3c0c5ac8dcb242d69787a3431634462effd31e` (P1 a P3, seção 12.9 do documento principal), com os três checks verdes, e **mesclado na `main`** com autorização específica de luis: SHA da `main` `04b6cef2fe5cb85068da5772d512cb41da71f1ba`. CI da `main` (quality, banco-api-e2e) e Cloudflare Pages verdes.
- A tag `migracoes-2026-11-30-3` não foi alterada. Para repetir o ensaio é preciso uma **tag nova** sobre `04b6cef2fe5cb85068da5772d512cb41da71f1ba` (ação manual de luis).
- **Valores para repetir somente `ensaio-backup`:** tag `migracoes-2026-12-01-4` (qualquer nome `migracoes-*` ainda não usado serve); projeto `wtscafnacsmyfmqcaffy`; commit `360cab849a422b912d2e5cca490f75559323a0c3`; migrações `20261129000000_product_corrections.sql`; sha256 `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`; operação `ensaio-backup`. Não autoriza aplicar a D-080.
