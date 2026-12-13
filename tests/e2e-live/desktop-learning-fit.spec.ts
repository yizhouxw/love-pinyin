import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';
import { expect } from '@playwright/test';
test('UX-14: family learning and management screens fit a desktop window', async ({
  page,
  appUrl,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await pairForHouseholdMaterial(page, appUrl);
  async function measure(name: string) {
    await page.evaluate(() => document.fonts.ready);
    for (const viewport of [
      { width: 1100, height: 800 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(viewport);
      const dimensions = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
      }));
      expect(dimensions, name).toEqual(viewport);
    }
  }
  await measure('home');
  await page.getByRole('button', { name: '家长管理', exact: true }).click();
  await page.getByRole('button', { name: '我是家长，继续' }).click();
  await measure('parent');
  await page.getByRole('button', { name: '返回首页' }).click();
  await page.goto(appUrl + '/play.html');
  await page.locator('.game-zone').waitFor();
  await measure('games');
  await page.goto(appUrl);
  for (const id of ['entry-word-practice', 'entry-texts', 'entry-poetry', 'entry-daily-reading']) {
    if (id === 'entry-poetry') await page.locator('#entry-texts').click();
    if (id === 'entry-daily-reading') await page.locator('#entry-pinyin').click();
    await page.locator('#' + id).click();
    await measure(id);
    await page.getByRole('button', { name: '返回首页' }).click();
  }
  await page.getByRole('button', { name: '拼音 · 课堂学习', exact: true }).click();
  await measure('lesson');
  await page.getByRole('button', { name: '写一写', exact: true }).click();
  await measure('writing');
  await page.getByRole('button', { name: '练一练', exact: true }).click();
  await page.getByRole('button', { name: '开始本课练习' }).click();
  await page.locator('.question-intro').waitFor();
  await measure('exercise');
});
