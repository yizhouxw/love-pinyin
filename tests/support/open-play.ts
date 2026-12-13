import type { Page } from '@playwright/test';
export async function openPlay(page: Page) {
  await page.locator('#entry-pinyin,.game-zone').first().waitFor();
  const guest = await page.getByLabel('访客模式').isVisible();
  await page.goto(new URL('/play.html', page.url()).href);
  if (guest) {
    const start = page.getByRole('button', { name: '访客体验', exact: true });
    await start.or(page.locator('.game-zone')).first().waitFor();
    if (await start.isVisible()) await start.click();
  }
  await page.locator('.game-zone').waitFor();
}
