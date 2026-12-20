const fs = require('node:fs'),
  path = require('node:path');
const {
  check,
  hash,
  processPlan,
  render,
} = require('./curriculum-delivery.cjs');
const repo = 'dleomil/quiz';
function verify(root, files, base, show, list) {
  const evidence = files.filter((f) =>
    /^curriculum\/releases\/[\w-]+\.json$/.test(f),
  );
  check(evidence.length === 1, 'Entrega exige um único pacote curricular.');
  const manifest = JSON.parse(show(base, 'curriculum/active.json'));
  const plan = require('./curriculum-update.cjs').select(manifest, list(base));
  check(plan.status === 'pending', 'Manifesto sem matéria pendente.');
  const receipts = JSON.parse(
    fs.readFileSync(path.join(root, evidence[0]), 'utf8'),
  );
  const byKey = new Map(receipts.map((r) => [r.key, r]));
  const delivery = processPlan(plan, (j) => byKey.get(hash(j)));
  check(
    JSON.stringify(receipts) === JSON.stringify(delivery.receipts),
    'Recibos adicionais ou fora de ordem.',
  );
  const output = render(plan, manifest, delivery, show(base, 'index.html'));
  check(
    JSON.stringify(Object.keys(output).sort()) ===
      JSON.stringify([...files].sort()),
    'Diff contém arquivos fora da matéria.',
  );
  for (const [name, bytes] of Object.entries(output)) {
    const target = path.join(root, name);
    check(
      fs.realpathSync(target) === fs.realpathSync(root) + path.sep + name &&
        fs.readFileSync(target, 'utf8') === bytes,
      'Pacote divergente: ' + name,
    );
  }
  return output;
}
async function isDeployed(expectedFile, expectedBytes) {
  const options = () => ({
    signal: global.AbortSignal.timeout(10000),
    redirect: 'error',
    headers: { 'Cache-Control': 'no-cache' },
  });
  // O checkpoint local serve apenas para comparação. A rede recebe só URLs públicas.
  const page = await fetch(
    'https://quiz-lilac-theta.vercel.app/index.html',
    options(),
  );
  if (!page.ok) return false;
  const html = await page.text();
  const scripts = html.matchAll(
    /<script\b[^>]*\ssrc="(js\/data\/curriculum\/\d{4}-t[123]-v[1-9]\d*--[a-z][a-z0-9-]*\.js)"[^>]*>\s*<\/script>/g,
  );
  for (const match of scripts) {
    const publicFile = match[1];
    if (publicFile !== expectedFile) continue;
    const response = await fetch(
      'https://quiz-lilac-theta.vercel.app/' + publicFile,
      options(),
    );
    return response.ok && (await response.text()).trimEnd() === expectedBytes;
  }
  return false;
}
const MAINTAINER = 'dleomil';
// A aprovacao de release vale somente para o SHA exato do candidato. Se o head
// mudar, aprovacoes anteriores deixam de valer e uma nova e exigida.
function approvalFor(state, headSha) {
  if (state.headRefOid !== headSha) return 'changed';
  const review = (state.reviews || [])
    .filter((r) => r.author?.login === MAINTAINER && r.state !== 'COMMENTED')
    .at(-1);
  if (review?.state === 'CHANGES_REQUESTED') return 'changes-requested';
  if (review?.state === 'APPROVED' && review.commit?.oid === headSha)
    return 'approved';
  // O GitHub impede a autoaprovacao do proprio PR. Um comentario exato do
  // responsavel sobre o SHA tambem expressa o aceite de release.
  if (
    (state.comments || []).some(
      (c) =>
        c.author?.login === MAINTAINER &&
        c.body.trim() === 'Aprovo publicar ' + headSha,
    )
  )
    return 'approved';
  return 'pending';
}
function execute({
  root,
  plan,
  run,
  build,
  pause = () => new Promise((resolve) => setTimeout(resolve, 15000)),
}) {
  const git = (...args) => run('git', args);
  const gh = (...args) => run('gh', [...args, '--repo', repo]);
  const safe = (...args) =>
    run('node', [path.join(root, 'scripts/codex-safe-git.cjs'), ...args]);
  const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const pending = path.join(common, 'quiz-pending-deploy.json');
  const prefix = plan.contentSetId + '--' + plan.nextSubject;
  const branch = 'feature/' + plan.contentSetId + '-' + plan.nextSubject;
  const expected = [
    'index.html',
    'curriculum/releases/' + prefix + '.json',
    'js/data/curriculum/' + prefix + '.js',
  ];
  const find = () =>
    JSON.parse(
      gh(
        'pr',
        'list',
        '--state',
        'all',
        '--head',
        branch,
        '--base',
        'main',
        '--json',
        'number,state,headRefOid,url',
        '--limit',
        '100',
      ),
    );
  check(
    !git('ls-remote', '--heads', 'origin', 'develop'),
    'Rotina exige a virada trunk-based concluida: develop ainda existe. Nenhuma chamada editorial iniciada.',
  );
  const writePending = (headSha) => {
    fs.writeFileSync(
      pending + '.tmp',
      JSON.stringify({
        file: 'js/data/curriculum/' + prefix + '.js',
        headSha,
        prefix,
        contentSetId: plan.contentSetId,
        nextSubject: plan.nextSubject,
      }),
    );
    fs.renameSync(pending + '.tmp', pending);
  };
  const confirmDeploy = async () => {
    const {
      file,
      headSha,
      prefix: saved,
    } = JSON.parse(fs.readFileSync(pending, 'utf8'));
    check(
      saved === prefix &&
        file === 'js/data/curriculum/' + prefix + '.js' &&
        /^[a-f0-9]{40}$/.test(headSha),
      'Checkpoint de publicação inválido.',
    );
    git('fetch', 'origin', 'main');
    git('merge-base', '--is-ancestor', headSha, 'origin/main');
    const deployedBytes = git('show', headSha + ':' + file);
    check(
      git('show', 'origin/main:' + file) === deployedBytes,
      'Main diverge do pacote aprovado.',
    );
    for (let attempt = 0; attempt < 40; attempt++) {
      if (await isDeployed(file, deployedBytes).catch(() => false)) {
        console.log('Publicação confirmada em produção: ' + prefix);
        fs.unlinkSync(pending);
        return;
      }
      await pause();
    }
    throw new Error('Integração concluída, deploy ainda sem confirmação.');
  };
  const publish = async (pr) => {
    const headSha = pr.headRefOid;
    check(/^[a-f0-9]{40}$/.test(headSha || ''), 'Head do PR inválido.');
    git('fetch', 'origin', 'main', branch);
    check(
      git('rev-parse', 'origin/' + branch) === headSha,
      'Branch local diverge do PR.',
    );
    const delta = git('diff', '--name-only', 'origin/main', headSha)
      .split('\n')
      .filter(Boolean);
    check(
      delta.length === expected.length &&
        expected.every((f) => delta.includes(f)),
      'Candidato contém alterações incidentais.',
    );
    writePending(headSha);
    console.log(
      'Revise o PR ' +
        pr.url +
        ' no GitHub. A publicação exige aprovação de ' +
        MAINTAINER +
        ' para o SHA ' +
        headSha +
        '. Se o GitHub impedir autoaprovação, comente: Aprovo publicar ' +
        headSha,
    );
    for (;;) {
      const state = JSON.parse(
        gh(
          'pr',
          'view',
          String(pr.number),
          '--json',
          'state,headRefOid,reviews,comments',
        ),
      );
      if (state.state === 'MERGED') {
        check(
          state.headRefOid === headSha,
          'PR integrado com SHA diferente do aprovado.',
        );
        break;
      }
      check(state.state === 'OPEN', 'PR de publicação encerrado.');
      const approval = approvalFor(state, headSha);
      check(
        approval !== 'changed',
        'O candidato mudou para ' +
          state.headRefOid +
          '. A aprovação anterior não vale; execute novamente para pedir nova aprovação.',
      );
      check(approval !== 'changes-requested', 'Há mudanças solicitadas.');
      if (approval === 'approved') {
        gh(
          'pr',
          'checks',
          String(pr.number),
          '--required',
          '--watch',
          '--interval',
          '10',
        );
        run('node', [
          path.join(root, 'scripts/integrate-main.cjs'),
          String(pr.number),
          '--confirm',
          headSha,
        ]);
        break;
      }
      await pause();
    }
    await confirmDeploy();
  };
  if (
    fs.existsSync(pending) &&
    git(
      'ls-tree',
      '--name-only',
      'origin/main',
      'curriculum/releases/' + prefix + '.json',
    )
  ) {
    return confirmDeploy();
  }
  const deliveryPrs = find();
  let pr = deliveryPrs.find((p) => p.state === 'OPEN' || p.state === 'MERGED');
  if (pr?.state === 'MERGED') {
    check(
      fs.existsSync(pending),
      'PR já integrado sem checkpoint de publicação. Confira a produção manualmente.',
    );
    return confirmDeploy();
  }
  if (!pr) {
    check(
      !deliveryPrs.length,
      'Entrega anterior fechada. Verifique o PR antes de iniciar outra execução.',
    );
    const dirty = git('status', '--porcelain');
    check(
      !dirty,
      'Checkout alterado. Preserve as mudanças e retome numa cópia limpa antes de gastar tokens.',
    );
    git('fetch', 'origin', 'main');
    const current = git('branch', '--show-current');
    if (current !== branch) {
      check(
        git('rev-parse', 'HEAD') === git('rev-parse', 'origin/main'),
        'Inicie em uma cópia atualizada da main.',
      );
      safe('switch', '--create', branch);
    } else git('merge-base', '--is-ancestor', 'origin/main', 'HEAD');
    const changes = git('diff', '--name-only', 'origin/main', 'HEAD');
    if (!changes) {
      const output = build();
      for (const [name, bytes] of Object.entries(output)) {
        const file = path.join(root, name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, bytes);
      }
      run('npm', ['run', 'verify:local']);
      const names = Object.keys(output);
      safe('add', '--', ...names);
      safe(
        'commit',
        '--message',
        'Prepara materia do ciclo ativo',
        '--',
        ...names,
      );
    } else run('npm', ['run', 'verify:local']);
    run(process.execPath, [
      'scripts/curriculum-preview.cjs',
      plan.contentSetId,
      plan.nextSubject,
      plan.batches[0].input.topic,
    ]);
    safe('push-quiz');
    gh(
      'pr',
      'create',
      '--head',
      branch,
      '--base',
      'main',
      '--title',
      'Atualiza materia ' + plan.nextSubject,
      '--body',
      'Pacote curricular com curadoria e duas revisoes independentes.',
    );
    pr = find().find((p) => p.state === 'OPEN');
    check(pr, 'PR de entrega ausente.');
  }
  return publish(pr);
}
module.exports = { verify, execute, isDeployed, approvalFor };
