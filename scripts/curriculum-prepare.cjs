const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { selectNext, localCatalog } = require('./curriculum-status.cjs');
const criteria = require('../config/editorial-criteria.json');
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
module.exports = { prepare };
if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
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
