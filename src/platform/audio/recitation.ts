import pace from '../../../content/recitation-pace.json';

export const paragraphGap = pace.paragraphGap;
export const extraPause = pace.extraPause;
const passages = new Map<string, { rate: number; pauses: number[] }>(Object.entries(pace.passages));
const verses = new Map<string, number>(Object.entries(pace.verses));

export function passagePace(id: string) {
  return passages.get(id);
}

export function verseRate(source: string) {
  const key = /^\/poetry\/(\d+-\d+)\.wav$/.exec(source)?.[1];
  return key ? (verses.get(key) ?? 1) : 1;
}

export function setReadingRate(media: HTMLMediaElement, rate: number) {
  media.preservesPitch = true;
  media.defaultPlaybackRate = rate;
  media.playbackRate = rate;
}

// Verse starts are media positions, independent of how long playback takes.
// Respect a speed selected explicitly in the browser's native controls.
export function pacePoem(media: HTMLMediaElement, id: number, lines: { start: number }[]) {
  let applied = media.playbackRate;
  let frame = 0;
  const update = () => {
    cancelAnimationFrame(frame);
    if (Math.abs(media.playbackRate - applied) > 0.001) return;
    const next = lines.findIndex((line) => line.start > media.currentTime);
    const line = next < 0 ? lines.length : next;
    const rate = verses.get(`${id}-${line}`) ?? 1;
    if (rate !== applied) {
      setReadingRate(media, rate);
      applied = rate;
    }
    if (!media.paused && !media.ended) frame = requestAnimationFrame(update);
  };
  media.addEventListener('play', update);
  media.addEventListener('seeked', update);
  return () => {
    cancelAnimationFrame(frame);
    media.removeEventListener('play', update);
    media.removeEventListener('seeked', update);
  };
}
