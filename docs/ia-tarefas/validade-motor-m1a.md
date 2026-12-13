# Tarefa: motor de validade, M1a (parte aditiva)

- **ID:** validade-motor-m1a
- **Responsável / sessão:** Claude Code (thread "Definir próximo passo do desenvolvimento" do projeto)
- **Estado:** aguardando_aceite (PR rascunho; aguarda conferência independente de luis)
- **Objetivo e aceite:** M1a do [planejamento do motor](../PLANO_MOTOR_VALIDADE.md) (D-085): tabelas de cálculo e ativação, `container_deadline`, `compute_expiry`, `preview_expiry`, catálogo de operações e bloqueio consultivo (§3.7), tudo **aditivo**, com o motor **desligado**. Aceite: equivalência com o legado provada em todos os fusos, os três testes obrigatórios da revisão de 08/12/2026 (limite do fabricante, meia-noite inexistente e repetida, criação concorrente de regra mais específica), nenhuma função de fluxo ou de leitura compartilhada alterada, bateria inteira verde. Autorização de luis em 12/12/2026 (cartão de decisão: "M1a do motor de validade"); **sem** merge, deploy, banco hospedado nem ativação.
- **Branch / worktree / base:** `claude/validade-motor-m1a`, clone de nuvem, base `main` `e703dd4`
- **Arquivos e recursos em uso (reservas):** migração `20261212000000_expiry_engine_additive.sql`; `supabase/tests/expiry_engine_m1a.test.sql`; `tests/integration/expiry-engine-concurrency.test.mjs`; `docs/VALIDADE_MOTOR_M1A.md`; este registro; `scripts/hosted/validate-isolation.mjs` e seu teste; guardas `expiry_legacy_regression`, `expiry_rules`, `hosted_provisioning`, `rls_set_based`; seção própria em `IA_ESTADO.md`. Não toca `handle_container`, `list_containers`, `find_operation`, `container_expiry_summary`, saldo nem `pilot_metrics` (Fatia E, #112).
- **Dependências e riscos:** M1b e M3 dependem de combinar a ordem com a Fatia E (#112); a migração só vai ao hospedado pelo D-081 com autorização de luis; `validate-isolation` precisa de `--esquema-anterior-d085` até lá.
- **Próximo passo:** luis revisa o SHA do PR e decide o desvio do §3 de `VALIDADE_MOTOR_M1A.md` (chave geral no histórico de ativações em vez de coluna em `establishment_settings`).

## Estado atual

- **Status:** aguardando_aceite
- **Branch / worktree / PR:** `claude/validade-motor-m1a` / clone de nuvem / PR rascunho (número no painel)
- **Commit base:** `e703dd4`
- **Último commit de código testado:** ver o PR (a bateria roda sobre o SHA final, citado no PR)
- **Alterações locais não publicadas:** nenhuma depois do push final
- **Atualizado em:** 12/12/2026 UTC
- **Arquivos e recursos reservados:** os listados acima; banco local descartável (Supabase local no contêiner da nuvem)
- **Dependências:** Fatia E (#112) para M1b/M3; D-081 para a aplicação
- **Último marco concluído:** M1a implementada e testada localmente (pgTAP, integração, scripts de CI, hosted-db, lint, tipos, interface, build)
- **Próxima ação:** conferência de luis; M1b só com autorização específica
- **Bloqueios / autorizações pendentes:** merge (publica o site), aplicação da migração no hospedado e a decisão do desvio do §3: todas dependem de luis

## Checkpoints

### 12/12/2026 UTC — Claude Code (M1a implementada para conferência)
- **Planejado / feito:** migração aditiva (3 colunas anuláveis em `containers`, 3 tabelas append-only, funções de prazo, cálculo, prévia, ativação, catálogo e bloqueio consultivo), testes novos e atualização deliberada de 4 guardas. **Achado:** a fórmula do prazo do plano (§3.1) falha em 54 combinações (zona, dia) de 2017 a 2026 quando a meia-noite local se repete (Havana, Açores, Amã, Gaza, Hebron, Scoresbysund); `local_day_end` corrige e a prova varre 4163 dias de transição em 232 fusos.
- **Alterações e commits:** só os arquivos reservados acima; nenhuma função de fluxo ou leitura compartilhada. As únicas funções existentes recriadas inteiras: `create_expiry_rule` e `release_expiry_rule_version` (só com o bloqueio acrescentado), mais as listas de `assert_history_protected` e `reset_test_environment`.
- **Testes:** pgTAP 37 arquivos, 2071 verificações; integração 89; scripts de CI 100; lint e tipos sem avisos; 920 testes de interface; build. Concorrência com duas sessões reais passa e **falha de propósito** com o bloqueio removido (mutação verificada). `test:hosted-db` 65/65 (o teste de equivalência de restrições passou a injetar a função real `private.reset_test_environment` no banco descartável, pois a D-084 e a M1a a ajustam e ela só nasce na migração de provisionamento; antes a D-084 era a última migração e nunca era aplicada ali); E2E 69/69.
- **Estado do ambiente:** Supabase local descartável no contêiner; nada hospedado foi tocado.
- **Pendências / riscos:** decisão do desvio do §3; M1b e M3 ainda dependem da ordem com a Fatia E; E2E de interface não é afetado (nenhuma tela mudou).
- **Próximo passo:** conferência independente de luis do SHA do PR.
