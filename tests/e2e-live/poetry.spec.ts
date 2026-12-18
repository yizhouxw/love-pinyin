import { observeReadingMedia } from '../support/media-log';
import poems from '../../content/poetry.json' with { type: 'json' };
import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test('POEM-02 选篇、播放、遮文及返回', async ({ page, appUrl }) => {
  await page.goto(appUrl);
  await page
    .getByRole('button', { name: /访客体验/ })
    .first()
    .click();
  await page.getByRole('button', { name: '诗词积累', exact: true }).click();
  await expect(page.getByRole('heading', { name: '诗词积累', exact: true })).toBeVisible();
  for (const selector of ['.poetry-byline ruby', '.poetry-lines ruby']) {
    const glyph = page.locator(selector).first();
    await expect(glyph).toHaveCSS('font-family', /Andika Pinyin.*LXGW WenKai/);
    await expect(glyph.locator('rt')).toHaveCSS('font-family', /Andika Pinyin.*LXGW WenKai/);
  }
  const catalog = page.getByRole('button', { name: /^选择篇目，当前/ });
  const options = page.locator('.poetry-option button');
  await catalog.click();
  await expect(options).toHaveCount(6);
  await expect(page.locator('article')).toContainText('语文园地一');
  await options.filter({ hasText: '江南' }).click();
  await expect(catalog).toBeFocused();
  await page.getByRole('button', { name: '遮住原文背诵' }).click();
  await catalog.click();
  await page.getByRole('button', { name: '课外', exact: true }).click();
  await expect(options).toHaveCount(10);
  await page.keyboard.press('Escape');
  await expect(catalog).toBeFocused();
  await expect(page.locator('.poetry-lines')).toBeHidden();
  await catalog.click();
  await expect(options.filter({ hasText: '江南' })).toBeFocused();
  await page.getByRole('button', { name: '课外', exact: true }).click();
  await options.filter({ hasText: '王之涣' }).filter({ hasText: '凉州词' }).click();
  await expect(page.locator('.poetry-location')).toHaveCount(0);
  await catalog.click();
  await options.filter({ hasText: '王翰' }).click();
  await expect(page.locator('.poetry-lines ruby').first()).toContainText('葡');
  await page.locator('audio').evaluate(async (audio: HTMLAudioElement) => {
    await audio.play();
  });
  await expect
    .poll(() => page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: '返回首页' }).click();
  await expect(page.locator('#entry-poetry')).toBeFocused();
  await page.locator('#entry-poetry').click();
  await expect(catalog).toHaveAccessibleName(/凉州词.*王翰/);
  await page.reload();
  await expect(catalog).toHaveAccessibleName(/凉州词.*王翰/);
});

for (const category of ['课内', '课外'])
  test(`POEM-04 ${category} wide couplets and narrow verse lines fit the reading area`, async ({
    page,
    appUrl,
  }) => {
    await page.goto(appUrl);
    await page
      .getByRole('button', { name: /访客体验/ })
      .first()
      .click();
    await page.locator('#entry-poetry').click();

    const lines = page.locator('.poetry-lines p');
    for (const width of [1124, 768, 320]) {
      await page.setViewportSize({ width, height: 768 });
      for (const poem of poems.filter((item) => item.category === category)) {
        await page.getByRole('button', { name: /^选择篇目，当前/ }).click();
        await page.getByRole('button', { name: category, exact: true }).click();
        await page
          .locator('.poetry-option button')
          .filter({ hasText: poem.title })
          .filter({ hasText: poem.author })
          .click();
        const characters = lines.first().locator('.poetry-cell');
        const widths = await characters.evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().width),
        );
        expect(new Set(widths).size).toBe(1);
        const annotationsFit = await lines
          .locator('rt')
          .evaluateAll((nodes) =>
            nodes.every(
              (node) =>
                node.getBoundingClientRect().width <=
                node.closest('.poetry-cell')!.getBoundingClientRect().width,
            ),
          );
        expect(annotationsFit).toBe(true);
        const first = (await lines.first().boundingBox())!;
        const second = (await lines.nth(1).boundingBox())!;
        if (width >= 768) {
          expect(second.y).toBe(first.y);
          const last = (await lines.last().boundingBox())!;
          expect(last.y + last.height).toBeLessThan(768);
        } else {
          expect(second.y).toBeGreaterThan(first.y);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
      }
    }
  });

test('POEM-09 家庭重新打开后恢复最后确认的篇目', async ({ page, context, appUrl }) => {
  await page.goto(appUrl);
  await page.getByRole('button', { name: '在本机生成家长配对码' }).click();
  const code = (await page.locator('.pair-code').innerText()).match(/[A-Z2-9]{8}/)![0];
  await page.getByLabel('家长配对码').fill(code);
  await page.getByRole('button', { name: '连接家庭' }).click();
  await page.locator('#entry-poetry').click();
  const catalog = page.getByRole('button', { name: /^选择篇目，当前/ });
  await catalog.click();
  await page.locator('.poetry-option button').filter({ hasText: '江南' }).click();
  await catalog.click();
  await page.getByRole('button', { name: '课外', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(appUrl);
  await reopened.locator('#entry-poetry').click();
  await expect(reopened.getByRole('heading', { name: '江南' })).toBeVisible();
});

test('POEM-10/11 整首跟读、逐句点读及主动解读', async ({ page, appUrl }) => {
  const clips: string[] = [];
  page.on('request', (request) => {
    if (/\/poetry\/11-/.test(request.url())) clips.push(request.url());
  });
  await page.goto(appUrl);
  await page
    .getByRole('button', { name: /访客体验/ })
    .first()
    .click();
  await page.locator('#entry-poetry').click();
  const audio = page.locator('audio');
  await audio.evaluate(async (a: HTMLAudioElement) => {
    await a.play();
    a.currentTime = 8.9;
  });
  const rows = page.locator('.poetry-lines p');
  await expect(rows.nth(2)).toHaveClass(/poetry-active/);
  await rows.nth(0).locator('.poetry-verse').click();
  await expect(rows.first()).toHaveClass(/poetry-active/);
  await expect(page.locator('.poetry-active')).toHaveCount(0);
  expect(clips.some((url) => url.endsWith('-meaning.wav'))).toBe(false);
  const last = rows.last();
  const compactBox = await last.boundingBox();
  await rows.nth(1).locator('.poetry-meaning').click();
  await expect(page.locator('.poetry-note')).toHaveCount(0);
  expect(await last.boundingBox()).toEqual(compactBox);
  await expect(rows.nth(1)).toHaveClass(/poetry-active/);
  expect(clips.some((url) => url.endsWith('11-2-meaning.wav'))).toBe(true);
  await page.getByRole('button', { name: '显示解读' }).click();
  await expect(rows.locator('.poetry-note')).toHaveCount(4);
  await expect(rows.nth(1).locator('.poetry-note')).toContainText('脖子');
  const expandedBox = await last.boundingBox();
  await rows.nth(2).locator('.poetry-meaning').click();
  await expect(rows.nth(2)).toHaveClass(/poetry-active/);
  expect(await last.boundingBox()).toEqual(expandedBox);
  await page.getByRole('button', { name: '收起解读' }).click();
  await expect(page.locator('.poetry-note')).toHaveCount(0);
  expect(await last.boundingBox()).toEqual(compactBox);
});

test('POEM-13 竖屏按整首实际宽度排列解读按钮', async ({ page, appUrl }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(appUrl);
  await page
    .getByRole('button', { name: /访客体验/ })
    .first()
    .click();
  await page.locator('#entry-poetry').click();
  await page.evaluate(() => document.fonts.ready);
  const rows = page.locator('.poetry-lines p');
  async function expectLayout(side: boolean) {
    await expect
      .poll(() =>
        rows.evaluateAll((nodes, beside) => {
          const buttons = nodes.map((node) =>
            node.querySelector('.poetry-meaning')!.getBoundingClientRect(),
          );
          return nodes.every((node, index) => {
            const verse = node.querySelector('.poetry-verse')!.getBoundingClientRect();
            const button = buttons[index]!;
            return beside
              ? button.left >= verse.right &&
                  button.top < verse.bottom &&
                  Math.abs(button.right - buttons[0]!.right) < 1
              : button.top >= verse.bottom - 1;
          });
        }, side),
      )
      .toBe(true);
  }
  await expectLayout(true);
  await rows.first().locator('.poetry-meaning').click();
  await expect(rows.first()).toHaveClass(/poetry-active/);
  await page.getByRole('button', { name: '显示解读' }).click();
  await expect(rows.first().locator('.poetry-note')).toBeVisible();
  await expectLayout(true);
  await page.getByRole('button', { name: /选择篇目，当前/ }).click();
  await page.getByRole('button', { name: '课外', exact: true }).click();
  await page
    .locator('.poetry-option button')
    .filter({ hasText: '王之涣' })
    .filter({ hasText: '凉州词' })
    .click();
  await page.setViewportSize({ width: 320, height: 700 });
  await expectLayout(false);
  await page.setViewportSize({ width: 414, height: 896 });
  await expectLayout(true);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '24px';
  });
  await expectLayout(false);
});

test('POEM-15 敕勒川连续读到阴山下时不切速，单句沿用同一语速', async ({ page, appUrl }) => {
  await observeReadingMedia(page);
  await page.goto(appUrl);
  await page
    .getByRole('button', { name: /访客体验/ })
    .first()
    .click();
  await page.locator('#entry-poetry').click();
  await page.getByRole('button', { name: /^选择篇目，当前/ }).click();
  await page.getByRole('button', { name: '课外', exact: true }).click();
  await page.locator('.poetry-option button').filter({ hasText: '敕勒歌' }).click();
  const audio = page.locator('audio');
  const start = poems.find((p) => p.title === '敕勒歌')!.lines[0]!.start;
  await audio.evaluate(async (a: HTMLAudioElement, time) => {
    a.addEventListener('ratechange', () => (a.dataset.rateChanged = 'yes'));
    await a.play();
    a.currentTime = time;
  }, start);
  const rows = page.locator('.poetry-lines p');
  await expect(rows.first()).toHaveClass(/poetry-active/);
  await expect(rows.nth(1)).toHaveClass(/poetry-active/);
  await expect(rows.nth(2)).toHaveClass(/poetry-active/);
  expect(await audio.getAttribute('data-rate-changed')).toBeNull();
  await expect(audio).toHaveJSProperty('playbackRate', 1);
  const line = page.locator('.poetry-lines p').nth(1);
  const clipRate = (suffix: string) =>
    page.evaluate(
      (path) =>
        window.readingMediaEvents.find(
          (event) => event.type === 'start' && event.source.endsWith(path),
        )?.rate,
      suffix,
    );
  await line.locator('.poetry-verse').click();
  await expect.poll(() => clipRate('/poetry/4-2.wav')).toBe(1);
  await line.locator('.poetry-meaning').click();
  await expect.poll(() => clipRate('/poetry/4-2-meaning.wav')).toBe(1);
});
