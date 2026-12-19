const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { check } = require('./curriculum-delivery.cjs');
const { chromium } = require('../tests/ui/playwright-browser.cjs');
async function preview(set, subject, topic) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(
      pathToFileURL(path.resolve(__dirname, '../index.html')).href,
    );
    await page.locator('[data-content-set="' + set + '"]').click();
    await page.locator('[data-subject="' + subject + '"]').click();
    await page.locator('[data-topic="' + topic + '"]').click();
    await page.locator('#btn-start-selected-count').click();
    check(
      (await page.locator('.question-text').innerText()).trim(),
      'Questão invisível na interface.',
    );
    await page.locator('.option-btn').first().click();
    await page.locator('.feedback-title').waitFor();
  } finally {
    await browser.close();
  }
}
if (require.main === module)
  preview(...process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
