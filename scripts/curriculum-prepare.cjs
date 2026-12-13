const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { selectNext } = require('./curriculum-status.cjs');
const { loadContentCatalog } = require('./validate-content.cjs');
const criteria = require('../config/editorial-criteria.json');
function prepare(manifest, catalog) {
  const selected = selectNext(manifest, catalog);
  if (selected.status !== 'pending') return selected;
  const subject = manifest.subjects.find((s) => s.id === selected.nextSubject);
  const batches = subject.topics.map((topic) => {
    const input = {
      contentSetId: selected.contentSetId,
      subject: subject.id,
      grade: manifest.grade,
      topic: topic.id,
      objective: topic.objective,
      sourceRef: topic.sourceRef,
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
if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, 'curriculum/active.json'), 'utf8'),
    );
    console.log(
      JSON.stringify(
        prepare(
          manifest,
          manifest.status === 'draft' ? [] : loadContentCatalog(root),
        ),
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { prepare };
