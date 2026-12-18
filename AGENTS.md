# Instrucoes do projeto Quiz

Este arquivo é a referência operacional principal do projeto. A
[spec de evolução do fluxo](docs/specs/agent-workflow-evolution.md) registra as
decisões, o roteiro e os procedimentos substituídos. Em divergências sobre a
condução do trabalho, prevalece este arquivo. Contratos técnicos, critérios
editoriais, permissões e gates de publicação aplicáveis continuam obrigatórios.

## Fluxo de trabalho

- Comece trabalhos substantivos em Plan mode e obtenha aprovação do plano.
  Revalide a base e o aceite antes de implementar. Execute o plano aprovado na
  sessão principal e retorne ao planejamento se houver mudança material.
- Dimensione o planejamento, a revisão e os testes pelo risco. Consultas
  factuais são diretas; mudanças pequenas usam verificações direcionadas;
  arquitetura, pesquisa ou revisão especializada entram sob demanda.
- Agrupe leituras, consulte apenas documentos pertinentes e reaproveite
  evidências válidas. Use uma sessão de trabalho e etapas pequenas. Reserve
  Astra para problemas complexos. Registre objetivo, base, PR, evidências e
  próxima ação no checkpoint de retomada.
- Preserve workspace e trabalho de terceiros. Use o auxiliar
  `codex-safe-git`, branches temporárias e commits curtos em português ASCII.
  Operações destrutivas exigem autorização específica. Execute
  `npm run verify:local` antes do PR e acompanhe os checks obrigatórios.
  Atualize o board conforme as evidências, se houver item correspondente.

## Conteúdo escolar

O ciclo 2026 está encerrado. Preserve seu acervo e histórico.

Para 2027, use o manifesto aprovado em `curriculum/active.json`. Enquanto
estiver em rascunho, aguarde material escolar. Consulte `npm run quiz:status`
e `npm run quiz:prepare` localmente. Sem manifesto, fontes aprovadas ou suporte
ao ciclo, interrompa antes de chamar modelos.

A atualização homologada usa `npm run quiz:update` em checkout limpo da
develop com CLI Codex e GitHub autenticados. Cada tema ainda exige fonte
UTF-8 local fora do repositório com caminho absoluto, versão e SHA-256.
Retome no mesmo clone para reaproveitar resultados válidos. Tentativas sem
conclusão confirmada bloqueiam nova chamada automática.

- Vincule cada questão à série, objetivo e fonte autorizada. Preserve a
  independência entre autoria, revisão pedagógica e revisão linguística, em
  instâncias distintas. Exija resposta única defensável, explicações corretas
  e linguagem adequada à série, conforme os critérios editoriais vigentes.
- Scripts verificam cobertura, estrutura, duplicidades e integração. Reuse
  pareceres apenas se questão, objetivo, fonte e critérios permanecerem iguais.
- Mantenha fontes escolares locais, use modelos editoriais já configurados
  e envie apenas o contexto necessário. Registre consumo desconhecido como tal.

## Integração e publicação

Abra PR para develop com a verificação proporcional à mudança. Use uma branch
e um pacote por matéria; mudanças compartilhadas seguem em PR próprio.
Mudanças para main exigem PR, checks obrigatórios e autorização explícita
de release vinculada ao candidato final. Preserve conferência em produção,
rollback e reconciliação de main com develop. Passagem em testes, automação
ou parecer editorial não substitui aprovação humana.

## Checkpoint

- Ciclo 2027: PR [#470](https://github.com/dleomil/quiz/pull/470) integrado em
  develop no commit `c016ffd` em 14/12/2026 (horário de Brasília). Manifesto em
  rascunho, aguardando currículo e fontes aprovadas.
- Simplificação do processo: etapa 1, consolidar a revisão e validar a entrega
  documental a partir de `c016ffd`. Consulte o PR desta entrega e seus checks
  antes de iniciar a etapa 2, conversão dos agentes em skills.
