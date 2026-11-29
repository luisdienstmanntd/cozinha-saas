-- D-081: desfaz papel-leitura.sql (revoga e apaga o papel ci_leitura). Executar no SQL Editor se quiser
-- desligar a pré-validação ou trocar a credencial por completo.
revoke all on private.environment_marker from ci_leitura;
revoke all on schema private from ci_leitura;
revoke all on supabase_migrations.schema_migrations from ci_leitura;
revoke all on schema supabase_migrations from ci_leitura;
drop role if exists ci_leitura;
