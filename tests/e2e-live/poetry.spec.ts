import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test('POEM-02 选篇、播放、遮文及返回', async ({ page, appUrl }) => {
  await page.goto(appUrl);
  await page
    .getByRole('button', { name: /访客体验/ })
    .first()
    .click();
  await page.locator('#entry-poetry').click();
  for (const selector of ['.poetry-byline ruby', '.poetry-lines ruby']) {
    const glyph = page.locator(selector).first();
    await expect(glyph).toHaveCSS('font-family', /Andika Pinyin.*LXGW WenKai/);
    await expect(glyph.locator('rt')).toHaveCSS('font-family', /Andika Pinyin.*LXGW WenKai/);
  }
  const catalog = page.getByRole('combobox');
  await expect(catalog.locator('option')).toHaveCount(6);
  await expect(page.locator('article')).toContainText('语文园地一');
  await catalog.selectOption('14');
  await expect(page.locator('article')).toContainText('第五单元 · 阅读第2课《江南》');
  await page.getByRole('button', { name: '遮住原文背诵' }).click();
  await page.getByRole('button', { name: '课外', exact: true }).click();
  await expect(page.locator('.poetry-lines')).toBeVisible();
  await expect(page.locator('.poetry-location')).toHaveCount(0);
  await expect(catalog.locator('option')).toHaveCount(10);
  await catalog.selectOption('2');
  await expect(page.locator('article')).toContainText('王之涣');
  await page.getByRole('button', { name: '遮住原文背诵' }).click();
  await expect(page.locator('.poetry-lines ruby')).toHaveCount(0);
  await catalog.selectOption('10');
  await expect(page.locator('article')).toContainText('王翰');
  await expect(page.locator('.poetry-lines ruby').first()).toContainText('葡');
  await page.locator('audio').evaluate(async (audio: HTMLAudioElement) => {
    await audio.play();
  });
  await expect
    .poll(() => page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.currentTime))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: '返回首页' }).click();
  await expect(page.locator('#entry-poetry')).toBeFocused();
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
    await page.getByRole('button', { name: category, exact: true }).click();
    const lines = page.locator('.poetry-lines p');
    for (const width of [1124, 768, 320]) {
      await page.setViewportSize({ width, height: 768 });
      for (const id of await page
        .getByRole('combobox')
        .locator('option')
        .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value))) {
        await page.getByRole('combobox').selectOption(id);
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
