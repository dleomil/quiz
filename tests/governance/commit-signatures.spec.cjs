const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const {
  PRINCIPAL,
  SIGNERS_PATH,
  checkCommit,
  parseCommit,
  requiresSshSignatures,
  validateCommitSignatures,
} = require('../../scripts/validate-commit-signatures.cjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-signatures-'));
const run = (cmd, args, cwd = root) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8' }).trim();

function key(name) {
  const file = path.join(root, name);
  run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', '', '-f', file]);
  return file;
}

try {
  const trusted = key('trusted');
  const untrusted = key('untrusted');
  const signers = path.join(root, 'allowed-signers');
  const publicKey = fs.readFileSync(`${trusted}.pub`, 'utf8').trim();
  fs.writeFileSync(signers, `${PRINCIPAL} namespaces="git" ${publicKey}\n`);

  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  const git = (...args) => run('git', args, repo);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Teste');
  git('config', 'user.email', 'teste@example.invalid');
  git('config', 'gpg.format', 'ssh');
  git('config', 'commit.gpgsign', 'false');
  let target = 'arquivo.txt';
  const commit = (message, ...flags) => {
    fs.appendFileSync(path.join(repo, target), `${message}\n`);
    git('add', target);
    git('commit', '-q', ...flags, '-m', message);
    return git('rev-parse', 'HEAD');
  };
  const signedBy = (file) => [`-S`, `--gpg-sign=${file}`];

  const base = commit('base');
  const validate = (head) =>
    validateCommitSignatures({
      headRef: 'feature/teste',
      baseRef: 'main',
      baseRevision: base,
      headRevision: head,
      cwd: repo,
      signersFile: signers,
    });

  const good = commit('assinado', ...signedBy(trusted));
  assert.deepEqual(validate(good), {
    applies: true,
    commits: [good],
    errors: [],
  });

  const unsigned = commit('sem assinatura');
  assert.match(validate(unsigned).errors.join('\n'), /commit sem assinatura/);

  git('reset', '-q', '--hard', good);
  const foreign = commit('chave externa', ...signedBy(untrusted));
  assert.match(
    validate(foreign).errors[0],
    /assinatura SSH invalida ou de chave nao autorizada/,
  );

  git('reset', '-q', '--hard', good);
  git('switch', '-q', '-c', 'lateral', base);
  target = 'lateral.txt';
  commit('lateral', ...signedBy(trusted));
  target = 'arquivo.txt';
  git('switch', '-q', 'main');
  git(
    'merge',
    '-q',
    '--no-ff',
    `--gpg-sign=${trusted}`,
    '-m',
    'merge',
    'lateral',
  );
  assert.match(
    validate(git('rev-parse', 'HEAD')).errors.join('\n'),
    /merge commit nao permitido em main/,
  );

  assert.deepEqual(validate(base).errors, ['PR sem commits novos']);

  // Sem arquivo explicito, as chaves vem da base e nunca do PR.
  const fromBase = (baseRevision, head) =>
    validateCommitSignatures({
      headRef: 'feature/teste',
      baseRef: 'main',
      baseRevision,
      headRevision: head,
      cwd: repo,
    });
  git('reset', '-q', '--hard', good);
  assert.deepEqual(fromBase(base, good).errors, [
    `${SIGNERS_PATH} ausente em ${base}`,
  ]);
  fs.mkdirSync(path.join(repo, 'config'));
  fs.copyFileSync(signers, path.join(repo, SIGNERS_PATH));
  git('add', SIGNERS_PATH);
  git('commit', '-q', `--gpg-sign=${trusted}`, '-m', 'chaves');
  const keyed = git('rev-parse', 'HEAD');
  const next = commit('depois das chaves', ...signedBy(trusted));
  assert.deepEqual(fromBase(keyed, next).errors, []);
  fs.writeFileSync(
    path.join(repo, SIGNERS_PATH),
    `${PRINCIPAL} namespaces="git" ${fs
      .readFileSync(`${untrusted}.pub`, 'utf8')
      .trim()}\n`,
  );
  git('add', SIGNERS_PATH);
  git('commit', '-q', `--gpg-sign=${untrusted}`, '-m', 'troca chave no PR');
  assert.match(
    fromBase(keyed, git('rev-parse', 'HEAD')).errors.join('\n'),
    /chave nao autorizada/,
  );

  const raw = git('cat-file', 'commit', good) + '\n';
  const parsed = parseCommit(raw);
  assert.equal(parsed.parents, 1);
  assert.ok(parsed.signature.startsWith('-----BEGIN SSH SIGNATURE-----'));
  assert.ok(!parsed.payload.includes('gpgsig'));

  const pgp = raw.replace(
    /gpgsig [\s\S]*?-----END SSH SIGNATURE-----\n/,
    'gpgsig -----BEGIN PGP SIGNATURE-----\n \n abc\n -----END PGP SIGNATURE-----\n',
  );
  assert.equal(
    checkCommit('pgp', pgp, () => true),
    'pgp: assinatura nao e SSH',
  );

  assert.equal(requiresSshSignatures('feature/x', 'main'), true);
  assert.equal(requiresSshSignatures('develop', 'main'), true);
  assert.equal(requiresSshSignatures('', 'main'), false);
  assert.match(
    validateCommitSignatures({
      headRef: 'develop',
      baseRef: 'main',
      baseRevision: base,
      headRevision: unsigned,
      cwd: repo,
      signersFile: signers,
    }).errors.join('\n'),
    /commit sem assinatura/,
  );

  const allowed = fs
    .readFileSync(
      path.join(__dirname, '../../config/ssh-allowed-signers'),
      'utf8',
    )
    .trim()
    .split('\n');
  assert.ok(allowed.length >= 1);
  assert.equal(new Set(allowed).size, allowed.length);
  for (const signer of allowed) {
    assert.match(
      signer,
      new RegExp(`^${PRINCIPAL} namespaces="git" ssh-ed25519 [A-Za-z0-9+/=]+$`),
    );
  }

  process.stdout.write('commit-signatures: ok\n');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
