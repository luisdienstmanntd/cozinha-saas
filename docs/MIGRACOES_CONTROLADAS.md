# Migrações controladas do banco hospedado (D-081)

**Estado: implementado em PR rascunho, DESLIGADO.** Nada foi configurado no GitHub nem no Supabase, nenhum segredo existe, nenhuma migração hospedada foi aplicada. O workflow só passa a funcionar depois de três passos de luis: aprovar e mesclar o PR, fazer a configuração única da seção 5 e criar a variável `MIGRACOES_HOSPEDADO_ATIVO = sim`.

## 1. Em poucas palavras

- Migração no Supabase hospedado passa a ser feita **pelo navegador**, por um workflow do GitHub Actions **disparado à mão**. Nenhuma sessão de IA recebe senha do banco, e o computador de luis não é necessário.
- O workflow tem **duas etapas separadas**: a **pré-validação** só lê o banco (com um papel sem permissão de escrita); a **aplicação** só começa depois que **luis aprova** no GitHub, e repete todas as conferências.
- Só passa **exatamente** a lista de arquivos aprovada, com o **sha256** aprovado, do **commit exato** com CI verde. Qualquer outra pendência, ordem errada ou diferença **bloqueia sem tocar no banco**. Nunca usa `--include-all`.
- Antes de aplicar faz **backup** (esquema e dados do aplicativo, histórico de migrações e dados das contas), confere que cada tabela do backup tem o mesmo número de linhas do banco, **criptografa** e decifra de volta para provar que abre. Depois de aplicar, **valida** histórico, pendências, contagens, RLS e advisors de segurança.
- Não faz merge nem publica o site. Custo: **zero** no plano atual.

## 2. Aprovação obrigatória: o GitHub atual suporta?

Verificado em 29/11/2026:

| Item | Situação | Fonte |
| --- | --- | --- |
| Visibilidade do repositório | **pública**, conta pessoal | API do GitHub (`private: false`, `owner.type: User`) |
| Revisor obrigatório por ambiente | **suportado**: no Free, Pro e Team só em repositório **público** | docs do GitHub, "Deployments and environments" |
| Segredos por ambiente | **suportado**: no Free, só em repositório público | idem |
| Segredo só chega ao job depois da aprovação | sim ("a job cannot access environment secrets until one of the required reviewers approves it") | idem |
| Restringir o ambiente à branch `main` | suportado ("Selected branches and tags") | idem |
| Impedir que administrador pule a aprovação | suportado (desmarcar "Allow administrators to bypass") | idem |
| Proteção da `main` | ruleset `main-protegida` ativo: PR obrigatório, `quality` e `banco-api-e2e` obrigatórios, sem force-push, sem exclusão, sem exceção | API do GitHub (rulesets) |

O plano exato da conta não pôde ser lido desta sessão (a API de usuário é bloqueada), mas para repositório público o plano não muda nada acima.

**Conclusão:** a aprovação obrigatória funciona hoje. Duas ressalvas, tratadas no código:

1. **Se o repositório ficar privado** no plano Free, o GitHub desliga revisor e segredos de ambiente. O workflow confere a visibilidade e a proteção do ambiente em toda execução e **bloqueia** se algo faltar (falha fechada). Alternativas seguras nesse caso: manter o repositório público (recomendado enquanto o código não tiver segredo); ou um plano que tenha revisor obrigatório em repositório privado (pela documentação, Free, Pro e Team só têm em público, então seria Enterprise; o Pro dá segredos de ambiente em privado, mas **não** o revisor). Sem revisor, não use este fluxo: volte ao procedimento manual da FASE_08_4C. Essa mudança precisa de nova decisão.
2. **Uma pessoa só.** luis dispara e aprova. Por isso "Prevent self-review" precisa ficar **desmarcado** (senão ninguém aprova). A aprovação vira um segundo passo deliberado, depois de ler o resumo da pré-validação, e não uma revisão por duas pessoas. Quando houver uma segunda pessoa de confiança, cadastre-a como revisora e marque "Prevent self-review".

## 3. Como funciona (arquitetura)

```
luis (navegador ou celular)
  │  Actions > "Migrações do banco hospedado (manual)" > Run workflow (branch main)
  ▼
┌─ Job 1: Pré-validar ── ambiente banco-testes-leitura ── papel ci_leitura (só leitura) ─┐
│ código da main · CLI do package-lock · cliente Postgres fixado por digest              │
│ do commit pedido só lê supabase/migrations, como DADO                                   │
│ confere: entradas · projeto autorizado · CI do commit · origem · proteção do ambiente   │
│          de escrita · sha256 · marcador "testes" · histórico · dry-run exato           │
└────────────────────────────────────────────────────────────────────────────────────────┘
  │  (se "prevalidar-e-aplicar") GitHub pede aprovação: "Review deployments"
  ▼  luis aprova → só então os segredos de escrita existem para o job
┌─ Job 2: Aplicar ── ambiente banco-testes-escrita (revisor obrigatório, só main) ───────┐
│ repete TODAS as conferências · advisors antes                                           │
│ backup: pg_dump (app + histórico; dados de auth) → contagem por tabela = banco          │
│         → gpg AES-256 → decifra para conferir → apaga o aberto                         │
│ supabase db push (sem --include-all) → notify pgrst                                     │
│ valida: histórico = anterior + aprovadas · nada pendente · contagens iguais ·           │
│         nenhuma tabela nova sem RLS · nenhum advisor de segurança novo · marcador igual │
│ artefato: só *.gpg + manifesto.json, 14 dias                                            │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

Arquivos: `.github/workflows/migracoes-hospedado.yml` (workflow), `scripts/hosted-db/` (`lib.mjs` regras puras, `flow.mjs` etapas, `tools.mjs` ferramentas, `github.mjs` consultas de leitura ao GitHub, `run.mjs` entrada, `hash.mjs` cálculo do sha256, `papel-leitura.sql` e `remover-papel-leitura.sql`).

### Requisito por requisito

| Requisito | Como está garantido |
| --- | --- |
| Disparo exclusivamente manual | único gatilho `workflow_dispatch`; teste estático recusa qualquer outro |
| Pré-validação separada da execução | dois jobs, dois ambientes, duas credenciais; a pré-validação usa papel com `default_transaction_read_only` e sem acesso às tabelas do aplicativo |
| Autorização humana antes de alterar | job `aplicar` no ambiente com revisor obrigatório; o script confere pela API que o revisor existe, que administradores não pulam e que só a `main` é aceita, senão bloqueia |
| Projeto autorizado | entrada `projeto` = variável `SUPABASE_PROJECT_REF` do ambiente = projeto embutido na conexão do segredo (usuário `papel.<ref>` do pooler ou host `db.<ref>.supabase.co`); e o banco precisa se declarar `testes` no marcador `private.environment_marker` |
| Commit exato e CI | SHA de 40 caracteres; `quality` e `banco-api-e2e` verdes **nesse SHA**, criados pelo GitHub Actions (app 15368); o commit precisa estar na `main` ou ser a ponta de um PR aberto para a `main` vindo deste repositório (fork bloqueia) |
| Dry-run obrigatório e comparação exata | `db push --dry-run` nas duas etapas; a lista devolvida precisa ser idêntica à aprovada, sem seeds e sem papéis |
| Migrações inesperadas ou fora de ordem | pendentes = aprovadas, nada além; pendente com versão anterior à última aplicada bloqueia; versão no banco que não existe no commit bloqueia; lista digitada fora de ordem ou com repetição bloqueia |
| Sem `--include-all` | nunca aparece no código; a função que chama a CLI recusa o argumento |
| Backup verificável | dois `pg_dump` formato custom; contagem de linhas de cada tabela dentro do backup = contagem no banco, tirada antes e depois do dump (se mudar no meio, bloqueia); gpg AES-256 decifrado de volta com o mesmo sha256; manifesto com os hashes |
| Proteger credenciais, backups e logs | segredos só por ambiente; senha vai ao cliente Postgres por variável de ambiente, nunca na linha de comando; valores extras mascarados (`::add-mask::`); mensagens passam por limpeza (credenciais, `DETAIL`, valores de chave, e-mails, tokens); resumo só com nomes de arquivo, versões e quantidades; backup só sai do executor criptografado |
| Execuções simultâneas | `concurrency: banco-hospedado` sem cancelamento: uma por vez, inclusive enquanto espera aprovação |
| Permissões mínimas e versões fixadas | `permissions: {}` no topo e só leitura por job; ações fixadas por SHA de commit; CLI do Supabase 3.0.0 pelo `package-lock` (integridade sha512) com `--ignore-scripts`; cliente Postgres 17.9 por digest; sem cache |
| Código não revisado longe dos segredos | workflow e scripts sempre da `main` (ruleset exige PR e CI); ambientes aceitam só `main`; nada do commit pedido é executado no executor; sem gatilhos de PR ou fork; `persist-credentials: false` |
| Validar depois | histórico = anterior + aprovadas; dry-run sem pendências; marcador igual; contagens iguais (fora o próprio histórico); nenhuma tabela nova em `public` sem RLS; nenhum advisor de segurança novo |
| Sem merge ou deploy | o workflow não tem permissão de escrita no repositório e não chama Cloudflare |
| Recuperação documentada | seção 7 |

## 4. Custos

- **GitHub Actions:** gratuito em repositório público (executores padrão). Cada execução leva poucos minutos. Artefatos de repositório público não consomem cota paga.
- **Supabase:** nada novo; usa o pooler já incluído no plano Free.
- **Ferramentas:** todas gratuitas.
- **Total previsto: R$ 0.** Se o repositório ficar privado, ver a seção 2.

## 5. Configuração única pelo navegador (só depois do merge deste PR)

Tempo estimado: 20 a 30 minutos. Nenhum terminal. Não cole senhas no chat.

**Antes de tudo, tenha um gerenciador de senhas aberto** (Bitwarden, 1Password ou o do navegador). Toda senha abaixo vai **só** para ele e para o campo do GitHub.

### 5.1 Supabase

1. Abra o projeto `cozinha-saas-testes` > **SQL Editor** > **New query**.
2. Cole todo o conteúdo de `scripts/hosted-db/papel-leitura.sql` (abra o arquivo no GitHub e use o botão de copiar) e clique **Run**.
3. O resultado mostra `ci_leitura` e uma senha. Copie a senha para o gerenciador. Ela não aparece de novo (rodar outra vez gera outra).
4. Clique em **Connect** (topo da página) > aba **Session pooler** (não use "Transaction pooler" nem "Direct connection", que é só IPv6). Copie o endereço. Ele tem o formato
   `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`.
5. Monte no gerenciador de senhas os dois endereços:
   - **escrita:** o endereço copiado, trocando `[YOUR-PASSWORD]` pela senha do banco;
   - **leitura:** o mesmo endereço, trocando `postgres.<ref>` por `ci_leitura.<ref>` e a senha pela do passo 3.
   Se a senha tiver símbolos como `@`, `:` ou `/`, troque-a por uma só com letras e números (passo 6) para não quebrar o endereço.
6. Recomendado: **Project Settings > Database > Reset database password** e gere uma senha nova só com letras e números (a de 18/11 já circulou). Use-a no endereço de escrita.

### 5.2 GitHub: ambiente de leitura

1. No repositório: **Settings > Environments > New environment**, nome `banco-testes-leitura`, **Configure environment**.
2. **Deployment branches and tags:** escolha **Selected branches and tags** > **Add deployment branch or tag rule** > `main`.
3. **Environment secrets > Add environment secret:** nome `SUPABASE_DB_URL_LEITURA`, valor = endereço de **leitura**.
4. **Environment variables > Add environment variable:** `SUPABASE_PROJECT_REF` = o identificador do projeto (os 20 caracteres de *Project Settings > General > Project ID*); e `AMBIENTE_ESPERADO` = `testes`.

### 5.3 GitHub: ambiente de escrita

1. **New environment** `banco-testes-escrita`.
2. Marque **Required reviewers** e adicione `luisdienstmanntd`. Deixe **Prevent self-review desmarcado**.
3. **Desmarque "Allow administrators to bypass configured protection rules"**.
4. **Deployment branches and tags:** **Selected branches and tags** > `main`.
5. **Save protection rules.**
6. Segredos: `SUPABASE_DB_URL_ESCRITA` = endereço de **escrita**; `BACKUP_PASSPHRASE` = uma frase com **pelo menos 24 caracteres** gerada pelo gerenciador. **Sem essa frase o backup não abre: guarde-a com cuidado.**
7. Variáveis: as mesmas `SUPABASE_PROJECT_REF` e `AMBIENTE_ESPERADO = testes`.

### 5.4 Ligar

**Settings > Secrets and variables > Actions > aba Variables > New repository variable:** `MIGRACOES_HOSPEDADO_ATIVO` = `sim`. Para desligar a qualquer momento, apague a variável ou troque o valor (os jobs passam a ser pulados).

## 6. Uso no dia a dia (navegador ou celular)

1. **Quem preparou a migração** (Claude ou Codex) escreve no PR três valores: o **commit** (SHA completo), a lista **migracoes** e o **sha256** (gerado por `node scripts/hosted-db/hash.mjs supabase/migrations/<arquivo>.sql`). Abra o arquivo da migração no PR e leia: aprovar o sha256 é aprovar exatamente esse conteúdo.
2. **Actions** > à esquerda, **Migrações do banco hospedado (manual)** > botão **Run workflow** > *Use workflow from*: **main** > preencha `projeto`, `commit`, `migracoes`, `sha256` > `operacao` = **somente-prevalidar** > **Run workflow**.
3. Abra a execução e o job **Pré-validar**. O resumo mostra cada conferência com ✅. Se aparecer ⛔ **BLOQUEADO**, nada foi alterado; leia o motivo.
4. Para aplicar: rode de novo com os mesmos valores e `operacao` = **prevalidar-e-aplicar**. Depois da pré-validação aparece um aviso amarelo **"Review deployments"**: clique, marque `banco-testes-escrita`, escreva um comentário curto e **Approve and deploy**.
5. Ao terminar, o resumo do job **Aplicar** diz **Concluído** e a execução lista o artefato `backup-criptografado-…`.
6. O merge do PR e a publicação do site continuam sendo um passo **seu e separado**, como hoje.

Exemplo, quando o fluxo estiver ligado: a D-080 (PR #105, ponta `360cab849a422b912d2e5cca490f75559323a0c3`, CI verde) daria `migracoes = 20261129000000_product_corrections.sql` e `sha256 = 49b1a487dfbfad8383102e0eb920a9de563dbb83fbae74ca0d291cb054d03d9d`. Se o PR receber commit novo, o SHA muda e os valores precisam ser refeitos. Fornecedores (#102, `20261127012833`) tem versão anterior à D-080: se a D-080 entrar primeiro, o workflow vai **recusar** Fornecedores até a migração ganhar uma versão nova.

## 7. Se algo falhar (recuperação)

O resumo de cada execução termina com uma destas situações.

**A. ⛔ BLOQUEADO (código 2).** Nada foi alterado no banco e nenhum backup foi feito. Corrija a causa (valor digitado, CI, PR, configuração do ambiente) e dispare de novo.

**B. ❌ FALHOU durante a aplicação, "nenhuma migração entrou no histórico".** O Postgres desfez a transação da migração que falhou: o banco está como antes. O backup ficou guardado, mas não é necessário. Corrija a migração em um PR (novo commit, nova CI, novo sha256) e repita do passo 1.

**C. ❌ FALHOU e "entraram no histórico antes da falha: …", ou o histórico não pôde ser lido.** Com várias migrações aprovadas, as anteriores à que falhou ficaram aplicadas. **Não dispare de novo às cegas.** Rode **somente-prevalidar** com a lista restante para ver o estado. O caminho preferido é uma **migração corretiva para frente**, em PR, pelo mesmo fluxo. Se o dado ficou inconsistente, use o backup (abaixo).

**D. ❌ "Aplicada, mas a validação posterior falhou".** A migração está no banco, mas algo saiu do esperado (contagem mudou, tabela sem RLS, advisor novo, pendência). Como o merge ainda não foi feito, o site publicado continua o mesmo. Avalie com quem preparou a migração: corretiva para frente (preferível) ou restauração.

**Restaurar o backup.** O plano Free não tem backup automático nem restauração pontual: o artefato é a cópia que existe, guardada por 14 dias. Hoje a restauração precisa de `gpg` e do cliente Postgres 17 num computador ou num executor descartável, com a frase do backup e a conexão de escrita, o que **não** pode ser entregue a uma sessão de IA. Comandos de referência:

```
gpg --decrypt app.dump.gpg > app.dump                 # pede a BACKUP_PASSPHRASE
pg_restore --list app.dump                            # confere o conteúdo
pg_restore --data-only --table=<tabela> --dbname="<conexão de escrita>" app.dump   # repor uma tabela
```

Restaurar o banco inteiro por cima do projeto apaga o que foi feito depois do backup; prefira restaurar num **projeto novo** e comparar. Um workflow de restauração com a mesma aprovação é a próxima fatia natural (não incluída aqui).

## 8. Riscos e limitações

- **O conteúdo da migração roda com privilégio de `postgres`.** A trava é humana: o sha256 amarra o arquivo aprovado, mas quem aprova precisa ler o SQL no PR. Uma migração maliciosa poderia, por exemplo, usar extensões de rede do Supabase.
- **Alterar o próprio workflow:** o ruleset da `main` exige PR e CI, mas zero aprovações. Uma mudança no workflow mesclada sem revisão rodaria na próxima execução. Os segredos continuam presos ao ambiente com revisor, então nada roda sem a sua aprovação; ainda assim, antes de aprovar, confira se `.github/workflows/migracoes-hospedado.yml` ou `scripts/hosted-db/` mudaram desde a última vez.
- **Validação posterior é conservadora:** uma migração que de propósito insere ou apaga linhas (carga de dados) é marcada como falha (caso D). Para esse tipo, o fluxo precisará de uma opção explícita numa fatia futura.
- **Não testado contra o projeto hospedado** (por decisão: sem segredos e sem aplicar). Pontos que só a primeira execução real confirma: endereço do pooler, permissões de `pg_dump` nos esquemas `private` e `auth` como `postgres` (se faltar, o backup falha e **nada é aplicado**), leitura do ambiente pela API com o token do workflow (se falhar, **bloqueia**), e advisors com o papel de leitura (só informativo).
- **TLS:** o cliente Postgres usa `sslmode=require` (conexão criptografada, sem conferir o certificado do servidor). A conferência completa exige o certificado do Supabase como arquivo; fica como melhoria.
- **Fila de concorrência:** o GitHub mantém uma execução rodando e **uma** esperando; uma terceira disparada substitui a que espera. Nunca há duas ao mesmo tempo, mas uma execução na fila pode ser cancelada pelo próprio GitHub.
- **Uso do terminal local em paralelo:** se alguém aplicar migração pela CLI na máquina de luis enquanto o fluxo roda, as conferências de histórico detectam a divergência, mas não impedem. Depois de ligado, use só este caminho.
- **Projeto Free pausa** após inatividade: a execução falha ao conectar; despause no painel e repita.
- **Backups por 14 dias**, criptografados, visíveis a quem tem acesso aos artefatos do repositório. A segurança depende da frase.

## 9. Testes

- `tests/ci/hosted-db-lib.test.mjs` (roda no job `quality`): 30 testes das regras (entradas, sha256, ordem, pendências, dry-run, CI, origem, proteção do ambiente, identidade do projeto, limpeza de logs, contador do backup) e conferências estáticas do YAML (só disparo manual, permissões, ações fixadas, digest igual ao do código, nenhuma entrada interpolada no shell, artefato só cifrado).
- `tests/hosted-db/flow.test.mjs` (roda no job `banco-api-e2e`, `npm run test:hosted-db`): cada cenário cria um **banco descartável** no Postgres do Supabase local, com marcador, contas e migrações **fictícias**, e usa a CLI, o `pg_dump`/`pg_restore` em contêiner e o `gpg` reais. Sucesso (pré-validação com papel de leitura, aplicação, backup decifrável que restaura as mesmas linhas), falha (erro no meio da migração desfeito, tabela nova sem RLS, migração que apaga dados), bloqueios (pendente não aprovada, fora de ordem, sha256, projeto, CI, origem, ambiente sem revisor, repositório privado, GitHub fora do ar, marcador de produção, histórico divergente, frase fraca, papel de leitura tentando aplicar, arquivo ausente, reaplicação) e o ponto de entrada (código 2 e senha fora do log).
