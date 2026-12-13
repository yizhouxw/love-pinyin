import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';

for (const guest of [false, true]) {
  test(`UX-19: ${guest ? 'guest' : 'family'} playback settings stay in place after saving`, async ({
    page,
    appUrl,
  }) => {
    if (guest) {
      await page.goto(appUrl);
      await page.getByRole('button', { name: '访客体验' }).click();
    } else {
      await pairForHouseholdMaterial(page, appUrl);
    }
    await page.getByRole('button', { name: '家长设置', exact: true }).click();
    await page.getByRole('button', { name: '我是家长，继续' }).click();
    const sound = page.getByText(guest ? '声音与显示设置' : '声音与播放设置', { exact: true });
    await expect(sound).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, seconds] of [
      [1100, '2.7'],
      [320, '1.4'],
    ] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await sound.scrollIntoViewIfNeeded();
      const heading = await sound.boundingBox();
      await sound.click();
      const opened = await sound.boundingBox();
      expect(opened?.x).toBeCloseTo(heading!.x, 0);
      expect(opened?.y).toBeCloseTo(heading!.y, 0);
      expect(opened?.width).toBeCloseTo(heading!.width, 0);

      const fine = page.getByText(/^精细调整/);
      await fine.press('Enter');
      const input = page.getByLabel('连播间隔（秒）');
      await input.fill(seconds);
      const save = page.getByRole('button', { name: '保存间隔' });
      await save.scrollIntoViewIfNeeded();
      const before = await save.boundingBox();
      await save.click();
      await expect(page.getByText(`当前间隔：${seconds}秒`)).toBeVisible();
      await expect(input).toBeVisible();
      await expect(input).toHaveValue(seconds);
      expect(await save.boundingBox()).toEqual(before);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
      await fine.press('Enter');
      await sound.click();
    }
  });
}
