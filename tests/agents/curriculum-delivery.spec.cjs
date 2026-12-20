const Module = require('node:module');
const originalLoad = Module._load;
Module._load = function (request, ...args) {
  if (/\/(?:agent-auth|subject-scope|subject-verification)\.cjs$/.test(request))
    throw new Error(`infraestrutura experimental bloqueada: ${request}`);
  return originalLoad.call(this, request, ...args);
};
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  vm = require('node:vm');
const {
  processPlan,
  jobs,
  editorialSkill,
  verifyReceipt,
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
const { prepareSource } = require('../../scripts/curriculum-prepare.cjs');
const { spawnSync } = require('node:child_process');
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
  return {
    key,
    skill: j.skill,
    actor,
    value,
    digest: hash([key, j.skill, actor, value]),
  };
});
assert.equal(calls.length, 6);
assert.equal(corrected.questions.length, 1);

// Dados sintéticos comprovam invalidação da fonte e retomada sem nova chamada.
const crypto = require('node:crypto');
const sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-fonte-'));
try {
  const sourceFile = path.join(sourceDir, 'trecho.txt');
  fs.writeFileSync(sourceFile, 'Trecho escolar sintético.');
  const proposed = prepareSource(sourceFile);
  const source = proposed.source;
  assert.equal(proposed.status, 'awaiting_source_approval');
  assert.equal(source.path, undefined);
  fs.copyFileSync(sourceFile, path.join(sourceDir, source.sha256 + '.txt'));
  assert.equal(
    source.sha256,
    crypto
      .createHash('sha256')
      .update(fs.readFileSync(sourceFile))
      .digest('hex'),
  );
  assert.equal(source.version, 'sha256-' + source.sha256);
  assert.deepEqual(prepareSource(sourceFile), proposed);
  assert.equal(
    prepareSource(sourceFile, 'fixture-v2').source.version,
    'fixture-v2',
  );
  assert.ok(!JSON.stringify(proposed).includes('Trecho escolar sintético.'));
  const prepared = spawnSync(
    process.execPath,
    [
      require.resolve('../../scripts/curriculum-prepare.cjs'),
      '--source',
      sourceFile,
    ],
    { encoding: 'utf8', env: { PATH: '' } },
  );
  assert.equal(prepared.status, 0, prepared.stderr);
  assert.deepEqual(JSON.parse(prepared.stdout), proposed);
  const raceFile = path.join(sourceDir, 'substituida.txt');
  fs.writeFileSync(raceFile, 'Conteúdo conferido.');
  const racePath = fs.realpathSync(raceFile);
  const statSync = fs.statSync;
  const fstatSync = fs.fstatSync;
  let replaced = false;
  const replace = () => {
    if (replaced) return;
    replaced = true;
    fs.renameSync(raceFile, raceFile + '.original');
    fs.writeFileSync(raceFile, 'Arquivo substituído.');
  };
  try {
    fs.statSync = (...args) => {
      const stat = statSync(...args);
      if (args[0] === racePath) replace();
      return stat;
    };
    fs.fstatSync = (...args) => {
      const stat = fstatSync(...args);
      replace();
      return stat;
    };
    assert.equal(
      prepareSource(raceFile).source.sha256,
      crypto.createHash('sha256').update('Conteúdo conferido.').digest('hex'),
    );
    assert.equal(replaced, true);
  } finally {
    fs.statSync = statSync;
    fs.fstatSync = fstatSync;
  }
  assert.equal(
    fs.readFileSync(sourceFile, 'utf8'),
    'Trecho escolar sintético.',
  );
  assert.throws(() => prepareSource('relativa.txt'), /absoluto/);
  assert.throws(() => prepareSource(sourceFile, ' '), /versão/);
  assert.throws(
    () => prepareSource(sourceFile, undefined, sourceDir),
    /fora do repositório/,
  );
  const link = path.join(sourceDir, 'interno.txt');
  fs.symlinkSync(require.resolve('../../package.json'), link);
  assert.throws(() => prepareSource(link), /fora do repositório/);
  const invalid = path.join(sourceDir, 'invalida.txt');
  for (const bytes of [
    Buffer.from('   '),
    Buffer.from([0xff]),
    Buffer.alloc(48001, 65),
  ]) {
    fs.writeFileSync(invalid, bytes);
    assert.throws(() => prepareSource(invalid));
  }
  assert.throws(
    () => prepareSource(path.join(sourceDir, 'material.pdf')),
    /texto UTF-8/,
  );
  fs.mkdirSync(path.join(sourceDir, 'diretorio.txt'));
  assert.throws(
    () => prepareSource(path.join(sourceDir, 'diretorio.txt')),
    /arquivo/,
  );
  const topic = { ...manifest.subjects[0].topics[0], source };
  const scopedManifest = {
    ...manifest,
    subjects: [{ id: 'historia', topics: [topic] }],
  };
  const scopedPlan = select(scopedManifest, []);
  assert.equal(
    sourcesFor(scopedPlan, scopedManifest, undefined, sourceDir).get('tema'),
    'Trecho escolar sintético.',
  );
  assert.notEqual(
    jobs(scopedPlan)[0].input.source.sha256,
    job.input.source.sha256,
  );
  assert.ok(!JSON.stringify(scopedPlan).includes(sourceFile));
  assert.throws(
    () => sourcesFor(scopedPlan, scopedManifest, sourceDir, sourceDir),
    /fora do repositório/,
  );
  fs.writeFileSync(sourceFile, 'Fonte alterada.');
  fs.copyFileSync(sourceFile, path.join(sourceDir, source.sha256 + '.txt'));
  assert.notEqual(prepareSource(sourceFile).source.version, source.version);
  assert.throws(
    () => sourcesFor(scopedPlan, scopedManifest, undefined, sourceDir),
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

const cliDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-skill-cli-'));
const originalPath = process.env.PATH;
try {
  const sourceText = '# Tema sintético\n\nFonte sintética autorizada.';
  const sourceFile = path.join(cliDir, 'fonte.md');
  fs.writeFileSync(sourceFile, sourceText);
  const source = prepareSource(sourceFile).source;
  fs.copyFileSync(sourceFile, path.join(cliDir, source.sha256 + '.txt'));
  const cliManifest = {
    ...manifest,
    subjects: [
      {
        id: 'historia',
        topics: [{ ...manifest.subjects[0].topics[0], source }],
      },
    ],
  };
  const cliPlan = select(cliManifest, []);
  assert.equal(
    sourcesFor(cliPlan, cliManifest, undefined, cliDir).get('tema'),
    sourceText,
  );
  const cache = path.join(cliDir, 'cache');
  const log = path.join(cliDir, 'calls.jsonl');
  const binary = path.join(cliDir, 'codex');
  fs.writeFileSync(
    binary,
    `#!/usr/bin/env node
const fs = require('node:fs');
const request = JSON.parse(fs.readFileSync(0, 'utf8'));
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ request, args: process.argv.slice(2) }) + '\\n');
const value = request.task === 'author'
  ? { questions: [${JSON.stringify(q)}] }
  : { results: request.context.questions.map(({ id }) => ({ id, approved: true, reason: 'fixture' })) };
for (const event of [
  { type: 'thread.started', thread_id: 'cli-' + request.task },
  { type: 'turn.started' },
  { type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(value) } },
  { type: 'turn.completed' },
]) console.log(JSON.stringify(event));
`,
    { mode: 0o700 },
  );
  process.env.PATH = cliDir + path.delimiter + originalPath;
  const sent = [];
  const delivery = processPlan(cliPlan, (j) => {
    sent.push(j);
    return cached(cache, j, Infinity, sourceText);
  });
  const index =
    '    <script defer src="js/data/content-catalog.js"></script>\n';
  const output = render(cliPlan, cliManifest, delivery, index);
  const packageDir = path.join(cliDir, 'package');
  for (const [file, bytes] of Object.entries(output)) {
    const target = path.join(packageDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
  assert.deepEqual(
    verify(
      packageDir,
      Object.keys(output),
      'base',
      (_, file) =>
        file === 'index.html' ? index : JSON.stringify(cliManifest),
      () => [],
    ),
    output,
  );
  const requests = fs
    .readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    requests.map((entry) => entry.request.task),
    ['author', 'pedagogical', 'linguistic'],
  );
  assert.equal(
    new Set(delivery.receipts.map((receipt) => receipt.actor)).size,
    3,
  );
  assert.equal(
    new Set(requests.map(({ args }) => args[args.indexOf('-C') + 1])).size,
    3,
  );
  for (const [index, { request, args }] of requests.entries()) {
    const j = sent[index];
    const { skill, instructions } = editorialSkill(j.role);
    assert.deepEqual(request.skill, skill);
    assert.equal(request.instructions, instructions);
    assert.equal(
      crypto.createHash('sha256').update(instructions).digest('hex'),
      skill.sha256,
    );
    assert.equal(request.sourceText, sourceText);
    assert.deepEqual(request.context, j.input);
    assert.deepEqual(delivery.receipts[index].skill, skill);
    assert.ok(
      args.includes('--ephemeral') &&
        args.includes('read-only') &&
        args.includes(j.model),
    );
    assert.ok(!JSON.stringify(delivery.receipts[index]).includes(sourceText));
  }
  assert.deepEqual(
    requests[1].request.context.questions,
    requests[2].request.context.questions,
  );
  assert.deepEqual(
    Object.keys(requests[1].request.context.curriculum.criteria),
    ['pedagogical'],
  );
  assert.deepEqual(
    Object.keys(requests[2].request.context.curriculum.criteria),
    ['linguistic'],
  );
  assert.equal(requests[0].request.skill.name, 'quiz-curadoria');
  assert.equal(requests[1].request.skill.name, 'quiz-revisao-editorial');
  assert.deepEqual(
    processPlan(cliPlan, (j) => cached(cache, j)),
    delivery,
  );
  assert.equal(fs.readFileSync(log, 'utf8').trim().split('\n').length, 3);

  const current = sent[0];
  const fingerprint = { ...current.skill, sha256: 'b'.repeat(64) };
  const stale = { ...current, skill: fingerprint };
  const changedReceipt = { ...delivery.receipts[0], skill: fingerprint };
  changedReceipt.digest = hash([
    changedReceipt.key,
    changedReceipt.skill,
    changedReceipt.actor,
    changedReceipt.value,
  ]);
  assert.throws(
    () => verifyReceipt(current, changedReceipt),
    /Registro ausente ou divergente/,
  );
  assert.throws(
    () => cached(cache, stale, Infinity, sourceText),
    /Skill editorial alterada/,
  );

  // A chave anterior e a reserva de outra versão não permitem repetir uma tentativa interrompida.
  const pendingCache = path.join(cliDir, 'pending');
  fs.mkdirSync(pendingCache);
  const { role, model, effort, input } = current;
  const previous = hash({ protocol: 2, role, model, effort, input });
  const pendingEvent = JSON.stringify({
    type: 'thread.started',
    thread_id: 'interrompido',
  });
  fs.writeFileSync(path.join(pendingCache, previous + '.events'), pendingEvent);
  assert.throws(
    () => cached(pendingCache, current, Infinity, sourceText),
    /Tentativa editorial anterior sem conclusão/,
  );
  assert.equal(
    fs.readFileSync(path.join(pendingCache, previous + '.events'), 'utf8'),
    pendingEvent,
  );
  const oldSkillKey = hash(stale);
  const olderSkillCache = path.join(cliDir, 'older-skill');
  fs.mkdirSync(olderSkillCache);
  fs.writeFileSync(
    path.join(olderSkillCache, previous + '.attempt'),
    oldSkillKey,
  );
  fs.writeFileSync(
    path.join(olderSkillCache, oldSkillKey + '.events'),
    pendingEvent,
  );
  assert.throws(
    () => cached(olderSkillCache, current, Infinity, sourceText),
    /Tentativa editorial anterior sem conclusão/,
  );
  assert.equal(
    fs.existsSync(path.join(olderSkillCache, hash(current) + '.events')),
    false,
  );
  assert.equal(fs.readFileSync(log, 'utf8').trim().split('\n').length, 3);
  const completedPriorEvents = [
    { type: 'thread.started', thread_id: 'anterior' },
    { type: 'turn.started' },
    {
      type: 'item.completed',
      item: { type: 'agent_message', text: JSON.stringify({ questions: [q] }) },
    },
    { type: 'turn.completed' },
  ]
    .map((event) => JSON.stringify(event))
    .join('\n');
  fs.writeFileSync(
    path.join(olderSkillCache, oldSkillKey + '.events'),
    completedPriorEvents,
  );
  const newerReceipt = cached(olderSkillCache, current, Infinity, sourceText);
  assert.deepEqual(newerReceipt.skill, current.skill);
  assert.equal(
    fs.readFileSync(
      path.join(olderSkillCache, oldSkillKey + '.events'),
      'utf8',
    ),
    completedPriorEvents,
  );
  assert.deepEqual(cached(olderSkillCache, current), newerReceipt);
  assert.equal(fs.readFileSync(log, 'utf8').trim().split('\n').length, 4);
  assert.throws(
    () =>
      processPlan(cliPlan, (j) => {
        const receipt = delivery.receipts.find((r) => r.key === hash(j));
        const actor = 'mesma-instancia';
        return {
          ...receipt,
          actor,
          digest: hash([receipt.key, receipt.skill, actor, receipt.value]),
        };
      }),
    /instâncias independentes/,
  );
} finally {
  process.env.PATH = originalPath;
  fs.rmSync(cliDir, { recursive: true, force: true });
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
  return {
    key,
    skill: j.skill,
    actor,
    value,
    digest: hash([key, j.skill, actor, value]),
  };
});
assert.equal(mixedCalls, 6);
assert.deepEqual(
  mixed.questions.map((x) => x.question),
  [amended.question, q2.question],
);

async function publicationFixture() {
  const release = require('../../scripts/curriculum-release.cjs');
  const sha = 'a'.repeat(40),
    other = 'b'.repeat(40),
    prefix = plan.contentSetId + '--' + plan.nextSubject;
  const files = [
    'index.html',
    'curriculum/releases/' + prefix + '.json',
    'js/data/curriculum/' + prefix + '.js',
  ];
  const branch = 'feature/' + plan.contentSetId + '-' + plan.nextSubject;
  const noModel = () => {
    throw new Error('inferência indevida');
  };
  // Cada cenario descreve o estado remoto; a rotina nunca chama modelos.
  async function scenario(o = {}) {
    const common = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-release-'));
    const calls = [];
    let views = 0;
    const states = o.states || [
      { state: 'OPEN', headRefOid: sha, reviews: [], comments: [approve(sha)] },
    ];
    const run = (bin, args) => {
      const s = args.join(' ');
      calls.push(bin + ' ' + s);
      if (bin === 'git') {
        if (s.includes('--git-common-dir')) return common;
        if (s.startsWith('ls-remote'))
          return o.develop ? 'x refs/heads/develop' : '';
        if (s.startsWith('status')) return o.dirty || '';
        if (s.startsWith('branch --show-current')) return 'main';
        if (s === 'rev-parse HEAD') return o.localHead || sha;
        if (s.startsWith('rev-parse')) return o.branchHead || sha;
        if (s.startsWith('merge-base')) return '';
        if (s.startsWith('diff')) return (o.delta || files).join('\n');
        if (s.startsWith('show')) return 'teste';
        if (s.startsWith('fetch')) return '';
        if (s.startsWith('ls-tree')) return '';
      }
      if (bin === 'node' && s.includes('integrate-main.cjs')) return '';
      if (s.startsWith('pr list'))
        return JSON.stringify(
          o.prs || [
            {
              number: 9,
              state: 'OPEN',
              headRefOid: sha,
              url: 'https://github.com/dleomil/quiz/pull/9',
            },
          ],
        );
      if (s.startsWith('pr view'))
        return JSON.stringify(states[Math.min(views++, states.length - 1)]);
      if (s.startsWith('pr checks')) return '';
      throw new Error('Chamada inesperada ' + bin + ' ' + s);
    };
    const oldFetch = global.fetch;
    global.fetch = async (url) => ({
      ok: true,
      text: async () =>
        url.endsWith('index.html')
          ? '<script defer src="' + files[2] + '"></script>'
          : 'teste',
    });
    const pending = path.join(common, 'quiz-pending-deploy.json');
    if (o.pendingBefore)
      fs.writeFileSync(
        pending,
        JSON.stringify({ file: files[2], headSha: sha, prefix }),
      );
    try {
      let error = null;
      try {
        await release.execute({
          root: common,
          plan,
          run,
          build: noModel,
          pause: async () => {},
        });
      } catch (e) {
        error = e;
      }
      return {
        calls,
        error,
        pending: fs.existsSync(pending),
        integrations: calls.filter((c) => c.includes('integrate-main.cjs')),
      };
    } finally {
      global.fetch = oldFetch;
      fs.rmSync(common, { recursive: true, force: true });
    }
  }
  const approve = (target) => ({
    author: { login: 'dleomil' },
    body: 'Aprovo publicar ' + target,
  });
  const merged = {
    state: 'MERGED',
    headRefOid: sha,
    reviews: [],
    comments: [],
  };

  // Aprovacao para o SHA final: integra por fast-forward e confirma o deploy.
  let r = await scenario();
  assert.equal(r.error, null);
  assert.equal(r.integrations.length, 1);
  assert.ok(
    r.integrations[0].endsWith('integrate-main.cjs 9 --confirm ' + sha),
  );
  assert.ok(r.calls.some((c) => c.startsWith('gh pr checks 9 --required')));
  assert.ok(!r.calls.some((c) => c.includes('pr merge')));
  assert.ok(
    !r.calls.some(
      (c) => c.includes('develop') && !c.startsWith('git ls-remote'),
    ),
  );
  assert.equal(r.pending, false);

  // Aprovacao pendente: aguarda sem integrar e segue quando o aceite chega.
  r = await scenario({
    states: [
      { state: 'OPEN', headRefOid: sha, reviews: [], comments: [] },
      { state: 'OPEN', headRefOid: sha, reviews: [], comments: [approve(sha)] },
    ],
  });
  assert.equal(r.error, null);
  assert.equal(r.integrations.length, 1);

  // Aceite de um SHA anterior nao vale; o novo head exige nova aprovacao.
  r = await scenario({
    states: [
      {
        state: 'OPEN',
        headRefOid: sha,
        reviews: [],
        comments: [approve(other)],
      },
      {
        state: 'OPEN',
        headRefOid: other,
        reviews: [],
        comments: [approve(sha)],
      },
    ],
  });
  assert.match(r.error.message, /candidato mudou.*nova aprovação/);
  assert.equal(r.integrations.length, 0);

  // Manifesto ainda dependente de develop: bloqueia antes de qualquer chamada.
  r = await scenario({ develop: true });
  assert.match(r.error.message, /develop ainda existe/);
  assert.ok(!r.calls.some((c) => c.startsWith('gh ')));

  // Checkout alterado ou fora da main: bloqueia antes de gastar tokens.
  r = await scenario({ prs: [], dirty: ' M index.html' });
  assert.match(r.error.message, /Checkout alterado/);
  r = await scenario({ prs: [], localHead: other });
  assert.match(r.error.message, /cópia atualizada da main/);
  assert.ok(!r.calls.some((c) => c.includes('switch')));

  // Alteracoes incidentais e PR encerrado sao recusados.
  r = await scenario({ delta: [...files, 'README.md'] });
  assert.match(r.error.message, /alterações incidentais/);
  assert.equal(r.pending, false);
  r = await scenario({
    states: [{ state: 'CLOSED', headRefOid: sha, reviews: [], comments: [] }],
  });
  assert.match(r.error.message, /encerrado/);
  assert.equal(r.integrations.length, 0);

  // Falha parcial: integrado, deploy pendente; a retomada confirma sem integrar de novo.
  r = await scenario({
    prs: [{ number: 9, state: 'MERGED', headRefOid: sha, url: 'u' }],
    pendingBefore: true,
  });
  assert.equal(r.error, null);
  assert.equal(r.integrations.length, 0);
  assert.equal(r.pending, false);
  r = await scenario({
    prs: [{ number: 9, state: 'MERGED', headRefOid: sha, url: 'u' }],
  });
  assert.match(r.error.message, /sem checkpoint/);
  r = await scenario({
    states: [{ ...merged, headRefOid: other }],
  });
  assert.match(r.error.message, /SHA diferente do aprovado/);

  // Regras da aprovacao por SHA.
  const base = { state: 'OPEN', headRefOid: sha, reviews: [], comments: [] };
  const review = (state, oid, login = 'dleomil') => ({
    author: { login },
    state,
    commit: { oid },
  });
  assert.equal(release.approvalFor(base, sha), 'pending');
  assert.equal(release.approvalFor(base, other), 'changed');
  assert.equal(
    release.approvalFor({ ...base, reviews: [review('APPROVED', sha)] }, sha),
    'approved',
  );
  assert.equal(
    release.approvalFor({ ...base, reviews: [review('APPROVED', other)] }, sha),
    'pending',
  );
  assert.equal(
    release.approvalFor(
      { ...base, reviews: [review('APPROVED', sha, 'outra-pessoa')] },
      sha,
    ),
    'pending',
  );
  assert.equal(
    release.approvalFor(
      {
        ...base,
        reviews: [review('APPROVED', sha), review('CHANGES_REQUESTED', sha)],
      },
      sha,
    ),
    'changes-requested',
  );
  assert.equal(
    release.approvalFor(
      {
        ...base,
        comments: [
          { author: { login: 'outra-pessoa' }, body: 'Aprovo publicar ' + sha },
        ],
      },
      sha,
    ),
    'pending',
  );
  assert.equal(branch.startsWith('feature/'), true);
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

process.once('exit', () => {
  Module._load = originalLoad;
});
