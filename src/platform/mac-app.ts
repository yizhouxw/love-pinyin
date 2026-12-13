export function isMacApp(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window as Window & { __LOVE_PINYIN_MAC_APP__?: boolean }).__LOVE_PINYIN_MAC_APP__ === true
  );
}

type PlaybackKey = 'guidance' | 'gap' | 'dailyMode' | 'wordMode';
type MacWindow = Window & {
  macPlayback?: Partial<Record<PlaybackKey, string>>;
  webkit?: {
    messageHandlers?: {
      playback?: { postMessage(message: { key: PlaybackKey; value: string }): void };
    };
  };
};

export function readMacPlayback(key: PlaybackKey) {
  return isMacApp() ? (window as MacWindow).macPlayback?.[key] : undefined;
}

export function saveMacPlayback(key: PlaybackKey, value: string) {
  if (!isMacApp()) return;
  const host = window as MacWindow;
  if (!host.macPlayback) return;
  host.macPlayback[key] = value;
  host.webkit?.messageHandlers?.playback?.postMessage({ key, value });
}
