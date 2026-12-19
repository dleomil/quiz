const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const dir = __dirname;
const source = JSON.parse(fs.readFileSync(path.join(dir, 'pilot-package-review-03.json')));
const rows = [
  ['jeito', 'jejum', 'jipe'],
  ['jipe', 'jeitoso', 'hoje'],
  ['hoje', 'jeito', 'jiló'],
  ['jiboia', 'laje', 'jeito'],
  ['sujeira', 'jiló', 'jipe'],
  ['canjica', 'jiló', 'jejum'],
  ['laje', 'jejum', 'jiló'],
  ['jiló', 'jeitoso', 'jejum'],
  ['laranjeira', 'jipe', 'jeito'],
  ['lojista', 'jejum', 'jiboia'],
  ['cerejeira', 'jipe', 'laje'],
  ['canjiquinha', 'hoje', 'jeito'],
  ['jejum', 'jeito', 'jiló'],
  ['jiboia', 'jeito', 'jipe'],
  ['canjica', 'jiló', 'laje'],
  ['jipe', 'jeitoso', 'jiló'],
  ['gorjeta', 'jeito', 'jejum'],
  ['canjica', 'jegue', 'jejum'],
  ['jeitoso', 'jipe', 'jejum'],
  ['jiló', 'jejum', 'jipe'],
];
const flip = (word) => {
  const index = word.search(/j(?=[ei])/i);
  if (index < 0) throw new Error(`Palavra sem JE/JI: ${word}`);
  return word.slice(0, index) + 'g' + word.slice(index + 1);
};
const questions = source.questions.map((original, index) => {
  const correctWords = rows[index];
  const oldWords = original.options[original.correctIndex].split(', ');
  if (JSON.stringify(oldWords) === JSON.stringify(correctWords)) return original;
  const candidates = correctWords.map((word, changedIndex) => {
    const words = [...correctWords];
    words[changedIndex] = flip(words[changedIndex]);
    return { words, changedWord: correctWords[changedIndex] };
  });
  const correctIndex = original.correctIndex;
  const options = Array(4);
  const wrongExplanations = {};
  options[correctIndex] = correctWords.join(', ');
  candidates.forEach((candidate) => {
    const optionIndex = [0, 1, 2, 3].find((i) => i !== correctIndex && !options[i]);
    options[optionIndex] = candidate.words.join(', ');
    const incorrect = candidate.words.find((word) => word !== candidate.changedWord);
    const correct = candidate.changedWord;
    const altered = flip(correct);
    wrongExplanations[String(optionIndex)] = `Na opção, “${altered}” está escrita com G no lugar do J de “${correct}”. A grafia correta é “${correct}”.`;
  });
  const quoted = correctWords.map((word) => `“${word}”`);
  return {
    ...original,
    question: 'No desafio de ortografia, marque a lista em que as três palavras estão escritas corretamente.',
    options,
    correctIndex,
    explanation: `As grafias corretas são ${quoted[0]}, ${quoted[1]} e ${quoted[2]}. É preciso observar como cada palavra é escrita.`,
    wrongExplanations,
    version: original.version + 1,
    reviewStatus: 'draft',
  };
});
const output = { schemaVersion: 'editorial-pilot-package-v1', questions };
fs.writeFileSync(path.join(dir, 'pilot-package-review-04.json'), JSON.stringify(output, null, 2) + '\n', { flag: 'wx' });
const delivery = require(path.join(root, 'scripts/content-delivery.cjs'));
const policy = JSON.parse(fs.readFileSync(path.join(root, 'config/content-delivery-policy.json')));
const coverage = JSON.parse(fs.readFileSync(path.join(root, 'config/content-coverage-manifest.json')));
const result = delivery.validateBatch(questions, { policy, coverage, topicNames: { 'usos-de-je-ji': 'Usos de JE/JI' } });
const changed = questions.filter((question, i) => question.version !== source.questions[i].version).map((question) => question.id);
console.log(JSON.stringify({ count: questions.length, changed, errors: result.errors, packageHash: delivery.packageHash(result.questions) }, null, 2));
if (result.errors.length) process.exitCode = 1;
