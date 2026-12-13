import { openPlay } from '../support/open-play';
import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';

test('UX-12: contextual settings and help stay near their tasks across pages', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  const capture = async (name: string) => {
    for (const width of [1280, 820, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({
        path: test.info().outputPath(`${name}-${width}.png`),
        fullPage: true,
      });
    }
  };
  await capture('home');
  await expect(page.locator('.home-help')).toHaveCount(0);
  await page.getByRole('button', { name: '词语练习', exact: true }).click();
  await expect(page.locator('.word-options')).toHaveCount(0);
  await expect(page.locator('.word-toolbar summary')).toHaveAccessibleName('播放设置');
  await capture('words');
  await page.getByLabel('玩法与提示', { exact: true }).click();
  await expect(page.locator('.context-help .word-about')).toHaveCount(1);
  await page.getByRole('button', { name: '完成', exact: true }).click();
  await page.getByRole('button', { name: '返回首页' }).click();
  await page.locator('#entry-daily-reading').click();
  await capture('daily');
  await page.getByRole('button', { name: '返回首页', exact: false }).click();
  await openPlay(page);
  await expect(page.locator('.game-zone-heading .context-help')).toHaveCount(1);
  await expect(page.locator('.game-home-info')).toHaveCount(0);
  await capture('games');
  await page.goto(appUrl);
  await page.getByRole('button', { name: '拼音课堂', exact: true }).click();
  await capture('lesson');
  await page.getByRole('button', { name: '写一写', exact: true }).click();
  await expect(page.locator('.writing-controls summary')).toHaveAccessibleName('播放设置');
  await capture('writing');
  await page.getByRole('button', { name: '返回首页', exact: false }).click();
  await page.getByRole('button', { name: '家长设置', exact: true }).click();
  await page.getByRole('button', { name: '我是家长，继续', exact: true }).click();
  await capture('parent');
  await page.getByRole('button', { name: '返回首页', exact: true }).press('Enter');
  await page.getByRole('button', { name: '拼音课堂', exact: true }).click();
  await page.getByRole('button', { name: '家长设置', exact: true }).click();
  await page.getByRole('button', { name: '我是家长，继续', exact: true }).click();
  await page.getByRole('button', { name: '返回首页', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: /接着学|今天学什么/ })).toBeVisible();
});

test('PARENT: game settings expand in place and stay within narrow screens', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  await openPlay(page);
  await page.getByRole('button', { name: '家长设置', exact: true }).click();
  await page.getByRole('button', { name: '我是家长，继续' }).click();
  const limits = page.getByText('游戏时长与学习效果', { exact: true });
  await expect(limits).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const positions = () =>
    page.locator('.parent-category').evaluateAll((headings) =>
      headings.map((el) => {
        const { x, y } = el.getBoundingClientRect();
        return [Math.round(x + scrollX), Math.round(y + scrollY)];
      }),
    );
  const before = await positions();
  expect(new Set(before.map(([x]) => x)).size).toBe(3);
  await limits.press('Enter');
  await expect(page.getByLabel('每天游戏最多分钟')).toBeVisible();
  expect(await positions()).toEqual(before);
  const backup = page.getByText('备份与恢复', { exact: true });
  await backup.click();
  expect(await positions()).toEqual(before);
  for (const width of [1100, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    if (width < 1000) expect(new Set((await positions()).map(([x]) => x)).size).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeInViewport();
  }
});
