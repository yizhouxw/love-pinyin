import { readPosition, rememberPosition } from '../platform/study-position';
import { TeachingHeader, CourseNavigation, PracticeSettings } from './teaching-controls';
import { ReadingSession } from './daily-session';
import { useReadingMode } from './use-playback-settings';
import { readDailyProgress, saveDailyProgress } from '../platform/daily-progress';
import { PracticeCoursePicker } from './practice-course-picker';
import { ContextHelp } from './quick-settings';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DailyReading, ReadingMark } from '../domain/daily-reading';
import { sectionSummary } from '../domain/daily-reading';
import { audioPlayer } from '../platform/audio/browser-audio-player';
import { isNativeApp } from '../platform/ios-app';
import { isGuest } from '../platform/guest';
import { iosModelStatus } from '../platform/audio/ios-recognition';
import { dayResources } from '../platform/audio/reading-resources';
import { useLearningVoice, VoiceButton, VoiceFailure } from './learning-voice';

async function readDaily(offline?: DailyReading): Promise<DailyReading> {
  if (offline) {
    if (!isNativeApp()) return offline;
    const model = await iosModelStatus().catch(() => ({ state: 'unavailable' }));
    return {
      ...offline,
      assessment: { ...offline.assessment, available: model.state === 'installed' },
    };
  }
  if (isNativeApp()) throw new Error('DAILY_UNAVAILABLE');
  const response = await fetch(`/api/v1/${isGuest() ? 'guest/' : ''}daily-reading`);
  if (!response.ok) throw new Error('DAILY_UNAVAILABLE');
  return response.json() as Promise<DailyReading>;
}

export function DailyReadingPage({
  offline,
  requestedDay,
  contentId = 'original',
  spellingSyllables,
  onBack,
  guidanceEnabled,
  gapSeconds,
  onGuidanceChange,
  onGapChange,
}: {
  offline?: DailyReading;
  requestedDay?: string;
  contentId?: string;
  spellingSyllables: readonly string[];
  onBack: () => void;
  guidanceEnabled: boolean;
  gapSeconds: number;
  onGuidanceChange: (enabled: boolean) => void;
  onGapChange: (seconds: number) => void;
}) {
  const preparation = useSyncExternalStore(
    audioPlayer.readingPool.subscribe,
    audioPlayer.readingPool.status,
  );
  const [data, setData] = useState<DailyReading | null>(null);
  const [error, setError] = useState(false);
  const [saved] = useState(readPosition);
  const [dayId, setDayId] = useState(
    () =>
      offline?.days.find((d) => d.id === (requestedDay ?? saved.day))?.id ??
      offline?.days[0]?.id ??
      'day-01',
  );
  const [sectionId, setSectionId] = useState<string | null>(() =>
    saved.day === dayId && saved.source === contentId ? (saved.section ?? null) : null,
  );
  const [choosingDay, setChoosingDay] = useState(false);
  const [characterReading, setCharacterReading] = useState(false);
  const [readingMode, setReadingMode] = useReadingMode('dailyMode');
  const helpVoice = useLearningVoice(sectionId ?? 'daily-materials');
  const stopHelpVoice = helpVoice.stop;
  useEffect(() => {
    stopHelpVoice();
  }, [sectionId, stopHelpVoice]);
  const [markStore, setMarkStore] = useState(() => {
    try {
      return { marks: readDailyProgress(contentId), failed: false };
    } catch {
      return { marks: {} as Record<string, ReadingMark>, failed: true };
    }
  });
  const marks = markStore.marks;
  function markItem(id: string, mark: ReadingMark) {
    try {
      const next = { ...readDailyProgress(contentId), ...marks, [id]: mark };
      saveDailyProgress(contentId, next);
      setMarkStore({ marks: next, failed: false });
    } catch {
      setMarkStore({ marks, failed: true });
    }
  }
  const courseBar = useRef<HTMLElement>(null);
  const sectionTabs = useRef<HTMLDivElement | null>(null);
  const load = useCallback(() => {
    setError(false);
    void readDaily(offline)
      .then(setData)
      .catch(() => setError(true));
  }, [offline]);
  useEffect(() => {
    let active = true;
    void readDaily(offline)
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      audioPlayer.releaseReading();
    };
  }, [offline]);
  const day = data?.days.find((value) => value.id === dayId);
  const dayIndex = day && data ? data.days.indexOf(day) : -1;
  const section = day?.sections.find((value) => value.id === sectionId);
  const sectionIndex = day?.sections.findIndex((value) => value.id === sectionId) ?? -1;
  useEffect(() => {
    if (day && !section)
      rememberPosition({
        last: 'daily-reading',
        day: day.id,
        section: undefined,
        item: undefined,
        source: contentId,
      });
  }, [day, section, contentId]);
  function chooseSection(id: string) {
    if (id === sectionId) return;
    audioPlayer.stop();
    setSectionId(id);
  }
  function selectDay(id: string) {
    audioPlayer.stop();
    setDayId(id);
    setSectionId(null);
  }
  function chooseMaterials() {
    selectDay(dayId);
    requestAnimationFrame(() =>
      courseBar.current?.querySelector<HTMLButtonElement>('.word-course-trigger')?.focus(),
    );
  }
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const tabs = sectionTabs.current;
    const current = tabs?.querySelector<HTMLButtonElement>('[aria-current="step"]');
    if (!tabs || !current) return;
    const keepVisible = () => {
      const bounds = tabs.getBoundingClientRect();
      const target = current.getBoundingClientRect();
      if (target.left < bounds.left + 4) tabs.scrollLeft += target.left - bounds.left - 4;
      else if (target.right > bounds.right - 4) tabs.scrollLeft += target.right - bounds.right + 4;
    };
    keepVisible();
    current.focus({ preventScroll: true });
    const resize = new ResizeObserver(keepVisible);
    resize.observe(tabs);
    return () => resize.disconnect();
  }, [sectionId]);
  useEffect(() => {
    if (!day || !data) return;
    const prepare = () => audioPlayer.prepareReading(dayResources(day, data.ui ?? {}));
    prepare();
    const visibility = () => {
      if (document.hidden) audioPlayer.releaseReading();
      else prepare();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      audioPlayer.releaseReading();
    };
  }, [day, data]);
  const coursePicker = data && day && (
    <CourseNavigation
      ref={courseBar}
      unit="份"
      index={dayIndex}
      items={data.days}
      onSelect={selectDay}
    >
      <PracticeCoursePicker
        label={section ? '换练习' : `选择练习，当前第 ${day.number} 份`}
        title="选择练习"
        closeLabel="关闭选择练习"
        instruction="选一份，再选要读的小节。"
        subtitle={`第 ${day.number} 份`}
        selected={day.title}
        onOpenChange={setChoosingDay}
      >
        {(close) => (
          <div className="word-course-list">
            <div className="word-course-options">
              {data.days.map((value) => (
                <div className="word-course-option daily-course-option" key={value.id}>
                  <button
                    aria-label={`第 ${value.number} 份`}
                    aria-current={value.id === dayId ? 'true' : undefined}
                    onClick={() => {
                      selectDay(value.id);
                      close();
                    }}
                  >
                    <span>第 {value.number} 份</span>
                    <strong>{value.title}</strong>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </PracticeCoursePicker>
    </CourseNavigation>
  );
  return (
    <section className="daily-page" aria-label="拼音天天练">
      <TeachingHeader className="daily-header" onBack={onBack}>
        {coursePicker}
        <div className="page-context-tools">
          <ContextHelp label="跟读帮助">
            <VoiceButton id="daily-ui-intro" voice={helpVoice} label="听每日跟读说明" />
            <VoiceFailure voice={helpVoice} />
            <details>
              <summary>声音与练习记录</summary>
              <p>
                本份声音：{preparation.ready} / {preparation.total}{' '}
                已准备好。只在当前页面缓存；换份、退出或后台后清除。本次跟读标记退出清除，不计课程成绩。
              </p>
            </details>
          </ContextHelp>
        </div>
      </TeachingHeader>
      {!section && (
        <div className="daily-heading">
          <div>
            <p className="eyebrow">学校练习 · 每天读一点</p>
            <h1>拼音天天练</h1>
            <p>点小节开始，也可以从第一节读起。</p>
          </div>
          <PracticeSettings
            guidanceEnabled={guidanceEnabled}
            onGuidanceChange={onGuidanceChange}
            gapSeconds={gapSeconds}
            onGapChange={onGapChange}
          ></PracticeSettings>
        </div>
      )}
      {error && (
        <div role="alert">
          {isNativeApp() ? '暂时无法读取本机每日练习。' : '暂时连不上每日练习。请检查家庭电脑。'}
          <button onClick={load}>{isNativeApp() ? '重试' : '重新连接'}</button>
        </div>
      )}
      {!data && !error && <p role="status">正在读取每日练习…</p>}
      {data && day && (
        <>
          {!section && (
            <>
              <nav className="daily-sections" aria-label="选择练习小节">
                {day.sections.map((value) => {
                  const summary = sectionSummary(value, marks);
                  return (
                    <button
                      key={value.id}
                      className="quiet"
                      onClick={() => chooseSection(value.id)}
                    >
                      <strong>{value.title}</strong>
                      <small>
                        练过 {summary.practiced} / {summary.total} 条
                      </small>
                    </button>
                  );
                })}
              </nav>
              <div className="daily-start">
                <button onClick={() => setSectionId(day.sections[0]?.id ?? null)}>
                  开始第 {day.number} 份跟读
                </button>
              </div>
              <div className="reading-preparation" aria-label="声音准备">
                <p aria-live="polite">
                  {preparation.total === 0
                    ? '正在准备声音清单…'
                    : preparation.ready === preparation.total
                      ? '本份声音已就绪。'
                      : preparation.failed > 0
                        ? '仍有声音待准备或重试，可以先开始。'
                        : '正在分批准备，可以先开始。'}
                </p>
                {preparation.failed > 0 && (
                  <p>
                    {preparation.failed} 段声音暂未准备好。
                    <button className="quiet" onClick={() => audioPlayer.readingPool.retry()}>
                      重试准备声音
                    </button>
                  </p>
                )}
              </div>
            </>
          )}
          {section && (
            <>
              <nav className="daily-section-navigation" aria-label="本份小节">
                <button
                  className="quiet daily-section-arrow"
                  disabled={sectionIndex === 0}
                  onClick={() => chooseSection(day.sections[sectionIndex - 1]!.id)}
                  aria-label="上一节"
                >
                  <span aria-hidden="true">←</span>
                  <span>上一节</span>
                </button>
                <div className="daily-section-tabs" ref={sectionTabs}>
                  {day.sections.map((value, position) => {
                    const summary = sectionSummary(value, marks);
                    return (
                      <button
                        key={value.id}
                        className="quiet"
                        aria-current={section.id === value.id ? 'step' : undefined}
                        aria-label={`第 ${position + 1} 节：${value.title}，练过 ${summary.practiced} / ${summary.total} 条`}
                        onClick={() => chooseSection(value.id)}
                      >
                        <span>
                          {position + 1}. {value.title}
                        </span>
                        <small>
                          练过 {summary.practiced} / {summary.total} 条
                        </small>
                      </button>
                    );
                  })}
                </div>
                <button
                  className="quiet daily-section-arrow"
                  disabled={sectionIndex === day.sections.length - 1}
                  onClick={() => chooseSection(day.sections[sectionIndex + 1]!.id)}
                  aria-label="下一节"
                >
                  <span aria-hidden="true">→</span>
                  <span>下一节</span>
                </button>
              </nav>
            </>
          )}
          {section && (
            <ReadingSession
              source={contentId}
              key={section.id}
              canRecognize={data.assessment.available}
              choosingDay={choosingDay}
              day={day}
              gapSeconds={gapSeconds}
              guidanceEnabled={guidanceEnabled}
              onGuidanceChange={onGuidanceChange}
              onGapChange={onGapChange}
              section={section}
              readingMode={readingMode}
              onReadingModeChange={setReadingMode}
              spellingSyllables={spellingSyllables}
              characterReading={characterReading}
              onCharacterReadingChange={setCharacterReading}
              onNextSection={
                sectionIndex < day.sections.length - 1
                  ? () => chooseSection(day.sections[sectionIndex + 1]!.id)
                  : undefined
              }
              onChooseMaterials={chooseMaterials}
              marks={marks}
              onMark={markItem}
            />
          )}
          {markStore.failed && <p role="alert">本机练习标记暂时无法保存，请重试。听读仍可继续。</p>}
          {section && (
            <div
              className="reading-preparation daily-preparation-detail"
              aria-label="声音准备"
              data-ready={preparation.ready}
              data-total={preparation.total}
            >
              <p>
                {preparation.total > 0 && preparation.ready === preparation.total
                  ? '本份声音已就绪。'
                  : '正在准备声音，可以先开始。'}
              </p>
              {preparation.failed > 0 && (
                <button className="quiet" onClick={() => audioPlayer.readingPool.retry()}>
                  重试准备声音
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
