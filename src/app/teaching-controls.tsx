import type { ReactNode, Ref } from 'react';
import type { DailyItem } from '../domain/daily-reading';
import { HomeButton } from './home-button';
import { GuidanceSwitch } from './guidance-switch';
import { QuickSettings, CloseQuickSettings, SettingsGlyph } from './quick-settings';
import { QuickGapSettings } from './quick-gap-settings';

export function TeachingHeader({
  className,
  onBack,
  title,
  backClass,
  children,
}: {
  className: string;
  onBack: () => void;
  title?: string;
  backClass?: string;
  children: ReactNode;
}) {
  return (
    <header className={`learning-header ${className}`}>
      <HomeButton onClick={onBack} className={backClass} />
      {title && <h1>{title}</h1>}
      {children}
    </header>
  );
}

/** Consecutive navigation and a direct chooser must refer to the same material list. */
export function CourseNavigation({
  ref,
  items,
  index,
  onSelect,
  unit,
  children,
  extra,
}: {
  ref?: Ref<HTMLElement>;
  items: readonly { id: string }[];
  index: number;
  onSelect: (id: string) => void;
  unit: '课' | '份';
  children: ReactNode;
  extra?: ReactNode;
}) {
  function step(offset: number) {
    const item = items[index + offset];
    if (item) onSelect(item.id);
  }
  const daily = unit === '份';
  return (
    <nav
      ref={ref}
      className={daily ? 'word-course-bar daily-course-bar' : 'word-course-bar'}
      aria-label={daily ? '选择每日练习' : '选课'}
    >
      <button
        type="button"
        aria-label={'上一' + unit}
        disabled={index <= 0}
        onClick={() => step(-1)}
      >
        ‹
      </button>
      {children}
      <button
        type="button"
        aria-label={'下一' + unit}
        disabled={index < 0 || index >= items.length - 1}
        onClick={() => step(1)}
      >
        ›
      </button>
      {extra}
    </nav>
  );
}

export function PracticeSettings({
  words = false,
  guidanceEnabled,
  onGuidanceChange,
  gapSeconds,
  onGapChange,
  disabled,
  item,
  children,
  legend,
}: {
  words?: boolean;
  guidanceEnabled: boolean;
  onGuidanceChange: (enabled: boolean) => void;
  gapSeconds: number;
  onGapChange: (seconds: number) => void;
  disabled?: boolean;
  item?: DailyItem;
  children?: ReactNode;
  legend?: ReactNode;
}) {
  return (
    <QuickSettings className={words ? 'word-settings practice-settings' : 'practice-settings'}>
      <summary aria-label="播放设置">
        <SettingsGlyph />
        <span className="quick-settings-label">播放设置</span>
      </summary>
      <div className="quick-settings-panel">
        <CloseQuickSettings />
        <div className={words ? 'word-settings-controls' : 'daily-quick-settings'}>
          <GuidanceSwitch enabled={guidanceEnabled} onChange={onGuidanceChange} />
          <QuickGapSettings
            item={item}
            disabled={disabled}
            seconds={gapSeconds}
            onSave={onGapChange}
          />
          {children}
        </div>
        {legend}
      </div>
    </QuickSettings>
  );
}
