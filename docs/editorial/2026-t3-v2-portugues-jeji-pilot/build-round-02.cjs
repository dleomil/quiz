const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const dir = __dirname;
const source = JSON.parse(fs.readFileSync(path.join(dir, 'pilot-package-review-01.json')));
const rows = [
  ['jeito', 'gelo', 'jipe'],
  ['jipe', 'girafa', 'hoje'],
  ['hoje', 'jeito', 'jiló'],
  ['jiboia', 'gente', 'laje'],
  ['sujeira', 'girafa', 'jipe'],
  ['canjica', 'gelo', 'jejum'],
  ['laje', 'girafa', 'jejum'],
  ['jiló', 'geleia', 'jejum'],
  ['laranjeira', 'jipe', 'girassol'],
  ['lojista', 'geleia', 'jiboia'],
  ['cerejeira', 'jipe', 'girafa'],
  ['canjiquinha', 'hoje', 'gelo'],
  ['jejum', 'girafa', 'jiló'],
  ['jiboia', 'jeito', 'jipe'],
  ['canjica', 'girafa', 'laje'],
  ['jipe', 'gema', 'jiló'],
  ['gorjeta', 'jeito', 'jejum'],
  ['canjica', 'jegue', 'girafa'],
  ['jeitoso', 'jipe', 'geleia'],
  ['jiló', 'jejum', 'jipe'],
];
const flip = (word) => {
  const index = word.search(/[jg](?=[ei])/i);
  if (index < 0) throw new Error(`Palavra sem JE/JI/GE/GI: ${word}`);
  const letter = word[index].toLowerCase();
  return word.slice(0, index) + (letter === 'j' ? 'g' : 'j') + word.slice(index + 1);
};
const questions = source.questions.map((original, index) => {
  const correctWords = rows[index];
  const candidates = correctWords.map((word, changedIndex) => {
    const words = [...correctWords];
    words[changedIndex] = flip(words[changedIndex]);
    return { words, changedWord: correctWords[changedIndex] };
  });
  const correctIndex = original.correctIndex;
  const options = Array(4);
  const wrongExplanations = {};
  options[correctIndex] = correctWords.join(', ');
  candidates.forEach((candidate, candidateIndex) => {
    const optionIndex = [0, 1, 2, 3].find((i) => i !== correctIndex && !options[i]);
    options[optionIndex] = candidate.words.join(', ');
    const changedFrom = candidate.changedWord[candidate.changedWord.search(/[jg](?=[ei])/i)].toLowerCase();
    const changedTo = changedFrom === 'j' ? 'G' : 'J';
    const altered = flip(candidate.changedWord);
    wrongExplanations[String(optionIndex)] = `Na opção, “${altered}” troca a letra ${changedFrom.toUpperCase()} por ${changedTo} em “${candidate.changedWord}”. A grafia correta é “${candidate.changedWord}”.`;
  });
  return {
    ...original,
    question: 'No desafio de ortografia, marque a lista em que as três palavras estão escritas corretamente.',
    options,
    correctIndex,
    explanation: `A lista correta reúne ${correctWords.join(', ')}. Cada palavra precisa ser escrita do jeito convencional; o som parecido pode aparecer com J em algumas palavras e com G em outras.`,
    wrongExplanations,
    version: original.version + 1,
    reviewStatus: 'draft',
  };
});
const output = { schemaVersion: 'editorial-pilot-package-v1', questions };
fs.writeFileSync(path.join(dir, 'pilot-package-review-02.json'), JSON.stringify(output, null, 2) + '\n');
const delivery = require(path.join(root, 'scripts/content-delivery.cjs'));
const policy = JSON.parse(fs.readFileSync(path.join(root, 'config/content-delivery-policy.json')));
const coverage = JSON.parse(fs.readFileSync(path.join(root, 'config/content-coverage-manifest.json')));
const result = delivery.validateBatch(questions, { policy, coverage, topicNames: { 'usos-de-je-ji': 'Usos de JE/JI' } });
console.log(JSON.stringify({ count: questions.length, errors: result.errors, packageHash: delivery.packageHash(result.questions) }, null, 2));
if (result.errors.length) process.exitCode = 1;
