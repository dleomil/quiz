const assert = require('node:assert/strict');
const {
  reconcileReviews,
} = require('../../scripts/reconcile-editorial-reviews.cjs');
const {
  digest,
  reviewProjection,
  packageHash,
  validateReviews,
  validateApproval,
} = require('../../scripts/content-delivery.cjs');
const { evidenceFor } = require('../helpers/content-delivery-fixtures.cjs');
const policy = require('../../config/content-delivery-policy.json');
const questions =
  require('../../scripts/create-t3-ingles-present-continuous.cjs')
    .buildQuestions()
    .slice(0, 2);
const options = { policy, allowTestEvidence: true };
const clone = (value) => JSON.parse(JSON.stringify(value));
function fixture() {
  const result = evidenceFor(questions);
  for (const scenario of Object.values(result.documents)) {
    scenario.execution.questionSha256s = {
      [scenario.input.proposal.id]: digest(scenario.input.proposal),
    };
  }
  return result;
}
function reconcile(current, { record, documents }) {
  return reconcileReviews(current, record, (file) => documents[file], options);
}
const changed = clone(questions);
changed[1].explanation += ' Outra explicacao.';
const original = fixture();
const snapshot = clone(original);
const result = reconcile(changed, original);
assert.deepEqual(original, snapshot);
assert.deepEqual(result.record.reviews, original.record.reviews.slice(0, 2));
assert.deepEqual(
  result.pending,
  ['pedagogical', 'linguistic'].map((pass) => ({
    questionId: questions[1].id,
    pass,
  })),
);
assert.equal(result.record.sourceSha256, packageHash(changed));
assert.equal(result.record.approval, undefined);
assert.ok(
  validateApproval(changed, original.record, policy, () => original.comment)
    .length,
);
assert.deepEqual(
  reconcile(questions, original).record.approval,
  original.record.approval,
);
assert.deepEqual(
  reconcile(changed, { ...original, record: result.record }),
  result,
);
for (const mutate of [
  (s) => {
    s.output.findings = [{ description: 'pendencia' }];
  },
  (s) => {
    s.output.doubts = ['duvida'];
  },
  (s) => {
    s.output.decision = 'changes_requested';
  },
  (s) => {
    s.execution.questionSha256s[questions[0].id] = '0'.repeat(64);
  },
  (s) => {
    s.input.proposal.explanation += ' divergente';
  },
  (s) => {
    s.execution.testOnly = false;
    s.execution.agent = 'outro';
  },
]) {
  const input = fixture();
  mutate(input.documents[input.record.reviews[0].evidencePath]);
  assert.equal(reconcile(questions, input).pending.length, 2);
}
const missing = fixture();
delete missing.documents[missing.record.reviews[0].evidencePath];
assert.equal(reconcile(questions, missing).pending.length, 2);
const metadata = clone(questions);
metadata[0].topicName = 'Nome de exibicao atualizado';
const metadataResult = reconcile(metadata, fixture());
assert.deepEqual(metadataResult.pending, []);
assert.equal(metadataResult.record.sourceSha256, packageHash(metadata));
assert.equal(metadataResult.record.approval, undefined);
const singleHash = fixture();
for (const scenario of Object.values(singleHash.documents)) {
  scenario.execution.questionSha256 = digest(scenario.input.proposal);
  delete scenario.execution.questionSha256s;
}
assert.equal(reconcile(changed, singleHash).record.reviews.length, 2);
const incomplete = fixture();
incomplete.record.reviews.shift();
assert.equal(reconcile(questions, incomplete).pending.length, 2);
const duplicate = fixture();
duplicate.record.reviews.push(clone(duplicate.record.reviews[0]));
assert.equal(reconcile(questions, duplicate).pending.length, 2);
const removed = reconcile(questions.slice(0, 1), fixture());
assert.equal(removed.record.reviews.length, 2);
assert.deepEqual(removed.pending, []);
const updated = evidenceFor(changed);
for (const entry of result.pending) {
  result.record.reviews.push(
    updated.record.reviews.find(
      (review) =>
        review.questionId === entry.questionId && review.pass === entry.pass,
    ),
  );
}
assert.deepEqual(
  validateReviews(
    changed,
    result.record,
    (file) =>
      file.includes(questions[1].id)
        ? updated.documents[file]
        : original.documents[file],
    options,
  ),
  [],
);
const legacy = evidenceFor(questions);
assert.equal(reconcile(changed, legacy).pending.length, 4);
const block = fixture();
for (const pass of ['pedagogical', 'linguistic']) {
  const entries = block.record.reviews.filter((entry) => entry.pass === pass);
  const scenario = block.documents[entries[0].evidencePath];
  delete scenario.input.proposal;
  scenario.input.proposals = questions.map(reviewProjection);
  scenario.output.results = questions.map((question) => ({
    questionId: question.id,
    decision: 'approved',
    findings: [],
    doubts: [],
    checks: Object.fromEntries(
      ['question', 'options', 'answer', 'explanation', 'wrongExplanations'].map(
        (field) => [field, 'Verified in the synthetic fixture.'],
      ),
    ),
  }));
  scenario.execution.questionSha256s = Object.fromEntries(
    questions.map((q) => [q.id, digest(reviewProjection(q))]),
  );
  for (const entry of entries) entry.evidencePath = entries[0].evidencePath;
}
assert.deepEqual(
  validateReviews(
    questions,
    block.record,
    (file) => block.documents[file],
    options,
  ),
  [],
);
assert.equal(reconcile(changed, block).record.reviews.length, 2);
block.documents[block.record.reviews[0].evidencePath].output.doubts = [
  'pendencia do bloco',
];
assert.equal(reconcile(questions, block).pending.length, 4);
assert.throws(() => reconcile([], original), /vazio/);
assert.throws(
  () => reconcile([questions[0], questions[0]], original),
  /lote valido/,
);
console.log('editorial-reconciliation: ok');
