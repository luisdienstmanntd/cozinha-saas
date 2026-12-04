# Estabilização do tempo do job banco-api-e2e

## Estado atual

- **Responsável / estado:** Claude Code; `concluido`. Autorizado por luis em 03/12/2026.
- **Branch / base:** `claude/ci-timeout-banco-e2e`; `main` `427d49b`. PR #126 integrado em 03/12/2026 (merge `2f227ef`) a partir do SHA aceito `bd561a3`, após revisão independente e CI 47171842462 aprovada.
- **Reservas:** liberadas na conclusão (`quality.yml`, este registro e a entrada no `IA_ESTADO.md`).
- **Fora do escopo:** testes, limites internos dos testes, dependências, workflow de migrações hospedadas (D-081), #125, trabalhos do Codex.
- **Próximo passo:** nenhum nesta tarefa. As propostas abaixo seguem documentadas, sem implementação. A CI da `main` após a integração fica no painel `IA_ATIVAS.md` (PR #116).

## Evidência

- Execução 47144713394 (#125, `26f07ae`), limite de 25 min: tentativa 1 cortada no E2E (instalação do Playwright cerca de 9 min; 35,1 MB do apt em 8min32s, 68,5 kB/s); tentativa 2 cortada durante a instalação (609 s). Migrações D-081: cerca de 12 min nas duas.
- Execução normal (47107390942): os mesmos 35,1 MB em 1 s; navegadores baixados em cerca de 15 s.

## Propostas para reduzir a instalação do Playwright (não implementadas)

1. Instalar sem `--with-deps` (`npx playwright install chromium`): evita o apt. Na imagem atual ele só atualiza 10 bibliotecas já presentes e instala 9 pacotes de fontes. Precisa provar, em PR próprio, que os 67 testes e as capturas continuam iguais; se a imagem do executor mudar, pode faltar biblioteca.
2. Dar ao passo de instalação um limite próprio e uma nova tentativa visível, no padrão de `scripts/ci/start-database.sh`.
3. Cache de `~/.cache/ms-playwright`: ganho pequeno (cerca de 15 s) e não evita o apt.
4. Fora do Playwright, maior folga: separar as migrações D-081 em um job próprio (cerca de 12 a 14 min), mantendo todos os testes.
