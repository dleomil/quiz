const assert = require('node:assert/strict');
const {
  validateBranchPolicy,
} = require('../../scripts/validate-branch-policy.cjs');

function expectValid(headRef, baseRef) {
  assert.deepStrictEqual(validateBranchPolicy(headRef, baseRef), []);
}

function expectInvalid(headRef, baseRef, expectedText) {
  const errors = validateBranchPolicy(headRef, baseRef);
  assert.strictEqual(errors.length, 1);
  assert.ok(errors[0].includes(expectedText), errors[0]);
}

function run() {
  [
    'feature/nova-funcionalidade',
    'fix/corrigir-fluxo',
    'chore/ajustar-ferramenta',
    'docs/atualizar-guia',
    'refactor/separar-modulo',
    'hotfix/correcao-urgente',
  ].forEach((headRef) => expectValid(headRef, 'main'));

  // main e a unica base; develop e release/* deixaram de existir no fluxo.
  expectInvalid('develop', 'main', 'feature/*');
  expectInvalid('release/promocao', 'main', 'feature/*');
  expectInvalid('feat/atalho-invalido', 'main', 'feature/*');
  expectInvalid('main', 'main', 'feature/*');
  expectInvalid('feature/', 'main', 'feature/*');
  expectInvalid('feature/teste', 'develop', 'Destino invalido');
  expectInvalid('feature/teste', 'staging', 'Destino invalido');
  expectInvalid('', 'main', 'obrigatorios');

  process.stdout.write('branch-policy-validator: ok\n');
}

run();
