import { openPlay } from '../support/open-play';
import { expect } from '@playwright/test';
import games from '../../content/games.json' with { type: 'json' };
import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';

test.use({ selectedPinyinSource: true });

test('AUDIT-01 walk all teaching areas and game scenes with a real household', async ({
  page,
  appUrl,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  const home = () => click('返回首页');

  async function inspect(screen: string) {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [667, 375],
      [1100, 800],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo(0, 0);
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      });
      // Horizontal lists are intentionally scrollable. The page itself must fit.
      const violations = await page.evaluate(() => {
        const issues: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) issues.push('page width');
        const root = document.querySelector('dialog[open]') ?? document;
        for (const el of root.querySelectorAll<HTMLElement>('button,summary,select')) {
          if (!el.checkVisibility({ visibilityProperty: true }) || !el.getClientRects().length)
            continue;
          const box = el.getBoundingClientRect();
          if (box.width < 47.99 || box.height < 47.99)
            issues.push(
              [el.ariaLabel || el.innerText.slice(0, 24), box.width, box.height].join(' '),
            );
        }
        return issues;
      });
      expect.soft(violations, screen + ' ' + width).toEqual([]);
      if (process.env.LP_CAPTURE_UX === '1')
        await page.screenshot({ path: info.outputPath(screen + '-' + width + '.png') });
    }
  }
  await page.goto(appUrl);
  await inspect('pair');
  await pairForHouseholdMaterial(page, appUrl);
  await inspect('home');
  await page.locator('#entry-poetry').click();
  await expect(page.locator('.poetry-lines')).toBeVisible();
  await inspect('poetry');
  await click('遮住原文背诵');
  await inspect('poem-hide');
  await page.locator('.word-course-trigger').click();
  await inspect('poem-picker');
  await page.keyboard.press('Escape');
  await home();
  await page.locator('#entry-texts').click();
  await expect(page.locator('.word-passage')).toContainText('天地分上下');
  await inspect('texts');
  await home();
  await page.locator('#entry-word-practice').click();
  await expect(page.locator('.word-grid')).toBeVisible();
  await inspect('word-practice');
  await click('上一课');
  await expect(page.getByRole('button', { name: '词语听写' })).toHaveCount(0);
  await inspect('dictation');
  await page.getByRole('button', { name: '下一课', exact: true }).click();
  await page.getByRole('button', { name: '词语听写' }).click();
  await inspect('dictation-ready');
  await click('揭晓答案');
  await inspect('dictation-reveal');
  await page.locator('.word-modes button').last().click();
  await inspect('recite');
  await page.locator('.word-course-trigger').click();
  await inspect('word-picker');
  await page.keyboard.press('Escape');
  await home();
  await page.locator('#entry-daily-reading').click();
  await expect(page.locator('.daily-sections button').first()).toBeVisible();
  await inspect('daily-reading');
  await page.locator('.daily-sections button').first().click();
  await inspect('reader');
  await click('换练习');
  await inspect('daily-picker');
  await page.keyboard.press('Escape');
  await home();
  await openPlay(page);
  await expect(page.locator('.game-zone-heading')).toBeVisible();
  await inspect('games');
  for (const game of games.games) {
    await page.getByRole('button', { name: '开始' + game.title }).click();
    await click('▶ 开始游戏');
    await expect(page.locator('.adventure-canvas')).toHaveAttribute('data-started', 'true');
    await inspect(game.scene);
    await page.getByRole('button', { name: /保存并退出游戏/ }).click();
    await expect(page.locator('.game-zone-heading')).toBeVisible();
  }
  await page.getByRole('button', { name: /进入拼音小卖部/ }).click();
  await expect(page.locator('.shop-shelves')).toBeVisible();
  await inspect('shop');
  await page
    .getByRole('button', { name: /回游戏乐园/ })
    .first()
    .click();
  await page.goto(appUrl);
  await click('家长管理');
  await click('我是家长，继续');
  await inspect('parent');
  await home();
  await click('拼音课堂');
  await inspect('class');
  await click('写一写');
  await inspect('writing');
  await click('练一练');
  await page.getByRole('button', { name: /开始本课练习/ }).click();
  await expect(page.locator('.question-intro')).toBeVisible();
  await inspect('question');
  expect(errors).toEqual([]);
});
