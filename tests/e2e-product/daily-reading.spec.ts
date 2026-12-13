import { pairForHouseholdMaterial, useHouseholdMaterial } from '../support/household-material';
import { selectDailyMaterial } from '../support/daily-material';
import { openSection } from '../support/interaction';
import { mkdir, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { test } from '../support/real-server';
import { observeReadingMedia, playedReading, clearReadingMedia } from '../support/media-log';
import reading from '../../content/daily-reading.json' with { type: 'json' };

test.use({ selectedPinyinSource: true });

test('DAILY-01/02: all PDF demonstrations decode and the real reading page follows tones', async ({
  page,
  appUrl,
}) => {
  test.setTimeout(240_000);
  await observeReadingMedia(page);
  const external: string[] = [];
  const answers: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== appUrl) external.push(request.url());
    if (request.url().endsWith('/answer')) answers.push(request.url());
  });
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await expect(page.getByRole('heading', { name: '天天练拼音', exact: true })).toBeVisible();
  const status = await page.request.get(`${appUrl}/api/v1/guest/daily-reading`);
  const data = await status.json();
  const items = data.days.flatMap((day: { sections: { items: { available: boolean }[] }[] }) =>
    day.sections.flatMap((section) => section.items),
  );
  expect(items).toHaveLength(785);
  expect(items.every((item: { available: boolean }) => item.available)).toBe(true);
  expect(data.assessment.mode).toBe('asr-syllable-match');
  expect(data.assessment.toneAssessed).toBe(false);
  const voices = reading.days.flatMap((day) =>
    day.sections.flatMap((section) =>
      section.items.filter((item) => item.narrationId).map((item) => item.narrationId!),
    ),
  );
  const decoded = await page.evaluate(
    async ({ assets, voices }) => {
      const context = new AudioContext();
      const result: string[] = [];
      try {
        for (const [kind, ids] of [
          ['daily-audio', assets],
          ['voice', voices],
        ] as const) {
          for (const id of ids) {
            const response = await fetch(`/api/v1/guest/${kind}/${id}`);
            if (!response.ok) throw new Error(`HTTP_${response.status}:${id}`);
            const audio = await context.decodeAudioData(await response.arrayBuffer());
            if (audio.duration < 0.1) throw new Error(`empty:${id}`);
            result.push(id);
          }
        }
        return result;
      } finally {
        await context.close();
      }
    },
    { assets: [...reading.assets.map((a) => a.id), ...reading.derivedAssets], voices },
  );
  expect(decoded).toHaveLength(607 + 10 + 42);
  // The visitor directory starts with a/o/e. Use the PDF material for the four tones.
  await page.getByRole('button', { name: '清除并退出访客' }).click();
  await expect(page.getByRole('button', { name: '访客体验', exact: true })).toBeVisible();
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  const current = page.getByLabel('当前跟读内容');
  await expect(current.getByLabel('ā', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '开始跟读', exact: false }).click();
  await expect(current.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。', {
    timeout: 25000,
  });
  await page.getByRole('button', { name: '读过了，下一条' }).click();
  await expect(current.getByLabel('á', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '连播本节' }).click();
  await expect(page.getByRole('button', { name: '停止示范' })).toBeVisible();
  if (await page.getByRole('button', { name: '换练习', exact: true }).isVisible())
    await page.getByRole('button', { name: '换练习', exact: true }).click();
  await selectDailyMaterial(page, 3);
  await page.getByRole('button', { name: '读词语', exact: false }).click();
  await expect(current).toContainText('中文词句朗读 · 普通话示范');
  await page.getByRole('button', { name: '开始跟读', exact: false }).click();
  await expect
    .poll(async () => (await playedReading(page, 'voice')).includes('daily-word-day-03-s3-i1'), {
      timeout: 25000,
    })
    .toBe(true);
  await expect(current.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。', {
    timeout: 25000,
  });
  await page.screenshot({
    path: `private/daily-reading-${test.info().project.name}.png`,
    fullPage: true,
  });
  expect(answers).toEqual([]);
  expect(external).toEqual([]);
});

test('DAILY-03: microphone refusal stays separate from learning marks and permits direct follow reading', async ({
  page,
  appUrl,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    });
  });
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  if (
    !(await page.getByRole('button', { name: '录下我的跟读', exact: false }).isVisible()) &&
    !(await page.getByRole('button', { name: '重新录音', exact: false }).isVisible())
  )
    await page.getByText('录音比较（可选）', { exact: true }).click();
  await page.getByRole('button', { name: '录下我的跟读' }).click();
  await expect(page.getByRole('alert')).toContainText('麦克风没有开启', { timeout: 25000 });
  await expect(page.getByLabel('回放我的跟读')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '读过了，下一条' })).toBeEnabled();
  await page.getByText('家长帮助判断', { exact: true }).click();
  await page.getByRole('button', { name: '家长判断：再练一练' }).click();
  await page.getByRole('button', { name: '读过了，下一条' }).click();
  await expect(page.getByLabel('第1份本节内容').getByRole('button').first()).toContainText(
    '家长：再练',
  );
  await page.getByRole('button', { name: '返回首页' }).click();
  await expect(page.getByRole('button', { name: '继续上次学习' })).toBeVisible();
});

test('SHOP-09: daily recording offers manual confirmation or optional local Qwen matching', async ({
  page,
  appUrl,
  dataDirectory,
}) => {
  const modelDir = process.env.LOVE_PINYIN_TEST_QWEN_DIR;
  if (modelDir) {
    const models = join(dataDirectory, 'models');
    await mkdir(models);
    await symlink(modelDir, join(models, 'qwen3-asr-0.6b'));
  }
  test.setTimeout(120_000);
  // Inject known non-private standard audio into a real MediaRecorder stream.
  // This proves the capture/PCM/API/model/UI chain, not a real child's accuracy.
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  await page.getByRole('button', { name: '开始跟读', exact: false }).click();
  await expect(page.getByLabel('当前跟读内容').getByRole('status')).toHaveText(
    '轮到你读啦，读完点下一条。',
    { timeout: 25000 },
  );
  await openSection(page, '播放设置');
  await page.getByRole('checkbox', { name: '语音引导' }).uncheck();
  const skippedGuides: string[] = [];
  const recognitionRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/recognize')) recognitionRequests.push(request.url());
    if (/\/voice\/(daily-ui-record|recognition-)/.test(request.url()))
      skippedGuides.push(request.url());
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const context = new AudioContext();
          const id = (window as unknown as { referenceId?: string }).referenceId ?? 'daily-a1';
          const response = await fetch(`/api/v1/guest/daily-audio/${id}`);
          const source = context.createBufferSource();
          source.buffer = await context.decodeAudioData(await response.arrayBuffer());
          const output = context.createMediaStreamDestination();
          source.connect(output);
          source.start(context.currentTime + 0.15);
          setTimeout(() => {
            void context.close();
          }, 10000);
          return output.stream;
        },
      },
    });
  });
  for (const [id, expected] of [
    ['daily-a1', '电脑识别出的音节和目标相符'],
    ['daily-zhi1', '电脑这次识别成了别的内容'],
  ] as const) {
    await page.evaluate((value) => {
      (window as unknown as { referenceId: string }).referenceId = value;
    }, id);
    if (
      !(await page.getByRole('button', { name: '录下我的跟读', exact: false }).isVisible()) &&
      !(await page.getByRole('button', { name: '重新录音', exact: false }).isVisible())
    )
      await page.getByText('录音比较（可选）', { exact: true }).click();
    await page.getByRole('button', { name: /^(🎙 )?(录下我的跟读|重新录音)$/ }).click();
    await expect(page.getByRole('button', { name: '停止录音' })).toBeVisible({ timeout: 20000 });
    // Wait for the actual MediaRecorder payload, including the complete source syllable.
    await page.waitForTimeout(1400);
    const result = modelDir
      ? page.waitForResponse(
          (response) => /\/daily-reading\/[^/]+\/recognize$/.test(response.url()) && response.ok(),
        )
      : undefined;
    await page.getByRole('button', { name: '停止录音' }).click();
    if (!result) {
      await expect(page.getByLabel('回放我的跟读')).toBeVisible();
      await expect(page.getByText('请听回放，用下方的家长判断确认本条跟读。')).toBeVisible();
      await expect(page.getByRole('button', { name: '重新识别这段跟读' })).toHaveCount(0);
      expect(recognitionRequests).toHaveLength(0);
      continue;
    }
    const response = await result;
    expect((await response.json()).toneAssessed).toBe(false);
    await expect(page.locator('.daily-recognition[role="status"]')).toContainText(expected, {
      timeout: 15000,
    });
    await expect(page.locator('.daily-recognition[role="status"]')).toContainText('识别文字：');
    await expect(page.locator('.daily-recognition[role="status"]')).toContainText('不是发音分数');
  }
  expect(skippedGuides).toEqual([]);
  await page.screenshot({
    path: `private/daily-asr-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: '读过了，下一条' }).click();
  await expect(page.getByLabel('回放我的跟读')).toHaveCount(0);
  await expect(page.locator('.daily-recognition[role="status"]')).toHaveCount(0);
});

test('DAILY-04: guidance can be skipped, remembered and restored while target audio stays direct', async ({
  page,
  appUrl,
}) => {
  await observeReadingMedia(page);
  const voices = () => playedReading(page, 'voice');
  const targets = () => playedReading(page, 'daily-audio');
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.goto(`${appUrl}/#daily-reading`);
  await openSection(page, '播放设置');
  const guidance = page.getByRole('checkbox', { name: '语音引导' });
  await expect(guidance).toBeChecked();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  await page.getByRole('button', { name: '开始跟读', exact: false }).click();
  await expect
    .poll(async () => (await voices()).some((id) => id.startsWith('daily-instruction-')))
    .toBe(true);
  await openSection(page, '播放设置');
  await guidance.uncheck();
  await expect(page.getByRole('button', { name: '停止示范' })).toHaveCount(0);
  const current = page.getByLabel('当前跟读内容');
  const list = page.getByLabel('第1份本节内容');
  await clearReadingMedia(page);
  await list.getByRole('button').nth(1).click();
  await expect(current.getByLabel('á', { exact: true })).toBeVisible();
  await expect(current.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。');
  expect(await targets()).toEqual(['daily-a2']);
  expect(await voices()).toEqual([]);
  await current.getByRole('button', { name: 'á', exact: true }).click();
  await expect.poll(async () => (await targets()).filter((id) => id === 'daily-a2').length).toBe(2);
  await expect(current.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。');
  await page.getByRole('button', { name: '连播本节' }).click();
  await list.getByRole('button').nth(2).click();
  await expect(current.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。');
  expect((await targets()).at(-1)).toBe('daily-a3');
  expect(await voices()).toEqual([]);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    }),
  );
  if (
    !(await page.getByRole('button', { name: '录下我的跟读', exact: false }).isVisible()) &&
    !(await page.getByRole('button', { name: '重新录音', exact: false }).isVisible())
  )
    await page.getByText('录音比较（可选）', { exact: true }).click();
  await page.getByRole('button', { name: '录下我的跟读' }).click();
  await expect(page.getByRole('alert')).toContainText('麦克风没有开启');
  expect(await voices()).toEqual([]);
  await page.reload();
  await openSection(page, '播放设置');
  await expect(guidance).not.toBeChecked();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  await openSection(page, '播放设置');
  await guidance.check();
  await current.getByRole('button', { name: '完成', exact: true }).click();
  await clearReadingMedia(page);
  await current.getByRole('button', { name: 'ā', exact: true }).click();
  await expect(current.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。', {
    timeout: 25000,
  });
  expect([...new Set(await voices())]).toEqual([
    `daily-instruction-${reading.days[0]!.sections[0]!.id}`,
    'daily-ui-follow',
  ]);
});

test('DAILY-05: parent opt-out reaches daily practice and nearby shortcuts share one preference', async ({
  page,
  appUrl,
}) => {
  // An old default-on daily preference must never bypass the family opt-out.
  await page.addInitScript(() => {
    if (!localStorage.getItem('love-pinyin.guidance'))
      localStorage.setItem('love-pinyin.daily-guidance', 'on');
  });
  await observeReadingMedia(page);
  const instructions = async () =>
    (await playedReading(page, 'voice')).filter((id) => /^daily-(instruction-|ui-follow)/.test(id));
  const entry = await page.goto(appUrl);
  expect(entry?.headers()['cache-control']).toBe('no-store');
  await page.getByRole('button', { name: '在本机生成家长配对码' }).click();
  const code = (await page.locator('.pair-code').innerText()).match(/[A-Z2-9]{8}/)?.[0];
  await page.getByLabel('家长配对码').fill(code!);
  await page.getByRole('button', { name: '连接家庭' }).click();
  await useHouseholdMaterial(page);
  await page.getByRole('button', { name: '家长管理' }).click();
  await page.getByRole('button', { name: '我是家长，继续' }).click();
  await page.getByText('声音与播放设置', { exact: true }).click();
  await page.getByRole('checkbox', { name: '自动朗读题目', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: '自动朗读题目', exact: true })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: '自动朗读题目', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '返回首页', exact: true }).click();
  const shortcut = page.getByRole('checkbox', { name: '语音引导', exact: true });
  await expect(shortcut).not.toBeChecked();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  const reader = page.getByLabel('当前跟读内容');
  await openSection(page, '播放设置');
  await expect(reader.getByRole('checkbox', { name: '语音引导', exact: true })).not.toBeChecked();
  await page.getByRole('button', { name: '开始跟读', exact: false }).click();
  await expect(reader.getByRole('status')).toHaveText('轮到你读啦，读完点下一条。');
  expect(await instructions()).toEqual([]);
  await openSection(reader, '播放设置');
  await shortcut.check();
  await reader.getByRole('button', { name: '完成', exact: true }).click();
  await reader.getByRole('button', { name: 'ā', exact: true }).click();
  await expect.poll(async () => (await instructions()).length).toBeGreaterThan(0);
  await openSection(reader, '播放设置');
  await shortcut.uncheck();
  await expect(page.getByRole('button', { name: '停止示范' })).toHaveCount(0);
  await expect(reader.getByRole('alert')).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    });
  });
  await openSection(reader, '播放设置');
  await shortcut.check();
  await reader.getByRole('button', { name: '完成', exact: true }).click();
  if (
    !(await page.getByRole('button', { name: '录下我的跟读', exact: false }).isVisible()) &&
    !(await page.getByRole('button', { name: '重新录音', exact: false }).isVisible())
  )
    await page.getByText('录音比较（可选）', { exact: true }).click();
  await page.getByRole('button', { name: '录下我的跟读' }).click();
  await openSection(reader, '播放设置');
  await shortcut.uncheck();
  await expect(reader.getByRole('alert')).toContainText('麦克风没有开启');
  await page.screenshot({
    path: `private/shared-guidance-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: '返回首页' }).click();
  await expect(shortcut).not.toBeChecked();
  await page.reload();
  await expect(shortcut).not.toBeChecked();
  await page.getByRole('button', { name: '家长管理' }).click();
  await page.getByRole('button', { name: '我是家长，继续' }).click();
  await page.getByText('声音与播放设置', { exact: true }).click();
  await page.getByRole('checkbox', { name: '自动朗读题目', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: '自动朗读题目', exact: true })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: '自动朗读题目', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '返回首页', exact: true }).click();
  await expect(shortcut).toBeChecked();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await openSection(page, '播放设置');
  await expect(shortcut).toBeChecked();
});

test('UX-04/05: practice keeps material choices and recording out of the main flow', async ({
  page,
  appUrl,
}) => {
  await observeReadingMedia(page);
  await page.goto(appUrl);
  await page.getByRole('button', { name: '访客体验', exact: true }).click();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await page.getByRole('button', { name: '开始第 1 份跟读' }).click();
  const reader = page.getByLabel('当前跟读内容');
  await expect(page.getByRole('dialog', { name: '选择练习' })).toHaveCount(0);
  await expect(reader.getByRole('button', { name: '录下我的跟读' })).not.toBeVisible();
  const strip = reader.locator('.daily-status-strip');
  const before = await strip.boundingBox();
  await page.getByLabel('第1份本节内容').getByRole('button').nth(1).click();
  await expect
    .poll(() => playedReading(page, 'daily-audio'), { timeout: 25000 })
    .not.toHaveLength(0);
  await expect(reader.getByRole('status')).toContainText('轮到你读啦', { timeout: 25000 });
  expect((await strip.boundingBox())?.height).toBe(before?.height);
  await reader.getByRole('button', { name: '连播本节' }).click();
  await expect(reader.getByRole('button', { name: '停止示范' })).toBeVisible();
  await reader.getByRole('button', { name: '停止示范' }).click();
  expect((await strip.boundingBox())?.height).toBe(before?.height);
  await reader.getByText('录音比较（可选）', { exact: true }).click();
  await expect(reader.getByRole('button', { name: '录下我的跟读' })).toBeVisible();
  await page.getByRole('button', { name: '换练习', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '选择练习' })).toBeVisible();
});

test('DAILY-12I: direct reading plays one whole syllable for ze, ce and se', async ({
  page,
  appUrl,
}) => {
  await observeReadingMedia(page);
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await selectDailyMaterial(page, 7);
  await page.getByRole('button', { name: /^读一读/ }).click();
  const items = page.getByLabel('第7份本节内容').getByRole('button');
  for (const [position, syllable] of [
    [8, 'ze'],
    [17, 'ce'],
    [22, 'se'],
  ] as const) {
    const item = items.nth(position - 1);
    await expect(item).toContainText(syllable);
    await clearReadingMedia(page);
    await item.click();
    await expect(page.locator('.daily-target')).toHaveAccessibleName(syllable);
    await expect
      .poll(() => playedReading(page, 'daily-audio'), { timeout: 20000 })
      .toEqual([`daily-${syllable}1`]);
  }
});

test('DAILY-12J: word spelling keeps original ma and plays the extracted po after a marked syllable', async ({
  page,
  appUrl,
}) => {
  await observeReadingMedia(page);
  await pairForHouseholdMaterial(page, appUrl);
  await useHouseholdMaterial(page);
  await page.getByRole('checkbox', { name: '语音引导', exact: true }).uncheck();
  await page.locator('#entry-pinyin').click();
  await page.locator('#entry-daily-reading').click();
  await selectDailyMaterial(page, 3);
  await page.getByRole('button', { name: /^读词语/ }).click();
  await openSection(page, '播放设置');
  await page.getByRole('button', { name: '拼读', exact: true }).click();
  await page.getByRole('button', { name: '完成', exact: true }).click({ timeout: 5000 });
  const items = page.getByLabel('第3份本节内容').getByRole('button');
  for (const [index, full, neutral] of [
    [2, 'daily-ma1', 'daily-ma'],
    [1, 'spelling-po2', 'spelling-po5'],
    [0, 'spelling-ba4', 'spelling-ba5'],
  ] as const) {
    await clearReadingMedia(page);
    await items.nth(index).click();
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            window.readingMediaEvents
              .find(
                (event) =>
                  event.type === 'start' &&
                  event.sequence?.some((url) => url.includes('/daily-audio/')),
              )
              ?.sequence?.filter((url) => url.includes('/daily-audio/'))
              .slice(-2)
              .map((url) => url.split('/').at(-1)),
          ),
        { timeout: 20000 },
      )
      .toEqual([full, neutral]);
  }
});
