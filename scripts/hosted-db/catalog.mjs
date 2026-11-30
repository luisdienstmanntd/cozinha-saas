// D-081 (ensaio de backup e restauração): impressão do "catálogo" do banco, isto é, de tudo que o backup
// precisa recuperar além das linhas: RLS, políticas, funções, privilégios, restrições (inclusive chaves
// estrangeiras), índices, gatilhos e visões. A MESMA consulta roda no banco de origem (dentro do snapshot
// do backup) e no banco descartável restaurado; a comparação mostra só NOMES de objetos e a categoria, nunca
// linhas de dados nem definições completas.
import { Blocked } from './lib.mjs';

function list(schemas) {
  if (!schemas.length || schemas.some((s) => !/^[a-z_][a-z0-9_]*$/.test(s)))
    throw new Blocked('Nome de esquema inesperado na conferência do catálogo.');
  return schemas.map((s) => `'${s}'`).join(',');
}

const NOT_EXT = (alias) =>
  `not exists (select 1 from pg_depend d where d.objid = ${alias}.oid and d.deptype = 'e')`;

// Cada consulta devolve linhas [chave, valor]. O valor é um resumo (md5/flags), nunca o conteúdo.
export function catalogQueries(schemas) {
  const s = list(schemas);
  return {
    rls: `select n.nspname || '.' || c.relname, c.relrowsecurity::text || ',' || c.relforcerowsecurity::text
            from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where c.relkind in ('r','p') and n.nspname in (${s}) and ${NOT_EXT('c')} order by 1`,
    politicas: `select schemaname || '.' || tablename || '.' || policyname,
                       md5(concat_ws('|', cmd, permissive, roles::text, regexp_replace(coalesce(qual, ''), '\\s+', '', 'g'), regexp_replace(coalesce(with_check, ''), '\\s+', '', 'g')))
                  from pg_policies where schemaname in (${s}) order by 1`,
    funcoes: `select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
                     p.prosecdef::text || ',' || md5(regexp_replace(coalesce(p.prosrc, ''), '\\s+', '', 'g'))
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where p.prokind in ('f','p') and n.nspname in (${s}) and ${NOT_EXT('p')} order by 1`,
    privilegios_tabelas: `select n.nspname || '.' || c.relname || ' -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                 string_agg(x.privilege_type, ',' order by x.privilege_type)
                            from pg_class c join pg_namespace n on n.oid = c.relnamespace,
                                 lateral aclexplode(c.relacl) x
                           where c.relkind in ('r','p','v','m','S') and n.nspname in (${s}) and x.grantee <> x.grantor and ${NOT_EXT('c')}
                           group by 1 order by 1`,
    privilegios_funcoes: `select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                 string_agg(x.privilege_type, ',' order by x.privilege_type)
                            from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
                                 lateral aclexplode(p.proacl) x
                           where n.nspname in (${s}) and x.grantee <> x.grantor and ${NOT_EXT('p')}
                           group by 1 order by 1`,
    privilegios_esquemas: `select n.nspname || ' -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                  string_agg(x.privilege_type, ',' order by x.privilege_type)
                             from pg_namespace n, lateral aclexplode(n.nspacl) x
                            where n.nspname in (${s}) and x.grantee <> x.grantor group by 1 order by 1`,
    restricoes: `select c.conrelid::regclass::text || '.' || c.conname,
                        c.contype::text || ',' || c.convalidated::text || ',' || md5(regexp_replace(pg_get_constraintdef(c.oid), '\\s+', '', 'g'))
                   from pg_constraint c join pg_namespace n on n.oid = c.connamespace
                  where n.nspname in (${s}) order by 1`,
    indices: `select schemaname || '.' || tablename || '.' || indexname, md5(regexp_replace(indexdef, '\\s+', '', 'g'))
                from pg_indexes where schemaname in (${s}) order by 1`,
    gatilhos: `select t.tgrelid::regclass::text || '.' || t.tgname, md5(regexp_replace(pg_get_triggerdef(t.oid), '\\s+', '', 'g'))
                 from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
                where not t.tgisinternal and n.nspname in (${s}) order by 1`,
    visoes: `select schemaname || '.' || viewname, md5(regexp_replace(definition, '\\s+', '', 'g'))
               from pg_views where schemaname in (${s}) order by 1`,
  };
}

// Extensões instaladas (nome, esquema): o banco descartável as cria para o restore reproduzir os objetos.
export const EXTENSIONS_SQL =
  "select e.extname, n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname <> 'plpgsql' order by 1";

export async function readCatalog(queryFn, schemas) {
  const catalog = {};
  for (const [category, sql] of Object.entries(catalogQueries(schemas))) {
    catalog[category] = Object.fromEntries(
      (await queryFn(sql)).map(([key, value]) => [key, value ?? '']),
    );
  }
  return catalog;
}

// Diferenças como mensagens curtas (categoria + nome). Vazio = o restaurado é equivalente.
export function compareCatalogs(source, restored) {
  const problems = [];
  for (const category of Object.keys(source)) {
    const a = source[category] ?? {};
    const b = restored[category] ?? {};
    const missing = Object.keys(a).filter((k) => !(k in b));
    const extra = Object.keys(b).filter((k) => !(k in a));
    const changed = Object.keys(a).filter((k) => k in b && a[k] !== b[k]);
    const show = (items) =>
      items.slice(0, 5).join('; ') +
      (items.length > 5 ? ` (+${items.length - 5})` : '');
    if (missing.length)
      problems.push(
        `${category}: ${missing.length} objeto(s) do banco de origem ausente(s) na restauração: ${show(missing)}`,
      );
    if (extra.length)
      problems.push(
        `${category}: ${extra.length} objeto(s) a mais na restauração: ${show(extra)}`,
      );
    if (changed.length)
      problems.push(
        `${category}: ${changed.length} objeto(s) com definição ou privilégio diferente: ${show(changed)}`,
      );
  }
  return problems;
}

// Papéis citados em permissões e donos do dump (pg_restore -f -): o banco descartável os cria vazios (sem
// login e sem senha) para os GRANT/REVOKE poderem ser reproduzidos.
export function rolesInDumpSql(sql) {
  const roles = new Set();
  const clean = (name) => name.trim().replace(/^"|"$/g, '').replace(/""/g, '"');
  const add = (list) => {
    for (const [name] of list.matchAll(/"(?:[^"]|"")+"|[^\s,]+/g))
      roles.add(clean(name));
  };
  for (const line of sql.split('\n')) {
    if (
      !/^(GRANT|REVOKE|ALTER DEFAULT PRIVILEGES|ALTER .* OWNER TO)/i.test(line)
    )
      continue;
    for (const m of line.matchAll(
      /\b(?:TO|FROM)\s+([^;]*?)(?=\s+(?:WITH|GRANTED|CASCADE|RESTRICT|GRANT)\b|;|$)/gi,
    ))
      add(m[1]);
    for (const m of line.matchAll(
      /\b(?:FOR ROLE|OWNER TO|GRANTED BY)\s+("[^"]+"|\w+)/gi,
    ))
      add(m[1]);
  }
  for (const reserved of [
    'postgres',
    'public',
    'PUBLIC',
    'CURRENT_USER',
    'SESSION_USER',
    'CURRENT_ROLE',
  ])
    roles.delete(reserved);
  return [...roles].filter((r) => /^[\w.-]{1,63}$/.test(r)).sort();
}
