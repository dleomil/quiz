const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const { selectNext, localCatalog } = require('./curriculum-status.cjs');
const criteria = require('../config/editorial-criteria.json');
function readSource(file, projectRoot = path.resolve(__dirname, '..')) {
  if (typeof file !== 'string' || !path.isAbsolute(file))
    throw new Error('Informe o caminho absoluto da fonte.');
  file = fs.realpathSync(file);
  const relative = path.relative(fs.realpathSync(projectRoot), file);
  if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
    throw new Error('Mantenha a fonte escolar fora do repositório.');
  const fd = fs.openSync(file, 'r');
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw new Error('A fonte deve ser um arquivo.');
    if (stat.size > 48000)
      throw new Error('Selecione um trecho autorizado de até 48 KB.');
    const bytes = fs.readFileSync(fd);
    if (bytes.length > 48000)
      throw new Error('Selecione um trecho autorizado de até 48 KB.');
    const text = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    if (!text.trim()) throw new Error('Fonte escolar vazia.');
    return {
      path: file,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      text,
    };
  } finally {
    fs.closeSync(fd);
  }
}
function prepareSource(file, version, projectRoot) {
  if (!/\.(?:txt|md|text|utf8)$/i.test(file))
    throw new Error(
      'Este comando prepara somente texto UTF-8 (.txt ou .md). Preserve o original e forneça um trecho textual conferido; OCR não é utilizado.',
    );
  const { path: sourcePath, sha256 } = readSource(file, projectRoot);
  if (version !== undefined && (typeof version !== 'string' || !version.trim()))
    throw new Error('Informe uma versão não vazia.');
  return {
    status: 'awaiting_source_approval',
    source: {
      path: sourcePath,
      version: version?.trim() ?? 'sha256-' + sha256,
      sha256,
    },
  };
}
function prepare(manifest, catalog) {
  const selected = selectNext(manifest, catalog);
  if (selected.status !== 'pending') return selected;
  const subject = manifest.subjects.find((s) => s.id === selected.nextSubject);
  const batches = subject.topics.map((topic) => {
    if (
      !topic.source ||
      typeof topic.source.version !== 'string' ||
      !topic.source.version.trim() ||
      !/^[a-f0-9]{64}$/.test(topic.source.sha256) ||
      typeof topic.source.path !== 'string' ||
      !path.isAbsolute(topic.source.path)
    ) {
      throw new Error('Tema sem fonte local versionada e SHA-256: ' + topic.id);
    }
    const input = {
      contentSetId: selected.contentSetId,
      subject: subject.id,
      grade: manifest.grade,
      topic: topic.id,
      objective: topic.objective,
      sourceRef: topic.sourceRef,
      source: { version: topic.source.version, sha256: topic.source.sha256 },
      questionCount: topic.questionCount,
      criteria,
    };
    const inputDigest = crypto
      .createHash('sha256')
      .update(JSON.stringify(input))
      .digest('hex');
    return { inputDigest, input };
  });
  const lots = batches.reduce(
    (count, { input }) => count + Math.ceil(input.questionCount / 20),
    0,
  );
  return { ...selected, batches, plannedCalls: 3 * lots, maxCalls: 6 * lots };
}
module.exports = { prepare, prepareSource, readSource };
if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
    const args = process.argv.slice(2);
    if (args.length) {
      if (
        args[0] !== '--source' ||
        ![2, 4].includes(args.length) ||
        (args.length === 4 && args[2] !== '--version')
      )
        throw new Error('Use --source /caminho/trecho.txt [--version versao].');
      console.log(
        JSON.stringify(prepareSource(args[1], args[3], root), null, 2),
      );
      return;
    }
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, 'curriculum/active.json'), 'utf8'),
    );
    console.log(
      JSON.stringify(prepare(manifest, localCatalog(root, manifest)), null, 2),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
