const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  { execFileSync } = require('node:child_process');
const {
  hash,
  check,
  id,
  verifyReceipt,
  processPlan,
  render,
} = require('./curriculum-delivery.cjs');
const { assertEvents, analyzeEvents } = require('./agent-cli-events.cjs');
const { prepare } = require('./curriculum-prepare.cjs');
const root = path.resolve(__dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const run = (cmd, args, options = {}) =>
  (
    execFileSync(cmd, args, { cwd: root, encoding: 'utf8', ...options }) || ''
  ).trimEnd();
function catalogAt(names) {
  const sets = new Map();
  for (const name of names) {
    const m =
      /^curriculum\/releases\/(\d{4})-t([123])-v(\d+)--([a-z][a-z0-9-]*)\.json$/.exec(
        name,
      );
    if (!m) continue;
    const key = m[1] + '-t' + m[2] + '-v' + m[3];
    if (!sets.has(key))
      sets.set(key, {
        contentSetId: key,
        academicYear: +m[1],
        publicationMode: 'by-subject',
        status: 'published',
        publishedSubjects: [],
      });
    sets.get(key).publishedSubjects.push(m[4]);
  }
  return [...sets.values()];
}
function select(manifest, paths) {
  return prepare(
    manifest,
    catalogAt(paths).map((s) => ({ ...s, grade: manifest.grade })),
  );
}
function prompt(j) {
  const { role, input } = j;
  return JSON.stringify({
    task: role,
    context: input,
    instructions:
      role === 'author'
        ? 'Escreva questões originais segundo o objetivo e as regras curriculares. Se faltar informação para garantir correção, interrompa. Retorne JSON {questions:[...]}, com id, schemaVersion content-v1, contentSetId, subject, topic, skill igual ao objetivo, reviewStatus draft, version 1, sourceRef {referenceId,section,topic}, question, options (4), correctIndex, explanation e wrongExplanations indexadas. Para inglês inclua questionPt. Use os IDs na ordem fornecida.'
        : 'Avalie individualmente todos os IDs pelos critérios da passagem ' +
          role +
          '. Retorne JSON {results:[{id,approved:boolean,reason:string}]}. Reprove se faltar base para aprovar.',
    ids:
      role === 'author'
        ? (input.ids ??
          Array.from({ length: input.count }, (_, i) =>
            id(input, input.start + i),
          ))
        : undefined,
  });
}
function cached(dir, j, deadline = Infinity) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const key = hash(j),
    base = path.join(dir, key);
  if (fs.existsSync(base + '.json')) {
    const r = read(base + '.json');
    verifyReceipt(j, r);
    return r;
  }
  // Uma tentativa interrompida conserva os eventos e nunca dispara outra chamada automaticamente.
  if (!fs.existsSync(base + '.events')) {
    check(
      Date.now() < deadline,
      'Orçamento de tempo esgotado. Checkpoints preservados.',
    );
    const fd = fs.openSync(base + '.events', 'wx', 0o600);
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-editorial-'));
    try {
      run(
        'codex',
        [
          'exec',
          '--ignore-user-config',
          '--ephemeral',
          '--skip-git-repo-check',
          '--sandbox',
          'read-only',
          '--model',
          j.model,
          '-c',
          'model_reasoning_effort="' + j.effort + '"',
          '-c',
          'features.shell_tool=false',
          '-c',
          'web_search="disabled"',
          '-C',
          empty,
          '--json',
          '-',
        ],
        {
          input: prompt(j),
          stdio: ['pipe', fd, 'inherit'],
          timeout: Math.max(1, Math.min(300000, deadline - Date.now())),
        },
      );
    } finally {
      fs.closeSync(fd);
      fs.rmdirSync(empty);
    }
  }
  const events = fs.readFileSync(base + '.events', 'utf8');
  const usage = assertEvents(analyzeEvents(events));
  const rows = events
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  const actor = rows.find((e) => e.type === 'thread.started')?.thread_id;
  const raw = rows
    .filter(
      (e) => e.type === 'item.completed' && e.item?.type === 'agent_message',
    )
    .at(-1)?.item.text;
  const value = JSON.parse(raw);
  const r = { key, actor, value, usage, digest: hash([key, actor, value]) };
  verifyReceipt(j, r);
  fs.writeFileSync(base + '.tmp', JSON.stringify(r), { mode: 0o600 });
  fs.renameSync(base + '.tmp', base + '.json');
  return r;
}
async function main() {
  const manifest = read(path.join(root, 'curriculum/active.json'));
  if (manifest.status === 'draft') {
    console.log(select(manifest, []).status);
    return;
  }
  run('git', ['fetch', 'origin', 'main', 'develop']);
  check(
    hash(manifest) ===
      hash(
        JSON.parse(
          run('git', ['show', 'origin/develop:curriculum/active.json']),
        ),
      ),
    'Manifesto local diverge da develop.',
  );
  const names = run('git', [
    'ls-tree',
    '-r',
    '--name-only',
    'origin/main',
    'curriculum/releases',
  ]).split('\n');
  const common = run('git', [
    'rev-parse',
    '--path-format=absolute',
    '--git-common-dir',
  ]);
  const checkpoint = path.join(common, 'quiz-pending-deploy.json');
  let plan = select(manifest, names);
  if (fs.existsSync(checkpoint)) {
    const p = read(checkpoint);
    const releasePath =
      'curriculum/releases/' + p.contentSetId + '--' + p.nextSubject + '.json';
    if (names.includes(releasePath)) {
      plan = {
        status: 'pending',
        contentSetId: p.contentSetId,
        nextSubject: p.nextSubject,
      };
    } else
      check(
        p.contentSetId === plan.contentSetId &&
          p.nextSubject === plan.nextSubject,
        'Publicação pendente de outro ciclo.',
      );
  }
  if (plan.status !== 'pending') {
    console.log(plan.status);
    return;
  }
  check(
    [
      'portugues',
      'matematica',
      'ciencias',
      'geografia',
      'historia',
      'ingles',
    ].includes(plan.nextSubject),
    'Matéria sem suporte na interface.',
  );
  const deadline = Date.now() + 180 * 60000;
  const release = require('./curriculum-release.cjs');
  await release.execute({
    root,
    plan,
    run,
    build: () => {
      const delivered = processPlan(plan, (j) =>
        cached(path.join(common, 'quiz-editorial-cache'), j, deadline),
      );
      return render(
        plan,
        manifest,
        delivered,
        run('git', ['show', 'origin/develop:index.html']) + '\n',
      );
    },
  });
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { catalogAt, select, cached };
