const assert = require('node:assert/strict');
const {
  profileFor,
  checkDocumentationScope,
} = require('../../scripts/verify-local.cjs');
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
assert.equal(profileFor([...docs, 'config/editorial-criteria.json']), 'legacy');
const skill = '.agents/skills/quiz-curadoria/SKILL.md';
assert.equal(profileFor([skill]), 'infrastructure');
assert.equal(
  profileFor([
    ...docs,
    skill,
    'scripts/curriculum-update.cjs',
    'scripts/document-catalog.cjs',
    'tests/governance/document-catalog.spec.cjs',
  ]),
  'infrastructure',
);
assert.equal(profileFor([...docs, skill, 'js/app.js']), 'legacy');
assert.equal(profileFor(['.agents/skills/quiz-curadoria/script.js']), 'legacy');
assert.equal(profileFor(['README.md']), 'documentation');
assert.equal(profileFor(['config/document-catalog.json']), 'infrastructure');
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
