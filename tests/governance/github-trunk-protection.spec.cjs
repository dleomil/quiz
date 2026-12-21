const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../config', file), 'utf8'),
  );

// Estado-alvo de main apos a virada trunk-based. So rebase fica permitido:
// o GitHub nao assina rebases e a assinatura obrigatoria bloqueia o botao,
// restando o fast-forward do commit SSH do PR.
const ruleset = read('github-repository-rulesets/trunk-main.json');
assert.equal(ruleset.enforcement, 'active');
assert.deepEqual(ruleset.conditions.ref_name, {
  include: ['refs/heads/main'],
  exclude: [],
});
assert.deepEqual(ruleset.bypass_actors, []);
assert.equal(ruleset.rules.length, 1);
assert.equal(ruleset.rules[0].type, 'pull_request');
assert.deepEqual(ruleset.rules[0].parameters.allowed_merge_methods, ['rebase']);
assert.equal(
  ruleset.rules[0].parameters.required_review_thread_resolution,
  true,
);

const protection = read('github-branch-protection/main-trunk.json');
// Checks presos ao GitHub Actions (app 15368): outro app nao satisfaz o gate.
assert.deepEqual(protection.required_status_checks, {
  strict: true,
  checks: [
    'pr-governance',
    'dependency-review',
    'codeql-javascript',
    'codeql-actions',
  ].map((context) => ({ context, app_id: 15368 })),
});
assert.equal(protection.enforce_admins, true);
assert.equal(protection.required_linear_history, true);
assert.equal(protection.required_signatures, true);
assert.equal(protection.allow_force_pushes, false);
assert.equal(protection.allow_deletions, false);
assert.equal(protection.required_conversation_resolution, true);

process.stdout.write('github-trunk-protection: ok\n');
