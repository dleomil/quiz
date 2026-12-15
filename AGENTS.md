# Instrucoes do projeto Quiz

## Ciclo de 2027

2026 está encerrado. Preserve o acervo e o histórico. Não selecione pendências,
releia questões, execute auditorias ou retome publicações desse ano. O procedimento
de T3 e sua delegação de release pertencem exclusivamente ao ciclo encerrado.

Para 2027, use o manifesto aprovado do ciclo para identificar série, período,
matéria, temas e fontes autorizadas. Sem manifesto ou sem suporte do fluxo ao
ciclo, informe o requisito ausente antes de consumir inferência. Nunca inicie
um comando de 2026 como alternativa.

O manifesto ativo fica em `curriculum/active.json`. Use `npm run quiz:status`
para consultar a próxima matéria e `npm run quiz:prepare` para obter o contexto
e a estimativa de chamadas. Ambos funcionam localmente, sem inferência.
Enquanto o manifesto estiver em rascunho, aguarde o material escolar.

Para atualizar a próxima matéria, use `npm run quiz:update` num checkout limpo
da develop com a CLI Codex e o GitHub autenticados. O comando mantém os
resultados editoriais no diretório Git comum. Repita-o após interrupção no
mesmo clone. Tentativas sem confirmação de conclusão bloqueiam nova cobrança
automática. Aprove o commit indicado no PR final para main. O comando acompanha o aceite,
faz o merge, confere o arquivo publicado e reconcilia develop. Cada tema do manifesto deve incluir `source` com `path` absoluto para um
trecho UTF-8 local fora do repositório, `version` e `sha256` dos bytes aprovados.
O preparo inclui só versão e hash; o texto segue apenas na chamada editorial.
Os recibos reaproveitados dependem também desse hash e da versão do protocolo.

## Economia com qualidade

- Antes de retomar, confira o checkpoint deste arquivo, o commit local e o PR.
  Consulte o histórico só quando esses registros não resolverem a dúvida.
- Agrupe leituras independentes, limite as saídas aos trechos necessários e
  mantenha cada etapa pequena. Rode os testes pertinentes após concluir a etapa;
  repita somente após mudança, falha ou dúvida concreta.
- Não crie subagentes sem solicitação explícita. Preserve as duas revisões
  editoriais independentes autorizadas para cada questão.
- Ao notar aceleração do consumo, conclua o checkpoint antes de iniciar outra
  etapa. O limite do app não é um orçamento de horas garantidas.
- Ao encerrar, registre objetivo, último commit, PR, verificações e próxima ação.

## Trabalho recorrente

- Execute as etapas de um plano aprovado sem pedir novo aceite para criar a
  branch, preparar commits, abrir PR, acompanhar checks ou retomar etapa técnica.
  Volte ao planejamento se mudar escopo, risco, arquitetura ou autorização.
- Use uma branch e um pacote por matéria. Atualize o board a partir da entrega.
  Alterações técnicas compartilhadas seguem em PR próprio.
- Use os modelos configurados nos adaptadores editoriais. Envie ao curador e
  aos revisores apenas o objetivo, os critérios pertinentes e o lote. Preserve
  a fonte escolar local. Scripts cuidam de cobertura, estrutura e montagem.
- Cada questão precisa de revisão pedagógica e linguística por instâncias
  independentes entre si e da autoria. Exija resposta única defensável,
  explicações corretas e linguagem adequada à série.
- Reaproveite pareceres apenas quando questão, objetivo, fonte e critérios
  aplicáveis permanecerem iguais. Registre consumo desconhecido como tal.
- Na rotina editorial homologada, use delegação direta. O Runner isolado,
  benchmarks e aprovações de baseline documental ficam fora dessa rotina.

## Integração e publicação

- Preserve alterações locais de terceiros. Use codex-safe-git nas operações
  rotineiras e faça push somente para branches temporárias.
- Operações destrutivas exigem autorização específica. Use commits curtos em
  português ASCII. Não faça push direto para develop ou main.
- Execute npm run verify:local antes do PR. Isole verificações curriculares
  por matéria. Confirme que o candidato publicado corresponde ao pacote revisto.
- Abra o PR autonomamente. Para publicar, apresente o pacote e obtenha a
  autorização final de release. Preserve os checks obrigatórios, a conferência
  em produção, o rollback e a reconciliação de main com develop.

## Checkpoint de 2027

- Objetivo aprovado: atualização retomável por matéria, com qualidade editorial
  e um aceite final para publicação. Ciclo 2026 encerrado.
- PR: https://github.com/dleomil/quiz/pull/470, destino develop.
- Base conferida: 48ed419. Entrega de ontem: 040f908, ainda local.
- Retomada: revisar o último commit desta branch e o estado do PR antes de
  qualquer inferência. O manifesto real permanece em rascunho.
- Publicação real e inferência editorial dependem do currículo e das fontes
  aprovadas. Testes desta reformulação usam somente dados sintéticos.
