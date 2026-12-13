import { waitForPlaybackGap } from './playback-gap';

type Queue<T> = {
  items: readonly T[];
  from: number;
  signal: AbortSignal;
  play: (item: T, index: number) => Promise<void>;
  gap?: (item: T) => number;
  waiting?: (item: T, seconds: number) => void;
};

/** A stopped media adapter may still resolve. Never advance or announce completion after stop. */
export async function playQueue<T>({ items, from, signal, play, gap, waiting }: Queue<T>) {
  for (let index = from; index < items.length; index++) {
    signal.throwIfAborted();
    const item = items[index]!;
    await play(item, index);
    signal.throwIfAborted();
    if (index + 1 === items.length) break;
    const seconds = gap?.(item) ?? 0;
    if (seconds > 0) {
      waiting?.(item, seconds);
      await waitForPlaybackGap(seconds, signal);
    }
  }
}
