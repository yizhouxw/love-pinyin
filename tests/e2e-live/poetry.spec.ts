import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test('POEM-02 选篇、播放、遮文及返回', async ({ page, appUrl }) => {
  await page.goto(appUrl);
  await page
    .getByRole('button', { name: /访客体验/ })
    .first()
    .click();
  await page.locator('#entry-poetry').click();
  const catalog = page.getByRole('combobox');
  await expect(catalog.locator('option')).toHaveCount(10);
  await catalog.selectOption('2');
  await expect(page.locator('article')).toContainText('王之涣');
  await page.getByRole('button', { name: '遮住原文背诵' }).click();
  await expect(page.locator('.poetry-lines ruby')).toHaveCount(0);
  await catalog.selectOption('10');
  await expect(page.locator('article')).toContainText('王翰');
  await expect(page.locator('.poetry-lines ruby').first()).toContainText('葡');
  await page.locator('audio').evaluate(async (audio: HTMLAudioElement) => {
    await audio.play();
  });
  await expect
    .poll(() => page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: '返回首页' }).click();
  await expect(page.locator('#entry-poetry')).toBeFocused();
});
