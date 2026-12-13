import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { test } from '../support/real-server';

test('VOICE-09: Qwen Chinese voices all decode through the real local API', async ({
  page,
  appUrl,
}) => {
  test.setTimeout(120000);
  const manifest = JSON.parse(await readFile('resources/audio/manifest.json', 'utf8')) as {
    assets: {
      id: string;
      file: string;
      purpose: string;
      sourceType: string;
      voice?: string;
      speaker?: string;
      modelRevision?: string;
    }[];
  };
  const narration = manifest.assets.filter((asset) => asset.purpose === 'chinese-instruction');
  const status = await (await page.request.get(`${appUrl}/api/v1/guest/learning-audio`)).json();
  expect(narration.map((asset) => asset.id).sort()).toEqual(Object.keys(status.narration).sort());
  expect(Object.values(status.narration).every((available) => available === true)).toBe(true);
  expect(narration.every((asset) => asset.sourceType === 'local-open-tts')).toBe(true);
  expect(narration.every((asset) => asset.voice === 'Qwen3-TTS-12Hz-1.7B-CustomVoice')).toBe(true);
  expect(narration.every((asset) => asset.speaker === 'Serena')).toBe(true);
  expect(
    narration.every((asset) => asset.modelRevision === '52f4770fd9726457eae3d3b6aa92047a25a10776'),
  ).toBe(true);
  const ids = [...new Map(narration.map((asset) => [asset.file, asset.id])).values()];
  expect(ids.length).toBeGreaterThan(0);
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const source = this.getAttribute('data-learning-source') || this.src;
      if (source.includes('/voice/daily-ui-intro'))
        (window as Window & { dailyIntroMedia?: HTMLMediaElement }).dailyIntroMedia = this;
      return play.call(this);
    };
  });
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  const decoded = await page.evaluate(async (ids) => {
    const context = new AudioContext();
    try {
      for (const id of ids) {
        const response = await fetch(`/api/v1/guest/voice/${id}`);
        if (!response.ok) throw new Error(`missing:${id}`);
        const voice = await context.decodeAudioData(await response.arrayBuffer());
        if (voice.duration < 0.1 || voice.numberOfChannels !== 1) throw new Error(`invalid:${id}`);
      }
      return ids.length;
    } finally {
      await context.close();
    }
  }, ids);
  expect(decoded).toBe(ids.length);
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.getByLabel('跟读帮助', { exact: true }).click();
  await page.getByRole('button', { name: '听每日跟读说明', exact: true }).click();
  await expect(page.getByRole('button', { name: '停止听每日跟读说明', exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { dailyIntroMedia?: HTMLMediaElement }).dailyIntroMedia?.paused,
      ),
    )
    .toBe(false);
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  await expect(page.getByLabel('当前跟读内容')).toBeVisible();
  await expect(page.getByRole('button', { name: '停止听每日跟读说明', exact: true })).toHaveCount(
    0,
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { dailyIntroMedia?: HTMLMediaElement }).dailyIntroMedia?.paused,
      ),
    )
    .toBe(true);
});
