# Histórico de checkpoints do fluxo

Registros de entregas e evidências anteriores, preservados como estavam no
`AGENTS.md`. O estado atual e a próxima ação ficam no checkpoint do
[AGENTS.md](../../AGENTS.md); em divergências, prevalece aquele arquivo.

## Registro de 24/12/2026

- O ciclo 2026 está encerrado e seu acervo deve ser preservado. O manifesto
  de 2027 permanece em rascunho, aguardando currículo e fontes aprovados.
- A simplificação técnica foi publicada. O preparo e a retomada foram
  verificados com dados sintéticos e CLI simulada. A issue #484 aguarda
  material real; qualidade editorial e economia efetiva ainda não foram
  demonstradas. Não usar OCR nem exigir formato específico da escola.
- A configuração compartilhada do Claude Code foi integrada pelo PR #479.
  As configurações de modelos, skills e permissões permanecem as vigentes.
- O alerta de segurança #4 foi marcado como corrigido pelo CodeQL após o
  PR #504. A issue #499 foi concluída. A publicação foi conferida em produção
  e main e develop foram reconciliadas pelo PR #505.
- A virada trunk-based foi aplicada em main: ruleset só rebase, histórico
  linear, assinatura obrigatória e checks presos ao GitHub Actions. A primeira
  integração por fast-forward foi o PR #511. Promoção, reconciliação e
  auditoria de mensagem foram retiradas pelo PR #512. `develop` foi removida
  em 24/12/2026, com proteção e ruleset próprios; main é a única branch
  permanente e o guard do `quiz:update` está liberado.
- Próxima ação: ao receber currículo e fontes de 2027, avaliar o documento
  original, conferir a extração de texto e preparar o manifesto para aprovação.
  Preserve as alterações locais existentes e use checkout limpo atualizado
  para a rotina curricular.

## Registros anteriores

- Ciclo 2027: PR [#470](https://github.com/dleomil/quiz/pull/470) integrado em
  develop no commit `c016ffd` em 14/12/2026 (horário de Brasília). Manifesto em
  rascunho, aguardando currículo e fontes aprovadas.
- Simplificação: etapa 2 integrada pelo PR
  [#472](https://github.com/dleomil/quiz/pull/472), base `f32d5d2`.
  Entrega 3A desacopla a rotina curricular da autenticação experimental e
  seleciona testes por escopo, integrada pelo PR
  [#473](https://github.com/dleomil/quiz/pull/473) em develop (`4d5c5b1`).
  Entrega 3B integrada pelo PR #475; próxima ação: preparar a publicação
  conforme a tarefa [#476](https://github.com/dleomil/quiz/issues/476).
  Evidências 3A: status, preparo e entrega simulada com infraestrutura
  experimental bloqueada; seleção de perfis; regressão de eventos e runners;
  `npm run verify:local` no candidato. Sem merge, release ou deploy automático.

- Entrega 3B: base develop `4d5c5b1`, tarefa
  [#474](https://github.com/dleomil/quiz/issues/474), branch
  `feature/board-local-3b`, clone `/private/tmp/quiz-board-local-3b`.
  Comando local de board com simulação, elegibilidade e retomada implementado.
  PR [#475](https://github.com/dleomil/quiz/pull/475) integrado em develop
  no commit `5f44f3e`.
  Evidências: testes simulados, seleção de perfis, catálogo, lint, formato e
  `npm run verify:local` aprovados com regressões de infraestrutura.
  Homologação real no card #474: `Workflow = In Review` e
  `Status = In Progress`, confirmados pelo comando após aplicação.
  Próxima ação: validar o candidato de publicação na tarefa #476.
  Estados terminais somente em fixtures; sem merge, release ou deploy.

- Configuração Claude Code: PR [#479](https://github.com/dleomil/quiz/pull/479)
  para develop, branch `chore/config-claude-code`. `CLAUDE.md` importa este
  arquivo e o Claude Code executa `scripts/codex-safe-git.cjs` sem prompt.
  Evidências: `npm run verify:local` e checks do PR aprovados.
  Próxima ação: merge humano do #479.
