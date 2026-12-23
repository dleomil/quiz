const assert = require('node:assert/strict');
const {
  resolveSyncRequirement,
  validateBranchSync,
} = require('../../scripts/validate-branch-sync.cjs');

function run() {
  assert.deepStrictEqual(
    resolveSyncRequirement('feature/quiz', 'main', 'feature-sha'),
    {
      ancestor: 'origin/main',
      descendant: 'feature-sha',
      operation: 'integracao feature/quiz -> main',
    },
  );
  assert.deepStrictEqual(
    validateBranchSync('feature/quiz', 'main', 'feature-sha', () => true),
    [],
  );
  assert.ok(
    validateBranchSync('fix/quiz', 'main', 'fix-sha', () => false)[0].includes(
      'integracao fix/quiz -> main bloqueada',
    ),
  );
  assert.ok(
    validateBranchSync(
      'hotfix/quiz',
      'main',
      'hotfix-sha',
      () => false,
    )[0].includes('integracao hotfix/quiz -> main bloqueada'),
  );

  // Sem reconciliacao: nenhuma outra base tem requisito de ancestralidade.
  assert.equal(
    resolveSyncRequirement('chore/reconcile-main-develop', 'develop', 'sha'),
    null,
  );
  assert.ok(
    validateBranchSync('', 'main', 'abc123', () => true)[0].includes('head'),
  );

  process.stdout.write('branch-sync-validator: ok\n');
}

run();
