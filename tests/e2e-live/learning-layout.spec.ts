import { expect } from '@playwright/test';
import { selectDailyMaterial } from '../support/daily-material';
import { pairForHouseholdMaterial, useHouseholdMaterial } from '../support/household-material';
import { test } from '../support/real-server';

test.use({ selectedPinyinSource: true });

test('UX-18: short reading directory, help and keyboard navigation', async ({ page, appUrl }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await selectDailyMaterial(page, 14);
  await page.getByRole('button', { name: /^读整体认读并组词/ }).click();
  const entries = page.locator('.daily-list button');
  await expect(entries).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: test.info().outputPath('whole-syllables.png') });
  const reader = await page.locator('.daily-reader').boundingBox();
  const directory = await page.locator('.daily-list').boundingBox();
  expect(directory!.y).toBeGreaterThanOrEqual(reader!.y + reader!.height);
  expect(Math.abs(reader!.width - directory!.width)).toBeLessThan(2);
  const help = page.getByLabel('跟读帮助', { exact: true });
  const frame = await page.locator('.daily-page').boundingBox();
  const box = await help.boundingBox();
  expect(Math.abs(frame!.x + frame!.width - box!.x - box!.width)).toBeLessThan(4);
  await help.press('Enter');
  await expect(page.getByLabel('听每日跟读说明')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await entries.nth(1).press('Enter');
  await expect(entries.nth(1)).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: '下一节', exact: true }).click();
  await expect(page.locator('.daily-section-tabs [aria-current]')).toContainText('读一读');
  await page.getByRole('button', { name: '返回首页' }).press('Enter');
  await expect(page.locator('#entry-pinyin')).toBeFocused();
});

test.describe('touch reading', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('UX-18: select a syllable by touch and keep the selection in landscape', async ({
    page,
    appUrl,
  }) => {
    await pairForHouseholdMaterial(page, appUrl);
    await useHouseholdMaterial(page);
    await page.locator('#entry-pinyin').tap();
    await page.locator('#entry-daily-reading').tap();
    await selectDailyMaterial(page, 14);
    await page.getByRole('button', { name: /^读整体认读并组词/ }).tap();
    const entry = page.locator('.daily-list button').nth(2);
    await entry.tap();
    await expect(entry).toHaveAttribute('aria-current', 'step');
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [768, 800],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.locator('.daily-header').scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await expect(page.locator('.daily-reader-top')).toContainText('第 3 / 3 条');
      const help = page.getByLabel('跟读帮助', { exact: true });
      await help.tap();
      await expect(page.getByLabel('听每日跟读说明')).toBeInViewport();
      await page.getByRole('button', { name: '完成', exact: true }).tap();
      await page.screenshot({ path: test.info().outputPath(`reading-${width}.png`) });
    }
  });
});
