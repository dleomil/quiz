const fs = require('node:fs');
const path = require('node:path');
function localCatalog(root, manifest) {
  if (manifest.status === 'draft') return [];
  const dir = path.join(root, 'curriculum/releases');
  const paths = fs.existsSync(dir)
    ? fs.readdirSync(dir).map((f) => 'curriculum/releases/' + f)
    : [];
  return require('./curriculum-update.cjs')
    .catalogAt(paths)
    .map((s) => ({ ...s, grade: manifest.grade }));
}

function requireValue(value, message) {
  if (!value) throw new Error(message);
}
const slug = (value) =>
  typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
const nonempty = (value) =>
  typeof value === 'string' && value.trim().length > 0;
function selectNext(manifest, catalog) {
  const {
    schemaVersion,
    academicYear,
    term,
    version,
    grade,
    subjects,
    status,
    approvalRef,
  } = manifest;
  requireValue(
    schemaVersion === 1 &&
      Number.isSafeInteger(academicYear) &&
      academicYear >= 2027 &&
      [1, 2, 3].includes(term) &&
      Number.isSafeInteger(version) &&
      version > 0,
    'Ciclo escolar inválido ou encerrado.',
  );
  requireValue(
    ['draft', 'approved'].includes(status) && Array.isArray(subjects),
    'Manifesto curricular inválido.',
  );
  const contentSetId = academicYear + '-t' + term + '-v' + version;
  const result = { contentSetId, nextSubject: null };
  const ids = new Set();
  for (const subject of subjects) {
    requireValue(
      slug(subject.id) && !ids.has(subject.id) && Array.isArray(subject.topics),
      'Matéria inválida ou repetida.',
    );
    ids.add(subject.id);
    const topics = new Set();
    for (const topic of subject.topics) {
      requireValue(
        slug(topic.id) &&
          !topics.has(topic.id) &&
          nonempty(topic.objective) &&
          nonempty(topic.sourceRef) &&
          Number.isSafeInteger(topic.questionCount) &&
          topic.questionCount > 0,
        'Tema sem objetivo, referência, quantidade ou ID único.',
      );
      topics.add(topic.id);
    }
    if (status === 'approved')
      requireValue(topics.size, 'Matéria aprovada sem temas.');
  }
  if (status === 'draft') return { ...result, status: 'awaiting_curriculum' };
  requireValue(
    nonempty(grade) && nonempty(approvalRef) && subjects.length,
    'Manifesto aprovado sem série, referência de aprovação ou matérias.',
  );
  const matches = catalog.filter((set) => set.contentSetId === contentSetId);
  requireValue(matches.length <= 1, 'Acervo duplicado no catálogo.');
  const entry = matches[0];
  const published = new Set();
  if (entry) {
    requireValue(
      entry.grade === grade &&
        entry.academicYear === academicYear &&
        entry.publicationMode === 'by-subject' &&
        ['published', 'draft'].includes(entry.status) &&
        Array.isArray(entry.publishedSubjects),
      'Catálogo incompatível com o manifesto.',
    );
    for (const id of entry.publishedSubjects) {
      requireValue(
        entry.status === 'published' && ids.has(id) && !published.has(id),
        'Publicação incompatível com o manifesto.',
      );
      published.add(id);
    }
  }
  const next = subjects.find((subject) => !published.has(subject.id));
  return next
    ? {
        ...result,
        status: 'pending',
        nextSubject: next.id,
        topics: next.topics.length,
        questions: next.topics.reduce((n, t) => n + t.questionCount, 0),
      }
    : { ...result, status: 'complete' };
}

function run() {
  const root = path.resolve(__dirname, '..');
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, 'curriculum/active.json'), 'utf8'),
  );
  const catalog = localCatalog(root, manifest);
  console.log(JSON.stringify(selectNext(manifest, catalog)));
}
module.exports = { selectNext, localCatalog };
if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
