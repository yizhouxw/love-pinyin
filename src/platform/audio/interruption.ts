/** No automatic resume. A child or parent must explicitly start the next operation. */
export function onPlaybackInterruption(stop: () => void) {
  const hide = () => {
    if (document.hidden) stop();
  };
  const events = ['pagehide', 'lp-ios-audio-interrupted', 'lp-native-audio-interrupted'];
  document.addEventListener('visibilitychange', hide);
  for (const type of events) window.addEventListener(type, stop);
  return () => {
    document.removeEventListener('visibilitychange', hide);
    for (const type of events) window.removeEventListener(type, stop);
  };
}
