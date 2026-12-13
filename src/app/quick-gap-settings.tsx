import { useEffect, useRef, useState } from 'react';
import type { DailyItem } from '../domain/daily-reading';
import { isGuest } from '../platform/guest';
import { PlaybackGapControl } from './playback-gap-control';

export function QuickGapSettings({
  seconds,
  item,
  onSave,
  disabled = false,
}: {
  seconds: number;
  item?: DailyItem;
  onSave: (seconds: number) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    const settings = trigger.current?.closest('details');
    const discard = () => {
      if (!settings?.open) setOpen(false);
    };
    settings?.addEventListener('toggle', discard);
    return () => settings?.removeEventListener('toggle', discard);
  }, []);
  return (
    <div
      className="inline-gap-settings"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="daily-gap-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`间隔设置，基础间隔${seconds.toFixed(1)}秒`}
        onClick={() => setOpen(!open)}
      >
        跟读间隔 · {seconds.toFixed(1)} 秒
      </button>
      {open && (
        <div role="dialog" aria-label="跟读间隔">
          <button type="button" aria-label="关闭间隔设置" onClick={close}>
            收起间隔
          </button>
          <PlaybackGapControl
            key={seconds}
            seconds={seconds}
            disabled={disabled}
            item={item}
            onSave={(value) => {
              onSave(value);
              close();
            }}
            onCancel={close}
            deviceOnly
            guest={isGuest()}
          />
        </div>
      )}
    </div>
  );
}
