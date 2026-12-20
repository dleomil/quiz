const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const {
  check,
  hash,
  processPlan,
  render,
} = require('./curriculum-delivery.cjs');
const { TEMPLATES } = require('./merge-message-policy.cjs');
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
function execute({ root, plan, run, build }) {
  const git = (...args) => run('git', args);
  const gh = (...args) => run('gh', [...args, '--repo', repo]);
  const safe = (...args) =>
    run('node', [path.join(root, 'scripts/codex-safe-git.cjs'), ...args]);
  const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const pending = path.join(common, 'quiz-pending-deploy.json');
  const branch = 'feature/' + plan.contentSetId + '-' + plan.nextSubject;
  const find = (head, base) =>
    JSON.parse(
      gh(
        'pr',
        'list',
        '--state',
        'all',
        '--head',
        head,
        '--base',
        base,
        '--json',
        'number,state,headRefOid,url',
        '--limit',
        '100',
      ),
    );
  const reconcile = () => {
    git('fetch', 'origin', 'main', 'develop');
    if (
      git('merge-base', 'origin/main', 'origin/develop') ===
      git('rev-parse', 'origin/main')
    )
      return;
    check(
      !git('diff', '--name-only', 'origin/main', 'origin/develop'),
      'Reconciliação com mudanças concorrentes exige revisão.',
    );
    const sync = JSON.parse(
      git('show', 'origin/main:.github/reconciliation-merge-message.json'),
    ).head;
    let pr = find(sync, 'develop').find((p) => p.state === 'OPEN');
    if (!pr) {
      const remote = git('ls-remote', '--heads', 'origin', sync);
      if (!remote) {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-sync-'));
        git('worktree', 'add', '--detach', tmp, 'origin/main');
        try {
          const helper = path.join(tmp, 'scripts/codex-safe-git.cjs');
          if (git('branch', '--list', sync).trim()) {
            check(
              git('rev-parse', sync) === git('rev-parse', 'origin/main'),
              'Branch local de sincronização divergente.',
            );
            run('node', [helper, 'switch', sync], { cwd: tmp });
          } else
            run('node', [helper, 'switch', '--create', sync], { cwd: tmp });
          run('node', [helper, 'push-quiz'], { cwd: tmp });
        } finally {
          git('worktree', 'remove', tmp);
        }
      } else
        check(
          remote.split(/\s+/)[0] === git('rev-parse', 'origin/main'),
          'Branch de sincronização divergente.',
        );
      gh(
        'pr',
        'create',
        '--base',
        'develop',
        '--head',
        sync,
        '--title',
        TEMPLATES.reconciliation.subject,
        '--body',
        TEMPLATES.reconciliation.body,
      );
      pr = find(sync, 'develop').find((p) => p.state === 'OPEN');
    }
    check(
      pr && pr.headRefOid === git('rev-parse', 'origin/main'),
      'PR de sincronização divergente.',
    );
    gh(
      'pr',
      'checks',
      String(pr.number),
      '--required',
      '--watch',
      '--interval',
      '10',
    );
    gh(
      'pr',
      'merge',
      String(pr.number),
      '--merge',
      '--match-head-commit',
      pr.headRefOid,
      '--subject',
      TEMPLATES.reconciliation.subject,
      '--body',
      TEMPLATES.reconciliation.body,
    );
  };
  const confirmDeploy = async () => {
    const { file, headSha, prefix } = JSON.parse(
      fs.readFileSync(pending, 'utf8'),
    );
    check(
      prefix === plan.contentSetId + '--' + plan.nextSubject &&
        file === 'js/data/curriculum/' + prefix + '.js' &&
        /^[a-f0-9]{40}$/.test(headSha),
      'Checkpoint de publicação inválido.',
    );
    const pause = () => new Promise((resolve) => setTimeout(resolve, 15000));
    git('merge-base', '--is-ancestor', headSha, 'origin/main');
    const deployedBytes = git('show', headSha + ':' + file);
    check(
      git('show', 'origin/main:' + file) === deployedBytes,
      'Main diverge do pacote aprovado.',
    );
    for (let attempt = 0; attempt < 40; attempt++) {
      if (await isDeployed(file, deployedBytes).catch(() => false)) {
        reconcile(headSha);
        console.log('Publicação confirmada em produção: ' + prefix);
        return;
      }
      await pause();
    }
    throw new Error('Merge concluído, deploy ainda sem confirmação.');
  };
  const promote = async (headSha) => {
    git('fetch', 'origin', 'main', 'develop');
    check(
      git('rev-parse', 'origin/develop') === headSha,
      'Develop mudou antes da promoção.',
    );
    const delta = git(
      'diff',
      '--name-only',
      'origin/main',
      'origin/develop',
    ).split('\n');
    const prefix = plan.contentSetId + '--' + plan.nextSubject;
    const expected = [
      'index.html',
      'curriculum/releases/' + prefix + '.json',
      'js/data/curriculum/' + prefix + '.js',
    ];
    check(
      delta.length === 3 && expected.every((f) => delta.includes(f)),
      'Promoção contém alterações incidentais.',
    );
    const prior = find('develop', 'main').find(
      (p) => p.state === 'OPEN' && p.headRefOid === headSha,
    );
    const t = TEMPLATES.promotion;
    const url =
      prior?.url ||
      gh(
        'pr',
        'create',
        '--head',
        'develop',
        '--base',
        'main',
        '--title',
        t.subject,
        '--body',
        t.body,
      );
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
    console.log(
      'Aprove o PR final ' +
        url +
        ' no GitHub. Aguardando a revisão de dleomil sobre ' +
        headSha +
        '. Se o GitHub impedir autoaprovação, comente: Aprovo publicar ' +
        headSha,
    );
    const pause = () => new Promise((resolve) => setTimeout(resolve, 15000));
    for (;;) {
      const state = JSON.parse(
        gh('pr', 'view', url, '--json', 'state,headRefOid,reviews'),
      );
      check(
        state.headRefOid === headSha,
        'O candidato mudou. Promoção interrompida.',
      );
      if (state.state === 'MERGED') break;
      check(state.state === 'OPEN', 'PR final encerrado.');
      const review = state.reviews
        .filter((r) => r.author?.login === 'dleomil' && r.state !== 'COMMENTED')
        .at(-1);
      if (review?.state === 'APPROVED' && review.commit?.oid === headSha) {
        gh('pr', 'checks', url, '--required', '--watch', '--interval', '10');
        gh(
          'pr',
          'merge',
          url,
          '--merge',
          '--match-head-commit',
          headSha,
          '--subject',
          t.subject,
          '--body',
          t.body,
        );
        break;
      }
      // O GitHub pode impedir autoaprovação do próprio PR. Um comentário exato
      // do responsável sobre o commit também expressa o aceite de release.
      const comments = JSON.parse(
        gh('pr', 'view', url, '--json', 'comments'),
      ).comments;
      if (
        comments.some(
          (c) =>
            c.author?.login === 'dleomil' &&
            c.body.trim() === 'Aprovo publicar ' + headSha,
        )
      ) {
        check(
          review?.state !== 'CHANGES_REQUESTED',
          'Há mudanças solicitadas.',
        );
        gh('pr', 'checks', url, '--required', '--watch', '--interval', '10');
        gh(
          'pr',
          'merge',
          url,
          '--merge',
          '--match-head-commit',
          headSha,
          '--subject',
          t.subject,
          '--body',
          t.body,
        );
        break;
      }
      await pause();
    }
    await confirmDeploy();
    fs.unlinkSync(pending);
  };
  if (
    fs.existsSync(pending) &&
    git(
      'ls-tree',
      '--name-only',
      'origin/main',
      'curriculum/releases/' +
        plan.contentSetId +
        '--' +
        plan.nextSubject +
        '.json',
    )
  ) {
    return confirmDeploy().then(() => fs.unlinkSync(pending));
  }
  const deliveryPrs = find(branch, 'develop');
  let pr = deliveryPrs.find((p) => p.state === 'OPEN' || p.state === 'MERGED');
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
    git('fetch', 'origin', 'develop');
    check(
      git('diff', '--name-only', 'origin/main', 'origin/develop') === '',
      'Promova primeiro as alterações independentes de develop. Nenhuma chamada editorial iniciada.',
    );
    git('merge-base', '--is-ancestor', 'origin/main', 'origin/develop');
    const current = git('branch', '--show-current');
    if (current !== branch) {
      check(!dirty, 'Use um checkout limpo dedicado à entrega.');
      check(
        git('rev-parse', 'HEAD') === git('rev-parse', 'origin/develop'),
        'Inicie em uma cópia atualizada da develop.',
      );
      safe('switch', '--create', branch);
    }
    const changes = git('diff', '--name-only', 'origin/develop', 'HEAD');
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
      'develop',
      '--title',
      'Atualiza materia ' + plan.nextSubject,
      '--body',
      'Pacote curricular com curadoria e duas revisoes independentes.',
    );
    pr = find(branch, 'develop').find((p) => p.state === 'OPEN');
    check(pr, 'PR de entrega ausente.');
  }
  if (pr.state === 'OPEN') {
    gh(
      'pr',
      'checks',
      String(pr.number),
      '--required',
      '--watch',
      '--interval',
      '10',
    );
    gh(
      'pr',
      'merge',
      String(pr.number),
      '--merge',
      '--match-head-commit',
      pr.headRefOid,
    );
  }
  const sha = JSON.parse(
    gh('pr', 'view', String(pr.number), '--json', 'mergeCommit'),
  ).mergeCommit?.oid;
  check(
    sha,
    'Merge em develop pendente. Execute o mesmo comando para retomar.',
  );
  return promote(sha);
}
module.exports = { verify, execute, isDeployed };
