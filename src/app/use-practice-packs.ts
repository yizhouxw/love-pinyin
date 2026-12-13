import { useEffect, useMemo, useState } from 'react';
import {
  dailyForPractice,
  type PracticePacks,
  type PracticeSource,
} from '../domain/practice-packs';
import { setStandardAudioPrefix } from '../platform/guest';
import { api } from '../platform/api-client';
import { nativeOperation, isNativeApp } from '../platform/ios-app';

export function usePracticePacks(paired: boolean) {
  const [practicePacks, setPracticePacks] = useState<PracticePacks | null>(null);
  const [practiceLoadError, setPracticeLoadError] = useState(false);
  const [practiceSource] = useState<PracticeSource>(() => {
    try {
      return localStorage.getItem('love-pinyin-ios-practice-source') === 'household'
        ? 'household'
        : 'original';
    } catch {
      return 'original';
    }
  });
  const preferredSource = isNativeApp() ? practiceSource : practicePacks?.selected;
  const activePracticeSource: PracticeSource =
    preferredSource === 'household' && practicePacks?.household ? 'household' : 'original';
  const activePractice = practicePacks?.[activePracticeSource];
  const activeDaily = useMemo(
    () => (practicePacks ? dailyForPractice(practicePacks, activePracticeSource) : undefined),
    [practicePacks, activePracticeSource],
  );
  async function changePracticeSource(source: PracticeSource) {
    if (source === activePracticeSource) return;
    if (isNativeApp()) {
      localStorage.setItem('love-pinyin-ios-practice-source', source);
    } else {
      await api('/household/material-source', {
        method: 'PUT',
        body: JSON.stringify({ source }),
      });
    }
    window.location.reload();
  }

  useEffect(() => {
    if (!paired) return;
    let active = true;
    const load = isNativeApp()
      ? nativeOperation<PracticePacks>('practicePacks')
      : api('/practice-packs').then((value) => value as unknown as PracticePacks);
    void load
      .then((packs) => {
        if (!active) return;
        const selected = isNativeApp() ? practiceSource : packs.selected;
        const pack =
          selected === 'household' ? (packs.household ?? packs.original) : packs.original;
        setStandardAudioPrefix(pack.audioPrefix);
        setPracticePacks(packs);
        setPracticeLoadError(false);
      })
      .catch(() => {
        if (active) setPracticeLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [paired, practiceSource]);
  return {
    practicePacks,
    practiceLoadError,
    activePracticeSource,
    activePractice,
    activeDaily,
    changePracticeSource,
  };
}
