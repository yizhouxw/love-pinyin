import type { Page } from '@playwright/test';
export type MediaEvent = {
  source: string;
  sequence?: string[];
  type: 'start' | 'end';
  time: number;
  duration: number;
  rate: number;
  preservesPitch: boolean;
};
declare global {
  interface Window {
    readingMediaEvents: MediaEvent[];
  }
}

/** Observe native playback, including a Blob's original allowlisted learning URL. */
export async function observeReadingMedia(page: Page) {
  await page.addInitScript(() => {
    window.readingMediaEvents = [];
    const calls = new WeakMap<HTMLMediaElement, number>();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const call = (calls.get(this) ?? 0) + 1;
      calls.set(this, call);
      const source = this.getAttribute('data-learning-source') || this.src;
      const sequence = JSON.parse(this.getAttribute('data-learning-sources') || 'null') ?? [source];
      if (source && !source.startsWith('blob:')) {
        for (const [event, type] of [
          ['playing', 'start'],
          ['ended', 'end'],
        ] as const) {
          this.addEventListener(
            event,
            () => {
              if (calls.get(this) === call)
                window.readingMediaEvents.push({
                  source,
                  sequence,
                  type,
                  time: performance.now(),
                  duration: this.duration,
                  rate: this.playbackRate,
                  preservesPitch: this.preservesPitch,
                });
            },
            // Capture completion before the player advances the reused element to its next clip.
            { once: true, capture: true },
          );
        }
      }
      return play.call(this);
    };
  });
}
export function playedReading(page: Page, kind: 'voice' | 'daily-audio') {
  return page.evaluate(
    (kind) =>
      window.readingMediaEvents
        .filter((event) => event.type === 'start' && event.source.includes(`/${kind}/`))
        .map((event) => event.source.split('/').at(-1)!),
    kind,
  );
}
export function clearReadingMedia(page: Page) {
  return page.evaluate(() => {
    window.readingMediaEvents = [];
  });
}
