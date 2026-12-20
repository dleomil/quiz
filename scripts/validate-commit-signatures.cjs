const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const PRINCIPAL = 'quiz-maintainer';
const NAMESPACE = 'git';
const SSH_HEADER = '-----BEGIN SSH SIGNATURE-----';
const SIGNERS_PATH = 'config/ssh-allowed-signers';

// Durante a transicao, a promocao develop -> main ainda carrega commits
// assinados pelo GitHub. As demais origens exigem SSH em todos os commits.
function requiresSshSignatures(headRef, baseRef) {
  return baseRef === 'main' && headRef !== 'develop';
}

function parseCommit(raw) {
  const lines = raw.split('\n');
  const headerEnd = lines.indexOf('');
  const header = headerEnd === -1 ? lines : lines.slice(0, headerEnd);
  const kept = [];
  const signature = [];
  let parents = 0;
  let inSignature = false;
  header.forEach((line) => {
    if (inSignature && line.startsWith(' ')) {
      signature.push(line.slice(1));
      return;
    }
    inSignature = false;
    if (line.startsWith('gpgsig ') || line.startsWith('gpgsig-sha256 ')) {
      inSignature = true;
      signature.push(line.slice(line.indexOf(' ') + 1));
      return;
    }
    if (line.startsWith('parent ')) parents += 1;
    kept.push(line);
  });
  const body = headerEnd === -1 ? [] : lines.slice(headerEnd);
  return {
    parents,
    signature: signature.length ? `${signature.join('\n')}\n` : '',
    payload: [...kept, ...body].join('\n'),
  };
}

function checkCommit(sha, raw, verify) {
  const commit = parseCommit(raw);
  if (commit.parents > 1) return `${sha}: merge commit nao permitido em main`;
  if (!commit.signature) return `${sha}: commit sem assinatura`;
  if (!commit.signature.startsWith(SSH_HEADER)) {
    return `${sha}: assinatura nao e SSH`;
  }
  if (!verify(commit.payload, commit.signature)) {
    return `${sha}: assinatura SSH invalida ou de chave nao autorizada`;
  }
  return null;
}

function sshVerifier(signersFile) {
  return (payload, signature) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-ssh-verify-'));
    try {
      const signatureFile = path.join(dir, 'commit.sig');
      fs.writeFileSync(signatureFile, signature);
      const result = spawnSync(
        'ssh-keygen',
        [
          '-Y',
          'verify',
          '-f',
          signersFile,
          '-I',
          PRINCIPAL,
          '-n',
          NAMESPACE,
          '-s',
          signatureFile,
        ],
        { input: payload, encoding: 'utf8' },
      );
      if (result.error) throw result.error;
      return result.status === 0;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

// As chaves autorizadas sao lidas da base (main), nunca do PR: um PR nao
// pode autorizar a propria chave.
function validateCommitSignatures({
  headRef,
  baseRef,
  baseRevision,
  headRevision,
  cwd = process.cwd(),
  signersFile = null,
}) {
  if (!headRef || !baseRef || !baseRevision || !headRevision) {
    return {
      applies: false,
      errors: ['head, base e revisoes sao obrigatorios'],
    };
  }
  if (!requiresSshSignatures(headRef, baseRef)) {
    return { applies: false, errors: [] };
  }
  const git = (args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trimEnd();
  const commits = git([
    'rev-list',
    '--reverse',
    `${baseRevision}..${headRevision}`,
  ])
    .split('\n')
    .filter(Boolean);
  if (!commits.length) {
    return { applies: true, commits, errors: ['PR sem commits novos'] };
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-signers-'));
  try {
    let signers = signersFile;
    if (!signers) {
      signers = path.join(dir, 'allowed-signers');
      try {
        fs.writeFileSync(
          signers,
          git(['show', `${baseRevision}:${SIGNERS_PATH}`]) + '\n',
        );
      } catch {
        return {
          applies: true,
          commits,
          errors: [`${SIGNERS_PATH} ausente em ${baseRevision}`],
        };
      }
    }
    const verify = sshVerifier(signers);
    const errors = commits
      .map((sha) =>
        checkCommit(sha, git(['cat-file', 'commit', sha]) + '\n', verify),
      )
      .filter(Boolean);
    return { applies: true, commits, errors };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const [headRef, baseRef, baseRevision, headRevision] = process.argv.slice(2);
  const result = validateCommitSignatures({
    headRef: headRef || process.env.HEAD_REF,
    baseRef: baseRef || process.env.BASE_REF,
    baseRevision: baseRevision || 'origin/main',
    headRevision: headRevision || 'HEAD',
  });
  if (result.errors.length) {
    process.stderr.write(`${result.errors.join('\n')}\n`);
    process.exitCode = 1;
  } else if (!result.applies) {
    process.stdout.write(
      `commit-signatures: nao aplicavel (${headRef} -> ${baseRef})\n`,
    );
  } else {
    process.stdout.write(
      `commit-signatures: ok (${result.commits.length} commits SSH)\n`,
    );
  }
}

module.exports = {
  PRINCIPAL,
  SIGNERS_PATH,
  checkCommit,
  parseCommit,
  requiresSshSignatures,
  sshVerifier,
  validateCommitSignatures,
};
