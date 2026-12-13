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
