import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { observeReadingMedia, clearReadingMedia } from '../support/media-log';
import { pairForHouseholdMaterial, useHouseholdMaterial } from '../support/household-material';

test.use({ selectedPinyinSource: true });

for (const legacy of [false, true]) {
  test(`READ-05A: ${legacy ? 'b-p-g' : 'ā à'} respects a changed gap in direct and spelling playback`, async ({
    page,
    appUrl,
  }) => {
    await observeReadingMedia(page);
    if (legacy) {
      await pairForHouseholdMaterial(page, appUrl);
      await useHouseholdMaterial(page);
    } else {
      await page.goto(appUrl);
      await page.getByRole('button', { name: '访客体验', exact: true }).click();
    }
    await page.click('#entry-daily-reading');
    if (legacy)
      for (let step = 0; step < 4; step++)
        await page.getByRole('button', { name: '下一份', exact: true }).click();
    await page
      .locator('.daily-sections button')
      .nth(legacy ? 1 : 2)
      .click();
    await expect(page.locator('.daily-list button').first()).toContainText(legacy ? 'b' : 'ā');
    for (const mode of ['直接读', '拼读']) {
      const durations: number[] = [];
      for (const preset of ['从容', '紧凑']) {
        await page.getByLabel('播放设置', { exact: true }).click();
        const guide = page.getByRole('checkbox', { name: '语音引导' });
        if (await guide.isChecked()) await guide.uncheck();
        await page.getByRole('button', { name: mode, exact: true }).click();
        await page.locator('.daily-gap-trigger').click();
        await page.getByRole('button', { name: new RegExp(preset) }).click();
        await page.getByRole('button', { name: '应用间隔', exact: true }).click();
        await page.locator('.practice-settings .quick-settings-done').click();
        await clearReadingMedia(page);
        await page.getByRole('button', { name: /连播本节/ }).click();
        const duration = () =>
          page.evaluate(
            () => window.readingMediaEvents.find((event) => event.type === 'start')?.duration,
          );
        await expect.poll(duration, { timeout: 10000 }).toBeGreaterThan(0);
        durations.push((await duration())!);
        await page.getByRole('button', { name: /停止示范/ }).click();
      }
      expect(durations[0]! - durations[1]!).toBeCloseTo(legacy ? 3 : 1.5, 2);
    }
  });
}
