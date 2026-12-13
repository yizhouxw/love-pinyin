import { expect, type Locator } from '@playwright/test';
import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';

async function checkTouchTarget(button: Locator) {
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(48);
  expect(box!.height).toBeGreaterThanOrEqual(48);
}

test('JOURNEY-01 settings and marks survive module changes, rotation, server restart and a fresh page', async ({
  page,
  appUrl,
  serverControl,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(appUrl);
  await checkTouchTarget(page.locator('.pair-page summary').first());
  await pairForHouseholdMaterial(page, appUrl);
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const home = button('返回首页');
  await page.locator('#entry-word-practice').click();
  await page.getByLabel('播放设置', { exact: true }).click();
  await button('拼读').click();
  await button('完成').click();
  await button('这部分我练习过了').click();
  await expect(page.locator('.word-complete')).toBeDisabled();
  await button('连读本课').click();
  await expect(button('连读本课')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.word-course-trigger').click();
  await expect(button('连读本课')).toHaveAttribute('aria-pressed', 'false');
  await checkTouchTarget(button('关闭选课'));
  await page.setViewportSize({ width: 667, height: 375 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.word-course-trigger')).toBeFocused();
  await page.locator('.word-modes button').last().click();
  await checkTouchTarget(page.locator('.word-vocabulary summary'));
  await home.click();
  await page.locator('#entry-texts').click();
  await page.locator('#entry-poetry').click();
  const clip = page.locator('.poetry-meaning').first();
  await clip.click();
  await expect(page.locator('.poetry-active')).toHaveCount(1);
  await page.locator('.word-course-trigger').click();
  await checkTouchTarget(button('关闭选篇'));
  await page.keyboard.press('Escape');
  await expect(clip).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.poetry-active')).toHaveCount(0);
  await home.click();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.locator('.daily-sections button').first().click();
  await button('换练习').click();
  await checkTouchTarget(button('关闭选择练习'));
  await page.keyboard.press('Escape');
  await home.click();
  await serverControl.stop();
  await serverControl.start();
  const fresh = await page.context().newPage();
  await fresh.goto(appUrl);
  await fresh.locator('#entry-word-practice').click();
  await expect(fresh.locator('.word-complete')).toBeDisabled();
  await fresh.getByLabel('播放设置', { exact: true }).click();
  await expect(fresh.getByRole('button', { name: '拼读', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const profile = await fresh.request.get(appUrl + '/api/v1/profiles/export');
  expect(profile.ok()).toBe(true);
  expect((await profile.json()).attempts).toHaveLength(0);
  await fresh.close();
  expect(errors).toEqual([]);
});

test('SOUND-01 interrupted playback does not restart on focus or advance hidden words', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  await page.locator('#entry-word-practice').click();
  const play = page.getByRole('button', { name: '连读本课', exact: true });
  for (const event of ['lp-native-audio-interrupted', 'lp-ios-audio-interrupted', 'pagehide']) {
    await play.click();
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate((type) => {
      window.dispatchEvent(new Event(type));
      window.dispatchEvent(new Event('pageshow'));
    }, event);
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.word-audio-error')).toHaveAttribute('aria-hidden', 'true');
  }
});
