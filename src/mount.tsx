import { onPlaybackInterruption } from './platform/audio/interruption';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { audioPlayer } from './platform/audio/browser-audio-player';
import { isNativeApp } from './platform/ios-app';
import { App, type ActivityProps } from './app/App';
import './app/styles.css';

export function mount(Play?: React.ComponentType<ActivityProps>) {
  if (isNativeApp()) {
    document.documentElement.dataset.iosApp = '';
    document.addEventListener('contextmenu', (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.isContentEditable) return;
      if (target instanceof Element && target.closest('input, textarea, select')) return;
      event.preventDefault();
    });
  }
  onPlaybackInterruption(() => audioPlayer.stop());
  const root = document.getElementById('root');
  if (!root) throw new Error('缺少应用挂载节点');
  createRoot(root).render(
    <StrictMode>
      <App Play={Play} />
    </StrictMode>,
  );
}
