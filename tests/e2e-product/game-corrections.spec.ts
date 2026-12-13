import { expect, type Page } from '@playwright/test';
import { test } from '../support/real-server';
import { playScene } from '../support/scene-actions';
import catalog from '../../content/games.json' with { type: 'json' };
import curriculum from '../../content/curriculum.json' with { type: 'json' };

test.use({ selectedPinyinSource: true, viewport: { width: 390, height: 844 } });

async function start(page: Page, appUrl: string, title: string) {
  await page.goto(appUrl + '/play.html');
  await page.getByRole('button', { name: '在本机生成家长配对码' }).click();
  await page.getByRole('button', { name: '连接家庭' }).click();
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/sessions') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '开始' + title }).click();
  const session = await (await created).json();
  const first = curriculum.exercises.find((q) => q.id === session.tasks[0].exercise.id)!;
  await page.getByRole('button', { name: '▶ 开始游戏', exact: true }).click();
  await expect(page.locator('button[data-option-id]').first()).toBeEnabled({ timeout: 20000 });
  return {
    correct: first.answer.optionId!,
    wrong: first.options.find((o) => o.id !== first.answer.optionId)!.id,
  };
}

test('FIX-01 Space operates the focused direction button without firing or recording an answer', async ({
  page,
  appUrl,
}) => {
  const { wrong } = await start(page, appUrl, '星际投递');
  const stage = page.locator('.adventure-canvas');
  await page.locator('[data-option-id="' + wrong + '"]').click();
  const x = Number(await stage.getAttribute('data-world-x'));
  const direction = page.locator('.flight-controls button').nth(x > 240 ? 0 : 2);
  await direction.press('Space');
  await expect(stage).not.toHaveAttribute('data-world-x', String(x), { timeout: 1500 });
  await expect(stage).toHaveAttribute('data-in-flight', 'false');
  await expect(stage).toHaveAttribute('data-world-hit', '');
  expect((await (await page.request.get(appUrl + '/api/v1/games')).json()).report.answered).toBe(0);
});

for (const game of catalog.games) {
  test(
    'FIX-02 ' +
      game.scene +
      ' can correct a wrong answer after heartbeat failure without changing first result',
    async ({ page, appUrl }) => {
      const { correct, wrong } = await start(page, appUrl, game.title);
      await playScene(page, wrong);
      await expect(page.locator('.scene-hint')).toBeVisible();
      const target = page.locator('[data-option-id="' + correct + '"]');
      await expect(target).toBeEnabled({ timeout: 20000 });
      const url = '**/api/v1/games/heartbeat';
      await page.route(url, (route) => route.abort());
      await expect(page.getByLabel('游戏已暂停')).toBeVisible({ timeout: 14000 });
      await page.unroute(url);
      await page.getByRole('button', { name: '继续游戏', exact: true }).click();
      await page.getByRole('button', { name: '▶ 开始游戏', exact: true }).click();
      await expect(target).toBeEnabled({ timeout: 10000 });
      await playScene(page, correct);
      await expect(page.locator('.scene-nav')).toContainText('任务 2 /');
      const report = (await (await page.request.get(appUrl + '/api/v1/games')).json()).report;
      expect(report.answered).toBe(1);
      expect(report.independentCorrect).toBe(0);
    },
  );
}

test('UX-09 keyboard and pointer jumps wait for audio, focused fruit uses its own action', async ({
  page,
  appUrl,
}) => {
  const { correct } = await start(page, appUrl, '森林跑酷');
  const canvas = page.locator('.adventure-canvas');
  await page.getByRole('button', { name: '听拼音', exact: true }).click();
  await canvas.focus();
  await page.keyboard.press('ArrowUp');
  await canvas.click();
  await page.waitForTimeout(200);
  await expect(canvas).toHaveAttribute('data-world-y', '330');
  const pick = page.locator('[data-option-id="' + correct + '"]');
  await expect(pick).toBeEnabled({ timeout: 10000 });
  await pick.press('Space');
  await expect(page.locator('.scene-nav')).toContainText('任务 2 /');
});

test('UX-10 tapping the actual pinyin at the dock routes around reefs', async ({
  page,
  appUrl,
}) => {
  const { correct } = await start(page, appUrl, '河湾划船');
  const target = page.locator('[data-option-id="' + correct + '"]');
  const index = await target.evaluate((el) => Array.from(el.parentElement!.children).indexOf(el));
  const label = page.locator('.adventure-canvas svg text').nth(index);
  const box = (await label.boundingBox())!;
  const areas = await target.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    return [0.09, 0.2, 0.79].map(
      (part) =>
        document
          .elementFromPoint(rect.x + rect.width / 2, rect.y + part * rect.height)
          ?.closest('button') === button,
    );
  });
  expect(areas).toEqual([true, true, true]);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.scene-nav')).toContainText('任务 2 /', { timeout: 12000 });
  expect(
    (await (await page.request.get(appUrl + '/api/v1/games')).json()).report.independentCorrect,
  ).toBe(1);
});

test('UX-10 narrow drum pads stay below the entire track, empty beats do not submit', async ({
  page,
  appUrl,
}) => {
  await start(page, appUrl, '节奏鼓岛');
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [390, 844],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    const track = (await page.locator('.adventure-canvas').boundingBox())!;
    const pad = (await page.locator('.adventure-drum-picks button').first().boundingBox())!;
    expect(pad.y).toBeGreaterThan(track.y + track.height);
    expect(pad.y + pad.height).toBeLessThanOrEqual(height);
  }
  await page.locator('.adventure-drum-picks button[data-beat="false"]').first().click();
  await expect(page.locator('.adventure-motor-note')).toBeVisible();
  expect((await (await page.request.get(appUrl + '/api/v1/games')).json()).report.answered).toBe(0);
});

test('UX-11 first hint records help, second identifies the dock without a second hint request', async ({
  page,
  appUrl,
}) => {
  const { correct } = await start(page, appUrl, '河湾划船');
  const help = page.getByRole('button', { name: '听提示', exact: true });
  let hints = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/hint')) hints++;
  });
  await help.click();
  await expect(page.locator('.scene-hint')).toContainText('再点一次');
  await expect(page.locator('[data-option-id].highlight')).toHaveCount(0);
  await expect(page.locator('[data-option-id]').first()).toBeEnabled({ timeout: 15000 });
  const spoken = page.waitForResponse(
    (r) => r.url().endsWith('/voice/ui-game_find_boat') && r.ok(),
  );
  await help.click();
  await spoken;
  await expect(page.locator('[data-option-id].highlight')).toHaveAttribute(
    'data-option-id',
    correct,
  );
  expect(hints).toBe(1);
  await page.locator('[data-option-id="' + correct + '"]').click({ timeout: 15000 });
  await expect(page.locator('.scene-nav')).toContainText('任务 2 /', { timeout: 12000 });
  const report = (await (await page.request.get(appUrl + '/api/v1/games')).json()).report;
  expect(report.hints).toBe(1);
  expect(report.independentCorrect).toBe(0);
});
