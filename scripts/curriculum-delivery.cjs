const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { validateQuestion } = require('./validate-content.cjs');
const hash = (value) =>
  crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
function check(ok, msg) {
  if (!ok) throw new Error(msg);
}
const passes = ['pedagogical', 'linguistic'];
function editorialSkill(role) {
  check(
    role === 'author' || passes.includes(role),
    'Papel editorial inválido.',
  );
  const name = role === 'author' ? 'quiz-curadoria' : 'quiz-revisao-editorial';
  const bytes = fs.readFileSync(
    path.join(__dirname, '../.agents/skills', name, 'SKILL.md'),
  );
  const instructions = bytes.toString('utf8');
  check(
    Buffer.from(instructions, 'utf8').equals(bytes) &&
      instructions.startsWith(`---\nname: ${name}\n`),
    'Skill editorial inválida: ' + name,
  );
  return {
    skill: {
      name,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    },
    instructions,
  };
}
function modelFor(role) {
  const profile = fs.readFileSync(
    path.join(
      __dirname,
      '../.codex/agents',
      role === 'author' ? 'content-curator.toml' : 'pedagogical-quality.toml',
    ),
    'utf8',
  );
  return {
    model: /^model = "([^"]+)"/m.exec(profile)[1],
    effort: /^model_reasoning_effort = "([^"]+)"/m.exec(profile)[1],
  };
}
function task(role, input) {
  return {
    protocol: 3,
    role,
    ...modelFor(role),
    skill: editorialSkill(role).skill,
    input,
  };
}
function jobs(plan) {
  return plan.batches.flatMap(({ input }) =>
    Array.from({ length: Math.ceil(input.questionCount / 20) }, (_, i) =>
      task('author', {
        ...input,
        start: i * 20 + 1,
        count: Math.min(20, input.questionCount - i * 20),
      }),
    ),
  );
}
function id(input, n) {
  return [input.contentSetId, input.subject, input.topic, n].join('--');
}
function validateAuthor(job, record) {
  const input = job.input,
    qs = record.value.questions;
  check(
    Array.isArray(qs) && qs.length === input.count,
    'Cobertura incompleta.',
  );
  qs.forEach((q, i) => {
    check(
      q.id === (input.ids?.[i] ?? id(input, input.start + i)) &&
        q.schemaVersion === 'content-v1' &&
        q.reviewStatus === 'draft' &&
        q.subject === input.subject &&
        q.topic === input.topic &&
        q.contentSetId === input.contentSetId &&
        q.sourceRef?.referenceId === input.sourceRef &&
        q.skill === input.objective,
      'Questão fora do escopo.',
    );
    const errors = validateQuestion(q, input.subject);
    check(!errors.length, errors.join('\n'));
  });
  return qs;
}
function verifyReceipt(job, r) {
  check(
    job.protocol === 3 &&
      job.skill &&
      r &&
      r.key === hash(job) &&
      typeof r.actor === 'string' &&
      r.actor.trim() &&
      r.skill &&
      hash(r.skill) === hash(job.skill) &&
      r.digest === hash([r.key, r.skill, r.actor, r.value]),
    'Registro ausente ou divergente.',
  );
}
function processPlan(plan, get) {
  const questions = [],
    receipts = [];
  for (const job of jobs(plan)) {
    let authorJob = job;
    let qs = [];
    let originals = [];
    const seen = new Set();
    for (let round = 0; round < 2; round++) {
      const a = get(authorJob);
      verifyReceipt(authorJob, a);
      receipts.push(a);
      check(!seen.has(a.actor), 'Instância editorial reutilizada.');
      seen.add(a.actor);
      const edited = validateAuthor(authorJob, a);
      if (!round) originals = edited;
      qs = originals.map((q) => edited.find((e) => e.id === q.id) || q);
      const issues = [];
      for (const pass of passes) {
        const j = task(pass, {
          curriculum: {
            ...job.input,
            criteria: { [pass]: job.input.criteria[pass] },
          },
          questions: edited,
          round,
        });
        const r = get(j);
        verifyReceipt(j, r);
        receipts.push(r);
        check(!seen.has(r.actor), 'Revisões exigem instâncias independentes.');
        seen.add(r.actor);
        const results = r.value.results;
        check(
          Array.isArray(results) &&
            results.length === edited.length &&
            edited.every((q) =>
              results.some(
                (x) =>
                  x.id === q.id &&
                  typeof x.approved === 'boolean' &&
                  typeof x.reason === 'string' &&
                  x.reason.trim(),
              ),
            ),
          'Parecer sem cobertura completa.',
        );
        issues.push(...results.filter((x) => !x.approved));
      }
      if (!issues.length) break;
      check(
        round === 0,
        'Pendências após a única correção. Resultados preservados.',
      );
      const rejected = qs.filter((q) => issues.some((x) => x.id === q.id));
      authorJob = task('author', {
        ...job.input,
        count: rejected.length,
        ids: rejected.map((q) => q.id),
        previous: rejected,
        issues,
      });
    }
    questions.push(...qs.map((q) => ({ ...q, reviewStatus: 'published' })));
  }
  return { questions, receipts };
}
function render(plan, manifest, delivery, index) {
  const name = plan.contentSetId + '--' + plan.nextSubject;
  const runtime = 'js/data/curriculum/' + name + '.js';
  const meta = {
    contentSetId: plan.contentSetId,
    academicYear: manifest.academicYear,
    term: 't' + manifest.term,
    version: manifest.version,
    grade: manifest.grade,
    displayName: manifest.term + 'º trimestre de ' + manifest.academicYear,
    subject: plan.nextSubject,
  };
  const data = JSON.stringify({ meta, questions: delivery.questions }).replace(
    /</g,
    '\\u003c',
  );
  const script = 'window.registerQuizSubject(' + data + ');\n';
  const anchor = '    <script defer src="js/data/content-catalog.js';
  check(
    index.split(anchor).length === 2 && !index.includes(runtime),
    'Inclusão do acervo divergente.',
  );
  return {
    [runtime]: script,
    ['curriculum/releases/' + name + '.json']:
      JSON.stringify(delivery.receipts, null, 2) + '\n',
    'index.html': index.replace(
      anchor,
      '    <script defer src="' + runtime + '"></script>\n' + anchor,
    ),
  };
}
module.exports = {
  hash,
  check,
  task,
  editorialSkill,
  jobs,
  id,
  validateAuthor,
  verifyReceipt,
  processPlan,
  render,
};
