// D-081, revisão P2: o catálogo comparado na restauração cobre donos, SECURITY DEFINER, configuração de funções,
// opções de views, grant options, estado dos gatilhos, tipos, sequências e privilégios padrão, e NÃO normaliza
// espaços (dentro de literais SQL eles mudam o significado). Dados exclusivamente fictícios, bancos descartáveis.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  readCatalog,
  compareCatalogs,
} from '../../scripts/hosted-db/catalog.mjs';
import {
  ensaioBackup,
  ensaioConferir,
  ensaioRestaurar,
} from '../../scripts/hosted-db/ensaio.mjs';
import { query } from '../../scripts/hosted-db/tools.mjs';
import {
  ADMIN,
  SQL,
  cleanup,
  context,
  dirs,
  expectBlocked,
  prepareRole,
  scratch,
  uploadSet,
} from './support.mjs';

before(async () => {
  await prepareRole();
  await query(ADMIN, 'drop role if exists dono_ficticio').catch(() => {});
  await query(ADMIN, 'create role dono_ficticio nologin');
  await query(ADMIN, 'grant dono_ficticio to postgres');
});
after(async () => {
  await cleanup();
  await query(ADMIN, 'drop role if exists dono_ficticio').catch(() => {});
});

const FIXTURE = `
  create schema extra_ficticio authorization dono_ficticio;
  create type public.estado_ficticio as enum ('novo', 'em  uso');
  create domain public.qtd_ficticia as int check (value >= 0);
  create sequence public.seq_ficticia;
  create table public.p2_ficticia (
    id int primary key default nextval('public.seq_ficticia'),
    estado public.estado_ficticio, q public.qtd_ficticia, nota text default 'a  b');
  alter sequence public.seq_ficticia owned by public.p2_ficticia.id;
  create function public.def_ficticia() returns int language sql security definer
    set search_path = pg_catalog, public as $$ select 1 $$;
  create function public.trg_ficticia() returns trigger language plpgsql as $$ begin return new; end $$;
  create trigger tg_ficticio before insert on public.p2_ficticia for each row execute function public.trg_ficticia();
  alter table public.p2_ficticia disable trigger tg_ficticio;
  create view public.v_inv_ficticia with (security_invoker = true) as select id, nota from public.p2_ficticia;
  alter table public.p2_ficticia enable row level security;
  create policy lit_ficticia on public.p2_ficticia for select to authenticated using (nota <> 'a  b');
  grant select on public.p2_ficticia to authenticated with grant option;
  grant select (nota) on public.p2_ficticia to anon;
  alter default privileges in schema public grant select on tables to anon;
  create table extra_ficticio.t (id int primary key);
  insert into extra_ficticio.t values (1);
  grant create on schema public to dono_ficticio;
  alter table public.p2_ficticia owner to dono_ficticio;
  alter function public.def_ficticia() owner to dono_ficticio;
`;

async function ensaioContext(env) {
  const ctx = await context(env);
  ctx.tempRoot = await mkdtemp(join(tmpdir(), 'ensaio-temp-'));
  dirs.push(ctx.tempRoot);
  return ctx;
}

async function preparar(env) {
  const ctx = await ensaioContext(env);
  await ensaioBackup(ctx);
  ctx.artifactId = '424242';
  ctx.deps.github.downloadArtifact = () => uploadSet(ctx.backupDir);
  await ensaioConferir(ctx);
  return ctx;
}

test('o catálogo da origem registra donos, SECURITY DEFINER, opções, grant option, estado de gatilho, tipos e sequências', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await preparar(env);
  const state = JSON.parse(
    await readFile(join(ctx.backupDir, 'estado-catalogo.json'), 'utf8'),
  );
  const c = state.catalogo;
  assert.deepEqual(state.esquemas.sort(), [
    'auth',
    'extra_ficticio',
    'private',
    'public',
    'supabase_migrations',
  ]);
  assert.match(c.relacoes['public.p2_ficticia'], /^r,dono_ficticio,/);
  assert.match(c.relacoes['public.v_inv_ficticia'], /security_invoker=true/);
  assert.equal(c.esquemas.extra_ficticio, 'dono_ficticio');
  const fn = c.funcoes['public.def_ficticia()'];
  assert.match(
    fn,
    /^f,true,dono_ficticio,\{"search_path=pg_catalog, public"\},/,
  );
  assert.match(
    c.gatilhos['p2_ficticia.tg_ficticio'],
    /^D,/,
    'gatilho desligado',
  );
  assert.match(
    c.privilegios_tabelas['public.p2_ficticia -> authenticated'],
    /SELECT\*/,
  );
  assert.match(
    c.privilegios_colunas['public.p2_ficticia.nota -> anon'],
    /SELECT/,
  );
  assert.match(c.privilegios_padrao['public / postgres / r'], /anon=r/);
  assert.match(c.tipos['public.estado_ficticio'], /^e,/);
  assert.match(c.tipos['public.qtd_ficticia'], /^d,/);
  assert.match(c.sequencias['public.seq_ficticia'], /p2_ficticia\.id$/);
  assert.ok(
    c.restricoes['qtd_ficticia.qtd_ficticia_check'],
    'restrição de domínio',
  );
  assert.ok(Object.keys(c.colunas).includes('public.p2_ficticia.nota'));
  // e a restauração reproduz tudo isso (donos incluídos)
  await ensaioRestaurar(ctx);
  assert.match(ctx.report.lines.join('\n'), /Catálogo equivalente à origem/);
});

test('cada aspecto adulterado no estado de origem bloqueia a restauração, com a categoria no motivo', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const ctx = await preparar(env);
  const file = join(ctx.backupDir, 'estado-catalogo.json');
  const original = await readFile(file, 'utf8');
  const cases = [
    [
      'relacoes',
      'public.p2_ficticia',
      (v) => v.replace('dono_ficticio', 'postgres'),
    ],
    [
      'relacoes',
      'public.v_inv_ficticia',
      (v) => v.replace('security_invoker=true', 'security_invoker=false'),
    ],
    ['funcoes', 'public.def_ficticia()', (v) => v.replace('f,true', 'f,false')],
    [
      'funcoes',
      'public.def_ficticia()',
      (v) => v.replace('pg_catalog, public', 'public'),
    ],
    ['gatilhos', 'p2_ficticia.tg_ficticio', (v) => v.replace(/^D,/, 'O,')],
    [
      'privilegios_tabelas',
      'public.p2_ficticia -> authenticated',
      (v) => v.replace('SELECT*', 'SELECT'),
    ],
    ['privilegios_colunas', 'public.p2_ficticia.nota -> anon', () => 'UPDATE'],
    ['privilegios_padrao', 'public / postgres / r', () => '{}'],
    ['tipos', 'public.estado_ficticio', (v) => `${v}x`],
    ['sequencias', 'public.seq_ficticia', (v) => v.replace('1,', '2,')],
    ['colunas', 'public.p2_ficticia.nota', () => '0'.repeat(32)],
    ['esquemas', 'extra_ficticio', () => 'postgres'],
  ];
  for (const [category, key, change] of cases) {
    const state = JSON.parse(original);
    assert.ok(key in state.catalogo[category], `${category} ${key}`);
    state.catalogo[category][key] = change(state.catalogo[category][key]);
    await writeFile(file, JSON.stringify(state));
    await expectBlocked(
      ensaioRestaurar(ctx),
      new RegExp(
        `${category}: 1 objeto\\(s\\) com definição ou privilégio diferente: ${key.replace(/[()./*]/g, '\\$&')}`,
      ),
      `${category} ${key}`,
    );
  }
  await writeFile(file, original);
  await ensaioRestaurar(ctx);
});

test('espaços dentro de literais SQL mudam o resumo (sem normalização que esconda diferença real)', async () => {
  const env = await scratch({ files: SQL, afterSql: FIXTURE });
  const read = () =>
    readCatalog((sql) => query(env.url, sql), ['public', 'extra_ficticio']);
  const before = await read();
  assert.deepEqual(compareCatalogs(before, await read()), []);
  await query(
    env.url,
    "alter policy lit_ficticia on public.p2_ficticia using (nota <> 'a b')",
  );
  const afterPolicy = compareCatalogs(before, await read());
  assert.ok(
    afterPolicy.some((d) => /politicas: 1 .*diferente/.test(d)),
    afterPolicy.join('|'),
  );
  await query(
    env.url,
    "alter policy lit_ficticia on public.p2_ficticia using (nota <> 'a  b')",
  );
  assert.deepEqual(compareCatalogs(before, await read()), []);
  await query(
    env.url,
    'create or replace function public.def_ficticia() returns int language sql security definer set search_path = pg_catalog, public as $$ select  1 $$',
  );
  assert.ok(
    compareCatalogs(before, await read()).some((d) =>
      /funcoes: 1 .*diferente/.test(d),
    ),
    'corpo da função com espaço diferente é diferença',
  );
  await query(
    env.url,
    "alter table public.p2_ficticia alter column nota set default 'a b'",
  );
  assert.ok(
    compareCatalogs(before, await read()).some((d) =>
      /colunas: 1 .*diferente/.test(d),
    ),
  );
});
