import { selectDailyMaterial } from '../support/daily-material';
import { pairForHouseholdMaterial, useHouseholdMaterial } from '../support/household-material';
import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test.use({ selectedPinyinSource: true });

test('READ-08: word and long sentence characters sit below pinyin and wrap on narrow screens', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.getByRole('checkbox', { name: '语音引导', exact: true }).uncheck();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await selectDailyMaterial(page, 7);
  await page.getByRole('button', { name: /^读词语/ }).click();
  const target = page.locator('.daily-target');
  await expect(target.locator('.phonetic-character')).toHaveText(['紫', '色']);
  await selectDailyMaterial(page, 7);
  await page.getByRole('button', { name: /^读句子/ }).click();
  await expect(target.locator('rt')).toHaveCount(24);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await target.evaluate((element) => {
      const pairs = [...element.querySelectorAll('ruby')];
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        aligned: pairs.every((pair) => {
          const pinyin = pair.querySelector('rt')!.getBoundingClientRect();
          const hanzi = pair.querySelector('.phonetic-character')!.getBoundingClientRect();
          return (
            hanzi.top >= pinyin.bottom - 1 &&
            hanzi.height < pinyin.height &&
            Math.abs(hanzi.x + hanzi.width / 2 - pinyin.x - pinyin.width / 2) < 1
          );
        }),
      };
    });
    expect(layout).toEqual({ overflow: false, aligned: true });
    await page.screenshot({ path: `private/read08-${width}.png`, fullPage: true });
  }
});
