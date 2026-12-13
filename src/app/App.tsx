import { Suspense } from 'react';
import { useLessonNavigation } from './use-lesson-navigation';
import { LearningHome } from './learning-home';
import { useEffect, useRef, useState } from 'react';

import type { Bootstrap } from '../domain/learning-api';
import { isGuest, leaveGuest } from '../platform/guest';
import { useLearningSection } from './use-learning-section';
import { api } from '../platform/api-client';
import { isNativeApp } from '../platform/ios-app';
import { isMacApp } from '../platform/mac-app';
import { usePracticePacks } from './use-practice-packs';
import { MaterialSettings } from './material-settings';
import { Poetry } from './poetry';
import { WordPractice } from './word-practice';
import { DailyReadingPage } from './daily-reading';
import { VoiceButton, VoiceFailure } from './learning-voice';
import { Notice } from './notice';
import { PairingPage } from './pairing-page';
import { SessionSummary } from './session-summary';

import './styles.css';

import { useClassroom } from './use-classroom';
import { useExercise } from './use-exercise';
import { ExercisePage } from './exercise-page';
export type ActivityProps = {
  classroom: ReturnType<typeof useClassroom>;
  exercise: ReturnType<typeof useExercise>;
  navigation: ReturnType<typeof useLessonNavigation>;
};
type ShellProps = { Play?: React.ComponentType<ActivityProps> };
export function App({ Play }: ShellProps) {
  const [household, setHousehold] = useState<Bootstrap | null>(null);
  return (
    <>
      {isGuest() && (
        <aside className="guest-banner" aria-label="访客模式">
          <span>
            <strong>访客体验</strong> · 本次进度暂存
          </span>
          <button className="quiet" onClick={leaveGuest}>
            清除并退出访客
          </button>
        </aside>
      )}
      {!isGuest() && household?.paired && (
        <aside className="guest-banner family-banner" aria-label="家庭模式">
          <span>
            <strong>{isNativeApp() ? '离线学习' : '家庭学习'}</strong> ·{' '}
            {isNativeApp() ? '进度保存在此设备' : '进度已连接家庭电脑'}
          </span>
        </aside>
      )}
      <Suspense fallback={<main className="loading">正在准备…</main>}>
        <ApplicationShell Play={Play} onBootstrap={setHousehold} />
      </Suspense>
    </>
  );
}

function ApplicationShell({
  onBootstrap,
  Play,
}: ShellProps & { onBootstrap: (value: Bootstrap) => void }) {
  const classroom = useClassroom(onBootstrap);
  const {
    boot,
    curriculum,
    progress,
    setSession,
    error,
    busy,
    refresh,
    act,
    guidanceEnabled,
    changeGuidance,
    gapSeconds,
    changePlaybackGap,
  } = classroom;
  const section = useLearningSection();

  const wordsOpen = section.route === 'word-practice' || section.route === 'texts';
  const dailyOpen = section.route === 'daily-reading';
  const materials = usePracticePacks(Boolean(boot?.paired));
  const {
    practicePacks,
    practiceLoadError,
    activePracticeSource,
    activePractice,
    activeDaily,
    changePracticeSource,
  } = materials;
  const navigation = useLessonNavigation(classroom);
  const { parentOpen, parentGateOpen, lessonViewId, lessonById, currentLesson } = navigation;
  const exercise = useExercise(classroom, { parentOpen, parentGateOpen, lessonViewId });
  const { active, taskIndex, voice, question, exitGame } = exercise;
  const destination = section.route === 'home' ? '' : section.route;
  const showDestination = Boolean(boot && curriculum && progress && !active && !parentOpen);
  const previousDestination = useRef('');
  useEffect(() => {
    if (!showDestination) return;
    if (destination) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById(`page-${destination}`)?.focus({ preventScroll: true });
    } else if (previousDestination.current) {
      document
        .getElementById(
          'entry-' +
            (previousDestination.current === 'poetry'
              ? 'texts'
              : previousDestination.current === 'daily-reading'
                ? 'pinyin'
                : previousDestination.current),
        )
        ?.focus();
    }
    previousDestination.current = destination;
  }, [destination, showDestination]);
  if (!boot)
    return (
      <main className="loading">
        {error ? (
          <>
            <h1>{isNativeApp() ? '暂时无法读取本机课堂' : '暂时连不上家庭电脑 Studio'}</h1>
            {!isNativeApp() && <p>检查家庭电脑和家庭局域网后，可以在这里重新连接。</p>}
            <Notice error={error} onReconnect={() => void act(refresh)} />
          </>
        ) : (
          '正在连接本机学习服务…'
        )}
      </main>
    );
  if (!boot.paired)
    return <PairingPage boot={boot} busy={busy} act={act} refresh={refresh} error={error} />;
  const advancedSettings = boot.device?.isParent &&
    (practicePacks?.household || (!isNativeApp() && !isMacApp())) && (
      <MaterialSettings
        showMaterials={Boolean(practicePacks?.household)}
        onDebugClose={() => void act(refresh)}
        source={activePracticeSource}
        busy={busy}
        onChange={(source) => void act(() => changePracticeSource(source))}
      />
    );
  if (!practicePacks)
    return (
      <main className="loading">
        {practiceLoadError ? (
          <>
            <p role="alert">暂时无法读取学习素材。</p>
            <button onClick={() => window.location.reload()}>重新加载</button>
          </>
        ) : (
          '正在读取学习素材…'
        )}
      </main>
    );

  if ((boot.profile?.roundsSinceBreak ?? 0) >= 2)
    return (
      <main className="rest-page">
        <section className="rest-card">
          <div className="mascot" aria-hidden="true">
            🌿
          </div>
          <p className="eyebrow">小小拼音家补充能量</p>
          <h1>连续完成两轮啦！</h1>
          <p>站起来活动一下、喝口水。你可以结束今天的练习，也可以休息后再继续。</p>
          <VoiceButton id="ui-rest" voice={voice} label="听休息提醒" />
          <VoiceFailure voice={voice} />
          <button
            autoFocus
            onClick={() =>
              void act(async () => {
                await api('/rest/complete', { method: 'POST' });
                await refresh();
              })
            }
          >
            结束今天的练习
          </button>
          <button
            className="quiet"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                await api('/rest/complete', { method: 'POST' });
                await refresh();
              })
            }
          >
            休息好了，继续学习
          </button>
        </section>
        <Notice error={error} onReconnect={() => void act(refresh)} />
      </main>
    );

  const title =
    (active?.reviewKnowledgeId
      ? '两题复习'
      : active
        ? lessonById.get(active.lessonId ?? '')?.title
        : undefined) ?? currentLesson?.title;

  if (active && taskIndex < 0)
    return (
      <SessionSummary
        guidanceEnabled={guidanceEnabled}
        session={active}
        voice={voice}
        busy={busy}
        error={error}
        onReconnect={() => void act(refresh)}
        onFinish={() =>
          void act(async () => {
            if (active.gameId) {
              await exitGame();
              return;
            }
            await api(`/sessions/${active.id}/finish`, { method: 'POST' });
            setSession(null);
            await refresh();
          })
        }
      />
    );

  if (Play && !parentOpen)
    return <Play classroom={classroom} navigation={navigation} exercise={exercise} />;
  if (active && question)
    return <ExercisePage exercise={exercise} classroom={classroom} title={title} />;
  if (!Play && section.route === 'poetry') return <Poetry onBack={section.close} />;

  if (!Play && wordsOpen && activePractice)
    return (
      <main
        className="home-page"
        id={'page-' + section.route}
        tabIndex={-1}
        aria-label={section.route === 'texts' ? '课文' : '词语天天练'}
      >
        <WordPractice
          key={activePracticeSource}
          onReadingChange={(text) => section.open(text ? 'texts' : 'word-practice')}
          packs={practicePacks}
          texts={section.route === 'texts'}
          onPoetry={() => section.open('poetry')}
          content={activePractice.words}
          contentId={activePracticeSource}
          spellingSyllables={practicePacks.spellingSyllables ?? []}
          guidanceEnabled={guidanceEnabled}
          onGuidanceChange={changeGuidance}
          gapSeconds={gapSeconds}
          onGapChange={changePlaybackGap}
          onBack={() => {
            section.close();
          }}
        />
      </main>
    );

  if (!Play && dailyOpen)
    return (
      <main className="home-page" id="page-daily-reading" tabIndex={-1} aria-label="天天练拼音">
        <DailyReadingPage
          key={activePracticeSource}
          contentId={activePracticeSource}
          offline={activeDaily}
          spellingSyllables={practicePacks.spellingSyllables ?? []}
          gapSeconds={gapSeconds}
          onGapChange={changePlaybackGap}
          guidanceEnabled={guidanceEnabled}
          onGuidanceChange={changeGuidance}
          onBack={() => {
            section.close();
          }}
        />
      </main>
    );

  return (
    <LearningHome
      classroom={classroom}
      exercise={exercise}
      materials={materials}
      section={section}
      navigation={navigation}
      advancedSettings={advancedSettings}
    />
  );
}
