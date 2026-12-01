# Proteção do rascunho de mudança de local

- **Responsável / estado:** Codex; em_andamento, 01/12/2026.
- **Base / isolamento:** `origin/main` `90e7f5e`; branch `codex/proteger-mudanca-local-20261201`; worktree `D:/codex-proteger-mudanca-local-20261201`.
- **Autorização:** auditoria `61502e3` aceita; reproduzir perda antes de corrigir, depois corrigir apenas `MoveContainer` e testes. Sem mudança global, nem `BatchPanel`, `CatalogPanel`, `ProductionPanel`, `App`, conta ou autenticação sem autorização adicional. Sem migração, hospedado, merge ou deploy.
- **Critérios:** confirmação no descarte alterado, preservação ao recusar, limpeza após sucesso/descarte, sem falso aviso, intenção e recuperação preservadas, testes e gates reais.
- **Coordenação:** Docker ativo; #105 `360cab8`, #111 `bdef11b`, #112 `b9e8750` rascunho; #110 `6bb2806` mesclado em `90e7f5e`. Diffs consultados; não há alteração concorrente de `MoveContainer` identificada. Preservar branches, stash e worktrees.
- **Próximo:** preparar teste de comportamento com tracker real, reproduzir falha e registrar evidência antes de codar.
