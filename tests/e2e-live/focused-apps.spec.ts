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
  await expect(page.locator('.study-tracks strong')).toHaveText([
    '拼音学习',
    '课文学习',
    '诗词积累',
  ]);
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
  await click('课文背诵');
  await click('词语听写');
  await expect(page.locator('.word-answer-placeholder')).toBeVisible();
  await expect(page.getByRole('button', { name: '上一个' })).toBeEnabled();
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
  await click('本课天天练');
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
test('DAILY: home remembers the item across classes, classroom opens the matching practice', async ({
  page,
  appUrl,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(appUrl);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('访客体验').click();
  await expect(button('诗词积累')).toBeInViewport({ ratio: 1 });
  await button('拼音天天练').click();
  await expect(page.locator('.daily-course-bar')).toContainText('第 1 份');
  await button('下一份').click();
  await page.locator('.daily-sections button').first().click();
  const item = page.locator('.daily-list button').nth(1);
  await item.click();
  await button('返回首页').click();
  await button('拼音课堂').click();
  await page.locator('.course-browser summary').click();
  await page.locator('button[data-lesson-id]').nth(2).click();
  await button('返回首页').click();
  await page.reload();
  await button('拼音天天练').click();
  await expect(page.locator('.daily-course-bar')).toContainText('第 2 份');
  await expect(item).toHaveAttribute('aria-current', 'step');
  await button('返回首页').click();
  await button('拼音课堂').click();
  await button('本课天天练').click();
  await expect(page.locator('.daily-course-bar')).toContainText('第 3 份');
  await expect(page.locator('.daily-sections')).toBeVisible();
});

test('READ POEM: reading and words follow the same lesson without overriding the selected poem', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('诗词积累').click();
  await page.getByRole('button', { name: /^选择篇目，当前/ }).click();
  await page.locator('.poetry-option button').filter({ hasText: '江南' }).click();
  await button('返回首页').click();
  await expect(button('诗词积累')).toBeFocused();
  await button('词语练习').click();
  await button('下一课').click();
  const lesson = button('选择课程，当前金木水火土');
  await expect(lesson).toBeVisible();
  const word = page.locator('.word-grid button').nth(2);
  await word.click();
  await button('课文背诵').click();
  await expect(lesson).toBeVisible();
  await expect(page.locator('.word-passage')).toContainText('天地分上下');
  await expect(page.locator('#entry-poetry')).toHaveCount(0);
  await button('词语拼读').click();
  await expect(word).toHaveAttribute('aria-pressed', 'true');
  await button('返回首页').click();
  await button('课文背诵').click();
  await expect(lesson).toBeVisible();
  await button('下一课').click();
  await expect(page.locator('.word-passage')).toContainText('自编短文');
  await button('返回首页').click();
  await button('词语练习').click();
  await expect(button('选择课程，当前口耳目手足')).toBeVisible();
  await button('返回首页').click();
  await button('诗词积累').click();
  await expect(page.locator('.word-course-trigger')).toHaveAccessibleName(/当前江南/);
  await button('返回首页').click();
  await page.reload();
  await button('继续上次学习').click();
  await expect(page.locator('.word-course-trigger')).toHaveAccessibleName(/当前江南/);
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
