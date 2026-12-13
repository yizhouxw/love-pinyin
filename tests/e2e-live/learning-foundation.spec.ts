import { openPlay } from '../support/open-play';
import { expect, type Locator } from '@playwright/test';
import { test } from '../support/real-server';
import { pairForHouseholdMaterial } from '../support/household-material';

async function touchControls(controls: Locator) {
  expect(await controls.count()).toBeGreaterThan(0);
  const tooSmall = await controls.evaluateAll((nodes) =>
    nodes
      .filter((node) => {
        const box = node.getBoundingClientRect();
        return box.width < 48 || box.height < 48;
      })
      .map((node) => node.getAttribute('aria-label') ?? node.textContent),
  );
  expect(tooSmall).toEqual([]);
}

test('CORE-01 guest voice changes stay in the tab and clear on exit', async ({ page, appUrl }) => {
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  const toggle = page.getByRole('checkbox', { name: '语音引导', exact: true });
  await toggle.uncheck();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('love-pinyin.guidance'))).toBeNull();
  await page.getByRole('button', { name: '清除并退出访客', exact: true }).first().click();
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await expect(toggle).toBeChecked();
});

test('CORE-03 poem clips can stop, recover from errors and cannot resume on pagehide', async ({
  page,
  appUrl,
}) => {
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await page.locator('#entry-texts').click();
  await page.locator('#entry-poetry').click();
  const first = page.locator('.poetry-meaning').first();
  await page.route('**/poetry/*-meaning.wav', (route) => route.fulfill({ status: 503 }));
  await first.click();
  await expect(page.getByRole('status')).toContainText('播放失败');
  await page.unroute('**/poetry/*-meaning.wav');
  await first.click();
  await expect(page.locator('.poetry-active')).toHaveCount(1);
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.poetry-active')).toHaveCount(0);
  await page.locator('audio').evaluate((a: HTMLAudioElement) => a.play());
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(page.locator('audio')).toHaveJSProperty('paused', true);
  await first.click();
  await expect(page.locator('.poetry-active')).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(page.locator('.poetry-active')).toHaveCount(0);
  await expect(first).toHaveAttribute('aria-pressed', 'false');
});

test('UX-01/02 course picker and working dictation remain reachable after rotation', async ({
  page,
  appUrl,
}) => {
  await pairForHouseholdMaterial(page, appUrl);
  await page.locator('#entry-word-practice').click();
  await expect(page.getByRole('button', { name: '词语听写' })).toHaveCount(0);
  const picker = page.locator('.word-course-trigger');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [1100, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await touchControls(page.locator('.word-course-bar button:visible'));
    await expect(picker).toBeInViewport({ ratio: 0.99 });
    await picker.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toBeFocused();
  }
  await page.getByRole('button', { name: '下一课', exact: true }).click();
  await page.getByRole('button', { name: '词语听写' }).click();
  await expect(page.locator('.word-answer-placeholder')).toBeVisible();
  await expect(page.locator('.word-dictation img')).toBeHidden();
  await page.getByRole('button', { name: '返回首页' }).click();
  await page.locator('#entry-texts').click();
  await page.locator('#entry-poetry').click();
  await touchControls(page.locator('.poetry-meaning'));
});

test('UX-03 family learning controls across phone, landscape and desktop', async ({
  page,
  appUrl,
}, info) => {
  await pairForHouseholdMaterial(page, appUrl);
  const home = page.getByRole('button', { name: '返回首页', exact: true });
  async function check(screen: string, selector: string) {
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
      });
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
      await touchControls(page.locator(selector));
      if (screen === 'games') {
        const title = page.locator('.game-zone-heading h1');
        expect(
          await title.evaluate((h) => h.clientHeight / parseFloat(getComputedStyle(h).lineHeight)),
        ).toBeLessThan(1.1);
      }
      if (process.env.LP_CAPTURE_UX === '1')
        await page.screenshot({ path: info.outputPath(screen + '-' + width + '.png') });
    }
  }
  await check('home', '.study-tracks > button');
  await openPlay(page);
  await check('games', '.game-zone-heading > button,.game-zone-nav summary');
  await page.goto(appUrl);
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.locator('.daily-sections button').first().click();
  await check(
    'daily',
    '.daily-section-arrow,.daily-actions > button,.daily-actions summary,.daily-next > button',
  );
  await home.click();
  await page.getByRole('button', { name: '拼音 · 课堂学习', exact: true }).click();
  await page.getByRole('button', { name: '写一写', exact: true }).click();
  await check('writing', '.writing-step-toggle,.writing-controls[aria-label="笔顺播放"] > button');
  await home.click();
  await page.getByRole('button', { name: '家长管理', exact: true }).click();
  await page.getByRole('button', { name: '我是家长，继续' }).click();
  await check('parent', 'main button.quiet:visible');
});
