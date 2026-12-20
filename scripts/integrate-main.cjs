const { execFileSync } = require('node:child_process');
const { validateBranchPolicy } = require('./validate-branch-policy.cjs');
const {
  gitIsAncestor,
  validateBranchSync,
} = require('./validate-branch-sync.cjs');
const {
  validateCommitSignatures,
} = require('./validate-commit-signatures.cjs');

const REPO = 'dleomil/quiz';
const SHA = /^[a-f0-9]{40}$/;

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function parseArgs(args) {
  const [pr, flag, sha, ...rest] = args;
  check(
    /^[1-9]\d*$/.test(pr || ''),
    'uso: integrate-main <pr> [--confirm <sha>]',
  );
  check(
    rest.length === 0 &&
      (flag === undefined || (flag === '--confirm' && SHA.test(sha || ''))),
    'uso: integrate-main <pr> [--confirm <sha>]',
  );
  return { pr, confirm: flag ? sha : null };
}

// Integra um PR em main por fast-forward, preservando os commits assinados
// com SSH. Sem --confirm, apenas verifica. O SHA confirmado registra a
// autorizacao de release do mantenedor para aquele candidato exato.
function integrate({
  pr,
  confirm = null,
  run,
  isAncestor = gitIsAncestor,
  signatures = validateCommitSignatures,
  log = (line) => process.stdout.write(`${line}\n`),
  sleep = (ms) =>
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
}) {
  const gh = (...args) => run('gh', [...args, '--repo', REPO]);
  const git = (...args) => run('git', args);
  const view = () =>
    JSON.parse(
      gh(
        'pr',
        'view',
        pr,
        '--json',
        'number,state,isDraft,baseRefName,headRefName,headRefOid,headRepository',
      ),
    );

  const data = view();
  check(data.state === 'OPEN', `PR #${pr} nao esta aberto`);
  check(!data.isDraft, `PR #${pr} esta em rascunho`);
  check(data.baseRefName === 'main', `PR #${pr} nao tem base main`);
  check(
    data.headRefName !== 'develop',
    'promocao de develop segue o fluxo de transicao com merge commit',
  );
  check(SHA.test(data.headRefOid || ''), 'head do PR invalido');
  const policy = validateBranchPolicy(data.headRefName, 'main');
  check(!policy.length, policy.join('\n'));

  git(
    'fetch',
    '--no-tags',
    'origin',
    '+refs/heads/main:refs/remotes/origin/main',
    `+refs/pull/${pr}/head:refs/remotes/origin/pr/${pr}`,
  );
  check(
    git('rev-parse', `refs/remotes/origin/pr/${pr}`) === data.headRefOid,
    'head local diverge do PR',
  );

  const sync = validateBranchSync(
    data.headRefName,
    'main',
    data.headRefOid,
    isAncestor,
  );
  check(!sync.length, `${sync.join('\n')}; atualize a branch com main`);

  const signed = signatures({
    headRef: data.headRefName,
    baseRef: 'main',
    baseRevision: 'origin/main',
    headRevision: data.headRefOid,
  });
  check(signed.applies, 'verificacao de assinaturas nao aplicada');
  check(!signed.errors.length, signed.errors.join('\n'));

  const checks = JSON.parse(
    gh('pr', 'checks', pr, '--required', '--json', 'name,state'),
  );
  check(checks.length > 0, 'PR sem checks obrigatorios');
  const pending = checks.filter((item) => item.state !== 'SUCCESS');
  check(
    !pending.length,
    `checks obrigatorios pendentes: ${pending
      .map((item) => `${item.name}=${item.state}`)
      .join(', ')}`,
  );

  log(
    `PR #${pr} apto: ${data.headRefName} ${data.headRefOid}, ` +
      `${signed.commits.length} commits SSH, ${checks.length} checks verdes.`,
  );
  if (!confirm) {
    log(
      `Para integrar com autorizacao de release: npm run integrate:main -- ${pr} --confirm ${data.headRefOid}`,
    );
    return { integrated: false, head: data.headRefOid };
  }

  check(confirm === data.headRefOid, 'SHA confirmado diverge do head do PR');
  git('push', 'origin', `${data.headRefOid}:refs/heads/main`);
  let after = view();
  for (let attempt = 0; attempt < 6 && after.state !== 'MERGED'; attempt++) {
    sleep(5000);
    after = view();
  }
  check(
    after.state === 'MERGED',
    `push concluido, mas o PR #${pr} ainda aparece como ${after.state}`,
  );
  log(`PR #${pr} integrado em main por fast-forward: ${data.headRefOid}`);
  return { integrated: true, head: data.headRefOid };
}

if (require.main === module) {
  try {
    const { pr, confirm } = parseArgs(process.argv.slice(2));
    integrate({
      pr,
      confirm,
      run: (command, args) =>
        execFileSync(command, args, { encoding: 'utf8' }).trim(),
    });
  } catch (error) {
    process.stderr.write(`integrate-main: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { integrate, parseArgs };
