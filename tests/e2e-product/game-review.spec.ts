import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { playScene } from '../support/scene-actions';
import curriculum from '../../content/curriculum.json' with { type: 'json' };
import type { Session } from '../../src/domain/learning-api';

test.use({ selectedPinyinSource: true, viewport: { width: 320, height: 720 } });

for (const retryCorrect of [true, false]) {
  test(
    'UX-11 A single optional sound review preserves the game record and time, retry ' +
      (retryCorrect ? 'correct' : 'missed'),
    async ({ page, appUrl }) => {
      await page.goto(appUrl + '/play.html');
      await page.getByRole('button', { name: '在本机生成家长配对码' }).click();
      await page.getByRole('button', { name: '连接家庭' }).click();
      await page.getByLabel('星际投递每关题量').selectOption('3');
      const created = page.waitForResponse(
        (r) => r.url().endsWith('/sessions') && r.request().method() === 'POST',
      );
      await page.getByRole('button', { name: '开始星际投递' }).click();
      const { tasks }: Session = await (await created).json();
      const answers = tasks.map(
        ({ exercise }) => curriculum.exercises.find((q) => q.id === exercise.id)!.answer.optionId!,
      );
      const first = tasks[0]!.exercise;
      const wrong = first.options.find((o) => o.id !== answers[0])!;
      const correct = first.options.find((o) => o.id === answers[0])!;
      await playScene(page, wrong.id);
      await expect(page.locator('.scene-hint')).toBeVisible();
      for (const [i, id] of answers.entries()) {
        await expect(page.locator('.scene-nav')).toContainText('任务 ' + (i + 1) + ' /');
        await playScene(page, id);
      }
      await expect(page.getByLabel('本次练习小结')).toContainText('首次待巩固：1 题');
      const stats = async () => (await page.request.get(appUrl + '/api/v1/games')).json();
      await expect.poll(async () => (await stats()).clock.leaseSeconds).toBe(0);
      const before = await stats();
      expect(before.report.answered).toBe(3);
      expect(before.report.independentCorrect).toBe(2);
      const offered = page.getByRole('button', { name: /再练一题/ });
      const guide = page.waitForResponse(
        (r) => r.url().endsWith('/voice/ui-game_replay') && r.ok(),
      );
      await offered.click();
      await guide;
      const review = page.getByRole('region', { name: '再练一题' });
      const options = review.locator('.game-review-options button');
      await expect(options.first()).toBeDisabled();
      await expect(options.first()).toBeEnabled({ timeout: 15000 });
      await expect(options).toHaveText(
        [...first.options.slice(1), first.options[0]!].map((o) => o.label),
      );
      const pick = (label: string) =>
        review.getByRole('button', { name: label, exact: true }).click();
      await pick(wrong.label);
      await expect(review.getByRole('status')).toContainText('再听一遍');
      await expect(options.first()).toBeEnabled({ timeout: 15000 });
      await page.screenshot({ path: test.info().outputPath('review.png'), fullPage: true });
      await pick(retryCorrect ? correct.label : wrong.label);
      await expect(review.getByRole('status')).toContainText(
        (retryCorrect ? '答对啦！' : '要找的是') + ' ' + correct.label,
      );
      await expect(options).toHaveCount(0);
      await expect(offered).toHaveCount(0);
      const after = await stats();
      expect(after.report).toEqual(before.report);
      expect(after.clock.sessionSeconds).toBe(before.clock.sessionSeconds);
      expect(after.clock.leaseSeconds).toBe(0);
      await page.getByRole('button', { name: '回到游戏乐园' }).click();
      await expect(page.locator('.game-zone')).toBeVisible();
    },
  );
}
