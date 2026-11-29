-- D-081: papel SOMENTE LEITURA usado pela pré-validação do workflow de migrações controladas.
-- Executar UMA vez no SQL Editor do projeto Supabase (como o usuário padrão do painel).
-- O script cria o papel com senha ALEATÓRIA e a mostra uma única vez no resultado: copie-a direto para o
-- segredo SUPABASE_DB_URL_LEITURA do GitHub e não a cole em nenhum chat. Rodar de novo gera senha nova.
-- O papel só lê o histórico de migrações e o marcador do ambiente; não lê tabelas do aplicativo nem grava.
do $$
declare
  v_password text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not exists (select 1 from pg_roles where rolname = 'ci_leitura') then
    create role ci_leitura login noinherit nosuperuser nocreatedb nocreaterole nobypassrls noreplication;
  end if;
  execute format('alter role ci_leitura password %L', v_password);
  perform set_config('cozzigo.senha_ci_leitura', v_password, false);
end
$$;
alter role ci_leitura set default_transaction_read_only = on;
alter role ci_leitura set statement_timeout = '30s';
alter role ci_leitura connection limit 3;
grant usage on schema supabase_migrations to ci_leitura;
grant select on supabase_migrations.schema_migrations to ci_leitura;
grant usage on schema private to ci_leitura;
grant select on private.environment_marker to ci_leitura;
select 'ci_leitura' as usuario, current_setting('cozzigo.senha_ci_leitura') as senha_copie_agora;
