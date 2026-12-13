import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test.use({ selectedPinyinSource: true });

test('PLAY-09: spoken shopping list, clues, themed reading and shared basket', async ({
  page,
  appUrl,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const clip = (id: string) =>
    page.waitForResponse((r) => r.url().endsWith('/voice/ui-shop_list_' + id) && r.ok(), {
      timeout: 10000,
    });
  await page.goto(appUrl + '/play.html');
  await button('访客体验').click();
  await button('进入拼音小卖部').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await button('购物任务').press('Enter');
  await page.screenshot({ path: test.info().outputPath('missions.png') });
  const bear = clip('bear');
  await button('小熊的早餐').click();
  await bear;
  await expect(page.locator('.shop-mission-items img')).toHaveCount(2);
  const again = clip('again');
  await button('选择苹果').click();
  await again;
  await expect(page.locator('.shop-mission')).toContainText('再看看图片');
  await expect(button('购物车 0 / 6')).toBeVisible();
  await expect(button('读完了，加入购物车')).toBeHidden();
  await page.getByRole('checkbox', { name: '语音引导' }).uncheck();
  const reply = clip('reply');
  await button('听示范回答').click();
  await reply;
  await page.setViewportSize({ width: 320, height: 568 });
  await button('选择牛奶').click();
  await expect(page.locator('.shop-target')).toHaveText('a');
  await button('句子拼读').click();
  await expect(page.locator('.shop-target')).toHaveAttribute(
    'aria-label',
    'mèi mei xǐ huan hē niú nǎi.',
  );
  await expect(button('购物车 0 / 6')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '结算购物车' })).toBeInViewport({ ratio: 1 });
  await button('读完了，加入购物车').click();
  await button('‹ 继续挑商品').click();
  await expect(page.locator('.shop-mission-items [data-collected=true]')).toHaveText(/牛奶/);
  await button('购物任务').click();
  await button('自由购物').click();
  await expect(button('购物车 1 / 6')).toBeVisible();
  await button('购物任务').click();
  await button('小熊的早餐').click();
  await expect(button('选择牛奶')).toBeDisabled();
  await button('选择面包').click();
  await button('音节拼读').click();
  await page.getByRole('checkbox', { name: '语音引导' }).check();
  const done = clip('done');
  await button('读完了，加入购物车').click();
  await done;
  await button('‹ 继续挑商品').click();
  await expect(page.locator('.shop-mission')).toContainText('都买齐啦');
  await expect(page.locator('.shop-product:enabled')).toHaveCount(0);
  await button('购物任务').click();
  await expect(button('小熊的早餐')).toBeDisabled();
  await button('小兔的水果沙拉').click();
  await button('购物车 2 / 6').click();
  await expect(page.locator('.shop-total strong')).toHaveText('¥9.00');
});

test('PLAY-09: list, task shelf and checkout fit phone, tablet and desktop', async ({
  page,
  appUrl,
}) => {
  await page.goto(appUrl + '/play.html');
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await page.getByRole('button', { name: '进入拼音小卖部' }).click();
  await page.getByRole('checkbox', { name: '语音引导' }).uncheck();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [844, 390],
    [768, 1024],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: '购物任务', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '选择购物任务' });
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await expect(dialog.getByRole('button', { name: '自由购物' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: '小猫去画画' }).click();
    await expect(page.locator('.shop-product')).toHaveCount(6);
    await page.screenshot({ path: test.info().outputPath(`list-${width}.png`) });
    await page.getByRole('button', { name: '选择笔记本', exact: true }).click();
    await expect(page.locator('.shop-mission')).toContainText('再看看图片');
    await expect(page.locator('.shop-product').last()).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('button', { name: '结算购物车' })).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBeTruthy();
  }
});
