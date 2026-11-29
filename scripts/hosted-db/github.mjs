// D-081: consultas de LEITURA à API do GitHub com o token do próprio workflow (permissões mínimas).
// Falha fechada: qualquer resposta inesperada vira bloqueio.
import {
  GITHUB_ACTIONS_APP_ID,
  checkCiRuns,
  checkEnvironmentProtection,
  checkProvenance,
} from './lib.mjs';

export function githubClient({
  token,
  repository,
  apiUrl = 'https://api.github.com',
  fetchImpl = globalThis.fetch,
}) {
  async function get(path) {
    const response = await fetchImpl(`${apiUrl}/repos/${repository}${path}`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
    });
    if (!response.ok) {
      const error = new Error(
        `GitHub respondeu HTTP ${response.status} para ${path.split('?')[0]}`,
      );
      error.status = response.status;
      throw error;
    }
    return response.json();
  }

  return {
    async repositoryIsPublic() {
      const repo = await get('');
      return repo.private === false && repo.visibility === 'public'
        ? []
        : [
            'O repositório deixou de ser público: no plano Free a aprovação por ambiente deixa de existir. Revise a D-081 antes de usar.',
          ];
    },
    async checkCi(sha) {
      const payload = await get(
        `/commits/${sha}/check-runs?app_id=${GITHUB_ACTIONS_APP_ID}&per_page=100`,
      );
      return checkCiRuns(payload, sha);
    },
    async checkProvenance(sha) {
      let compareStatus = null;
      try {
        compareStatus = (await get(`/compare/${sha}...main`)).status;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      const pulls =
        compareStatus === 'ahead' || compareStatus === 'identical'
          ? []
          : await get(`/commits/${sha}/pulls`);
      return checkProvenance({ compareStatus, pulls, sha, repository });
    },
    async checkEnvironment(name) {
      const environment = await get(
        `/environments/${encodeURIComponent(name)}`,
      );
      let branchPolicies = { branch_policies: [] };
      if (environment?.deployment_branch_policy?.custom_branch_policies)
        branchPolicies = await get(
          `/environments/${encodeURIComponent(name)}/deployment-branch-policies`,
        );
      return checkEnvironmentProtection({ environment, branchPolicies });
    },
  };
}
