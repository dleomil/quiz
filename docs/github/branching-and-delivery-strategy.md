# Estrategia de Branching e Evolucao Controlada

## Objetivo

Definir uma estrategia simples de branching, reduzindo risco operacional e
impondo governanca leve com checks, commits assinados e decisoes humanas
rastreaveis.

## Estrategia vigente: trunk-based com assinatura SSH

### Branch permanente

- `main`
  - unica branch permanente e referencia de producao
  - cada integracao pode disparar deploy; todo PR para `main` e um candidato de
    producao

### Branches temporarias

Criadas a partir de `main` e abertas em PR direto para `main`:

- `feature/*` - novas capacidades
- `fix/*` - correcao comum
- `hotfix/*` - correcao urgente
- `chore/*` - manutencao tecnica
- `docs/*` - alteracoes de documentacao
- `refactor/*` - reorganizacao estrutural sem mudanca funcional planejada

## Fluxo

1. Criar a branch a partir do `main` atual.
2. Fazer commits assinados com a chave SSH registrada em
   `config/ssh-allowed-signers`, sem merge commits. Rodar
   `npm run verify:local` antes do PR.
3. Abrir o PR para `main`. O `pr-governance` valida a politica de branch, a
   ancestralidade (`validate:branch-sync`), a assinatura SSH de cada commit
   (`validate:commit-signatures`) e a qualidade da entrega. As chaves sao lidas
   de `main`, nunca do PR; assinatura verificada pelo GitHub, mas nao SSH, e
   rejeitada.
4. Se `main` avancar, fazer rebase local, assinar novamente e aguardar os checks.
5. Conferir com `npm run integrate:main -- <pr>`, que verifica PR aberto, base,
   politica, ancestralidade, assinaturas e checks obrigatorios sem integrar.
6. Com a autorizacao explicita de release para o SHA final, o mantenedor integra
   por fast-forward com `npm run integrate:main -- <pr> --confirm <sha>`. O
   GitHub marca o PR como integrado e o commit final mantem a assinatura SSH.
   Um novo head exige nova autorizacao.
7. Confirmar o deploy, executar smoke test em producao e registrar as evidencias.

Em falha apos publicacao, interromper novas entregas e recuperar por PR de
reversao (`git revert` assinado, mesmo fluxo) e, se necessario, rollback do
deploy na Vercel.

### Protecoes de main

O estado aplicado esta versionado em
`config/github-repository-rulesets/trunk-main.json` e
`config/github-branch-protection/main-trunk.json`:

- ruleset com PR obrigatorio, somente rebase e sem bypass;
- checks `pr-governance`, `dependency-review`, `codeql-javascript` e
  `codeql-actions` presos ao GitHub Actions, em modo estrito;
- protecao aplicada a administradores, historico linear, resolucao de conversas,
  assinatura obrigatoria, sem force push e sem delecao.

Somente rebase fica permitido porque o GitHub nao assina rebases: com assinatura
obrigatoria, os botoes de merge ficam bloqueados e resta o fast-forward do
commit SSH. Squash ou merge commit pelo GitHub gerariam assinatura PGP do
proprio GitHub.

### Historico da transicao

Ate dezembro de 2026, o fluxo usava `develop` como branch de integracao,
promocao para `main` com merge commit, reconciliacao posterior e auditoria da
mensagem de merge. Esses mecanismos foram retirados na virada trunk-based. As
auditorias das ultimas promocao e reconciliacao (#509 e #510) registraram
desvio de titulo, documentado nos proprios PRs. Os mecanismos foram retirados
pelo PR #512, e `develop` foi removida em 24/12/2026, junto com sua protecao
e seu ruleset.

### Modo permanente de mantenedor unico

#### Estado vigente em 2026-10-02

O modo de mantenedor unico e a regra operacional permanente deste repositorio
enquanto `dleomil` for o unico colaborador humano elegivel. Ele vale para `main`
e esta registrado na Tech Task #310. Permite que o mantenedor
conclua um Pull Request depois de todos os checks e gates aplicaveis passarem,
mas nao transforma parecer de agente em revisao humana independente.

O mantenedor deve registrar no PR a decisao, os checks e as evidencias. A
aprovacao independente somente sera reativada se surgir outro colaborador
humano com permissao `write`, `maintain` ou `admin`; ate la, a ausencia de um
segundo revisor nao bloqueia o fluxo.

Enquanto `dleomil` for o unico colaborador humano elegivel, `main`
nao exige aprovacao de outro usuario no GitHub, pois o autor nao pode aprovar o
proprio Pull Request. A excecao remove somente `required_pull_request_reviews`.

Continuam obrigatorios:

- Pull Request e proibicao de push direto;
- checks remotos configurados e branch atualizada;
- resolucao de conversas e protecao aplicada a administradores;
- evidencia tecnica no PR e decisao final do mantenedor unico;
- autorizacao explicita de release para `main`;
- aprovacoes humanas pedagogicas, editoriais ou de produto aplicaveis.

Parecer automatizado ou de agente nao deve ser descrito como aprovacao humana
independente. A regra permanente e rastreada pela Tech Task #310.

Quando existir um segundo colaborador humano com permissao `write`, `maintain`
ou `admin`, antes da proxima integracao devem ser restauradas em `main`:

- uma aprovacao obrigatoria;
- descarte de aprovacoes obsoletas apos novos pushes;
- aprovacao por outro usuario depois do ultimo push.

## Modos de operacao por calendario escolar

O Product Owner deve declarar no epic ou no PR candidato a producao qual modo
esta ativo.
Na ausencia dessa declaracao, aplica-se o modo protegido.

### Modo continuo - fora de epoca de provas

- integrar PRs pequenos em `main` com maior frequencia;
- manter autorizacao de release por SHA, checks obrigatorios, preview, rollback
  e smoke test em producao;
- preferir mudancas reversiveis e independentes, sem acumular um grande release;
- interromper novas integracoes se houver regressao ou evidencia insuficiente.

### Modo protegido - preparacao e realizacao de provas

- congelar evolucoes nao essenciais em producao;
- permitir apenas correcoes bloqueantes, seguranca ou conteudo indispensavel para
  a prova, sempre com escopo minimo;
- exigir regressao completa das jornadas afetadas e evidencia no card ou PR;
- evitar integracoes durante o horario de estudo definido pelo Product Owner;
- monitorar o deploy e manter rollback imediato disponivel.

A mudanca de modo altera a frequencia permitida, nao reduz os gates de
qualidade. Conteudo educacional continua sujeito aos gates pedagogicos,
linguisticos e humanos em ambos os modos.

## Regras de governanca inicial

- nao fazer push direto em `main`; a unica escrita em `main` e o fast-forward do
  commit de um PR aprovado, via `integrate:main`
- toda evolucao deve passar por Pull Request com commits assinados por SSH
- a ruleset ativa exige Pull Request em `main`, inclusive no modo de mantenedor
  unico; ela exige zero aprovadores independentes enquanto vigorar a excecao
  registrada em #310, sem remover checks ou protecoes atuais
- exigir aprovacao independente quando houver ao menos dois mantenedores
  elegiveis; durante a fase de mantenedor unico, aplicar a excecao rastreada em
  #310
- usar GitHub Actions como gate minimo de governanca nos PRs
- registrar o modo operacional vigente em todo PR candidato a producao

## Operacao local com menos aprovacoes

Para operacoes Git rotineiras, use o auxiliar global `codex-safe-git`, que
aceita somente status, diff de leitura, stage por caminhos explicitos, commit
de caminhos explicitos, troca/criacao de branches e push normal de branches
temporarias deste repositorio. Ele recusa opcoes arbitrarias, amend, reset,
force-push, branches permanentes e destinos diferentes de `dleomil/quiz`.

O auxiliar reduz prompts do Codex para esses comandos delimitados, mas nao
altera o sandbox do sistema operacional nem as protecoes do GitHub. Nao use
regras globais que liberem todo o comando `git`; preserve a aprovacao humana
para operacoes destrutivas, merges, releases, deploys e decisoes editoriais.
Antes de abrir um PR, rode `npm run verify:local`, que agrupa a suite de testes,
lint, formatacao e verificacao do diff.

## Motivacao arquitetural

Este modelo e propositalmente simples. Uma unica branch permanente elimina promocao e reconciliacao entre branches, e a integracao por fast-forward preserva no historico de producao exatamente os commits assinados que foram revisados.

## Evolucao futura

Quando o produto tiver ambientes e releases mais frequentes, a estrategia pode evoluir para:

- ambientes com aprovacao por environment
- validacoes obrigatorias mais fortes no CI
- deploy automatizado com gates manuais por ambiente
