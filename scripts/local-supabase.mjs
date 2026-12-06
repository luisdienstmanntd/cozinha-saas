import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createClient } from '@supabase/supabase-js';

// Capture credentials in memory; never echo CLI status or privileged keys.
export function localSupabase() {
  let status;
  try {
    status = JSON.parse(
      execFileSync(
        process.execPath,
        ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      ),
    );
  } catch {
    throw new Error('Supabase local indisponível. Execute npm run db:start.');
  }
  const url = status.API_URL;
  if (url !== 'http://127.0.0.1:54321') {
    throw new Error(
      'Testes permitidos somente na API local descartável 127.0.0.1:54321.',
    );
  }
  if (!status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
    throw new Error('Credenciais locais não encontradas no status da CLI.');
  }
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  return {
    url,
    publishableKey: status.PUBLISHABLE_KEY,
    admin: createClient(url, status.SERVICE_ROLE_KEY, options),
    client: () => createClient(url, status.ANON_KEY, options),
  };
}

// Fatia 8.1 (D-065): a mensagem e a dica do banco entram no erro (antes só o código aparecia, e falhas
// intermitentes de CI ficavam sem diagnóstico). São textos das regras do banco, sem credenciais; limitados
// a 300 caracteres. Os dados dos testes são sintéticos.
export function checked(result) {
  if (result.error) {
    const { code, status, message, hint } = result.error;
    const detail = [message, hint]
      .filter(Boolean)
      .map((text) => String(text).slice(0, 300))
      .join(' | ');
    throw new Error(
      `Operação local falhou (${code ?? status})${detail ? `: ${detail}` : ''}.`,
    );
  }
  return result.data;
}

// Contêiner do banco local descartável autorizado para comandos `docker exec` + `psql`. Não basta existir um
// único contêiner `supabase_db_*`: o nome precisa ser o do projeto local (`project_id` de supabase/config.toml),
// ele precisa estar rodando e publicar a porta do banco local configurada (`[db] port`). Quem chama ainda deve
// provar que é o MESMO banco da API local (ver `assertSameDatabase`).
export function localDbContainer() {
  const config = readFileSync('supabase/config.toml', 'utf8');
  const projectId = /^project_id\s*=\s*"([^"]+)"/m.exec(config)?.[1];
  const dbPort = /^\[db\][^[]*?^port\s*=\s*(\d+)/ms.exec(config)?.[1];
  if (!projectId || !dbPort)
    throw new Error('Configuração local do Supabase não encontrada.');
  const name = `supabase_db_${projectId}`;
  const info = JSON.parse(
    execFileSync('docker', ['inspect', '-f', '{{json .}}', name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  );
  const published = (info.NetworkSettings?.Ports?.['5432/tcp'] ?? []).map(
    (binding) => binding.HostPort,
  );
  if (info.State?.Running !== true || !published.includes(dbPort))
    throw new Error(
      'O contêiner do banco local não está rodando na porta configurada.',
    );
  return name;
}

// `psql` como superusuário dentro do contêiner autorizado (só banco local descartável).
export function localPsql(container, sql) {
  return execFileSync(
    'docker',
    [
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-X',
      '-q',
      '-t',
      '-A',
      '-c',
      sql,
    ],
    { encoding: 'utf8' },
  ).trim();
}

// Prova de que o contêiner é o banco da API local: as empresas aleatórias criadas pela API (127.0.0.1:54321)
// existem nele. Sem isso, nenhum comando `docker exec` deve ser confiável.
export function assertSameDatabase(container, organizationIds) {
  const list = organizationIds.map((id) => `'${id}'`).join(',');
  const found = localPsql(
    container,
    `select count(*) from public.organizations where id in (${list})`,
  );
  if (found !== String(organizationIds.length))
    throw new Error(
      'O contêiner do banco não é o mesmo banco da API local; comandos recusados.',
    );
}
