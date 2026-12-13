import { openPlay } from '../support/open-play';
import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test.use({ selectedPinyinSource: true });

for (const guest of [false, true]) {
  test(`GAME-02A: a stalled ${guest ? 'guest' : 'family'} clock request times out and can be retried`, async ({
    page,
    appUrl,
  }) => {
    await page.goto(appUrl);
    if (guest) await page.getByRole('button', { name: '访客体验', exact: true }).click();
    else {
      await page.getByRole('button', { name: '在本机生成家长配对码' }).click();
      await page.getByRole('button', { name: '连接家庭' }).click();
    }
    await openPlay(page);
    await page.getByRole('button', { name: '开始节奏鼓岛' }).click();
    await page.getByRole('button', { name: '▶ 开始游戏', exact: true }).click();
    await page.getByRole('button', { name: '听拼音', exact: true }).click();
    await expect(page.locator('button[data-option-id]').first()).toBeEnabled();
    const pattern = guest ? '**/api/v1/guest/operate' : '**/api/v1/games/heartbeat';
    await page.route(pattern, async (route) => {
      const isRenewal = !guest || route.request().postDataJSON().path === '/games/heartbeat';
      if (isRenewal) {
        await new Promise((resolve) => setTimeout(resolve, 9000));
        await route.continue().catch(() => {});
      } else await route.continue();
    });
    await expect(page.getByLabel('游戏已暂停')).toBeVisible({ timeout: 14000 });
    await expect(page.getByLabel('游戏已暂停')).toContainText('连接');
    await expect(page.locator('.game-option')).toHaveCount(0);
    await page.unroute(pattern);
    await page.getByRole('button', { name: '继续游戏', exact: true }).click();
    // REDESIGN-07 requires explicit start on re-entry, even after the clock renews.
    const start = page.getByRole('button', { name: '▶ 开始游戏', exact: true });
    await expect(start).toBeVisible();
    await expect(page.locator('button[data-option-id]').first()).toBeDisabled();
    await start.click();
    await expect(page.locator('button[data-option-id]').first()).toBeEnabled({ timeout: 10000 });
    await page.getByRole('button', { name: '保存并退出游戏' }).click();
    await expect(page.getByRole('heading', { name: '拼音游戏', exact: true })).toBeVisible();
  });
}
