# Migrações controladas do banco hospedado (D-081)

**Estado (30/11/2026):** mesclado na `main` (#106) e **ativado por luis**; **leitura validada** no hospedado (primeira pré-validação real com sucesso, só leitura). **Escrita, backup, envio do artefato, restauração e aplicação ainda não foram homologados no hospedado, e nenhuma migração foi aplicada pelo fluxo.** Evidências e próximos passos: [MIGRACOES_CONTROLADAS_REGISTRO.md](MIGRACOES_CONTROLADAS_REGISTRO.md). As seções 5 e 6 descrevem a configuração e o uso; as seções 8 a 10 são o texto da revisão de 29/11/2026, escrita **antes** da ativação (os trechos "desligado" e "nada configurado" dela são históricos).

## 1. Em poucas palavras

- Migração no Supabase hospedado passa a ser feita **pelo navegador**, por um workflow do GitHub Actions **disparado à mão**. Nenhuma sessão de IA recebe senha do banco, e o computador de luis não é necessário.
- O workflow tem **duas etapas separadas**: a **pré-validação** só lê o banco (com um papel sem permissão de escrita); a **aplicação** só começa depois que **luis aprova** no GitHub, e repete todas as conferências.
- Só passa **exatamente** a lista de arquivos aprovada, com o **sha256** aprovado, do **commit exato** com CI verde. Qualquer outra pendência, ordem errada ou diferença **bloqueia sem tocar no banco**. Nunca usa `--include-all`.
- Antes de aplicar faz **backup** (todos os esquemas do aplicativo, histórico de migrações e dados das contas), confere linha a linha por tabela, **criptografa**, decifra de volta, **envia ao GitHub, baixa de volta e confere**. Só então aplica. Depois valida histórico, pendências, contagens, RLS e advisors.
- O workflow só roda a partir de uma **tag `migracoes-*`** criada por luis sobre um commit que já está na `main`. A tag é a aprovação independente do código do workflow e dos scripts.
- A conexão com o banco **verifica a identidade do servidor** (TLS `verify-full` com o certificado do Supabase); sem isso, bloqueia.
- Não faz merge nem publica o site. Custo: **zero** no plano atual.

## 2. Aprovação obrigatória: o GitHub atual suporta?

Verificado em 29/11/2026:

| Item                                        | Situação                                                                                                                                              | Fonte                                                |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Visibilidade do repositório                 | **pública**, conta pessoal                                                                                                                            | API do GitHub (`private: false`, `owner.type: User`) |
| Revisor obrigatório por ambiente            | **suportado**: no Free, Pro e Team só em repositório **público**                                                                                      | docs do GitHub, "Deployments and environments"       |
| Segredos por ambiente                       | **suportado**: no Free, só em repositório público                                                                                                     | idem                                                 |
| Segredo só chega ao job depois da aprovação | sim ("a job cannot access environment secrets until one of the required reviewers approves it")                                                       | idem                                                 |
| Restringir o ambiente a tags `migracoes-*`  | suportado ("Selected branches and tags", regra de tag)                                                                                                | idem                                                 |
| Regra (ruleset) de tags                     | suportada em repositório público: restringe criação, atualização e exclusão                                                                           | API do GitHub (rulesets)                             |
| Impedir que administrador pule a aprovação  | suportado (desmarcar "Allow administrators to bypass")                                                                                                | idem                                                 |
| Proteção da `main`                          | ruleset `main-protegida` ativo: PR obrigatório, `quality` e `banco-api-e2e` obrigatórios, **0 aprovações**, sem force-push, sem exclusão, sem exceção | API do GitHub (rulesets)                             |

O plano exato da conta não pôde ser lido desta sessão (a API de usuário é bloqueada), mas para repositório público o plano não muda nada acima.

**Conclusão:** a aprovação obrigatória funciona hoje. Duas ressalvas, tratadas no código:

1. **Se o repositório ficar privado** no plano Free, o GitHub desliga revisor e segredos de ambiente. O workflow confere a visibilidade e a proteção do ambiente em toda execução e **bloqueia** se algo faltar (falha fechada). Alternativas seguras nesse caso: manter o repositório público (recomendado enquanto o código não tiver segredo); ou um plano que tenha revisor obrigatório em repositório privado (pela documentação, Free, Pro e Team só têm em público, então seria Enterprise; o Pro dá segredos de ambiente em privado, mas **não** o revisor). Sem revisor, não use este fluxo: volte ao procedimento manual da FASE_08_4C. Essa mudança precisa de nova decisão.
2. **Uma pessoa só.** luis dispara e aprova. Por isso "Prevent self-review" precisa ficar **desmarcado** (senão ninguém aprova). A aprovação vira um segundo passo deliberado, depois de ler o resumo da pré-validação, e não uma revisão por duas pessoas. Quando houver uma segunda pessoa de confiança, cadastre-a como revisora e marque "Prevent self-review".

## 3. Como funciona (arquitetura)

```
luis cria a tag migracoes-AAAA-MM-DD-n sobre um commit da main (aprova o código do fluxo)
  │  Actions > "Migrações do banco hospedado (manual)" > Run workflow > escolhe A TAG
  ▼
┌─ Job 1: Pré-validar ── ambiente banco-testes-leitura ── papel ci_leitura (só leitura) ─┐
│ código da TAG · CLI do package-lock · cliente Postgres fixado por digest               │
│ do commit pedido só lê supabase/migrations, como DADO                                   │
│ confere: tag e regra de tags · TLS verificado · entradas · projeto · CI · origem ·      │
│   proteção do ambiente de escrita · sha256 · marcador "testes" · histórico (nome e      │
│   conteúdo do que já foi aplicado) · dry-run exato                                      │
└────────────────────────────────────────────────────────────────────────────────────────┘
  │  (se "prevalidar-e-aplicar") GitHub pede aprovação: "Review deployments"
  ▼  luis aprova → só então os segredos de escrita existem para o job
┌─ Job 2: Aplicar ── ambiente banco-testes-escrita (revisor obrigatório, só tags) ───────┐
│ A. repete TODAS as conferências · backup (pg_dump de todos os esquemas do aplicativo    │
│    + dados de auth) · contagem por tabela · sumário · gpg AES-256 · decifra de volta   │
│ B. envia o backup cifrado + manifesto como artefato (falhou? PARA, nada aplicado)       │
│ C. baixa o artefato pela API e compara os hashes com o manifesto → marca "preservado"   │
│ D. só com a marca: confere de novo histórico e contagens = estado do backup →           │
│    supabase db push (sem --include-all) → notify pgrst → validação posterior           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

Arquivos: `.github/workflows/migracoes-hospedado.yml`, `.github/CODEOWNERS` (avisa luis; não é aprovação), `scripts/hosted-db/` (`lib.mjs` regras puras, `flow.mjs` etapas, `tools.mjs` ferramentas, `github.mjs` consultas ao GitHub, `run.mjs` entrada, `fingerprint.mjs` impressão digital do código, `hash.mjs` sha256, `papel-leitura.sql` e `remover-papel-leitura.sql`).

### Requisito por requisito

| Requisito                                                        | Como está garantido                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disparo exclusivamente manual                                    | único gatilho `workflow_dispatch`; teste estático recusa qualquer outro                                                                                                                                                                               |
| Pré-validação separada da execução                               | dois jobs, dois ambientes, duas credenciais; a pré-validação usa papel `ci_leitura` (somente leitura, sem acesso às tabelas do aplicativo; testado com o script real)                                                                                 |
| Autorização humana antes de alterar                              | job `aplicar` no ambiente com revisor obrigatório; o script confere pela API revisor, "sem bypass de administrador" e política `tag:migracoes-*`                                                                                                      |
| Código do fluxo aprovado por alguém além do CI                   | execução só por tag `migracoes-*` cujo commit está na `main`; regra de tags (criação, atualização e exclusão restritas) conferida pela API; o job mostra a impressão digital do código (workflow, CODEOWNERS, package-lock, `scripts/hosted-db/`)     |
| Projeto autorizado                                               | entrada `projeto` = variável `SUPABASE_PROJECT_REF` = projeto embutido na conexão; banco precisa se declarar `testes` no marcador `private.environment_marker`                                                                                        |
| Commit exato e CI                                                | SHA de 40 caracteres; `quality` e `banco-api-e2e` verdes **nesse SHA** (app 15368); commit na `main` ou ponta de PR aberto deste repositório                                                                                                          |
| Dry-run e comparação exata                                       | `db push --dry-run` nas duas etapas; lista idêntica à aprovada                                                                                                                                                                                        |
| Migrações inesperadas, fora de ordem ou diferentes das aplicadas | pendentes = aprovadas; versão anterior à última aplicada bloqueia; versão no banco que não existe no commit bloqueia; **nome ou conteúdo (normalizado) de migração já aplicada diferente do commit bloqueia**                                         |
| Sem `--include-all`                                              | nunca aparece no código; a função que chama a CLI recusa o argumento                                                                                                                                                                                  |
| Backup recuperável antes de aplicar                              | etapas A→B→C→D; a etapa D exige a marca de "preservado" (só criada na C, depois de baixar o artefato e conferir os hashes); sem marca, manifesto com mais de 1 h, outro commit, hash diferente, histórico ou contagens diferentes do backup: bloqueia |
| TLS com identidade do servidor                                   | `sslmode=verify-full` (ou `verify-ca`) com o certificado do Supabase em `SUPABASE_SSL_CA`; sem certificado ou com `require`/`prefer`/`disable`: bloqueia                                                                                              |
| Proteger credenciais, backups e logs                             | segredos só por ambiente; senha por variável de ambiente; valores mascarados; mensagens limpas; backup só sai cifrado (frase de pelo menos 32 caracteres); o `.dump` aberto é apagado mesmo em falha                                                  |
| Execuções simultâneas                                            | `concurrency: banco-hospedado` sem cancelamento                                                                                                                                                                                                       |
| Permissões mínimas e versões fixadas                             | `permissions: {}` e só leitura por job; ações por SHA; CLI 3.0.0 pelo `package-lock`; cliente Postgres 17.9 por digest                                                                                                                                |
| Validar depois                                                   | histórico, pendências, marcador, contagens, tabela nova sem RLS, advisors novos                                                                                                                                                                       |
| Sem merge ou deploy                                              | sem permissão de escrita no repositório; não chama Cloudflare                                                                                                                                                                                         |
| Recuperação documentada                                          | seção 7                                                                                                                                                                                                                                               |

## 4. Custos

- **GitHub Actions:** gratuito em repositório público (executores padrão). Cada execução leva poucos minutos. Artefatos de repositório público não consomem cota paga.
- **Supabase:** nada novo; usa o pooler já incluído no plano Free.
- **Ferramentas:** todas gratuitas.
- **Total previsto: R$ 0.** Se o repositório ficar privado, ver a seção 2.

## 5. Configuração única pelo navegador (só depois do merge deste PR)

Tempo estimado: 30 a 40 minutos. Nenhum terminal. Não cole senhas no chat. Tenha um gerenciador de senhas aberto.

### 5.1 Supabase

1. Projeto `cozinha-saas-testes` > **SQL Editor** > **New query**. Cole `scripts/hosted-db/papel-leitura.sql` e **Run**.
2. O resultado mostra `ci_leitura` e uma senha. Guarde no gerenciador (não aparece de novo).
3. **Connect** > aba **Session pooler**. Copie o endereço `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`.
4. Monte os dois endereços: **escrita** (senha do banco) e **leitura** (`ci_leitura.<ref>` e a senha do passo 2). Senha só com letras e números.
5. Recomendado: **Project Settings > Database > Reset database password**.
6. **Certificado do servidor (novo):** em **Project Settings > Database > SSL configuration**, baixe o certificado (arquivo `.crt`, texto que começa com `-----BEGIN CERTIFICATE-----`). Ele é público. Você vai colá-lo inteiro no passo 5.5.

### 5.2 GitHub: ambiente de leitura

1. **Settings > Environments > New environment** `banco-testes-leitura`.
2. **Deployment branches and tags > Selected branches and tags > Add deployment branch or tag rule > Tag** com o padrão `migracoes-*`.
3. Segredo `SUPABASE_DB_URL_LEITURA` = endereço de leitura.
4. Variáveis: `SUPABASE_PROJECT_REF` (20 caracteres), `AMBIENTE_ESPERADO` = `testes`.

### 5.3 GitHub: ambiente de escrita

1. **New environment** `banco-testes-escrita`.
2. **Required reviewers**: `luisdienstmanntd`. **Prevent self-review desmarcado**.
3. **Desmarque "Allow administrators to bypass configured protection rules"**.
4. **Selected branches and tags > Tag** `migracoes-*` (apenas esta regra).
5. Segredos: `SUPABASE_DB_URL_ESCRITA`; `BACKUP_PASSPHRASE` = frase de **pelo menos 32 caracteres** do gerenciador. **Sem a frase o backup não abre.**
6. Variáveis: `SUPABASE_PROJECT_REF` e `AMBIENTE_ESPERADO = testes`.

### 5.4 Regra de tags (novo)

**Settings > Rules > Rulesets > New ruleset > New tag ruleset.** Nome `tags-migracoes`; _Enforcement_ **Active**; _Target tags_ **Include by pattern** `migracoes-*`; marque **Restrict creations**, **Restrict updates** e **Restrict deletions**; em _Bypass list_ deixe **apenas** o papel _Repository admin_ (você). Salve. Sem esta regra o workflow bloqueia. Se a API não deixar o workflow ler a regra, crie a variável `TAGS_PROTEGIDAS_CONFIRMADO = sim` nos dois ambientes (aparece como aviso no resumo).

### 5.5 Certificado e modo TLS (novo)

Em cada ambiente, **Environment variables**: `SUPABASE_SSL_CA` = o conteúdo completo do `.crt` (várias linhas); `SSL_MODE` = `verify-full` (padrão se ausente; `verify-ca` só se `verify-full` falhar no primeiro teste por causa do nome do servidor). Não existe modo sem verificação.

### 5.6 Ligar

**Settings > Secrets and variables > Actions > Variables:** `MIGRACOES_HOSPEDADO_ATIVO` = `sim`. Apagar a variável desliga tudo.

## 6. Uso no dia a dia (navegador ou celular)

**Liberar uma versão do fluxo (uma vez, e de novo a cada mudança em `.github/workflows/migracoes-hospedado.yml`, `.github/CODEOWNERS`, `scripts/hosted-db/` ou `package-lock.json`).** Leia o que mudou na `main` desde a última tag (o PR avisa você pelo CODEOWNERS). Depois: **Releases > Draft a new release > Choose a tag > digite `migracoes-AAAA-MM-DD-1` > Create new tag on publish**, alvo = commit da `main` que você leu > **Publish** (pode ser pré-lançamento). Só você consegue criar a tag.

**Aplicar uma migração:**

1. Quem preparou a migração escreve no PR o **commit** (SHA completo), a lista **migracoes** e o **sha256** (`node scripts/hosted-db/hash.mjs supabase/migrations/<arquivo>.sql`). Leia o SQL: aprovar o sha256 é aprovar esse conteúdo.
2. **Actions** > **Migrações do banco hospedado (manual)** > **Run workflow** > _Use workflow from_ = **a tag** (não a `main`; a `main` bloqueia) > preencha `projeto`, `commit`, `migracoes`, `sha256` > `operacao` = **somente-prevalidar**.
3. Leia o resumo do job **Pré-validar**. A primeira execução real também confirma o TLS e o papel de leitura no pooler.
4. Para aplicar: mesmos valores, `operacao` = **prevalidar-e-aplicar**; no aviso **Review deployments**, marque `banco-testes-escrita` e **Approve and deploy**.
5. O job **Aplicar** mostra as etapas A a D; ao final, **Concluído** e o artefato `backup-criptografado-…` (14 dias).
6. Merge e publicação do site continuam sendo um passo seu e separado.

Exemplo: a D-080 (PR #105, ponta `360cab849a422b912d2e5cca490f75559323a0c3`) daria `migracoes = 20261129000000_product_corrections.sql` e `sha256 = 49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d` (válido só para esse commit).

## 7. Se algo falhar (recuperação)

**A. ⛔ BLOQUEADO (código 2).** Nada foi alterado. Se o bloqueio foi no backup, no envio ou na conferência do artefato, **nenhuma migração foi aplicada**. Corrija e dispare de novo.

**B. ❌ FALHOU durante a aplicação, "nenhuma migração entrou no histórico".** O Postgres desfez a transação; o banco está como antes. Corrija em um novo commit (novo sha256).

**C. ❌ FALHOU com "entraram no histórico antes da falha" ou histórico ilegível.** Não dispare às cegas; rode **somente-prevalidar** com a lista restante. Preferir migração corretiva para frente.

**D. ❌ "Aplicada, mas a validação posterior falhou".** Avalie: corretiva para frente ou restauração. Obs.: a comparação de contagens supõe banco ocioso; escrita concorrente de um teste manual pode causar falso alarme.

### 7.1 Backup dos dados do CozziGo × recuperação completa do projeto Supabase

O backup deste fluxo é um **backup dos dados do CozziGo**, não uma imagem do projeto. O plano Free não tem backup automático nem restauração pontual.

| Componente                                                                                                                          | Coberto?                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Estrutura e dados de **todos** os esquemas do aplicativo (`public`, `private` e qualquer outro não gerenciado, descobertos na hora) | **Sim**, com permissões (ACL), políticas RLS, funções e gatilhos, conferido por contagem de linhas e sumário   |
| `auth` (contas): estrutura e dados                                                                                                  | **Sim** (desde o ensaio, seção 12; antes só dados). A estrutura é do Supabase e pode divergir numa versão nova |
| Histórico de migrações (`supabase_migrations`)                                                                                      | **Sim**                                                                                                        |
| Esquemas gerenciados pelo Supabase (`storage`, `realtime`, `extensions`, `graphql`, `vault`, `cron`…)                               | **Não** (estrutura)                                                                                            |
| Arquivos do **Storage**                                                                                                             | **Não**; o resumo avisa quantos objetos existem                                                                |
| Segredos do **Vault** e jobs do **pg_cron**                                                                                         | **Não**; o resumo avisa as contagens                                                                           |
| Papéis, senhas, chaves de API, JWT secret, SMTP, provedores de login, URLs, configuração do projeto                                 | **Não**                                                                                                        |
| Edge functions, extensões habilitadas, rede, domínio                                                                                | **Não**                                                                                                        |

**Recuperação completa do projeto** = recriar o projeto Supabase e reconfigurar manualmente tudo o que está marcado como **Não**, e só depois restaurar os dados. Ordem: (1) projeto novo e configurações; (2) aplicar as migrações do repositório até a versão do backup (cria a estrutura); (3) restaurar as contas e depois o aplicativo. **Atenção (revisão de 30/11):** `auth-dados.dump` guarda agora a estrutura **e** os dados do `auth`, e as restrições entram depois dos dados, então um `pg_restore --data-only` direto num `auth` que já existe pode falhar por ordem de chaves estrangeiras. Em **banco comum vazio**: `pg_restore --no-owner --clean --if-exists` de `auth-dados.dump` e depois de `app.dump`. Em **projeto Supabase novo** (estrutura do `auth` já existe): restaure o `auth-dados.dump` completo num PostgreSQL temporário, gere dele um dump só de dados (`pg_dump --data-only --format=custom --schema auth`, que ordena as chaves estrangeiras) e carregue esse com `pg_restore --data-only --no-owner`; depois restaure `app.dump`. Os dois caminhos estão testados localmente com a estrutura real do `auth` do Supabase e dados fictícios (`tests/hosted-db/auth-real.test.mjs` e `regressao-aplicacao.test.mjs`); **num projeto Supabase real ainda não foram ensaiados**. O produto ainda é só piloto de testes, com dados fictícios.

Comandos de referência (computador de confiança; nunca numa sessão de IA):

```
gpg --decrypt app.dump.gpg > app.dump                 # pede a BACKUP_PASSPHRASE
pg_restore --list app.dump                            # confere o conteúdo
pg_restore --data-only --table=<tabela> --dbname="<conexão de escrita>" app.dump
```

## 8. Riscos e limitações

- **O SQL da migração roda como `postgres`.** A trava é humana (sha256 + leitura do SQL).
- **Alteração não autorizada do workflow ou dos scripts:** mitigada pela execução só por tag criada por luis (seção 6), regra de tags, política de implantação por tag e CODEOWNERS (aviso). Risco restante: um token ou sessão que aja com a identidade de administrador de luis pode criar tag; mantenha a conta com autenticação em dois fatores e não entregue tokens de administrador a automações.
- **Aprovação de uma pessoa só**: luis dispara, cria a tag e aprova. Não é revisão por duas pessoas. Quando houver segunda pessoa, cadastre-a e marque "Prevent self-review".
- **Artefatos de repositório público podem ser baixados por qualquer usuário logado no GitHub.** O backup só sai cifrado; a segurança depende da frase (≥32 caracteres, gerada). Alternativa mais forte: cifrar com chave pública (gpg assimétrico), guardando a privada fora do GitHub; fica como melhoria.
- **Não testado contra o projeto hospedado.** Só a primeira execução real confirma: endereço e nome do certificado no pooler (se `verify-full` falhar por nome, usar `SSL_MODE = verify-ca`), permissões do `pg_dump` como `postgres`, leitura do ambiente e das regras pela API (se falhar, bloqueia) e os advisors com o papel de leitura.
- **Contagens depois da aplicação** supõem banco ocioso (ver caso D).
- **Comparação de conteúdo já aplicado** usa o texto das instruções que a CLI guarda; comentários e espaços são ignorados. Conteúdo estranho pode gerar bloqueio indevido (falha fechada, nunca aplica a mais).
- **Fila de concorrência:** uma rodando e uma esperando; a terceira substitui a que espera.
- **Terminal local em paralelo:** as conferências detectam divergência, mas não impedem. Depois de ligado, use só este caminho.
- **Projeto Free pausa** por inatividade; despause e repita.
- **Backups por 14 dias** na aplicação e **3 dias** no ensaio (o resumo mostra a retenção realmente usada; um teste estático compara com o YAML).
- **Mantenha o aplicativo sem uso (sem escritas) entre o backup e a aplicação.** Contagens iguais antes e depois **não** provam que o conteúdo das linhas ficou igual: um `UPDATE` não muda contagem. O backup é de um instante; se alguém escrever no banco depois dele, o que for escrito não estará no backup, e a conferência só acusa mudança de histórico e de contagem.

## 9. Testes

- `tests/ci/hosted-db-lib.test.mjs` (job `quality`, 54 testes): regras puras, TLS, tag e regra de tags, conteúdo aplicado, a matriz dos PRs #98, #102 e #105, manifesto, cobertura de esquemas, impressão digital, CODEOWNERS e conferências estáticas do YAML (gatilho, tag, permissões, ações fixadas, ordem backup < upload < conferência < aplicação, artefato só cifrado).
- `tests/hosted-db/flow.test.mjs` (job `banco-api-e2e`, `npm run test:hosted-db`, 32 testes): bancos descartáveis com CLI, `pg_dump`/`pg_restore` em contêiner e `gpg` reais. Inclui: papel `ci_leitura` real (pré-validação e dry-run passam; não lê dados, não escreve); esquemas extras e avisos de Storage; falha de upload, download, artefato corrompido ou incompleto, backup adulterado, etapa C pulada; mudança de dados ou histórico entre backup e aplicação; falha de `pg_dump`, criptografia, decifragem, sumário e contagem (sem `.dump` aberto); tag/commit/regra de tags; mesma versão com conteúdo ou nome diferente; e um servidor Postgres com TLS e autoridade gerada na hora (`verify-full` ok, autoridade errada falha, nome errado falha, `verify-ca` ok, `require` bloqueia).

## 10. Revisão técnica de 29/11/2026 (parecer, registro histórico)

Revisão direcionada a pedido de luis após a auditoria do PR #106. Tudo na mesma branch; nada configurado, nada aplicado, nada no Supabase hospedado.

| #   | Ponto                       | Resultado                                                                                                                                                                                                                                                                                              |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `ci_leitura` com a CLI real | **Resolvido (medido).** Com o script real do papel, a CLI faz dry-run e a pré-validação passa; o papel não lê tabelas do aplicativo nem `auth.users`, e não escreve. Pendente: confirmar no pooler hospedado (primeira execução, `somente-prevalidar`).                                                |
| 2   | Estratégia de backup        | **Esclarecido e ampliado.** Todos os esquemas do aplicativo agora entram (antes eram fixos); a tabela da seção 7.1 separa dados do CozziGo de recuperação completa; lacunas aparecem como aviso no resumo e no manifesto.                                                                              |
| 3   | Falhas                      | **Corrigido.** Antes, o upload vinha **depois** da aplicação (migração podia entrar sem backup preservado). Agora: backup → upload → download e conferência → só então aplicar, com marca de "preservado", frescor de 1 h e comparação de hashes, histórico e contagens. Cada falha acima foi testada. |
| 4   | TLS                         | **Resolvido (testado).** `verify-full`/`verify-ca` com o certificado do Supabase; `require` e afins bloqueiam; testado com servidor TLS real, nas duas ferramentas (libpq e CLI). Pendente: nome do certificado no pooler.                                                                             |
| 5   | Alteração não autorizada    | **Reduzido.** Execução só por tag `migracoes-*` + regra de tags + política do ambiente + impressão digital + CODEOWNERS. Resta: identidade de administrador de luis comprometida.                                                                                                                      |
| 6   | Seleção com #98/#102/#105   | **Resolvido (testado).** Mesma versão com outro nome ou conteúdo bloqueia; versão anterior à última aplicada bloqueia; nunca `--include-all`. Se #102 entrar antes de #98/#105 (ou o contrário), o fluxo recusa a segunda até a migração ganhar versão nova.                                           |
| 7   | Testes                      | **Feito.** De 30 para 43 e de 19 para 32 testes, nenhum enfraquecido.                                                                                                                                                                                                                                  |

**Riscos que permanecem:** nada exercitado contra o Supabase hospedado; restauração real não ensaiada; Storage, Vault, pg_cron e configurações do projeto fora do backup; artefato cifrado em repositório público (depende da frase); aprovação de uma só pessoa; SQL da migração roda como `postgres`.

**Aptidão:** apto para **integração (merge) como infraestrutura desligada**, depois da sua autorização. **Não** apto para aplicar migração hospedada antes de: configuração das seções 5.1–5.5, primeira execução `somente-prevalidar` com sucesso e, de preferência, o ensaio de restauração.

## 11. Atualização das ações do GitHub (Node 24)

O aviso de depreciação do Node.js 20 vinha das ações `checkout` e `setup-node` (e `upload-artifact`, que roda só na aplicação). Todas continuam **fixadas por SHA de commit**; troca feita só no workflow `migracoes-hospedado.yml`:

| Ação                      | Antes (Node 20)    | Depois (Node 24)                                                            |
| ------------------------- | ------------------ | --------------------------------------------------------------------------- |
| `actions/checkout`        | v4.4.0 `11d5960a…` | v6.1.0 `d23441a48e516b6c34aea4fa41551a30e30af803` (publicada em 16/07/2026) |
| `actions/setup-node`      | v4.4.0 `49933ea5…` | v6.5.0 `249970729cb0ef3589644e2896645e5dc5ba9c38` (13/07/2026)              |
| `actions/upload-artifact` | v4.6.2 `ea165f8d…` | v6.0.0 `b7c566a772e6b6bfb58ed0dc250532a479d7789f` (12/12/2025)              |

Conferido no `action.yml` de cada commit: `using: node24`; mesmas entradas e saídas usadas aqui (`artifact-id`, `retention-days`, `if-no-files-found`, `persist-credentials`). Escolhas deliberadas: `upload-artifact` v6 e não v7, porque a v7 acrescenta a opção `archive` (artefato sem zip) e este fluxo espera sempre `.zip`; `setup-node` v6 liga cache automático se o `package.json` declarar `packageManager`, então o workflow passa `package-manager-cache: false` (o teste exige nos dois jobs). **A tag `migracoes-2026-11-30-1` não é alterada**: continua apontando para o workflow antigo. Para usar o novo é preciso uma tag nova sobre um commit da `main` que contenha esta mudança. O `quality.yml` usa ações por tag flutuante (`@v4`) e não faz parte desta troca.

## 12. Ensaio de backup e restauração (`ensaio-backup`, extensão da D-081)

**Situação:** implementado em PR rascunho, testado só em bancos descartáveis; **nunca rodou no hospedado**. Só vale depois de merge autorizado e de uma **nova tag** (a tag `migracoes-2026-11-30-2` aponta para o workflow sem esta operação).

### 12.1 O que faz

Prova, sem aplicar migração e sem escrever no banco hospedado: conexão administrativa, backup consistente, cifragem, envio ao GitHub, download de volta, decifragem e **restauração num PostgreSQL descartável dentro do executor do GitHub**, comparando o restaurado com a origem.

Como disparar (depois do merge e de uma tag nova): **Actions > Migrações do banco hospedado (manual) > Run workflow >** _Use workflow from_ = a tag nova > preencha `projeto`, `commit`, `migracoes`, `sha256` com os mesmos valores de uma pré-validação > `operacao` = **ensaio-backup**. O job **Ensaio** pede a aprovação do ambiente `banco-testes-escrita` (mesmo revisor). Os valores de `commit`, `migracoes` e `sha256` só alimentam as conferências de entrada; **nenhuma migração é aplicada**, nem a aprovada.

### 12.2 Arquitetura

Job `ensaio` no mesmo workflow (`needs: prevalidar`, pré-validação somente leitura primeiro). Etapas:

| Etapa | Recebe o segredo do banco?   | O que faz                                                                                                                                                                                                                                                                                                                        |
| ----- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | Sim (conexão administrativa) | Mesmas conferências da aplicação (tag, regra de tags, ambiente, projeto, marcador, TLS `verify-full`, sha256, CI). Abre um **snapshot** em sessão `repeatable read` somente leitura, lê contagens, catálogo e extensões nele e faz `pg_dump --snapshot` (aplicativo e `auth` inteiro). Cifra, decifra de volta, grava manifesto. |
| B     | Não                          | Sobe só `*.gpg` e `manifesto.json` (3 dias).                                                                                                                                                                                                                                                                                     |
| C     | Não                          | Baixa o artefato de volta e confere hashes, manifesto e arquivos (mesmo código da aplicação).                                                                                                                                                                                                                                    |
| E     | Não (só a frase do backup)   | Decifra para uma pasta temporária, sobe um PostgreSQL descartável (imagem fixada por digest, `--network none`), restaura `auth` e depois o aplicativo, compara com a origem e apaga tudo (inclusive em falha).                                                                                                                   |

O código de A, B e C é o da aplicação (`backupPhase`, `verifyPreserved`); o ensaio só liga o modo "somente leitura, sem CLI do Supabase". O caminho do ensaio **não importa** a fase de aplicação, não tem a CLI (qualquer chamada falha), só aceita `pg_dump` como ferramenta de cliente, e as consultas ao hospedado rodam com `default_transaction_read_only = on`. Testes estáticos recusam `db push`, `--include-all` e `run.mjs aplicar` nesse job.

### 12.3 Consistência (snapshot)

Contagens por tabela, catálogo e dump saem **do mesmo snapshot**, então o uso do site durante o backup não vira "diferença" de recuperação. A restauração é comparada com o snapshot, nunca com o banco vivo. Se o ambiente não aceitar snapshot exportado (possível no pooler), o ensaio **falha com bloqueio** em vez de comparar números de momentos diferentes; isso nunca é apresentado como recuperação válida.

### 12.4 O que a restauração confere

Contagem de linhas por tabela e, no catálogo (esquemas do aplicativo **e** `auth`), por categoria: esquemas e donos; tabelas, views, sequências e tipos (donos, tipo, opções como `security_invoker`); colunas (tipo, obrigatoriedade, padrão, identidade, posição); tipos enum e domínios; sequências (parâmetros e coluna dona); restrições (inclusive chaves estrangeiras, todas validadas); índices; gatilhos (definição **e estado ligado/desligado**); regras; funções (definição completa, `SECURITY DEFINER`, configuração como `search_path`, dono); RLS ligada e forçada; políticas; privilégios de tabelas, colunas, funções e esquemas **com grant option**; privilégios padrão por esquema; extensões. As definições são comparadas **exatamente como o PostgreSQL as imprime** (sem remover espaços, que dentro de literais SQL mudam o significado) por resumo md5. A restauração mantém os **donos** (sem `--no-owner`): os papéis citados são criados vazios (sem login e sem senha). Mostra só **categoria e nomes de objetos** (nunca linhas). Qualquer diferença bloqueia o ensaio.

**Limites, para não declarar equivalência completa:** não comparamos o valor atual das sequências (não é consistente com o snapshot), privilégios padrão globais (sem esquema), configurações por papel ou banco (`ALTER ROLE ... SET`), gatilhos de evento, publicações, agregados, comentários, versões de extensões, nem conteúdo linha a linha (só contagem; veja a nota de aplicação na seção 8). Papéis e senhas do Supabase não são restaurados. O texto de definições pode variar entre versões **maiores** do PostgreSQL; o ensaio usa a mesma versão maior e uma diferença bloqueia em vez de ser ignorada.

### 12.5 Restaurar num PostgreSQL descartável × recuperar um projeto Supabase

| Aspecto                                                            | Ensaio (PostgreSQL descartável)                              | Projeto Supabase novo                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------ | --------------------------------------------- |
| Dados e estrutura do CozziGo, RLS, políticas, funções, privilégios | **Provado**                                                  | Esperado, mas não provado                     |
| Contas (`auth`)                                                    | Restauradas num PostgreSQL comum (pode divergir do Supabase) | Dependem da versão do serviço de autenticação |
| Papéis do Supabase (`anon`, `authenticated`…), extensões           | Criados vazios só para reproduzir permissões                 | Já existem; podem ter diferenças              |
| Storage, Vault, pg_cron, chaves, JWT, SMTP, provedores, domínio    | **Fora**                                                     | Exigem recriação manual                       |
| Tempo e passos reais de recuperação                                | Não medidos                                                  | Só um ensaio manual em projeto novo mede      |

Conclusão: o ensaio prova que o **backup é válido e completo para os dados do CozziGo**. **Não** prova a recuperação de um projeto Supabase inteiro.

### 12.6 Segurança

Repositório público: só `*.gpg` e `manifesto.json` saem do executor; o manifesto passa por lista de campos permitidos e padrões (sem URL, e-mail, senha, chave, nomes de pessoas ou linhas), antes de ser gravado. A frase do backup só existe como segredo do ambiente. Cópias abertas (`*.dump`, pasta temporária, contêiner descartável) são apagadas ao fim, mesmo em falha (passo final com `if: always()` e `finally` no código).

### 12.7 Limitações e riscos

- Só roda no hospedado depois de merge e tag nova; as primeiras execuções podem **falhar por motivo do ambiente** (snapshot no pooler, dump completo de `auth`, diferença de versão do PostgreSQL ao reconstruir políticas). Falhar aqui não altera o banco.
- Imagem do PostgreSQL de teste ≠ servidor do Supabase: pode haver diferenças de extensões ou de forma de impressão de expressões; o ensaio acusa em vez de ignorar.
- Conferência cobre os esquemas do aplicativo e `auth`; Storage, Vault, pg_cron e configuração do projeto continuam fora. No `auth` restaurado num PostgreSQL comum, objetos que dependem de serviços internos do Supabase (donos como `supabase_auth_admin`, privilégios padrão desses papéis) são recriados como papéis vazios: a comparação prova a estrutura, não o funcionamento do serviço de autenticação. Nos testes locais o `auth` real foi copiado com `--no-owner` e sem os privilégios padrão desses papéis, porque o `postgres` local não é superusuário; a fidelidade dos donos reais só aparece na execução hospedada.
- A conexão administrativa tem poder de escrita se usada por outro código; neste caminho ela é aberta só para leitura por código revisado e testado, não por restrição do servidor.

### 12.8 Revisão independente de 30/11/2026 (PR #109): P1 a P5

- **P1, logs públicos:** nenhuma saída bruta de `psql`, `pg_dump`, `pg_restore`, CLI ou Postgres chega ao log ou ao Step Summary. Erros viram uma **classificação controlada** (tabela fixa em `diagnose`, mais SQLSTATE quando houver) e o texto "detalhes omitidos de propósito"; `DETAIL`, `CONTEXT`, `COPY`, `LINE`, mensagens de função (`RAISE`) e valores citados não saem. Erros de código que não são nossos viram diagnóstico; só mensagens escritas por este código (`Safe`, `Blocked`) passam. Exceção deliberada: o dry-run da CLI (só conexão, sem dados) e erros da API do GitHub mantêm a limpeza anterior. Para depurar uma falha, rode o mesmo comando num banco local; o log público não terá o texto do banco.
- **P2, catálogo:** ampliado e sem normalização de espaços (seção 12.4).
- **P3, `auth`:** o catálogo cobre `auth`; testes com a estrutura real do `auth` do Supabase local e usuários fictícios; limites na seção 12.7.
- **P4, aplicação:** `applyPhase` só aceita manifesto e conferência de **aplicação**; um backup de ensaio, um manifesto sem operação ou um marcador adulterado bloqueiam. O ensaio só restaura backup de ensaio. O backup de aplicação continua igual no restante (agora também com `auth` completo).
- **P5, retenção:** ensaio 3 dias, aplicação 14; o resumo informa a retenção da operação.

### 12.9 Primeiro ensaio real (30/11/2026): 14 restrições CHECK e o aviso do Vault

O primeiro ensaio real (tag `migracoes-2026-11-30-3`) passou por tudo até a comparação do catálogo e foi bloqueado em 14 restrições CHECK "diferentes" (`restricoes`). Contagem de linhas igual nas 51 tabelas e nenhuma migração aplicada.

- **Causa raiz:** CHECKs escritos como `length(x) BETWEEN a AND b AND x = btrim(x, U&'…')` ficam guardados na origem como AND aninhado (o BETWEEN vira um AND filho). O `pg_dump` imprime o texto e o `pg_restore` o reanalisa; o analisador do PostgreSQL junta a cadeia de ANDs. A lógica é a mesma (AND é associativo, mesma ordem de avaliação), mas `pg_get_constraintdef` imprime um par de parênteses a menos. Reproduzido byte a byte com o esquema real das migrações num banco local (as mesmas 14 restrições).
- **Correção (a menor segura):** para cada restrição CHECK que difere, o ensaio **prova** a equivalência, sem normalizador textual:
  1. a evidência (texto de origem) é do mesmo objeto: chave do catálogo, esquema, tabela e nome coerentes, e o md5 do texto é exatamente o que o catálogo de origem registrou para ela; evidência ausente, de outro objeto ou adulterada deixa a diferença como está (falha fechada);
  2. numa transação descartada (rollback), com o **mesmo `search_path` da origem**, o texto é reanalisado como restrição temporária da própria tabela restaurada;
  3. a impressão da temporária tem de ser idêntica à da restaurada, as duas têm de ter resolvido os **mesmos objetos** (funções, operadores, tipos e colunas, via `pg_depend`) que a origem registrou, e a restaurada é a CHECK do mesmo objeto (mesma chave resolvida no mesmo `search_path`).
     Qualquer mudança real (número, literal, coluna, operador, validação, tipo de restrição, dependência) continua bloqueando.
- **Sigilo e ciclo de vida da evidência:** o texto fica em `estado-textos-check.json`, gravado só pelo **ensaio** (a aplicação não coleta textos), com modo 0600, no disco do executor. Nunca entra no manifesto, no artefato (o upload leva só `*.gpg` e `manifesto.json`), no relatório nem no log. É apagado ao fim da restauração (com ou sem sucesso) e pelo passo final de limpeza do job, que ganhou apenas essa linha (`rm -f` do arquivo): nenhum gate nem proteção do workflow mudou. O catálogo (`estado-catalogo.json`) segue sem definições completas, só resumos md5.
- **Limite:** as demais categorias (políticas, índices, views, padrões) continuam comparadas de forma exata. A mesma reescrita poderia, em teoria, aparecer fora das CHECKs; não foi observada (o primeiro ensaio listou só `restricoes`). Se aparecer, será tratada com prova equivalente, não ignorada.
- **Extensões ausentes na imagem de teste (ex.: `supabase_vault`):** "indisponível" (não consta em `pg_available_extensions`) é diferente de erro ao criar uma extensão disponível, que **bloqueia**. Para a indisponível, o ensaio procura referência direta no backup (nome da extensão e, se o esquema dela não for compartilhado, `esquema.`); achando, **bloqueia**; não achando, registra informação. Nenhuma migração do repositório usa o Vault. Limites: sucesso da restauração não prova ausência de dependência em tempo de execução (por exemplo, função que chame a extensão dinamicamente); o ensaio **não** afirma recuperação funcional de extensões ausentes, e objetos de extensões continuam fora do catálogo e do escopo do backup (12.7).
- Uma **tag nova** é necessária depois do merge da correção (`migracoes-2026-11-30-3` fica como está).
