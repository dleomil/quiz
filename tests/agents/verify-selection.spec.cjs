const assert = require('node:assert/strict');
const { profileFor } = require('../../scripts/verify-local.cjs');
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
    'docs/drafts/2026-t3-v2--ciencias--som-e-audicao.json',
    'docs/drafts/2026-t3-v2--ciencias--como-ouvimos.json',
    'docs/editorial/subject-runs/ciencias/c3578e09-review-only.json',
    'docs/editorial/subject-runs/ciencias/73966b93-b224-438c-b901-a12671b51719-curation.json',
    'docs/editorial/subject-runs/ciencias/73966b93-b224-438c-b901-a12671b51719-curation.json.receipt.json',
    'docs/editorial/subject-runs/ciencias/f86ff6d0-477d-4c77-878b-5a6c079ad6c3-pedagogical.json',
    'docs/editorial/subject-runs/ciencias/002ff39e-a81e-451e-9906-49e43ccd4600-linguistic.json',
    'docs/editorial/subject-runs/ciencias/f86ff6d0-477d-4c77-878b-5a6c079ad6c3-pedagogical.json.receipt.json',
    'docs/editorial/subject-runs/ciencias/002ff39e-a81e-451e-9906-49e43ccd4600-linguistic.json.receipt.json',
    'docs/harness/production-delivery-failure-log.json',
  ]),
  'science-drafts',
);
assert.equal(
  profileFor([
    'docs/drafts/2026-t3-v2--ciencias--som-e-audicao.json',
    'js/data/t3-portugues-v2-published.js',
  ]),
  'legacy',
);
assert.equal(
  profileFor([
    '.github/subject-delivery.json',
    'js/data/t3-historia-v2-published.js',
  ]),
  'subject',
);
assert.equal(profileFor(['js/app.js']), 'legacy');
assert.equal(profileFor(['scripts/nao-cadastrado.cjs']), 'legacy');
console.log('verify-selection: ok');
