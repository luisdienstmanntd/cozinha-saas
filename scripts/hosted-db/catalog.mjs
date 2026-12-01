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
// Definições (expressões de políticas, funções, restrições, índices, gatilhos, visões) são comparadas EXATAMENTE como
// o PostgreSQL as imprime: nada de remover espaços, porque espaço dentro de literal SQL muda o significado.
// Limite: o texto impresso pode variar entre versões MAIORES do PostgreSQL; por isso o banco descartável usa a
// mesma versão maior do servidor de origem e uma diferença vira bloqueio, nunca é ignorada.
export function catalogQueries(schemas) {
  const s = list(schemas);
  // "*" marca privilégio com GRANT OPTION.
  const grant = () =>
    "string_agg(x.privilege_type || case when x.is_grantable then '*' else '' end, ',' order by x.privilege_type)";
  return {
    esquemas: `select n.nspname, pg_get_userbyid(n.nspowner) from pg_namespace n where n.nspname in (${s}) order by 1`,
    relacoes: `select n.nspname || '.' || c.relname,
                      concat_ws(',', c.relkind, pg_get_userbyid(c.relowner), c.relpersistence, c.relreplident, coalesce(c.reloptions::text, ''), c.relispartition::text)
                 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where c.relkind in ('r','p','v','m','S','f','c') and n.nspname in (${s}) and ${NOT_EXT('c')} order by 1`,
    colunas: `select n.nspname || '.' || c.relname || '.' || a.attname,
                      md5(concat_ws('|', row_number() over (partition by c.oid order by a.attnum), format_type(a.atttypid, a.atttypmod),
                                    a.attnotnull, a.attidentity, a.attgenerated, coalesce(pg_get_expr(d.adbin, d.adrelid), '')))
                 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
                      left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
                where a.attnum > 0 and not a.attisdropped and c.relkind in ('r','p','v','m','f','c')
                  and n.nspname in (${s}) and ${NOT_EXT('c')} order by 1`,
    tipos: `select n.nspname || '.' || t.typname,
                   concat_ws(',', t.typtype, pg_get_userbyid(t.typowner),
                             md5(coalesce((select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = t.oid), '')
                                 || coalesce(pg_get_expr(t.typdefaultbin, 0), '') || t.typnotnull::text || format_type(t.typbasetype, t.typtypmod)))
              from pg_type t join pg_namespace n on n.oid = t.typnamespace
             where t.typtype in ('e','d','r','m') and n.nspname in (${s}) and ${NOT_EXT('t')} order by 1`,
    sequencias: `select q.schemaname || '.' || q.sequencename,
                        concat_ws(',', q.data_type::text, q.start_value, q.min_value, q.max_value, q.increment_by, q.cycle, q.cache_size, q.sequenceowner,
                                  coalesce((select string_agg(d.refobjid::regclass::text || '.' || a.attname, ';' order by a.attname)
                                              from pg_depend d join pg_attribute a on a.attrelid = d.refobjid and a.attnum = d.refobjsubid
                                             where d.objid = format('%I.%I', q.schemaname, q.sequencename)::regclass
                                               and d.deptype in ('a','i') and d.refclassid = 'pg_class'::regclass), ''))
                   from pg_sequences q where q.schemaname in (${s}) order by 1`,
    rls: `select n.nspname || '.' || c.relname, c.relrowsecurity::text || ',' || c.relforcerowsecurity::text
            from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where c.relkind in ('r','p') and n.nspname in (${s}) and ${NOT_EXT('c')} order by 1`,
    politicas: `select schemaname || '.' || tablename || '.' || policyname,
                       md5(concat_ws('|', cmd, permissive, roles::text, coalesce(qual, ''), coalesce(with_check, '')))
                  from pg_policies where schemaname in (${s}) order by 1`,
    funcoes: `select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
                     concat_ws(',', p.prokind, p.prosecdef::text, pg_get_userbyid(p.proowner), coalesce(p.proconfig::text, ''), md5(pg_get_functiondef(p.oid)))
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where p.prokind in ('f','p') and n.nspname in (${s}) and ${NOT_EXT('p')} order by 1`,
    privilegios_tabelas: `select n.nspname || '.' || c.relname || ' -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                 ${grant()}
                            from pg_class c join pg_namespace n on n.oid = c.relnamespace,
                                 lateral aclexplode(c.relacl) x
                           where c.relkind in ('r','p','v','m','S','f') and n.nspname in (${s}) and x.grantee <> x.grantor and ${NOT_EXT('c')}
                           group by 1 order by 1`,
    privilegios_colunas: `select n.nspname || '.' || c.relname || '.' || a.attname || ' -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                 ${grant()}
                            from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace,
                                 lateral aclexplode(a.attacl) x
                           where a.attacl is not null and not a.attisdropped and n.nspname in (${s}) and x.grantee <> x.grantor and ${NOT_EXT('c')}
                           group by 1 order by 1`,
    privilegios_funcoes: `select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ') -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                 ${grant()}
                            from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
                                 lateral aclexplode(p.proacl) x
                           where n.nspname in (${s}) and x.grantee <> x.grantor and ${NOT_EXT('p')}
                           group by 1 order by 1`,
    privilegios_esquemas: `select n.nspname || ' -> ' || coalesce(nullif(x.grantee, 0)::regrole::text, 'PUBLIC'),
                                  ${grant()}
                             from pg_namespace n, lateral aclexplode(n.nspacl) x
                            where n.nspname in (${s}) and x.grantee <> x.grantor group by 1 order by 1`,
    privilegios_padrao: `select n.nspname || ' / ' || pg_get_userbyid(d.defaclrole) || ' / ' || d.defaclobjtype::text, d.defaclacl::text
                           from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
                          where n.nspname in (${s}) order by 1`,
    restricoes: `select case when c.conrelid <> 0 then c.conrelid::regclass::text else c.contypid::regtype::text end || '.' || c.conname,
                        c.contype::text || ',' || c.convalidated::text || ',' || md5(pg_get_constraintdef(c.oid))
                   from pg_constraint c join pg_namespace n on n.oid = c.connamespace
                  where n.nspname in (${s}) order by 1`,
    indices: `select schemaname || '.' || tablename || '.' || indexname, md5(indexdef)
                from pg_indexes where schemaname in (${s}) order by 1`,
    gatilhos: `select t.tgrelid::regclass::text || '.' || t.tgname, t.tgenabled::text || ',' || md5(pg_get_triggerdef(t.oid))
                 from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
                where not t.tgisinternal and n.nspname in (${s}) order by 1`,
    regras: `select schemaname || '.' || tablename || '.' || rulename, md5(definition)
               from pg_rules where schemaname in (${s}) order by 1`,
    visoes: `select schemaname || '.' || viewname, md5(definition)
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

// Dependências de um objeto de catálogo (funções, operadores, tipos e colunas que a expressão usa), descritas
// como o PostgreSQL as imprime e resumidas em md5. Duas expressões só são a mesma se resolveram os mesmos
// objetos. Depende do search_path da sessão: origem e prova usam o MESMO (ver `search_path` no estado).
export const DEPS_MD5 = (oid) =>
  `(select md5(coalesce(string_agg(pg_describe_object(d.refclassid, d.refobjid, d.refobjsubid), '|' order by pg_describe_object(d.refclassid, d.refobjid, d.refobjsubid)), ''))
      from pg_depend d where d.classid = 'pg_constraint'::regclass and d.objid = ${oid})`;

// Evidência para provar que uma CHECK foi só reescrita pelo PostgreSQL (ver `resolveRewrittenChecks` em
// ensaio.mjs). Por restrição: chave do catálogo (`k`), esquema/tabela/nome (`s`,`t`,`n`), texto (`d`), md5 do texto
// (`h`, o mesmo valor que o catálogo registra) e md5 das dependências (`r`). Lida na MESMA sessão/snapshot do
// catálogo. Só existe no estado local do executor do ENSAIO: nunca vai ao artefato, ao log ou à aplicação.
export function checkTextQuery(schemas) {
  const s = list(schemas);
  return `select c.conrelid::regclass::text || '.' || c.conname,
                 json_build_object('k', c.conrelid::regclass::text || '.' || c.conname, 's', n.nspname, 't', rel.relname,
                                   'n', c.conname, 'd', pg_get_constraintdef(c.oid), 'h', md5(pg_get_constraintdef(c.oid)),
                                   'r', ${DEPS_MD5('c.oid')})::text
            from pg_constraint c join pg_namespace n on n.oid = c.connamespace join pg_class rel on rel.oid = c.conrelid
           where c.contype = 'c' and c.conrelid <> 0 and n.nspname in (${s}) order by 1`;
}

export const SEARCH_PATH_SQL = "select current_setting('search_path')";

// Diferenças estruturadas por categoria: ausentes, a mais e alteradas (chaves = nomes de objetos).
export function diffCatalogs(source, restored) {
  const out = [];
  for (const category of Object.keys(source)) {
    const a = source[category] ?? {};
    const b = restored[category] ?? {};
    const missing = Object.keys(a).filter((k) => !(k in b));
    const extra = Object.keys(b).filter((k) => !(k in a));
    const changed = Object.keys(a).filter((k) => k in b && a[k] !== b[k]);
    if (missing.length || extra.length || changed.length)
      out.push({ category, missing, extra, changed });
  }
  return out;
}

// Mensagens curtas (categoria + nomes de objetos, nunca definições).
export function describeDiffs(diffs) {
  const show = (items) =>
    items.slice(0, 5).join('; ') +
    (items.length > 5 ? ` (+${items.length - 5})` : '');
  const problems = [];
  for (const { category, missing, extra, changed } of diffs) {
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

// Diferenças como mensagens curtas (categoria + nome). Vazio = o restaurado é equivalente.
export function compareCatalogs(source, restored) {
  return describeDiffs(diffCatalogs(source, restored));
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
