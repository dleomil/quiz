const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const dir = __dirname;
const source = JSON.parse(fs.readFileSync(path.join(dir, 'pilot-package-review-04.json')));
const questions = source.questions.map((question) => {
  if (question.id !== 'T3F-PT-JEJI-010') return question;
  const updated = {
    ...question,
    question: 'No desafio de ortografia, marque a lista em que as três palavras estão escritas corretamente. Uma delas deve nomear a pessoa que trabalha em uma loja.',
    explanation: '“Lojista”, com J, é a palavra que nomeia a pessoa que trabalha em uma loja.',
    wrongExplanations: {
      ...question.wrongExplanations,
      '0': 'Neste contexto, a palavra que nomeia a pessoa que trabalha em uma loja é “lojista”, com J.',
    },
    version: question.version + 1,
  };
  return updated;
});
fs.writeFileSync(path.join(dir, 'pilot-package-review-05.json'), JSON.stringify({ schemaVersion: source.schemaVersion, questions }, null, 2) + '\n', { flag: 'wx' });
const delivery = require(path.join(root, 'scripts/content-delivery.cjs'));
const policy = JSON.parse(fs.readFileSync(path.join(root, 'config/content-delivery-policy.json')));
const coverage = JSON.parse(fs.readFileSync(path.join(root, 'config/content-coverage-manifest.json')));
const result = delivery.validateBatch(questions, { policy, coverage, topicNames: { 'usos-de-je-ji': 'Usos de JE/JI' } });
console.log(JSON.stringify({ count: questions.length, errors: result.errors, packageHash: delivery.packageHash(result.questions) }, null, 2));
if (result.errors.length) process.exitCode = 1;
