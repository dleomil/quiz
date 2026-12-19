const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (request, ...args) {
  if (/\/(?:agent-auth|subject-scope|subject-verification)\.cjs$/.test(request))
    throw new Error(`infraestrutura experimental bloqueada: ${request}`);
  return originalLoad.call(this, request, ...args);
};
const assert = require('node:assert/strict');
const { selectNext } = require('../../scripts/curriculum-status.cjs');
const draft = {
  schemaVersion: 1,
  academicYear: 2027,
  term: 1,
  version: 1,
  status: 'draft',
  subjects: [],
  grade: null,
  approvalRef: null,
};
assert.equal(selectNext(draft, []).status, 'awaiting_curriculum');
assert.throws(
  () => selectNext({ ...draft, academicYear: 2026 }, []),
  /encerrado/,
);
const topics = [
  {
    id: 'tema',
    objective: 'Objetivo fictício',
    sourceRef: 'fonte-sintetica',
    source: {
      path: '/fonte-local.txt',
      version: 'fixture-v1',
      sha256: 'a'.repeat(64),
    },
    questionCount: 20,
  },
];
const approved = {
  ...draft,
  status: 'approved',
  grade: 'serie-ficticia',
  approvalRef: 'fixture',
  subjects: ['ciencias', 'historia'].map((id) => ({ id, topics })),
};
const first = selectNext(approved, []);
assert.equal(first.questions, 20);
assert.equal(first.nextSubject, 'ciencias');
const catalog = [
  {
    contentSetId: first.contentSetId,
    academicYear: 2027,
    grade: approved.grade,
    publicationMode: 'by-subject',
    status: 'published',
    publishedSubjects: ['ciencias'],
  },
];
assert.equal(selectNext(approved, catalog).nextSubject, 'historia');
assert.throws(() => selectNext({ ...approved, approvalRef: null }, []));
catalog[0].publishedSubjects.push('historia');
assert.equal(selectNext(approved, catalog).status, 'complete');
catalog[0].publishedSubjects.push('indevida');
assert.throws(() => selectNext(approved, catalog));
const { prepare } = require('../../scripts/curriculum-prepare.cjs');
assert.deepEqual(prepare(draft, []), selectNext(draft, []));
const plan = prepare(approved, []);
assert.equal(plan.plannedCalls, 3);
assert.equal(plan.maxCalls, 6);
assert.equal(plan.batches[0].input.subject, 'ciencias');
assert.notEqual(
  plan.batches[0].inputDigest,
  prepare({ ...approved, grade: 'outra-serie' }, []).batches[0].inputDigest,
);

Module._load = originalLoad;
