# Investigação da intermitência em restrições equivalentes

**Estado:** investigação documental para revisão independente, 02/12/2026. Base `ff403e0`, PR #117 `37182cb91b5245b706d4ced39d47ad48a33611bc`. Sem mudanças no mecanismo, teste, banco existente ou hospedado. Os resultados locais abaixo são reproduções controladas de processo e bytes, não execução do teste completo com PostgreSQL.

## Resultado

Foi **comprovado um defeito no coletor de saída de processos**, capaz de produzir o mesmo bloqueio visto na CI. A hipótese de que ele causou *aquela ocorrência específica* é forte, mas não está provada: os logs originais não registram os limites de chunks nem os bytes recebidos. Não se demonstrou falha no mecanismo de equivalência das restrições CHECK, que nem chegou a executar na tentativa que falhou.

## Evidência das execuções

- [Run 46774493364, tentativa 1, job de banco](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46774493364/job/143096305294): mesmo head do #117, `test:hosted-db` terminou com 64 aprovados e 1 falha. Subteste de [`restricoes-equivalencia.test.mjs`](../tests/hosted-db/restricoes-equivalencia.test.mjs) linha 335: “o esquema real das migrações do repositório restaura e é equivalente”.
- A exceção ocorreu na linha 387, em `ensaioBackup → preflight`, quando [`checkAppliedMatchesCommit`](../scripts/hosted-db/lib.mjs) recusou o conteúdo da migração `20261114060000_production_portioning.sql`. Foi uma exceção da pré-validação, **não** uma asserção `Catálogo equivalente` que tenha falhado.
- A rotina de diagnóstico no `catch` fez outra consulta e registrou `DIAG 6557 6557 6557`: os textos ficaram iguais **após aquela normalização específica** na segunda leitura. Isso não demonstra que os bytes da primeira consulta eram iguais, nem identifica a causa sozinho.
- [Tentativa 2, job de banco](https://github.com/luisdienstmanntd/cozinha-saas/actions/runs/46774493364/job/143104430000): mesmo commit, 65/65 testes `hosted-db` passaram, inclusive o subteste do esquema real; o fluxo avançou pela restauração. Reexecutar não prova que o problema desapareceu.

## Mecanismo reproduzido

[`tools.mjs`](../scripts/hosted-db/tools.mjs) em `run` coleta `stdout` e `stderr` por `string += Buffer`; cada bloco é convertido separadamente. Um caractere UTF-8 pode ocupar mais de um byte e atravessar a fronteira de blocos: nessa situação, cada conversão isolada gera `U+FFFD`. `query` usa `run` por intermédio de `pg/psql`; `dbState` lê `array_to_json(statements)`, o JSON continua sintaticamente válido e a comparação do histórico pode rejeitar o texto alterado. O caminho de saída binária por `stdoutFile` usa `pipeline` e não deve sofrer uma conversão de texto introduzida por uma futura correção.

Reprodução isolada com Node 24.22.3 e `run` real, sem banco ou rede: um processo filho enviou `prefixo-Ação-fictícia-fim` em dois `stdout.write`, separados por 150 ms, cortando os bytes de `ç`. O retorno foi `prefixo-A��ão-fictícia-fim`, com dois caracteres de substituição e código de saída zero.

Reprodução mais próxima do fluxo: texto real e público de `20261114060000_production_portioning.sql`, embrulhado em linha tabulada com `JSON.stringify([content])`; processo filho separou os bytes `c3` e `a3` do `ã` em literal SQL. O JSON continuou válido. Com a string intacta, `checkAppliedMatchesCommit` retornou zero erros; com a saída fragmentada, retornou a mensagem de conteúdo diferente em **5/5** execuções. Fragmentação proposital e processo filho são dados/recursos locais isolados. Isso prova o defeito e sua capacidade de produzir o sintoma; não registra a fragmentação original de CI.

Para repetir a prova sintética dentro de uma cópia segura do repositório, usando Node 24, executar no diretório raiz:

```js
// node --input-type=module; copiar este bloco para stdin
import { run } from './scripts/hosted-db/tools.mjs';
const expected = 'Ação-fictícia';
const bytes = Buffer.from(expected);
const i = bytes.indexOf(Buffer.from('ç')) + 1;
const script = `const b=Buffer.from('${bytes.toString('base64')}','base64');` +
  `process.stdout.write(b.subarray(0,${i}));` +
  `setTimeout(()=>process.stdout.write(b.subarray(${i})),150)`;
const result = await run(process.execPath, ['-e', script]);
console.log({ expected, actual: result.stdout, equal: result.stdout === expected });
```

Em uma implementação corrigida, o resultado esperado é igualdade. O atraso serve para induzir chunks distintos; os testes futuros devem confirmar explicitamente que ambos os blocos foram emitidos e não depender de tamanho de buffer do sistema.

## Outras hipóteses e limites

| Fator | O que se observa | Limite da conclusão |
|---|---|---|
| Ordenação | Arquivos são ordenados; consulta histórica ordena por versão; comparação usa versão/nome. DIAG da segunda leitura coincidiu após normalização. | Não há evidência de desordem na ocorrência; arrays de statements e saída integral da primeira consulta não foram registrados. |
| Concorrência / processos | `test:hosted-db` configura concorrência entre arquivos 1; CI teve runners distintos. Fragmentação de pipe depende do agendamento dos processos e pode variar sem duas escritas concorrentes no banco. | Não foi medido o agendamento original; interferência externa não está formalmente excluída. |
| Relógio | Nenhuma mensagem de tempo ou validade na falha; testes pgTAP de data fixa são outra ocorrência. | Não se registrou cada relógio do runner; sem prova de influência. |
| Estado compartilhado | `scratch` cria banco com nome aleatório; prepara papel e limpa recursos; CI usou ambiente descartável. A segunda leitura ocorreu depois da falha. | O papel `ci_leitura` é compartilhado no servidor do teste; não foi auditada toda interferência possível. Nunca executar o teste contra banco local existente, pois o helper cria/remove bancos e papel. |
| Portas / Docker | Os jobs chegaram a executar consultas e pré-validação; não houve erro de conexão ou porta no trecho da falha. | Sucesso de conexão não prova ausência de qualquer problema de infraestrutura. |
| Temporários | `mkdtemp` cria diretórios separados e `finally/cleanup` remove recursos; não há erro de arquivo apontado no log. | Sem auditoria posterior dos temporários originais. |
| Normalização e histórico | `checkAppliedMatchesCommit` compara conteúdo do histórico com o arquivo; o erro foi nessa fronteira, anterior à análise CHECK. | DIAG usa normalização que remove espaços/ponto e vírgula; não constitui comparação byte a byte. Não alterá-la ou enfraquecê-la como solução desta tarefa. |

O Supabase local existente usa portas 54321/54322 e não há evidência de que pertença a esta tarefa; foi preservado. Não se executou a suíte completa com PostgreSQL para não criar/remover bancos ou papéis em ambiente compartilhado. Não se acionaram workflows remotos.

## Proposta mínima para revisão — não implementada

No futuro, mediante autorização e coordenação com responsável D-081, avaliar em [`scripts/hosted-db/tools.mjs`](../scripts/hosted-db/tools.mjs) decodificação **contínua** de `stdout` e `stderr`: por exemplo, `setEncoding('utf8')` nos streams de texto antes de ouvir `data`, ou `StringDecoder` com flush ao fim; preservar `pipeline` binário em `stdoutFile`. Definir explicitamente o que acontece com UTF-8 inválido e falhas de processo, sem trocar os erros, vazar dados ou mudar a comparação de catálogo/histórico. `openSnapshot` já usa `setEncoding` para stdout, mas isso não comprova que todos os caminhos estejam corretos.

Adicionar testes em arquivo específico de `tests/ci/` ou equivalente (localização sujeita à coordenação), antes da correção:

1. Processo filho divide bytes de caracteres de 2, 3 e 4 bytes em várias fronteiras em stdout e stderr; saída reconstruída corresponde exatamente aos bytes válidos originais, incluindo EOF.
2. Linha tabulada e JSON do histórico com caracteres divididos: leitura e comparação passam quando dados são idênticos; uma alteração real continua bloqueada.
3. `stdoutFile` preserva bytes exatos, inclusive bytes não textuais; teste de código de saída, stderr e entrada continua válido.
4. Dados fictícios, múltiplos tamanhos, execução repetida e fragmentação controlada; não depender de sorte, sleeps como prova de entrega separada, rede ou banco compartilhado.
5. Reexecutar regressões de histórico, equivalência negativa, evidência de catálogo, auditoria de logs e suíte D-081 completa com bancos descartáveis e dados fictícios, depois CI. Não afrouxar comparações, nem passar a ignorar `U+FFFD`, nem apenas tentar novamente.

**Arquivos candidatos:** `scripts/hosted-db/tools.mjs` e novo teste unitário de subprocessos; eventualmente integração em `tests/hosted-db/restricoes-equivalencia.test.mjs` para demonstrar o fluxo. São áreas da D-081: qualquer mudança funcional futura exige autorização e coordenação. **Riscos:** alterar decodificação afeta todos os comandos que usam `run`, não apenas este teste; não expor conteúdo de migração, dados ou credenciais em logs; não alterar a captura de backups binários.

**Próxima ação:** revisão independente desta hipótese e dos testes propostos; coordenar com o responsável pela D-081 antes de qualquer alteração. #118 e demais PRs preservados.
