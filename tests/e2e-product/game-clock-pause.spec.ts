import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import gameCatalog from '../../content/games.json' with { type: 'json' };
import type { GameClock } from '../../src/domain/games';

test.use({ selectedPinyinSource: true });

test('FIX-03 Web start screen, manual pause, settings and help only charge while playing', async ({
  page,
  appUrl,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const status = async (): Promise<GameClock> =>
    (await (await page.request.get(appUrl + '/api/v1/games')).json()).clock;
  const pause = async (name: string) => {
    const response = page.waitForResponse((r) => r.url().endsWith('/games/pause') && r.ok());
    await button(name).click();
    const stopped: GameClock = await (await response).json();
    expect(stopped.leaseSeconds).toBe(0);
    return stopped;
  };
  await page.goto(appUrl + '/play.html');
  await button('在本机生成家长配对码').click();
  await button('连接家庭').click();
  await page.getByRole('button', { name: '开始星际投递' }).click();
  await expect(button('▶ 开始游戏')).toBeVisible();
  expect((await status()).leaseSeconds).toBe(0);
  await button('▶ 开始游戏').click();
  const target = page.locator('[data-option-id]').first();
  await expect(target).toBeEnabled({ timeout: 15000 });
  const paused = await pause('Ⅱ 暂停');
  expect(paused.sessionSeconds).toBeGreaterThan(0);
  // Wait beyond a real renewal tick. Both totals must remain exactly stable.
  await page.waitForTimeout(gameCatalog.policy.heartbeatSeconds * 1000 + 300);
  const after = await status();
  expect(after.dailySeconds).toBe(paused.dailySeconds);
  expect(after.sessionSeconds).toBe(paused.sessionSeconds);
  expect(after.leaseSeconds).toBe(0);

  // A continue click alone cannot unlock the stage before the fresh grant.
  const heartbeat = '**/api/v1/games/heartbeat';
  let unblock!: () => void;
  const pending = new Promise<void>((resolve) => {
    unblock = resolve;
  });
  await page.route(
    heartbeat,
    async (route) => {
      await pending;
      await route.continue();
    },
    { times: 1 },
  );
  const renewal = page.waitForRequest(heartbeat);
  await button('▶ 继续游戏').click();
  await renewal;
  await expect(target).toBeDisabled();
  unblock();
  await expect(target).toBeEnabled();

  for (const name of ['⚙ 游戏设置', '玩法与故事']) {
    await pause(name);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(target).toBeEnabled();
    expect((await status()).leaseSeconds).toBeGreaterThan(0);
  }
  await pause('Ⅱ 暂停');
  await button('⚙ 游戏设置').click();
  await button('应用设置').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(button('▶ 继续游戏')).toBeVisible();
  expect((await status()).leaseSeconds).toBe(0);
});

test('FIX-03 resuming the shop waits for its outstanding pause response', async ({
  page,
  appUrl,
}) => {
  await page.goto(appUrl + '/play.html');
  await page.getByRole('button', { name: '在本机生成家长配对码' }).click();
  await page.getByRole('button', { name: '连接家庭' }).click();
  await page.getByRole('button', { name: '进入拼音小卖部' }).click();
  const product = page.locator('.shop-product').first();
  await expect(product).toBeEnabled();
  const pause = '**/api/v1/games/pause';
  let unblock!: () => void;
  const pending = new Promise<void>((resolve) => {
    unblock = resolve;
  });
  await page.route(
    pause,
    async (route) => {
      await pending;
      await route.continue();
    },
    { times: 1 },
  );
  const released = page.waitForRequest(pause);
  await page.getByRole('button', { name: '⏸ 暂停' }).click();
  await released;
  const renewal = page.waitForRequest('**/api/v1/games/heartbeat');
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await page.waitForTimeout(300);
  await expect(page.getByLabel('游戏已暂停')).toBeVisible();
  unblock();
  await renewal;
  await expect(product).toBeEnabled();
  expect(
    (await (await page.request.get(appUrl + '/api/v1/games')).json()).clock.leaseSeconds,
  ).toBeGreaterThan(0);
});

test('FIX-03 failed renewal pauses locally without a follow-up fetch during reload', async ({
  page,
  appUrl,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto(appUrl + '/play.html');
  await button('在本机生成家长配对码').click();
  await button('连接家庭').click();
  await page.getByRole('button', { name: '开始星际投递' }).click();
  await button('▶ 开始游戏').click();
  await expect(page.locator('[data-option-id]').first()).toBeEnabled({ timeout: 15000 });
  let requests = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/games/pause')) requests++;
  });
  await page.route('**/games/heartbeat', (route) => route.abort('failed'));
  await expect(page.getByLabel('游戏已暂停')).toBeVisible({ timeout: 12000 });
  expect(requests).toBe(0);
});
