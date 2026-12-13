import { useState } from 'react';
import type { Progress } from '../domain/learning-api';
import type { ReadingMode } from '../domain/pinyin-spelling';
import { readMode, saveMode } from '../platform/device-preferences';
import { isGuest } from '../platform/guest';
import playback from '../../content/playback.json';
import {
  readGuidancePreference,
  resolveGuidance,
  saveGuidancePreference,
} from '../platform/guidance-preference';
import {
  readPlaybackPreference,
  resolvePlaybackGap,
  savePlaybackPreference,
} from '../platform/playback-preference';

export function useReadingMode(key: 'dailyMode' | 'wordMode') {
  const [mode, set] = useState(() => readMode(key));
  return [
    mode,
    (value: ReadingMode) => {
      saveMode(key, value);
      set(value);
    },
  ] as const;
}
export function usePlaybackSettings(progress: Progress | null) {
  const [guidancePreference, setGuidancePreference] = useState(readGuidancePreference);
  const [playbackPreference, setPlaybackPreference] = useState(() =>
    readPlaybackPreference(isGuest()),
  );
  const familyGap = progress?.settings.playbackGapSeconds ?? playback.gap.defaultSeconds;
  const gapSeconds = resolvePlaybackGap(familyGap, playbackPreference);
  function changePlaybackGap(seconds: number) {
    const preference = { seconds, familyDefault: familyGap };
    setPlaybackPreference(preference);
    savePlaybackPreference(preference, isGuest());
  }
  const familyGuidance = progress?.settings.soundEnabled !== false;
  const guidanceEnabled = resolveGuidance(familyGuidance, guidancePreference);
  function changeGuidance(enabled: boolean) {
    const preference = { enabled, familyDefault: familyGuidance };
    setGuidancePreference(preference);
    saveGuidancePreference(preference);
  }
  return { guidanceEnabled, changeGuidance, gapSeconds, changePlaybackGap };
}
