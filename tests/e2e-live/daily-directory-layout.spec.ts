import { pairForHouseholdMaterial, useHouseholdMaterial } from '../support/household-material';
import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { selectDailyMaterial } from '../support/daily-material';

test.use({ selectedPinyinSource: true });

test('DAILY-20: day 14 directory and reading layout adapt to available width', async ({
  page,
  appUrl,
}, info) => {
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await selectDailyMaterial(page, 14);
  await expect(page.locator('.daily-sections button')).toHaveCount(7);
  await expect(page.locator('.word-course-trigger')).toHaveCSS('outline-style', 'none');
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const cards = page.locator('.daily-sections button');
    const first = (await cards.first().boundingBox())!;
    const second = (await cards.nth(1).boundingBox())!;
    expect(first.y).toBe(second.y);
    expect(Math.abs(first.width - second.width)).toBeLessThan(1);
    const start = (await page.locator('.daily-start button').boundingBox())!;
    expect(start.width).toBeGreaterThan(first.width * 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  const picker = page.locator('.word-course-trigger');
  await picker.press('Enter');
  await page.keyboard.press('Escape');
  await expect(picker).toBeFocused();
  await expect(picker).toHaveCSS('outline-style', 'solid');
  await picker.click();
  await page.getByRole('button', { name: '第 14 份', exact: true }).click();
  await page.screenshot({ path: info.outputPath('phone.png') });
  await page.locator('.daily-sections button').nth(1).click();
  await page.setViewportSize({ width: 1200, height: 820 });
  await expect(page.locator('.daily-nav-heading').first()).toHaveText(/^第 1–/);
  expect((await page.locator('.daily-course-bar').boundingBox())!.width).toBeLessThan(700);
  await page.screenshot({ path: info.outputPath('desktop.png') });
});
