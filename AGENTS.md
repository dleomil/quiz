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

## Roteamento de agentes

O projeto usa Codex por padrão. Escale para Claude Code quando o trabalho
exigir refatoração arquitetural, investigação de bug complexo ou revisão
crítica. Preserve as configurações de modelos e permissões existentes; ajuste
perfis somente quando a tarefa justificar e o plano estiver aprovado.
`CLAUDE.md` importa estas instruções para o Claude Code.

## Skills do projeto

As skills versionadas em `.agents/skills/` são selecionadas conforme a tarefa:
`quiz-spec` para especificações, `quiz-arquitetura` para decisões técnicas,
`quiz-descoberta-produto` para pesquisa, `quiz-revisao-codigo` para revisão de
mudanças, `quiz-curadoria` para autoria e `quiz-revisao-editorial` para as duas
passagens independentes. Consulte a skill pertinente quando o trabalho exigir
especialização. A sessão principal conduz a implementação e os testes.
O Claude Code acessa as mesmas skills pelos links em `.claude/skills/`; edite
somente os arquivos em `.agents/skills/` e crie o link ao adicionar uma skill.

## Conteúdo escolar

O ciclo 2026 está encerrado. Preserve seu acervo e histórico.

Para 2027, use o manifesto aprovado em `curriculum/active.json`. Enquanto
estiver em rascunho, aguarde material escolar. Consulte `npm run quiz:status`
e `npm run quiz:prepare` localmente. Sem manifesto, fontes aprovadas ou suporte
ao ciclo, interrompa antes de chamar modelos.

A atualização homologada usa `npm run quiz:update` em checkout limpo da
main com CLI Codex e GitHub autenticados; a rotina recusa iniciar enquanto
`develop` existir no remoto. Cada tema ainda exige fonte
UTF-8 local fora do repositório com caminho absoluto, versão e SHA-256.
Configure o diretório por `QUIZ_SOURCE_DIR` e nomeie cada trecho
`<sha256>.txt`; mantenha caminhos locais fora do manifesto versionado.
Retome no mesmo clone para reaproveitar resultados válidos. Tentativas sem
conclusão confirmada bloqueiam nova chamada automática. A rotina carrega as
skills editoriais diretamente, identifica a versão por SHA-256 e inclui esse
hash nos recibos.

- Vincule cada questão à série, objetivo e fonte autorizada. Preserve a
  independência entre autoria, revisão pedagógica e revisão linguística, em
  instâncias distintas. Exija resposta única defensável, explicações corretas
  e linguagem adequada à série, conforme os critérios editoriais vigentes.
- Scripts verificam cobertura, estrutura, duplicidades e integração. Reuse
  pareceres apenas se questão, objetivo, fonte e critérios permanecerem iguais.
- Mantenha fontes escolares locais, use modelos editoriais já configurados
  e envie apenas o contexto necessário. Registre consumo desconhecido como tal.

## Integração e publicação

`main` é a única branch permanente. Cada branch temporária parte de main e
abre PR direto para main, com a verificação proporcional à mudança, commits
assinados por SSH e sem merge commits. Use uma branch e um pacote por matéria;
mudanças compartilhadas seguem em PR próprio. Todo PR para main é candidato de
produção: exige checks obrigatórios e autorização explícita de release para o
SHA final; um novo head exige nova aprovação. Integre por fast-forward com
`npm run integrate:main -- <pr> --confirm <sha>`. Preserve conferência em
produção e rollback por PR de reversão. Passagem em testes, automação ou
parecer editorial não substitui aprovação humana. `develop` foi removida em
24/12/2026; não recrie branches permanentes.

## Checkpoint

- O ciclo 2026 está encerrado e seu acervo deve ser preservado. O manifesto de
  2027 permanece em rascunho, aguardando currículo e fontes aprovados.
- O preparo e a retomada foram verificados com dados sintéticos e CLI simulada.
  A issue #484 aguarda material real; qualidade editorial e economia efetiva
  ainda não foram demonstradas. Não usar OCR nem exigir formato específico da
  escola.
- Próxima ação: ao receber currículo e fontes de 2027, avaliar o documento
  original, conferir a extração de texto e preparar o manifesto para aprovação.
  Preserve as alterações locais existentes e use checkout limpo atualizado
  para a rotina curricular.

Mantenha aqui somente o estado atual e a próxima ação. Entregas concluídas vão
para o [histórico de checkpoints](docs/harness/workflow-checkpoint-history.md),
consultado apenas quando uma decisão anterior for necessária.
