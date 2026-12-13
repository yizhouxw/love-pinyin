import { expect } from '@playwright/test';
import { selectDailyMaterial } from '../support/daily-material';
import { pairForHouseholdMaterial, useHouseholdMaterial } from '../support/household-material';
import { test } from '../support/real-server';

test.use({ selectedPinyinSource: true });

for (const [day, title] of [
  [7, '读句子'],
  [8, '读音节并组词'],
  [11, '读句子'],
] as const) {
  test(`UX-14: day ${day} fits complete syllables and reading controls on desktop`, async ({
    page,
    appUrl,
  }) => {
    await pairForHouseholdMaterial(page, appUrl);
    await useHouseholdMaterial(page);
    await page.locator('#entry-pinyin').click();
    await page.locator('#entry-daily-reading').click();
    await selectDailyMaterial(page, day);
    await page.getByRole('button', { name: new RegExp('^' + title) }).click();
    await page.locator('.daily-list button').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [
      [1640, 1200],
      [1440, 900],
      [1100, 800],
      [1366, 768],
    ] as const) {
      await page.setViewportSize({ width, height });
      const layout = await page.evaluate(() => {
        const broken = [...document.querySelectorAll('.daily-nav-grid strong')].filter((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return (
            range.getClientRects().length > 1 &&
            /^\p{L}+$/u.test(el.textContent ?? '') &&
            new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1
          );
        });
        return {
          height: document.documentElement.scrollHeight,
          width: document.documentElement.scrollWidth,
          broken: broken.map((el) => el.textContent),
        };
      });
      if (day === 8) await expect(page.locator('.daily-nav-grid strong').first()).toHaveText('zhà');
      if (width === 1440)
        await page.screenshot({ path: test.info().outputPath('desktop-reading.png') });
      expect(layout.broken).toEqual([]);
      expect(layout.height).toBeLessThanOrEqual(height + 1);
      expect(layout.width).toBeLessThanOrEqual(width);
      await expect(page.locator('.daily-next')).toBeInViewport({ ratio: 0.99 });
    }
  });
}
