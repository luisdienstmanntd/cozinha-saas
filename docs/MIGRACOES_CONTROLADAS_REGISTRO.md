# D-081: registro de ativação e próximos passos

**Como ler:** as seções 1 a 6 são o histórico cronológico (instruções antigas ficam como foram escritas e podem estar superadas); o estado **atual** está na seção 0, na 6.5 e na 7.

Registro vivo da ativação do fluxo de [migrações controladas](MIGRACOES_CONTROLADAS.md). Sem segredos, senhas, certificados ou dados do hotel piloto. Última atualização: 01/12/2026 (segundo ensaio homologado).

## 0. Estado atual em quatro camadas

| Camada                                                                    | Situação em 01/12/2026                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Infraestrutura e pré-validação**                                     | **Homologadas.** Ambientes, revisor, regra de tags, certificado e TLS `verify-full`, segredos, variável de ativação; **quatro** pré-validações reais com sucesso: duas isoladas (execuções 46336022391 e 46431569818) e as dos dois ensaios (46523591797, no primeiro `ensaio-backup`, e 46571722755).         |
| **2. Backup e restauração (`ensaio-backup`)**                             | **Homologados** em 01/12/2026 (execução 46571722755, tag `migracoes-2026-12-01-4`): conexão administrativa somente leitura, snapshot, backup de 51 tabelas, AES-256, artefato conferido, restauração num PostgreSQL descartável, contagens iguais, catálogo equivalente (1569 objetos). Detalhes na seção 6.5. |
| **3. Aplicação de migração e validação posterior**                        | **NÃO homologadas.** `prevalidar-e-aplicar` (conexão de escrita, `db push`, validação posterior) nunca rodou no hospedado. Nenhuma migração foi aplicada pelo fluxo. A D-080 continua pendente.                                                                                                                |
| **4. Recuperação completa de um projeto Supabase (pendência pré-piloto)** | **NÃO provada e distinta das anteriores.** O ensaio prova que o backup dos dados do CozziGo restaura num PostgreSQL comum; não cobre configuração do projeto, chaves, Storage, Vault, provedores de login nem funcionamento do serviço de autenticação (seção 7 do documento principal e 12.5).                |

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
| 30/11 ~22:18 | Primeiro `ensaio-backup` real (tag `-3`, execução 46523591797): tudo passa até o catálogo e bloqueia em 14 restrições CHECK reescritas pelo restore (seção 6.3).                                                                                                                            |
| 01/12 ~03:20 | luis aprova e autoriza o merge do #113 (equivalência provada, P1 a P3); `main` em `04b6cef`, CI e Cloudflare verdes (seção 6.4).                                                                                                                                                            |
| 01/12 ~03:50 | luis cria a tag `migracoes-2026-12-01-4` e roda `ensaio-backup` de novo: **sucesso** (execução 46571722755, seção 6.5).                                                                                                                                                                     |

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

- ~~Backup, cifragem, envio e conferência do artefato, restauração~~ **homologados no segundo ensaio** (seção 6.5).
- **Aplicação** (`prevalidar-e-aplicar`): conexão de escrita para aplicar, `supabase db push`, validação posterior e o backup que a precede **nunca rodaram** no hospedado. É o próximo degrau e é o que a D-080 exige.
- **Recuperação de um projeto Supabase inteiro** (camada 4): continua pendente e distinta; o ensaio não a substitui.
- Leitura da regra de tags pela API no hospedado: lida com sucesso nas execuções recentes (ver as seções 2.1 e 6.5).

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
2. ~~**Ensaio de backup e restauração**~~ **homologado em 01/12** (#109 e #113 mesclados; tag `migracoes-2026-12-01-4`, execução 46571722755; seção 6.5).
3. ~~**Atualizar o PR #105 (D-080) com a `main`**~~ **feito em 01/12** por _merge_ da `main` na branch do #105 (sem rebase nem força), com a migração byte a byte idêntica; plano e conferências na seção 7.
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

### 6.5 Segundo ensaio real (01/12/2026): homologação do backup e da restauração

- **Execução:** [run 46571722755](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46571722755), resultado **sucesso**. Tag `migracoes-2026-12-01-4` sobre o commit da `main` `04b6cef2fe5cb85068da5772d512cb41da71f1ba` (inclui o #113). Entradas: projeto `wtscafnacsmyfmqcaffy`, commit `360cab849a422b912d2e5cca490f75559323a0c3`, migração `20261129000000_product_corrections.sql`, operação `ensaio-backup`. Conferido por luis e pela revisão independente diretamente no GitHub.
- **Comprovado:** pré-validação; aprovação humana do ambiente; conexão administrativa somente leitura; TLS com identidade do servidor verificada; histórico remoto de 31 migrações conferido (a única pendente é a aprovada); backup consistente (snapshot) de 51 tabelas; criptografia AES-256; envio, download e conferência do artefato; restauração num PostgreSQL descartável; contagem de linhas igual à origem nas 51 tabelas; **equivalência das 14 restrições CHECK comprovada** pela prova do #113; **catálogo equivalente à origem: 1569 objetos**; limpeza final; job de aplicação ignorado; **nenhuma migração aplicada**.
- **Artefato:** id `15450114139`, nome `ensaio-backup-criptografado-46571722755`, 167901 bytes, retenção de 3 dias, sha256 `591a22893349a48387ab79a3559b2002a81de8fdefc0255e9fb4c135d5ac2efd`.
- **Aviso do `supabase_vault`:** apareceu como **informação**, sem declarar recuperação funcional da extensão (limite 12.9 do documento principal).
- **O que isto NÃO prova:** aplicação de migração e validação posterior (camada 3) e recuperação completa de um projeto Supabase (camada 4). A D-080 **não** foi aplicada.

## 7. Retomada da D-080 (PR #105): plano, ainda não executado

Estado verificado em 01/12: o #105 (rascunho, ponta `360cab849a422b912d2e5cca490f75559323a0c3`, base `b930ed9`) está 19 commits atrás da `main` (`04b6cef`). Um merge de ensaio, feito num diretório de trabalho descartável e sem push, mostrou conflito **apenas** em `docs/DECISOES.md` e `docs/IA_ESTADO.md` (ambos os lados acrescentam um bloco no mesmo ponto). A `main` não altera nenhuma migração, e a migração do #105 é o único arquivo novo em `supabase/migrations/` (a mais recente na `main` é `20261126000000_team_management.sql`, a do #105 é posterior).

**Estratégia (a executar só com autorização de luis):**

1. _Merge_ da `main` dentro da branch do #105 (sem rebase, sem forçar push, histórico preservado). Resolver os dois conflitos de documentação mantendo **os dois blocos**: D-080 antes de D-081 em `DECISOES.md` e, em `IA_ESTADO.md`, os dois registros; nenhuma linha apagada.
2. **Integridade do SQL:** antes e depois do merge, `git hash-object` e `sha256sum` do arquivo `20261129000000_product_corrections.sql` e `node scripts/hosted-db/hash.mjs supabase/migrations/20261129000000_product_corrections.sql` (hoje `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`). Têm de ser idênticos; `git diff <ponta antiga> <ponta nova> -- supabase/migrations` tem de ficar vazio. Qualquer diferença interrompe.
3. Gates completos no resultado: lint, typecheck, formato, vitest, `test:ci-scripts`, `test:hosted-db`, build, pgTAP, API, E2E; CI do #105 verde.
4. **Novos valores do formulário:** o `commit` passa a ser a nova ponta do #105 (muda); `migracoes` e `sha256` permanecem iguais **só se** o item 2 confirmar. Tag nova (a tag fica sobre a `main`; o formulário aponta o commit do #105 como nos ensaios).
5. Repetir `somente-prevalidar` com o commit novo (a única pendente tem de ser a D-080).
6. Revisão do SQL e da pré-validação por luis; só então `prevalidar-e-aplicar` com aprovação do ambiente `banco-testes-escrita` (primeira vez que a camada 3 roda). Conferir o resumo: backup preservado, aplicação, validação posterior.
7. Só depois, com autorização separada, merge do #105 (publica o site) e conferência no aplicativo com conta fictícia (renomear, arquivar e reativar produto).

Fora deste plano: Fornecedores (#98, #102 e #111) e a Fatia E (#112) não são tocados; fornecedores precisam de versão de migração nova antes de entrar.

### 7.1 Execução da atualização do #105 (01/12/2026, com autorização de luis)

- **Antes:** ponta do #105 `360cab849a422b912d2e5cca490f75559323a0c3` (base `b930ed9`); `main` `90e7f5e80ac9108b1296846a11d86c1faa0a8f9f` (#113 e #110 mesclados).
- **Arquivo SQL, antes e depois (idênticos):** `supabase/migrations/20261129000000_product_corrections.sql`, 9668 bytes, blob Git `a34aa9e477280df37a59b932ca8e6be4699a01cb`, sha256 `af749fdefe661c29ca52a6642e1aaf005c3740dd5c339f29f7d6bad3ec5308f4`; pacote de migração (`scripts/hosted-db/hash.mjs`) `49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`. `git diff` de `supabase/` e de `src/` contra a ponta antiga: vazio.
- **Como:** _merge_ da `main` na branch do #105 (sem rebase, sem push forçado). Conflitos só em `docs/DECISOES.md` e `docs/IA_ESTADO.md`, resolvidos mantendo D-080 antes de D-081 e todos os históricos. O que entra do lado da `main` é só o fluxo de migrações controladas (workflow, `scripts/hosted-db`, testes, documentos).
- **Pequenos ajustes de documentação no mesmo commit:** contagem das pré-validações (quatro), #111 = Fornecedores e #112 = Fatia E, texto histórico × atual, e a seção 6 de `FASE_CORRIGIR_CADASTRO.md` (aplicação pelo fluxo controlado, sem `db push` manual e sem a Equipe pendente: a migração da Equipe já está no hospedado).
- **Valores para a próxima pré-validação:** ver a mensagem de entrega; `migracoes` e `sha256` não mudam, o `commit` passa a ser a nova ponta do #105.
