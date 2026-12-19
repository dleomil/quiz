const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const dir = __dirname;
const packagePath = 'docs/editorial/2026-t3-v2-portugues-jeji-pilot/pilot-package-review-09.json';
const questionsSource = JSON.parse(fs.readFileSync(path.join(root, packagePath), 'utf8')).questions;
const delivery = require(path.join(root, 'scripts/content-delivery.cjs'));
const recovery = require(path.join(root, 'scripts/editorial-recovery.cjs'));
const policy = JSON.parse(fs.readFileSync(path.join(root, 'config/content-delivery-policy.json'), 'utf8'));
const coverage = JSON.parse(fs.readFileSync(path.join(root, 'config/content-coverage-manifest.json'), 'utf8'));
const batch = delivery.validateBatch(questionsSource, { policy, coverage, topicNames: { 'usos-de-je-ji': 'Usos de JE/JI' } });
if (batch.errors.length) throw new Error(batch.errors.join('\n'));
const questions = batch.questions;
const packageSha256 = delivery.packageHash(questions);
for (const question of questions) {
  const correct = question.options[question.correctIndex].split(', ');
  if (new Set(question.options).size !== 4) throw new Error(`${question.id}: alternativas repetidas`);
  if (correct.length !== 3 || correct.some((word) => !/j[ei]/i.test(word)))
    throw new Error(`${question.id}: lista correta fora do foco JE/JI`);
  for (const optionIndex of [0, 1, 2, 3].filter((index) => index !== question.correctIndex)) {
    const candidate = question.options[optionIndex].split(', ');
    const differences = correct.filter((word, index) => word !== candidate[index]);
    if (differences.length !== 1) throw new Error(`${question.id}: distrator altera mais de uma palavra`);
    const correctedWord = differences[0];
    const alternate = correctedWord.replace(/j(?=[ei])/i, 'g');
    if (!candidate.includes(alternate)) throw new Error(`${question.id}: distrator nao isola J/G em JE/JI`);
  }
}
const rounds = {
  '001': 'r06', '002': 'r06', '003': 'r11', '004': 'r06', '005': 'r06',
  '006': 'r12', '007': 'r06', '008': 'r06', '009': 'r06', '010': 'r10',
  '011': 'r06', '012': 'r06', '013': 'r05', '014': 'r05', '015': 'r12',
  '016': 'r06', '017': 'r05', '018': 'r12', '019': 'r06', '020': 'r11',
};
const reviews = [];
const recoveryReports = new Map();
for (const question of questions) {
  const number = question.id.slice(-3);
  for (const pass of ['pedagogical', 'linguistic']) {
    const reportPath = `docs/editorial/2026-t3-v2-portugues-jeji-pilot/${number}-${pass}-${rounds[number]}-recovery.json`;
    const report = JSON.parse(fs.readFileSync(path.join(root, reportPath), 'utf8'));
    const scenario = recovery.reviewScenario(report, questions, reportPath);
    if (scenario.output.decision !== 'approved' || scenario.output.findings.length || scenario.output.doubts.length)
      throw new Error(`${question.id}:${pass} tem pendencias`);
    const evidencePath = `docs/editorial/2026-t3-v2-portugues-jeji-pilot/${number}-${pass}-final-reviewed.json`;
    fs.writeFileSync(path.join(root, evidencePath), JSON.stringify(scenario, null, 2) + '\n', { flag: 'wx' });
    reviews.push({ questionId: question.id, pass, evidencePath });
    recoveryReports.set(reportPath, report.sha256);
  }
}
const record = {
  schemaVersion: 'content-delivery-v1',
  testOnly: false,
  batch: '2026-t3-v2/portugues/usos-de-je-ji',
  sourceSha256: packageSha256,
  sourcePackage: packagePath,
  reviewCount: reviews.length,
  humanApprovalRequired: true,
  reviews,
  recoveryReports: [...recoveryReports].sort(([a], [b]) => a.localeCompare(b)).map(([reportPath, sha256]) => ({ path: reportPath, sha256 })),
  requirements: [
    { id: 'structure', verification: 'automatic', evidence: '20 questoes content-v1 validadas; IDs unicos; quatro alternativas distintas e tres feedbacks especificos por item.' },
    { id: 'curriculum', verification: 'pedagogical', evidence: '20 listas corretas com palavras JE/JI; cada distrator altera apenas J/G na silaba-alvo; 20 pareceres pedagogicos aprovados.' },
    { id: 'language', verification: 'linguistic', evidence: '20 pareceres linguisticos aprovados sem achados ou duvidas para o hash final.' },
    { id: 'feedback', verification: 'pedagogical', evidence: 'Feedback individual para cada distrator; 20 pareceres pedagogicos aprovados sem achados.' },
  ],
};
const validationErrors = delivery.validateReviews(questions, record, (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8')), { policy });
if (validationErrors.length) throw new Error(validationErrors.join('\n'));
fs.writeFileSync(path.join(dir, 'content-delivery-final.json'), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
fs.writeFileSync(path.join(dir, 'package-final-summary.json'), JSON.stringify({ packageSha256, recoveryBundleSha256: delivery.digest(record.recoveryReports), questionCount: questions.length, reviewCount: reviews.length, distinctRecoveryRuns: recoveryReports.size, humanApproval: 'pending', publication: 'not-published' }, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ packageSha256, recoveryBundleSha256: delivery.digest(record.recoveryReports), questionCount: questions.length, reviewCount: reviews.length, distinctRecoveryRuns: recoveryReports.size, errors: validationErrors }, null, 2));
