const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  vm = require('node:vm');
const {
  processPlan,
  jobs,
  hash,
  render,
  id,
} = require('../../scripts/curriculum-delivery.cjs');
const {
  cached,
  select,
  sourcesFor,
} = require('../../scripts/curriculum-update.cjs');
const { verify } = require('../../scripts/curriculum-release.cjs');
const manifest = {
  schemaVersion: 1,
  academicYear: 2027,
  term: 1,
  version: 1,
  grade: 'teste',
  status: 'approved',
  approvalRef: 'fixture',
  subjects: [
    {
      id: 'historia',
      topics: [
        {
          id: 'tema',
          objective: 'objetivo',
          sourceRef: 'ref',
          source: {
            path: '/fonte-local.txt',
            version: 'fixture-v1',
            sha256: 'a'.repeat(64),
          },
          questionCount: 1,
        },
      ],
    },
  ],
};
const plan = select(manifest, []),
  job = jobs(plan)[0],
  i = job.input;
const q = {
  id: id(i, 1),
  schemaVersion: 'content-v1',
  subject: i.subject,
  contentSetId: i.contentSetId,
  topic: i.topic,
  question: 'Q?',
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 0,
  explanation: 'E',
  wrongExplanations: { 1: 'B', 2: 'C', 3: 'D' },
  skill: i.objective,
  sourceRef: { referenceId: 'ref', section: 'teste', topic: i.topic },
  version: 1,
  reviewStatus: 'draft',
};
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-2027-'));
try {
  function result(j) {
    return j.role === 'author'
      ? { questions: [q] }
      : { results: [{ id: q.id, approved: true, reason: 'fixture' }] };
  }
  function synthetic(j) {
    const events = [
      { type: 'thread.started', thread_id: j.role },
      { type: 'turn.started' },
      {
        type: 'item.completed',
        item: { type: 'agent_message', text: JSON.stringify(result(j)) },
      },
      { type: 'turn.completed' },
    ];
    fs.writeFileSync(
      path.join(temp, hash(j) + '.events'),
      events.map((v) => JSON.stringify(v)).join('\n'),
    );
    return cached(temp, j);
  }
  const delivery = processPlan(plan, synthetic);
  for (const f of fs.readdirSync(temp).filter((f) => f.endsWith('.events')))
    fs.unlinkSync(path.join(temp, f));
  assert.deepEqual(
    processPlan(plan, (j) => cached(temp, j)),
    delivery,
  );
  const index =
    '    <script defer src="js/data/content-catalog.js"></script>\n';
  const output = render(plan, manifest, delivery, index);
  for (const [f, content] of Object.entries(output)) {
    fs.mkdirSync(path.dirname(path.join(temp, f)), { recursive: true });
    fs.writeFileSync(path.join(temp, f), content);
  }
  const verifyAll = () =>
    verify(
      temp,
      Object.keys(output),
      'base',
      (_, f) => (f === 'index.html' ? index : JSON.stringify(manifest)),
      () => [],
    );
  verifyAll();
  const window = { QuestionsDataSources: { historia: { questions: [] } } };
  vm.runInNewContext(
    fs.readFileSync(
      path.join(__dirname, '../../js/data/curriculum-registry.js'),
      'utf8',
    ),
    { window },
  );
  vm.runInNewContext(Object.values(output)[0], { window });
  assert.equal(window.QuestionsDataSources.historia.questions[0].id, q.id);
  assert.equal(window.quizCurricula[0].publishedSubjects[0], 'historia');
  fs.appendFileSync(path.join(temp, 'index.html'), 'extra');
  assert.throws(verifyAll, /divergente/);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
const calls = [];
const corrected = processPlan(plan, (j) => {
  calls.push(j);
  const actor = 'fixture-' + calls.length;
  const value =
    j.role === 'author'
      ? { questions: [q] }
      : {
          results: [
            { id: q.id, approved: calls.length !== 2, reason: 'fixture' },
          ],
        };
  const key = hash(j);
  return { key, actor, value, digest: hash([key, actor, value]) };
});
assert.equal(calls.length, 6);
assert.equal(corrected.questions.length, 1);

// Dados sintéticos comprovam invalidação da fonte e retomada sem nova chamada.
const crypto = require('node:crypto');
const sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-fonte-'));
try {
  const sourceFile = path.join(sourceDir, 'trecho.txt');
  fs.writeFileSync(sourceFile, 'Trecho escolar sintético.');
  const source = {
    path: sourceFile,
    version: 'fixture-v2',
    sha256: crypto
      .createHash('sha256')
      .update(fs.readFileSync(sourceFile))
      .digest('hex'),
  };
  const topic = { ...manifest.subjects[0].topics[0], source };
  const scopedManifest = {
    ...manifest,
    subjects: [{ id: 'historia', topics: [topic] }],
  };
  const scopedPlan = select(scopedManifest, []);
  assert.equal(
    sourcesFor(scopedPlan, scopedManifest).get('tema'),
    'Trecho escolar sintético.',
  );
  assert.notEqual(
    jobs(scopedPlan)[0].input.source.sha256,
    job.input.source.sha256,
  );
  assert.ok(!JSON.stringify(scopedPlan).includes(sourceFile));
  assert.throws(
    () => sourcesFor(scopedPlan, scopedManifest, sourceDir),
    /fora do repositório/,
  );
  fs.writeFileSync(sourceFile, 'Fonte alterada.');
  assert.throws(
    () => sourcesFor(scopedPlan, scopedManifest),
    /alterada após aprovação/,
  );
  const withoutSource = {
    ...manifest,
    subjects: [{ id: 'historia', topics: [{ ...topic, source: undefined }] }],
  };
  assert.throws(() => select(withoutSource, []), /fonte local versionada/);
  const interrupted = path.join(sourceDir, hash(job) + '.events');
  fs.writeFileSync(
    interrupted,
    JSON.stringify({ type: 'thread.started', thread_id: 'interrompida' }) +
      '\n',
  );
  assert.throws(() => cached(sourceDir, job, 0), /conclusao/);
  assert.equal(fs.existsSync(interrupted), true);
  fs.unlinkSync(interrupted);
  assert.throws(() => cached(sourceDir, job, 0), /Orçamento de tempo/);
  assert.equal(fs.existsSync(interrupted), false);
  assert.throws(() => cached(sourceDir, job), /Fonte escolar ausente/);
  assert.equal(fs.existsSync(interrupted), false);
} finally {
  fs.rmSync(sourceDir, { recursive: true, force: true });
}

const mixedPlan = { ...plan, batches: [{ input: { ...i, questionCount: 2 } }] };
const q2 = { ...q, id: id(i, 2), question: 'Outra pergunta?' };
const amended = { ...q, question: 'Pergunta corrigida?' };
let mixedCalls = 0;
const mixed = processPlan(mixedPlan, (j) => {
  mixedCalls++;
  if (mixedCalls > 3) {
    if (j.role === 'author') assert.deepEqual(j.input.ids, [q.id]);
    else
      assert.deepEqual(
        j.input.questions.map((x) => x.id),
        [q.id],
      );
  }
  const value =
    j.role === 'author'
      ? { questions: mixedCalls === 1 ? [q, q2] : [amended] }
      : {
          results: j.input.questions.map((x) => ({
            id: x.id,
            approved: !(mixedCalls === 2 && x.id === q.id),
            reason: 'fixture',
          })),
        };
  const key = hash(j),
    actor = 'mixed-' + mixedCalls;
  return { key, actor, value, digest: hash([key, actor, value]) };
});
assert.equal(mixedCalls, 6);
assert.deepEqual(
  mixed.questions.map((x) => x.question),
  [amended.question, q2.question],
);

async function publicationFixture() {
  const common = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-release-'));
  const sha = 'a'.repeat(40),
    prefix = plan.contentSetId + '--' + plan.nextSubject;
  const files = [
    'index.html',
    'curriculum/releases/' + prefix + '.json',
    'js/data/curriculum/' + prefix + '.js',
  ];
  const oldFetch = global.fetch;
  let merges = 0;
  const run = (bin, args) => {
    const s = args.join(' ');
    if (bin === 'git') {
      if (s.includes('--git-common-dir')) return common;
      if (s.startsWith('merge-base')) return sha;
      if (s.startsWith('rev-parse')) return sha;
      if (s.startsWith('diff')) return files.join('\n');
      if (s.startsWith('show')) return 'teste';
      if (s.startsWith('fetch')) return '';
    }
    if (s.startsWith('pr list'))
      return s.includes('--base develop')
        ? JSON.stringify([{ state: 'MERGED', number: 1 }])
        : '[]';
    if (s.includes('--json mergeCommit'))
      return JSON.stringify({ mergeCommit: { oid: sha } });
    if (s.startsWith('pr create'))
      return 'https://github.com/dleomil/quiz/pull/999';
    if (s.includes('headRefOid,reviews'))
      return JSON.stringify({ state: 'OPEN', headRefOid: sha, reviews: [] });
    if (s.includes('--json comments'))
      return JSON.stringify({
        comments: [
          { author: { login: 'dleomil' }, body: 'Aprovo publicar ' + sha },
        ],
      });
    if (s.startsWith('pr checks')) return '';
    if (s.startsWith('pr merge')) {
      assert.ok(args.includes(sha));
      merges++;
      return '';
    }
    throw new Error('Chamada inesperada ' + s);
  };
  try {
    const requests = [];
    global.fetch = async (url, options) => {
      requests.push(url);
      assert.equal(options.redirect, 'error');
      const index = url === 'https://quiz-lilac-theta.vercel.app/index.html';
      assert.ok(
        index || url === 'https://quiz-lilac-theta.vercel.app/' + files[2],
      );
      return {
        ok: true,
        text: async () =>
          index ? '<script defer src="' + files[2] + '"></script>' : 'teste',
      };
    };
    await require('../../scripts/curriculum-release.cjs').execute({
      root: common,
      plan,
      run,
      build: () => {
        throw new Error('inferência indevida');
      },
    });
    assert.equal(merges, 1);
    assert.equal(requests.length, 2);
    assert.ok(requests.every((url) => !url.includes(sha)));
    assert.equal(
      fs.existsSync(path.join(common, 'quiz-pending-deploy.json')),
      false,
    );
  } finally {
    global.fetch = oldFetch;
    fs.rmSync(common, { recursive: true, force: true });
  }
}
async function deploymentFixture() {
  const { isDeployed } = require('../../scripts/curriculum-release.cjs');
  const oldFetch = global.fetch;
  const file = 'js/data/curriculum/2027-t1-v1--historia.js';
  let html = '<script src="https://outro.invalid/segredo"></script>',
    bytes = 'pacote';
  let urls = [];
  try {
    global.fetch = async (url) => {
      urls.push(url);
      assert.ok(url.startsWith('https://quiz-lilac-theta.vercel.app/'));
      return {
        ok: true,
        text: async () => (url.endsWith('index.html') ? html : bytes),
      };
    };
    assert.equal(await isDeployed(file, bytes), false);
    assert.equal(urls.length, 1);
    html = '<script data-src="' + file + '"></script>';
    assert.equal(await isDeployed(file, bytes), false);
    html = '<script defer src="' + file + '"></script>';
    urls = [];
    assert.equal(await isDeployed('../privado?segredo=local', bytes), false);
    assert.deepEqual(urls, ['https://quiz-lilac-theta.vercel.app/index.html']);
    assert.equal(await isDeployed(file, 'pacote divergente'), false);
    assert.equal(await isDeployed(file, bytes), true);
  } finally {
    global.fetch = oldFetch;
  }
}
async function publicationChecks() {
  await publicationFixture();
  await deploymentFixture();
}
publicationChecks().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
