const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const dir = __dirname;
const source = JSON.parse(fs.readFileSync(path.join(dir, 'pilot-package-review-08.json')));
const replacements = {
  'T3F-PT-JEJI-006': ['jeito', 'jiló', 'jejum'],
  'T3F-PT-JEJI-015': ['sujeira', 'jiló', 'laje'],
  'T3F-PT-JEJI-018': ['cerejeira', 'jegue', 'jejum'],
};
const questions = source.questions.map((original) => {
  const correctWords = replacements[original.id];
  if (!correctWords) return original;
  const flip = (word) => {
    const index = word.search(/j(?=[ei])/i);
    if (index < 0) throw new Error(`Palavra sem JE/JI: ${word}`);
    return word.slice(0, index) + 'g' + word.slice(index + 1);
  };
  const options = Array(4);
  const wrongExplanations = {};
  const correctIndex = original.correctIndex;
  options[correctIndex] = correctWords.join(', ');
  correctWords.forEach((word, changedIndex) => {
    const words = [...correctWords];
    words[changedIndex] = flip(word);
    const optionIndex = [0, 1, 2, 3].find((i) => i !== correctIndex && !options[i]);
    options[optionIndex] = words.join(', ');
    const altered = words[changedIndex];
    wrongExplanations[String(optionIndex)] = `Na opção, “${altered}” está escrita com G no lugar do J de “${word}”. A grafia correta é “${word}”.`;
  });
  const quoted = correctWords.map((word) => `“${word}”`);
  return {
    ...original,
    options,
    explanation: `As grafias corretas são ${quoted[0]}, ${quoted[1]} e ${quoted[2]}. É preciso observar como cada palavra é escrita.`,
    wrongExplanations,
    version: original.version + 1,
  };
});
fs.writeFileSync(path.join(dir, 'pilot-package-review-09.json'), JSON.stringify({ schemaVersion: source.schemaVersion, questions }, null, 2) + '\n', { flag: 'wx' });
const delivery = require(path.join(root, 'scripts/content-delivery.cjs'));
const policy = JSON.parse(fs.readFileSync(path.join(root, 'config/content-delivery-policy.json')));
const coverage = JSON.parse(fs.readFileSync(path.join(root, 'config/content-coverage-manifest.json')));
const result = delivery.validateBatch(questions, { policy, coverage, topicNames: { 'usos-de-je-ji': 'Usos de JE/JI' } });
console.log(JSON.stringify({ count: questions.length, changed: Object.keys(replacements), errors: result.errors, packageHash: delivery.packageHash(result.questions) }, null, 2));
if (result.errors.length) process.exitCode = 1;
