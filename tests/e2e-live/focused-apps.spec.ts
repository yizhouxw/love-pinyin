import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';
test.use({ selectedPinyinSource: true });
test('HOME READ RESUME: three paths, linked lessons, protected answers and exact reading position', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const resume = async () => {
    await click('返回首页');
    await page.reload();
    await click('继续上次学习');
  };
  await expect(page.locator('.study-tracks strong')).toHaveText(['拼音', '词语', '课文']);
  await expect(page.getByText(/游戏|花园|版本/)).toHaveCount(0);
  await page.click('#entry-texts');
  await expect(page.locator('.word-passage')).toContainText('天地分上下');
  await click('读拓展短文');
  await resume();
  await expect(page.locator('.word-passage')).toContainText('自编短文');
  await click('读教材原文');
  await click('词语听写');
  await click('下一个');
  await click('揭晓答案');
  await resume();
  await expect(page.locator('.word-answer-placeholder')).toBeVisible();
  await expect(page.getByRole('button', { name: '上一个' })).toBeEnabled();
  await click('返回首页');
  await page.click('#entry-pinyin');
  await click('写一写');
  await expect(page.locator('.lesson-pronunciation')).toHaveCount(0);
  await resume();
  await expect(page.locator('.writing-workshop')).toBeVisible();
  await page.click('#entry-daily-reading');
  await click('下一份');
  await page.locator('.daily-sections button').nth(1).click();
  await page.locator('.daily-list button').nth(2).click();
  await resume();
  await expect(page.locator('.daily-list button').nth(2)).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('.daily-course-bar')).toContainText('第 2 份');
  await expect(page.locator('.daily-section-tabs button').nth(1)).toHaveAttribute(
    'aria-current',
    'step',
  );
});
test('PLAY SHARED: simultaneous household sessions restore in their own app', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  await page.getByRole('button', { name: '开始今天的练习' }).click();
  await expect(page.locator('.question-intro')).toBeVisible();
  const play = await page.context().newPage();
  await play.goto(appUrl + '/play.html');
  await expect(play.locator('.game-zone')).toBeVisible();
  await expect(play.locator('.study-tracks')).toHaveCount(0);
  await play.getByRole('button', { name: '开始森林跑酷' }).click();
  await expect(play.locator('.adventure-canvas')).toBeVisible();
  await page.reload();
  await expect(page.locator('.question-intro')).toBeVisible();
  await play.reload();
  await expect(play.locator('.adventure-canvas')).toBeVisible();
  await play.close();
});
