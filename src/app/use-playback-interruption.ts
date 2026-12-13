import { useEffect, useEffectEvent } from 'react';

/** Includes back/forward cache entry. Foregrounding never resumes a child's old task. */
export function usePlaybackInterruption(stop: () => void) {
  const interrupt = useEffectEvent(stop);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) interrupt();
    };
    const leave = () => interrupt();
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, []);
}
