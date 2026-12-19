---
name: quiz-revisao-codigo
description: Revisa mudanças e PRs do Quiz quando o risco ou a complexidade exige análise de código e evidências adicionais.
---

# Revisão de código

Confira o objetivo e a spec aprovada, a base real, o diff e as evidências de validação disponíveis. Use `AGENTS.md` e `docs/github/branching-and-delivery-strategy.md` para os limites de integração e publicação.

- Priorize defeitos comprováveis, regressões, segurança, compatibilidade, dados e testes ausentes que possam comprometer o aceite.
- Siga a entrada normal da funcionalidade e os contratos dos chamadores. Consulte somente os arquivos necessários para confirmar o impacto.
- Apresente achados por severidade, com arquivo e linha, cenário observável e evidência. Registre riscos residuais quando não houver achados.
- Confira se as verificações cobrem a mudança e se os resultados correspondem ao candidato do PR.

O parecer informa a decisão do mantenedor. A sessão principal trata correções, testes e integração de acordo com o plano e as autorizações aplicáveis.
