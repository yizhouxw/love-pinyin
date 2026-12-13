import { useEffect, useEffectEvent } from 'react';
import { onPlaybackInterruption } from '../platform/audio/interruption';

export function usePlaybackInterruption(stop: () => void) {
  const interrupt = useEffectEvent(stop);
  useEffect(() => onPlaybackInterruption(() => interrupt()), []);
}
