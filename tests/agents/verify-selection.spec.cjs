const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (request, ...args) {
  if (/\/(?:agent-auth|subject-scope|subject-verification)\.cjs$/.test(request))
    throw new Error(`infraestrutura experimental bloqueada: ${request}`);
  return originalLoad.call(this, request, ...args);
};
const assert = require('node:assert/strict');
const {
  profileFor,
  checkDocumentationScope,
} = require('../../scripts/verify-local.cjs');
assert.equal(profileFor([]), 'unchanged');
assert.equal(
  profileFor(['scripts/agent-auth.cjs', 'tests/agents/auth-status.spec.cjs']),
  'infrastructure',
);
assert.equal(
  profileFor([
    'scripts/agent-auth.cjs',
    'scripts/run-editorial-agent.cjs',
    'tests/agents/editorial-agent-runner.spec.cjs',
    'tests/agents/agent-event-capture.spec.cjs',
    'config/agent-capabilities.json',
    'docs/specs/agent-context-and-auth.md',
  ]),
  'infrastructure',
);
assert.equal(
  profileFor([
    '.github/subject-delivery.json',
    'js/data/t3-historia-v2-published.js',
  ]),
  'subject',
);
assert.equal(
  profileFor(['AGENTS.md', 'config/document-catalog.json']),
  'documentation',
);
assert.equal(profileFor(['AGENTS.md', 'js/app.js']), 'legacy');
assert.equal(profileFor(['js/app.js']), 'legacy');
assert.equal(profileFor(['scripts/nao-cadastrado.cjs']), 'legacy');
const docs = [
  'AGENTS.md',
  'docs/specs/agent-workflow-evolution.md',
  'config/document-catalog.json',
];
assert.equal(profileFor(docs), 'documentation');
assert.equal(
  profileFor([
    ...docs,
    'scripts/verify-local.cjs',
    'tests/agents/verify-selection.spec.cjs',
  ]),
  'documentation',
);
assert.equal(profileFor([...docs, 'js/data/content-catalog.js']), 'legacy');
assert.equal(
  profileFor([...docs, 'config/editorial-criteria.json']),
  'curriculum-tooling',
);
const skill = '.agents/skills/quiz-curadoria/SKILL.md';
assert.equal(profileFor([skill]), 'curriculum-tooling');
assert.equal(
  profileFor([
    ...docs,
    skill,
    'scripts/curriculum-update.cjs',
    'scripts/document-catalog.cjs',
    'tests/governance/document-catalog.spec.cjs',
  ]),
  'curriculum-tooling',
);
assert.equal(profileFor([...docs, skill, 'js/app.js']), 'legacy');
assert.equal(profileFor(['.agents/skills/quiz-curadoria/script.js']), 'legacy');
assert.equal(profileFor(['README.md']), 'documentation');
assert.equal(
  profileFor(['config/document-catalog.json']),
  'curriculum-tooling',
);
const before = {
  documents: [
    { path: 'AGENTS.md', sha256: 'anterior' },
    { path: 'docs/specs/agent-workflow-evolution.md', sha256: 'anterior' },
    { path: 'docs/README.md', sha256: 'preservado' },
  ],
};
const after = {
  documents: before.documents.map((doc) =>
    docs.includes(doc.path) ? { ...doc, sha256: 'novo' } : doc,
  ),
};
assert.doesNotThrow(() => checkDocumentationScope(docs, before, after));
assert.throws(
  () =>
    checkDocumentationScope(docs, before, {
      documents: after.documents.slice(0, 2),
    }),
  /fora do escopo/,
);
console.log('verify-selection: ok');

Module._load = originalLoad;

assert.equal(
  profileFor(['scripts/curriculum-update.cjs']),
  'curriculum-tooling',
);
assert.equal(
  profileFor(['scripts/curriculum-update.cjs', 'scripts/agent-auth.cjs']),
  'infrastructure',
);
assert.equal(
  profileFor(['scripts/curriculum-update.cjs', 'scripts/agent-cli-events.cjs']),
  'infrastructure',
);
assert.equal(
  profileFor(['scripts/curriculum-update.cjs', 'scripts/inconnu.cjs']),
  'legacy',
);

assert.equal(profileFor(['scripts/run-model-evaluation.cjs']), 'legacy');
assert.equal(
  profileFor([
    'scripts/curriculum-update.cjs',
    'tests/agents/agent-benchmark-v2.spec.cjs',
  ]),
  'legacy',
);
assert.equal(profileFor(['curriculum/active.json']), 'curriculum');
assert.equal(profileFor(['curriculum/releases/fixture.json']), 'publication');
assert.equal(
  profileFor([
    'scripts/curriculum-update.cjs',
    'scripts/run-editorial-agent.cjs',
  ]),
  'infrastructure',
);

assert.equal(profileFor(['scripts/board-update.cjs']), 'board-tooling');
for (const extra of [
  'package.json',
  'scripts/verify-local.cjs',
  'scripts/agent-cli-events.cjs',
])
  assert.equal(
    profileFor(['scripts/board-update.cjs', extra]),
    'infrastructure',
  );
assert.equal(profileFor(['scripts/board-update.cjs', 'unknown.txt']), 'legacy');

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-verify-empty-'));
try {
  fs.mkdirSync(path.join(temporary, 'scripts'));
  const verifier = path.join(temporary, 'scripts/verify-local.cjs');
  fs.copyFileSync(require.resolve('../../scripts/verify-local.cjs'), verifier);
  const git = path.join(temporary, 'git');
  fs.writeFileSync(
    git,
    `#!${process.execPath}
const args = process.argv.slice(2);
if (args[0] === 'rev-parse') console.log((args[1] === 'other' ? 'b' : 'a').repeat(40));
else if (args[0] === 'status') process.stdout.write(process.env.VERIFY_DIRTY || '');
else if (args[0] === 'ls-files') process.stdout.write(process.env.VERIFY_UNTRACKED || '');
else if (args[0] === 'diff' && args[1] === '--name-only') process.stdout.write('');
else if (args[0] === 'diff' && args[1] === '--check') console.log('diff-check: ok');
else process.exit(78);
`,
    { mode: 0o700 },
  );
  fs.writeFileSync(
    path.join(temporary, 'npm'),
    `#!${process.execPath}\nconsole.log('verificacao ampla acionada'); process.exit(77);\n`,
    { mode: 0o700 },
  );
  const invoke = (head, env = {}) =>
    spawnSync(
      process.execPath,
      [verifier, '--base-ref', 'HEAD', '--head-ref', head],
      { encoding: 'utf8', env: { PATH: temporary, ...env } },
    );
  for (const head of ['HEAD', 'WORKTREE']) {
    const result = invoke(head);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /unchanged \(0 arquivos\)/);
    assert.match(result.stdout, /diff-check: ok/);
  }
  const dirty = invoke('HEAD', { VERIFY_DIRTY: ' M scripts/verify-local.cjs' });
  assert.equal(dirty.status, 1);
  assert.match(dirty.stderr, /workspace alterado/);
  const mismatch = invoke('other');
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /workspace diverge/);
  const untracked = invoke('WORKTREE', { VERIFY_UNTRACKED: 'unknown.js\n' });
  assert.equal(untracked.status, 1);
  assert.match(untracked.stdout, /legacy \(1 arquivos\)/);
  assert.match(untracked.stdout, /verificacao ampla acionada/);
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
