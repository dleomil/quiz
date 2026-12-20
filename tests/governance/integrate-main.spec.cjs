const assert = require('node:assert/strict');
const { integrate, parseArgs } = require('../../scripts/integrate-main.cjs');

const HEAD = 'a'.repeat(40);

function harness(overrides = {}) {
  const calls = [];
  let views = 0;
  const pr = {
    number: 7,
    state: 'OPEN',
    isDraft: false,
    baseRefName: 'main',
    headRefName: 'feature/fluxo',
    headRefOid: HEAD,
    ...overrides.pr,
  };
  const checks = overrides.checks || [
    { name: 'pr-governance', state: 'SUCCESS' },
    { name: 'codeql-actions', state: 'SUCCESS' },
  ];
  const run = (command, args) => {
    calls.push([command, ...args].join(' '));
    if (command === 'gh' && args[1] === 'view') {
      views += 1;
      const merged = calls.some((c) => c.startsWith('git push'));
      return JSON.stringify(
        merged && views > (overrides.mergeAfterViews || 1)
          ? { ...pr, state: 'MERGED' }
          : pr,
      );
    }
    if (command === 'gh' && args[1] === 'checks') return JSON.stringify(checks);
    if (command === 'git' && args[0] === 'rev-parse')
      return overrides.localHead || HEAD;
    return '';
  };
  const logs = [];
  const options = {
    pr: '7',
    run,
    isAncestor: () => overrides.ancestor ?? true,
    signatures: () =>
      overrides.signatures || { applies: true, commits: [HEAD], errors: [] },
    log: (line) => logs.push(line),
    sleep: () => {},
  };
  return { calls, logs, options };
}

const pushes = (calls) => calls.filter((c) => c.startsWith('git push'));

// Verificacao sem confirmacao nao envia nada.
{
  const { calls, logs, options } = harness();
  assert.deepEqual(integrate(options), { integrated: false, head: HEAD });
  assert.equal(pushes(calls).length, 0);
  assert.match(logs.at(-1), new RegExp(`--confirm ${HEAD}`));
}

// Confirmacao do SHA exato envia por fast-forward sem forca.
{
  const { calls, options } = harness({ mergeAfterViews: 2 });
  assert.deepEqual(integrate({ ...options, confirm: HEAD }), {
    integrated: true,
    head: HEAD,
  });
  assert.deepEqual(pushes(calls), [`git push origin ${HEAD}:refs/heads/main`]);
}

const rejects = (overrides, pattern, confirm = HEAD) => {
  const { calls, options } = harness(overrides);
  assert.throws(() => integrate({ ...options, confirm }), pattern);
  assert.equal(pushes(calls).length, 0, String(pattern));
};

rejects({}, /diverge do head/, 'b'.repeat(40));
rejects({ pr: { state: 'CLOSED' } }, /nao esta aberto/);
rejects({ pr: { isDraft: true } }, /rascunho/);
rejects({ pr: { baseRefName: 'develop' } }, /base main/);
rejects({ pr: { headRefName: 'develop' } }, /fluxo de transicao/);
rejects({ pr: { headRefName: 'feat/x' } }, /nao pode abrir PR/);
rejects({ localHead: 'c'.repeat(40) }, /head local diverge/);
rejects({ ancestor: false }, /atualize a branch com main/);
rejects(
  {
    signatures: {
      applies: true,
      commits: [],
      errors: ['x: commit sem assinatura'],
    },
  },
  /commit sem assinatura/,
);
rejects(
  { checks: [{ name: 'pr-governance', state: 'PENDING' }] },
  /pr-governance=PENDING/,
);
rejects({ checks: [] }, /sem checks obrigatorios/);

// Push aceito sem o PR aparecer como integrado e erro visivel.
{
  const { options } = harness({ mergeAfterViews: 99 });
  assert.throws(
    () => integrate({ ...options, confirm: HEAD }),
    /ainda aparece como OPEN/,
  );
}

assert.deepEqual(parseArgs(['12']), { pr: '12', confirm: null });
assert.deepEqual(parseArgs(['12', '--confirm', HEAD]), {
  pr: '12',
  confirm: HEAD,
});
assert.throws(() => parseArgs(['12', '--confirm', 'abc']), /uso/);
assert.throws(() => parseArgs(['12', '--force']), /uso/);
assert.throws(() => parseArgs([]), /uso/);

process.stdout.write('integrate-main: ok\n');
