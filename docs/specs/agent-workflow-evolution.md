# Simplificação do processo do Quiz

## Diagnóstico e objetivo

A evolução anterior instituiu papéis especializados, contratos, runners
isolados, benchmarks, registros e verificações independentes. Essas experiências
produziram mecanismos de rastreabilidade e proteção editorial, mas acumularam
instruções concorrentes e etapas obrigatórias mesmo para tarefas pequenas.
A preparação manual de fontes e a repetição de contexto, chamadas e testes
aumentam o custo e dificultam a retomada.

A revisão aprovada consolida a operação em uma sessão Codex, com verificações
proporcionais e especialistas sob demanda. O objetivo é reduzir consumo e
retrabalho e acelerar a chegada ao primeiro quiz utilizável, mantendo a
qualidade editorial e as autorizações de publicação.

## Referência operacional

O [AGENTS.md](../../AGENTS.md) é a entrada principal e prevalece sobre os
procedimentos anteriores de organização e sequência de agentes. Esta spec
documenta as decisões e a evolução prevista. Os contratos técnicos ativos,
critérios curriculares e editoriais, limites de permissões e requisitos de
publicação continuam aplicáveis. Durante a transição, os scripts e perfis
existentes permanecem disponíveis conforme seus contratos.

## Processo proporcional

1. Consultas e explicações simples são respondidas diretamente.
2. Mudanças substantivas começam em Plan mode, com objetivo, escopo, riscos,
   aceite, testes e rollback proporcionais. O mantenedor aprova o plano.
3. Na sessão principal, revalide a base e os critérios, implemente o menor
   passo verificável e utilize revisão especializada quando a complexidade,
   o risco ou a natureza da entrega justificar. Testes automatizados verificam
   os requisitos objetivos.
4. Para conteúdo, obtenha currículo, objetivo e fonte autorizados. Preserve
   autoria, revisão pedagógica e revisão linguística independentes. As duas
   revisões devem avaliar a mesma versão da questão e registrar seus próprios
   pareceres. Scripts verificam estrutura, cobertura, duplicidades, integração
   e evidências. Corrija apenas o necessário e revalide os itens alterados.
5. Registre o resultado, PR, testes, pendências e próxima ação. O PR para
   develop passa pelos checks obrigatórios. O release para main exige
   autorização explícita do candidato, verificação da publicação e reconciliação.

## Destino das nove funções

| Função atual        | Destino                                    |
| ------------------- | ------------------------------------------ |
| Spec                | Modelo de spec e skill de elaboração       |
| Architect           | Skill de arquitetura, sob demanda          |
| Implementer         | Codex na sessão principal                  |
| Content Curator     | Skill de produção de questões              |
| Pedagogical Quality | Skill de revisão e critérios em spec       |
| Product Discovery   | Skill de pesquisa, sob demanda             |
| Release Board       | Automação                                  |
| Reviewer            | Skill de revisão de código                 |
| Verifier            | Testes automatizados e diagnóstico pontual |

A etapa 2 organiza as seis skills em `.agents/skills/`, com descoberta na
sessão Codex e uso conforme o objetivo. O modelo de spec integra `quiz-spec`;
`quiz-arquitetura`, `quiz-descoberta-produto` e `quiz-revisao-codigo` orientam
especializações sob demanda. A automação de board e demais mudanças de
infraestrutura serão tratadas na etapa 3.

O comando `quiz:update` carrega a skill `quiz-curadoria` para autoria e
`quiz-revisao-editorial` para cada passagem, enviando seu conteúdo com o lote
na chamada isolada. A identificação e o SHA-256 da skill fazem parte do
protocolo editorial 3 e de cada recibo. Uma alteração nas instruções invalida
os recibos da tarefa correspondente. A reserva local de tentativa conserva a
proteção contra nova chamada quando uma versão anterior possui execução sem
conclusão confirmada. Os perfis de modelo e os critérios editoriais vigentes
continuam determinando as chamadas, e cada passagem recebe sua própria
instância, o mesmo lote e apenas os critérios aplicáveis. Os testes da etapa
usam dados sintéticos e simulação da CLI.

## Procedimentos históricos

Os documentos abaixo registram o processo anterior e servem exclusivamente
como referência histórica para a condução das tarefas:

- `docs/agents/agent-operating-model.md`, `agent-operating-manual.md`,
  `agent-execution-order.md` e `agent-preflight-application.md` descrevem
  o modelo, a sequência fixa e o preflight por agente substituídos.
- `docs/agents/model-evaluation-runbook.md`, `verifier-comparison-runbook.md`,
  `verifier-bounded-loop.md`, `benchmark-v2-review.md`,
  `2026-benchmark-v2-failure-review.md` e `production-safe-adoption-plan.md`
  registram a experimentação, avaliação e adoção anterior.
- `docs/harness/subject-update-procedure.md` registra a rotina de T3 de
  2026, incluindo a delegação de publicação daquele ciclo.

Os documentos específicos dos papéis fornecem material para converter as
skills. Os esquemas e contratos de componentes ainda em uso continuam
válidos enquanto esses componentes existirem. A infraestrutura experimental
será avaliada na etapa 3, com preservação das evidências existentes.

## Entregas e aceite

| Etapa | Entrega                        | Critério verificável                                                                                                                            |
| ----- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Consolidar a revisão           | As nove funções têm destino, referência principal e precedência definidas, qualidade e release preservados e verificação documental por escopo. |
| 2     | Converter os agentes           | Skills efetivamente utilizadas no fluxo, com critérios editoriais independentes.                                                                |
| 3     | Simplificar automações         | Rotina sem dependência da infraestrutura experimental, com checks e rastreabilidade preservados.                                                |
| 4     | Facilitar o ingresso de fontes | Original recebido sem formato imposto; preparo de texto UTF-8 reutilizável com metadados automáticos, sem OCR.                                  |
| 5     | Homologar o processo           | Quiz fictício completo, revisado e pronto para publicação, com evidências dos gates.                                                            |

Cada etapa é entregue em passos pequenos, com checkpoint de retomada.
A primeira entrega parte de develop `c016ffd`, que já integra o PR #470.
O perfil documental do verificador confere o escopo, catálogo e formatação
sem auditorias curriculares de 2026. A reversão ocorre por PR para develop.
O ciclo 2026 permanece encerrado e o manifesto de 2027 em rascunho.
Nenhuma mudança de produção é necessária nesta etapa.

## Economia e acompanhamento

Use GPT-6.2 Sol, Medium, Standard para consolidar esta revisão em uma sessão.
Reserve Astra para problemas complexos. Reaproveite as conclusões anteriores,
restrinja o contexto aos arquivos pertinentes e rode verificações proporcionais
à entrega, repetindo-as somente após mudanças ou falhas. Quando houver dados
de homologação, acompanhe consumo por questão aprovada, retrabalho e tempo
até o primeiro quiz utilizável. Registre medições indisponíveis como tal.

O checkpoint de operação está no AGENTS.md. As entregas 1, 2 e 3A/3B foram
integradas pelos PRs #471, #472, #473 e #475 e publicadas pelo PR #480.
O preparo de texto e a homologação técnica com fontes sintéticas e CLI simulada
foram entregues nos PRs #485 e #486. A issue #484 permanece aberta para avaliar
o material escolar real e medir o processo. O manifesto de 2027 em rascunho
não autoriza chamadas editoriais reais.

## Divisão da etapa 3

A entrega 3A parte de develop `f32d5d2` (PR #472). A autenticação experimental
é carregada apenas para conferir o contexto específico dos runners históricos.
Os validadores do procedimento antigo são carregados dentro do perfil subject.
O perfil `curriculum-tooling` executa entrega curricular, status e preparo,
seleção de verificações e catálogo documental, além de lint e formatação dos
arquivos alterados. Componentes compartilhados seguem na infraestrutura;
arquivos desconhecidos mantêm a verificação ampla. Os perfis de publicação,
manifesto e documentação conservam suas verificações específicas.

Os testes usam dados sintéticos e CLI simulada e bloqueiam o carregamento da
autenticação experimental e dos validadores antigos durante status, preparo e
entrega editorial. Preservam independência editorial, recibos, interrupção e
retomada. A validação do candidato inclui `npm run verify:local`, com regressão
de eventos e runners por alteração compartilhada. A reversão será por PR de
revert; esta entrega não altera produção. O checkpoint fica no AGENTS.md.

A entrega 3B fornece `node scripts/board-update.cjs --issue <numero>
--workflow "In Review"`, com simulação por padrão e escrita explícita por
`--apply`, usando a autenticação existente do GitHub CLI. O comando resolve
IDs e páginas dinamicamente, exige item existente, revalida a proposta antes
da escrita e confere os dois campos após aplicar. Falha parcial registra o
estado observado e permite retomada sem reversão automática.

O perfil `board-tooling` limita-se ao comando, testes e documentos específicos.
Mudanças no seletor, package.json ou componentes compartilhados mantêm as
regressões de infraestrutura; arquivos desconhecidos mantêm a suíte ampla.
Estados terminais são homologados com fixtures. A tarefa específica é #474;
a revisão humana do PR permanece necessária. Sem impacto em produção.

Na retomada, o perfil `unchanged` evita a bateria de infraestrutura quando a
comparação não contém arquivos alterados. A conferência do workspace e do
diff permanece; arquivos não rastreados entram na seleção de WORKTREE e
arquivos desconhecidos mantêm o perfil amplo. Os gates de branch,
ancestralidade, mensagem e segurança da CI continuam obrigatórios. O cliente
do board preserva IDs de opção como texto, inclusive quando contêm apenas
dígitos; números de issue e PR continuam inteiros. A medição inicial limita-se
ao tempo do comando e às verificações evitadas; economia financeira real
permanece desconhecida.

O preparo reaproveita `npm run quiz:prepare -- --source /caminho/trecho.txt`
para produzir SHA-256 e versão baseada no conteúdo; a opção
`--version` permite informar uma versão documental explícita. O comando só
aceita texto UTF-8 fora do repositório, com até 48 KB, sem modificar o arquivo,
o manifesto ou o acervo. A saída contém metadados locais e indica
`awaiting_source_approval`; não contém o texto escolar e não concede aprovação.
O preparo normal, sem argumentos, mantém seu comportamento. A atualização
usa a mesma leitura validada e continua conferindo o hash aprovado antes das
chamadas. Esse comando prepara texto já disponível; não importa DOCX ou PDF.
Para atualizar o acervo, mantenha cada trecho em um diretório externo indicado
por `QUIZ_SOURCE_DIR`, com nome `<sha256>.txt`. O manifesto registra somente
versão e hash, sem caminho local. A rotina verifica o conteúdo antes de usar.

O formato de chegada não é imposto: preserve o documento original recebido e
sua referência. DOCX nativo e PDF com texto selecionável podem ser avaliados
quando houver um exemplar real autorizado. Se a extração for necessária,
faça-a uma vez, confira fidelidade e referências e reutilize o texto. Não crie
importadores ou conversores antes de conhecer a estrutura do material.
OCR permanece fora do escopo; documento apenas escaneado não atende ao fluxo.

Internamente, TXT ou Markdown em UTF-8 são suficientes. Markdown é opcional
para organizar títulos e listas, sem parser adicional ou conversão obrigatória
de texto existente. Os 48 KB e a seleção por tema se aplicam ao trecho textual
preparado, não ao original completo recebido. Série, matéria e objetivo
continuam no manifesto, sem novo formulário. Estrutura interna opcional:

```markdown
# Nome do tema

Referência: original autorizado, versão, páginas ou seção.

## Conteúdo

Texto original autorizado, com títulos, parágrafos e listas quando úteis.
```

O conteúdo necessário deve estar no texto; links e imagens não são extraídos.
O formato não comprova fidelidade ou aprovação da fonte, que continuam humanas.

O teste de entrega existente conecta esse preparo de fonte sintética ao
manifesto de fixture, às três passagens da CLI simulada e à geração e
verificação do pacote. A retomada conserva três chamadas simuladas no total;
uma tentativa inconclusa continua bloqueada. Isso homologa tecnicamente o
caminho de texto e reaproveitamento, sem comprovar qualidade editorial real
ou economia financeira. Nenhum manifesto ativo ou acervo é alterado.
