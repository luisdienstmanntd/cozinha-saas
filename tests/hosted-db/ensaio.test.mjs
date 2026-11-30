// D-081: ensaio de backup e restauração (operação ensaio-backup). Bancos DESCARTÁVEIS e dados FICTÍCIOS: a origem
// é um banco criado no Postgres do Supabase local; a restauração acontece num PostgreSQL descartável SEM rede.
// Nada aqui toca o Supabase hospedado.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { readCatalog } from '../../scripts/hosted-db/catalog.mjs';
import { Safe } from '../../scripts/hosted-db/lib.mjs';
import {
  ensaioBackup,
  ensaioConferir,
  ensaioRestaurar,
  ensaioTools,
} from '../../scripts/hosted-db/ensaio.mjs';
import { main } from '../../scripts/hosted-db/run.mjs';
import * as realTools from '../../scripts/hosted-db/tools.mjs';
import {
  NEXT,
  PASS,
  ROOT,
  SHA,
  REF,
  SQL,
  cleanup,
  context,
  dirs,
  expectBlocked,
  hasColumn,
  history,
  okGithub,
  prepareRole,
  scratch,
  uploadSet,
  urlFor,
} from './support.mjs';

const query = realTools.query;
const run = realTools.run;

before(prepareRole);
after(cleanup);

// Origem com RLS, política, chave estrangeira, índice, função, gatilho e privilégios para o catálogo ter o que comparar.
const AFTER_SQL = `
  create table public.pedidos_ficticios (id int primary key, item_id int not null references public.itens_ficticios(id), obs text);
  insert into public.pedidos_ficticios values (1, 1, 'a'), (2, 2, 'b');
  create index pedidos_item_idx on public.pedidos_ficticios (item_id);
  alter table public.pedidos_ficticios enable row level security;
  create policy leitura_ficticia on public.pedidos_ficticios for select to authenticated using (item_id > 0);
  create function public.dobro_ficticio(x int) returns int language sql immutable as $$ select x * 2 $$;
  revoke all on function public.dobro_ficticio(int) from public;
  grant execute on function public.dobro_ficticio(int) to authenticated;
  grant select on public.pedidos_ficticios to authenticated;
  create function private.carimbo_ficticio() returns trigger language plpgsql as $$ begin return new; end $$;
  create trigger carimbo_ficticio before insert on public.pedidos_ficticios for each row execute function private.carimbo_ficticio();
  create view public.resumo_ficticio as select id, item_id from public.pedidos_ficticios;
`;

async function origem(extra = {}) {
  return scratch({ files: SQL, afterSql: AFTER_SQL, ...extra });
}

async function ensaioContext(env, options = {}) {
  const ctx = await context(env, options);
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
  return ctx;
}

// Etapas A, B (simulada), C e E do workflow.
async function ensaio(ctx, { download } = {}) {
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact =
    download ?? (() => uploadSet(ctx.backupDir));
  await ensaioConferir(ctx);
  await ensaioRestaurar(ctx);
}

async function containers() {
  const result = await run('docker', [
    'ps',
    '-a',
    '--filter',
    'name=ensaio-restauracao-',
    '--format',
    '{{.Names}}',
  ]);
  return result.stdout.split('\n').filter(Boolean);
}

async function assertClean(ctx) {
  assert.deepEqual(await readdir(ctx.tempRoot), [], 'pasta temporária vazia');
  assert.deepEqual(await containers(), [], 'nenhum banco descartável sobra');
  assert.deepEqual(
    (await readdir(ctx.backupDir)).filter((n) => n.endsWith('.dump')),
    [],
    'nenhum dump aberto sobra',
  );
}

async function sourceFingerprint(env) {
  const catalog = await readCatalog(
    (sql) => query(env.url, sql),
    ['public', 'private', 'supabase_migrations'],
  );
  const counts = await query(
    env.url,
    'select (select count(*) from public.itens_ficticios), (select count(*) from public.pedidos_ficticios), (select count(*) from supabase_migrations.schema_migrations)',
  );
  return JSON.stringify({ catalog, counts, history: await history(env.url) });
}

function spyTools(log, overrides = {}) {
  return {
    ...realTools,
    query: async (url, sql, options) => {
      log.push({ kind: 'query', sql, readOnly: options?.readOnly === true });
      return realTools.query(url, sql, options);
    },
    pg: async (tool, args, options) => {
      log.push({ kind: 'pg', tool });
      return realTools.pg(tool, args, options);
    },
    openSnapshot: async (url) => {
      const snap = await realTools.openSnapshot(url);
      return {
        ...snap,
        query: async (sql) => {
          log.push({ kind: 'snapshot', sql });
          return snap.query(sql);
        },
      };
    },
    supabase: async () => {
      log.push({ kind: 'supabase' });
      throw new Error('A CLI do Supabase não pode ser chamada no ensaio.');
    },
    ...overrides,
  };
}

// ---------- SUCESSO ----------
test('sucesso: ensaio completo, somente leitura, restaura equivalente e não deixa rastro', async () => {
  const env = await origem();
  const before = await sourceFingerprint(env);
  const log = [];
  const ctx = await ensaioContext(env, { tools: spyTools(log) });
  await ensaio(ctx);
  const text = ctx.report.lines.join('\n');
  assert.match(text, /somente leitura/);
  assert.match(text, /snapshot exportado/);
  assert.match(text, /Artefato 424242 baixado de volta/);
  assert.match(text, /Backup preservado por 3 dias/);
  assert.ok(!/por 14 dias/.test(text));
  assert.match(text, /PostgreSQL descartável no executor .* sem rede/);
  assert.match(text, /Contagem de linhas igual à origem/);
  assert.match(text, /Catálogo equivalente à origem/);
  assert.match(text, /NÃO prova a recuperação de um projeto Supabase inteiro/);

  // O banco de origem ficou exatamente como estava: nada aplicado, nada escrito.
  assert.equal(await sourceFingerprint(env), before);
  assert.equal(await hasColumn(env.url), false);
  assert.deepEqual(await history(env.url), ['20300101000000']);

  // Tudo que foi lido do hospedado foi leitura: consultas com a sessão somente leitura, snapshot, só pg_dump, sem CLI.
  const queries = log.filter((e) => e.kind === 'query');
  assert.ok(queries.length >= 1);
  for (const q of queries) {
    assert.equal(q.readOnly, true, q.sql);
    assert.match(q.sql.trim(), /^(select|with)/i, q.sql);
  }
  const snapshot = log.filter((e) => e.kind === 'snapshot');
  assert.ok(snapshot.length > 10);
  for (const q of snapshot)
    assert.match(q.sql.trim(), /^(select|with)/i, q.sql);
  assert.deepEqual(
    [...new Set(log.filter((e) => e.kind === 'pg').map((e) => e.tool))],
    ['pg_dump'],
  );
  assert.equal(log.filter((e) => e.kind === 'supabase').length, 0);
  await assertClean(ctx);

  // O catálogo da origem tem o que o ensaio promete comparar.
  const state = JSON.parse(
    await readFile(join(ctx.backupDir, 'estado-catalogo.json'), 'utf8'),
  );
  assert.ok(
    state.catalogo.politicas['public.pedidos_ficticios.leitura_ficticia'],
  );
  assert.match(
    state.catalogo.privilegios_tabelas[
      'public.pedidos_ficticios -> authenticated'
    ],
    /SELECT/,
  );
  assert.ok(
    Object.values(state.catalogo.restricoes).some((v) =>
      v.startsWith('f,true'),
    ),
    'chave estrangeira validada',
  );
  assert.ok(state.catalogo.funcoes['public.dobro_ficticio(x integer)']);
  assert.ok(
    Object.keys(state.catalogo.gatilhos).some((k) =>
      k.endsWith('pedidos_ficticios.carimbo_ficticio'),
    ),
  );
  assert.ok(state.catalogo.visoes['public.resumo_ficticio']);
  assert.ok(state.extensoes.some((e) => e.name === 'pgcrypto'));

  // O manifesto do artefato público só tem o que pode ser público.
  const manifestText = await readFile(
    join(ctx.backupDir, 'manifesto.json'),
    'utf8',
  );
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.operacao, 'ensaio');
  assert.deepEqual(Object.keys(manifest).sort(), [
    'arquivos',
    'commit',
    'criado_em',
    'esquemas_do_aplicativo',
    'esquemas_fora_do_backup',
    'operacao',
  ]);
  assert.ok(
    !/Produto|ficticia@|postgres|senha|127\.0\.0\.1|migtest/i.test(
      manifestText,
    ),
  );
});

// ---------- CONSISTÊNCIA: concorrência durante o backup ----------
test('consistência: dados que mudam durante o backup não entram nem aparecem como diferença', async () => {
  const env = await origem();
  let first = true;
  const tools = {
    ...realTools,
    pg: async (tool, args, options) => {
      if (tool === 'pg_dump' && first) {
        first = false;
        // uso do site no meio do backup, DEPOIS de o snapshot ser aberto
        await query(
          env.url,
          "insert into public.itens_ficticios values (99, 'Produto Fictício Z')",
        );
      }
      return realTools.pg(tool, args, options);
    },
  };
  const ctx = await ensaioContext(env, { tools });
  await ensaio(ctx);
  const counts = JSON.parse(
    await readFile(join(ctx.backupDir, 'estado-contagens.json'), 'utf8'),
  );
  assert.equal(
    counts.contagens['public.itens_ficticios'],
    3,
    'o snapshot não vê a linha nova',
  );
  const [[live]] = await query(
    env.url,
    'select count(*) from public.itens_ficticios',
  );
  assert.equal(live, '4', 'o banco real já tem a linha nova');
  assert.match(ctx.report.lines.join('\n'), /Catálogo equivalente/);
});

// ---------- FALHAS DE CONEXÃO E TLS ----------
test('falha: conexão administrativa recusada bloqueia sem backup e sem alteração', async () => {
  const env = await origem();
  const ctx = await ensaioContext(env, {
    dbUrl: urlFor(env.db, { password: 'senha-errada' }),
  });
  await expectBlocked(
    ensaioBackup(ctx),
    /ensaio falhou e nada foi alterado.*(password|autentica)/is,
  );
  assert.deepEqual(await readdir(ctx.backupDir), []);
  assert.deepEqual(await history(env.url), ['20300101000000']);
});

test('falha: TLS sem verificação da identidade do servidor bloqueia o ensaio', async () => {
  const env = await origem();
  const ctx = await ensaioContext(env, { insecure: false });
  await expectBlocked(
    ensaioBackup(ctx),
    /não verifica a identidade do servidor/,
  );
  assert.deepEqual(await readdir(ctx.backupDir), []);
});

// ---------- FALHAS DO BACKUP ----------
test('falha: pg_dump, criptografia e decifragem bloqueiam e não deixam dump aberto', async () => {
  const cases = [
    [
      'pg_dump',
      {
        pg: async (tool, args, o) =>
          tool === 'pg_dump'
            ? { code: 1, stdout: '', stderr: 'falha simulada' }
            : realTools.pg(tool, args, o),
      },
      /falhou e nada foi aplicado: .*Detalhes omitidos de propósito/s,
    ],
    [
      'criptografia',
      {
        encryptFile: async () => {
          throw new Safe('Falha ao criptografar o backup.');
        },
      },
      /Falha ao criptografar/,
    ],
    [
      'decifragem de conferência',
      { decryptedSha256: async () => '0'.repeat(64) },
      /não decifra para o mesmo conteúdo/,
    ],
  ];
  for (const [label, override, pattern] of cases) {
    const env = await origem();
    const ctx = await ensaioContext(env, {
      tools: { ...realTools, ...override },
    });
    await expectBlocked(ensaio(ctx), pattern, label);
    await assertClean(ctx);
    assert.ok(
      !(await readdir(ctx.backupDir)).includes('estado-preservado.json'),
      label,
    );
    assert.deepEqual(await history(env.url), ['20300101000000'], label);
  }
});

// ---------- FALHAS DE UPLOAD / DOWNLOAD / ARTEFATO ----------
test('falha: upload ausente, download que falha, artefato adulterado ou incompleto impedem a restauração', async () => {
  const env = await origem();
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  // sem identificador de artefato (upload falhou)
  ctx.artifactId = '';
  await expectBlocked(ensaioConferir(ctx), /NÃO foi preservado/);
  await expectBlocked(ensaioRestaurar(ctx), /Não há backup conferido/);

  ctx.artifactId = '424242';
  const download = async (fn) => {
    ctx.deps.github.downloadArtifact = fn;
  };
  await download(() => Promise.reject(new Error('GitHub respondeu HTTP 404')));
  await expectBlocked(
    ensaioConferir(ctx),
    /Não foi possível baixar o backup preservado/,
  );
  await download(async () => Buffer.from('não é um zip'));
  await expectBlocked(
    ensaioConferir(ctx),
    /Não foi possível baixar o backup preservado/,
  );

  const variant = async (change) => {
    const dir = await mkdtemp(join(tmpdir(), 'ensaio-artefato-'));
    dirs.push(dir);
    for (const name of await readdir(ctx.backupDir))
      if (name.endsWith('.gpg') || name === 'manifesto.json')
        await writeFile(
          join(dir, name),
          await readFile(join(ctx.backupDir, name)),
        );
    await change(dir);
    return uploadSet(dir);
  };
  await download(() =>
    variant(async (dir) => {
      const file = join(dir, 'app.dump.gpg');
      await writeFile(
        file,
        Buffer.concat([await readFile(file), Buffer.from('x')]),
      );
    }),
  );
  await expectBlocked(ensaioConferir(ctx), /alterado ou corrompido/);
  await download(() => variant((dir) => rm(join(dir, 'auth-dados.dump.gpg'))));
  await expectBlocked(
    ensaioConferir(ctx),
    /Arquivo do backup ausente: auth-dados\.dump\.gpg/,
  );
  await download(() =>
    variant((dir) =>
      writeFile(join(dir, 'manifesto.json'), '{"adulterado":true}'),
    ),
  );
  await expectBlocked(ensaioConferir(ctx), /manifesto preservado difere/);
  // nenhuma das tentativas liberou a restauração
  await expectBlocked(ensaioRestaurar(ctx), /Não há backup conferido/);
  await assertClean(ctx);
});

// ---------- FALHAS DA RESTAURAÇÃO ----------
test('falha: frase errada, conteúdo decifrado diferente e erro do pg_restore bloqueiam e limpam tudo', async () => {
  const env = await origem();
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);

  const real = ctx.passphrase;
  ctx.passphrase = 'outra-frase-ficticia-com-mais-de-32-caracteres!';
  await expectBlocked(ensaioRestaurar(ctx), /Falha ao decifrar app\.dump\.gpg/);
  ctx.passphrase = real;
  await assertClean(ctx);

  const base = ctx.deps.tools;
  ctx.deps.tools = {
    ...base,
    decryptToFile: async (_s, target) =>
      writeFile(target, 'conteúdo diferente'),
  };
  await expectBlocked(ensaioRestaurar(ctx), /conteúdo decifrado de .* difere/);
  await assertClean(ctx);

  ctx.deps.tools = {
    ...base,
    startScratch: async (options) => {
      const scratchDb = await base.startScratch(options);
      return {
        ...scratchDb,
        exec: async (tool, args, o) =>
          tool === 'pg_restore' && args.includes('--exit-on-error')
            ? { code: 1, stdout: '', stderr: 'erro simulado do pg_restore' }
            : scratchDb.exec(tool, args, o),
      };
    },
  };
  await expectBlocked(
    ensaioRestaurar(ctx),
    /restauração de .* falhou: .*Detalhes omitidos de propósito/,
  );
  await assertClean(ctx);
  assert.deepEqual(await history(env.url), ['20300101000000']);
});

test('falha: divergência de dados, políticas, privilégios ou objetos entre origem e restauração', async () => {
  const env = await origem();
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);

  const countsFile = join(ctx.backupDir, 'estado-contagens.json');
  const catalogFile = join(ctx.backupDir, 'estado-catalogo.json');
  const originalCounts = await readFile(countsFile, 'utf8');
  const originalCatalog = await readFile(catalogFile, 'utf8');
  const withCatalog = async (change) => {
    const state = JSON.parse(originalCatalog);
    change(state);
    await writeFile(catalogFile, JSON.stringify(state));
  };

  const counts = JSON.parse(originalCounts);
  counts.contagens['public.itens_ficticios'] += 1;
  await writeFile(countsFile, JSON.stringify(counts));
  await expectBlocked(
    ensaioRestaurar(ctx),
    /Contagem de linhas diferente.*public\.itens_ficticios/,
  );
  await writeFile(countsFile, originalCounts);

  await withCatalog((s) => {
    s.catalogo.politicas['public.pedidos_ficticios.leitura_ficticia'] =
      '0'.repeat(32);
  });
  await expectBlocked(
    ensaioRestaurar(ctx),
    /politicas: 1 objeto\(s\) com definição ou privilégio diferente/,
  );

  await withCatalog((s) => {
    s.catalogo.privilegios_tabelas[
      'public.pedidos_ficticios -> authenticated'
    ] = 'DELETE,SELECT';
  });
  await expectBlocked(
    ensaioRestaurar(ctx),
    /privilegios_tabelas: 1 objeto\(s\) com definição ou privilégio diferente/,
  );

  await withCatalog((s) => {
    s.catalogo.funcoes['public.funcao_que_nao_voltou()'] = 'false,abc';
  });
  await expectBlocked(
    ensaioRestaurar(ctx),
    /funcoes: 1 objeto\(s\) do banco de origem ausente\(s\) na restauração/,
  );

  await withCatalog((s) => {
    delete s.catalogo.rls['public.pedidos_ficticios'];
  });
  await expectBlocked(
    ensaioRestaurar(ctx),
    /rls: 1 objeto\(s\) a mais na restauração/,
  );

  // o estado verdadeiro continua restaurando: as falhas acima eram só da adulteração
  await writeFile(catalogFile, originalCatalog);
  await ensaioRestaurar(ctx);
  await assertClean(ctx);
});

// ---------- PROTEÇÕES OBRIGATÓRIAS ----------
test('proteções: sem tag, ambiente sem revisor, CI vermelha, projeto errado ou frase fraca bloqueiam sem backup', async () => {
  const env = await origem();
  const cases = [
    [
      {
        github: {
          ...okGithub(),
          checkRelease: async () => [
            'O workflow só roda a partir de uma tag migracoes-*.',
          ],
        },
      },
      /só roda a partir de uma tag/,
    ],
    [
      {
        github: {
          ...okGithub(),
          checkEnvironment: async () => ({
            errors: ['O ambiente não exige aprovação humana.'],
            reviewers: [],
            preventSelf: false,
          }),
        },
      },
      /não exige aprovação humana/,
    ],
    [
      {
        github: {
          ...okGithub(),
          checkCi: async () => ['CI vermelha no commit.'],
        },
      },
      /CI vermelha/,
    ],
    [
      {
        github: {
          ...okGithub(),
          checkTagRuleset: async () => ({
            errors: ['Não há regra (ruleset) de tags ativa.'],
            warnings: [],
          }),
        },
      },
      /Não há regra/,
    ],
    [
      { configuredRef: 'outroprojeto0000000000' },
      /projeto informado não é o projeto autorizado/,
    ],
    [{ passphrase: 'curta' }, /ao menos 32 caracteres/],
    [{ hash: '0'.repeat(64) }, /sha256 dos arquivos no commit/],
  ];
  for (const [options, pattern] of cases) {
    const ctx = await ensaioContext(env, options);
    await expectBlocked(ensaioBackup(ctx), pattern);
    assert.deepEqual(await readdir(ctx.backupDir), []);
  }
  assert.equal(await hasColumn(env.url), false);
});

// ---------- NENHUMA MIGRAÇÃO, NENHUMA ESCRITA ----------
test('nenhuma migração: mesmo com pendente aprovada, o ensaio não aplica; ferramentas de escrita não existem', async () => {
  const env = await origem();
  const log = [];
  const ctx = await ensaioContext(env, {
    tools: spyTools(log),
    approved: [NEXT],
  });
  await ensaio(ctx);
  assert.equal(
    await hasColumn(env.url),
    false,
    'a migração pendente NÃO foi aplicada',
  );
  assert.deepEqual(await history(env.url), ['20300101000000']);
  assert.equal(log.filter((e) => e.kind === 'supabase').length, 0);

  const tools = ensaioTools(realTools);
  assert.throws(() => tools.supabase(['db', 'push']), /proibida no ensaio/);
  assert.throws(
    () => tools.pg('psql', ['-c', 'select 1']),
    /proibida no ensaio/,
  );
  await assert.rejects(
    tools.query(env.url, 'create table public.invasor (id int)'),
    /read-only transaction/,
  );
  await assert.rejects(
    tools.query(
      env.url,
      "insert into supabase_migrations.schema_migrations (version) values ('20300109000000')",
    ),
    /read-only transaction/,
  );
  assert.deepEqual(await history(env.url), ['20300101000000']);
});

// ---------- PONTO DE ENTRADA ----------
function entryEnv(ctx, env, extra = {}) {
  return {
    INPUT_PROJETO: REF,
    INPUT_COMMIT: SHA,
    INPUT_MIGRACOES: ctx.inputs.migrations,
    INPUT_SHA256: ctx.inputs.bundleSha256,
    CONFIG_PROJECT_REF: REF,
    CONFIG_AMBIENTE: 'testes',
    WRITE_ENVIRONMENT: 'banco-testes-escrita',
    TRUSTED_ROOT: ROOT,
    COMMIT_MIGRATIONS_DIR: env.migrations,
    BACKUP_DIR: ctx.backupDir,
    BACKUP_PASSPHRASE: PASS,
    RUNNER_TEMP: ctx.tempRoot,
    GITHUB_TOKEN: 'token-ficticio',
    GITHUB_REPOSITORY: 'luisdienstmanntd/cozinha-saas',
    ...extra,
  };
}

test('ponto de entrada: etapas sem banco não recebem a conexão; ensaio-backup sem certificado bloqueia com código 2', async () => {
  const env = await origem();
  const ctx = await ensaioContext(env);
  await ensaio(ctx);
  const lines = [];
  // ensaio-restaurar roda SEM DB_URL e SEM certificado: não há como alcançar o hospedado.
  const code = await main('ensaio-restaurar', entryEnv(ctx, env), (t) =>
    lines.push(t),
  );
  assert.equal(code, 0, lines.join('\n'));
  assert.match(lines.join('\n'), /Ensaio concluído/);
  await assertClean(ctx);
  // mesmo que a conexão apareça no ambiente, a etapa a ignora
  const withUrl = await main(
    'ensaio-restaurar',
    entryEnv(ctx, env, {
      DB_URL:
        'postgresql://postgres:segredo-ficticio-123@db.x.invalid:5432/postgres',
    }),
    () => {},
  );
  assert.equal(withUrl, 0);
  // ensaio-backup sem certificado do Supabase: bloqueio antes de qualquer conexão
  const blocked = [];
  const exit = await main(
    'ensaio-backup',
    entryEnv(ctx, env, {
      DB_URL: env.url.replace('sslmode=disable', 'sslmode=require'),
    }),
    (t) => blocked.push(t),
  );
  assert.equal(exit, 2);
  assert.match(blocked.join('\n'), /BLOQUEADO/);
  assert.ok(
    !blocked
      .filter((l) => !l.startsWith('::add-mask::'))
      .join('\n')
      .includes('postgres:postgres'),
    'senha fora do log',
  );
  // sem backup conferido, a restauração bloqueia
  const empty = await mkdtemp(join(tmpdir(), 'ensaio-vazio-'));
  dirs.push(empty);
  const none = await main(
    'ensaio-restaurar',
    entryEnv(ctx, env, { BACKUP_DIR: empty }),
    () => {},
  );
  assert.equal(none, 2);
});

process.env.NODE_NO_WARNINGS ??= '1';
void process;
