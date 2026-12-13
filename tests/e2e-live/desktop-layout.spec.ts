import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test('UX-13: learning entries use the available desktop width and reflow on resize', async ({
  page,
  appUrl,
}) => {
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  const entries = page.getByRole('navigation', { name: '学习内容' });
  for (const [width, columns] of [
    [1440, 3],
    [1100, 3],
    [390, 1],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect(entries).toBeVisible();
    const layout = await entries.evaluate((nav) => ({
      columns: getComputedStyle(nav).gridTemplateColumns.split(' ').length,
      font: parseFloat(getComputedStyle(nav.querySelector('strong')!).fontSize),
      width: nav.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }));
    expect(layout.columns).toBe(columns);
    expect(layout.pageWidth).toBe(width);
    if (width === 390) expect(layout.font).toBe(24);
    else expect(layout.font).toBeGreaterThan(16);
    if (width === 1440) expect(layout.width).toBeGreaterThan(950);
  }
});
