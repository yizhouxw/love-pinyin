import { useLessonNavigation } from './use-lesson-navigation';
import { HomeButton } from './home-button';
import { ContextHelp } from './quick-settings';

import { useLearningSection } from './use-learning-section';
import { isNativeApp } from '../platform/ios-app';
import { IOSClassroomSettings } from './ios-classroom-settings';
import { isMacApp } from '../platform/mac-app';
import { usePracticePacks } from './use-practice-packs';
import { MaterialInfo } from './material-settings';
import { GuestPanel } from './guest-panel';
import { GuidanceSwitch } from './guidance-switch';
import { VoiceButton, VoiceFailure } from './learning-voice';
import { LessonDetail } from './lesson-detail';
import { LessonNavigation } from './lesson-navigation';
import { AdultConfirmDialog } from './management-controls';
import { Notice } from './notice';
import { PairingManagement } from './pairing-management';
import { ParentPanel } from './parent-panel';
import { playPinyin, productName } from '../platform/product';
import { readingLesson } from '../domain/practice-packs';
import { readPosition, rememberPosition } from '../platform/study-position';
import { readPoemId } from '../platform/poetry-preference';
import poems from '../../content/poetry.json';

import { useClassroom } from './use-classroom';
import { useExercise } from './use-exercise';

import type { ReactNode } from 'react';
export function LearningHome({
  classroom,
  exercise,
  section,
  materials,
  navigation,
  advancedSettings,
}: {
  classroom: ReturnType<typeof useClassroom>;
  exercise: ReturnType<typeof useExercise>;
  section: ReturnType<typeof useLearningSection>;
  materials: ReturnType<typeof usePracticePacks>;
  navigation: ReturnType<typeof useLessonNavigation>;
  advancedSettings: ReactNode;
}) {
  const {
    boot,
    curriculum,
    progress,
    error,
    busy,
    lessonChoice,
    setLessonChoice,
    learningAudio,
    refresh,
    act,
    guidanceEnabled,
    changeGuidance,
  } = classroom;
  const { voice, stopVoice, beginLesson, beginReview } = exercise;

  const { practicePacks, activePractice } = materials;
  const {
    lessons,
    lessonById,
    currentLesson,
    parentOpen,
    setParentOpen,
    parentGateOpen,
    setParentGateOpen,
    lessonViewId,
    setLessonViewId,

    openLesson,
  } = navigation;
  if (!boot || !practicePacks) return null;
  const canPracticeCurrent = Boolean(
    currentLesson?.exerciseIds.some((exerciseId) =>
      curriculum?.exercises.some(
        (exercise) =>
          exercise.id === exerciseId &&
          ['listen-choice', 'symbol-choice', 'tone-choice', 'blend-choice'].includes(exercise.type),
      ),
    ),
  );
  const saved = readPosition();
  const pinyinLesson = lessonById.get(saved.lesson ?? '') ?? currentLesson ?? lessons[0]!;
  const reading =
    saved.last === 'texts' ? readingLesson(practicePacks, saved.book, saved.extension) : null;
  const day = materials.activeDaily?.days.find((d) => d.id === saved.day);
  const resumeTitle =
    saved.last === 'poetry'
      ? '古诗 · ' +
        (poems.find((p) => p.id === readPoemId()) ?? poems.find((p) => p.category === '课内'))!
          .title
      : saved.last === 'texts' && reading
        ? (reading.original ? '拓展朗读' : '课文') + ' · ' + reading.lesson.passages[0]?.title
        : saved.last === 'word-practice'
          ? (saved.writing ? '听写' : '词语') +
            ' · ' +
            (
              activePractice?.words.lessons.find((l) => l.id === saved.book) ??
              activePractice?.words.lessons[0]
            )?.title
          : saved.last === 'daily-reading' && day
            ? '跟读 · ' + day.title
            : pinyinLesson
              ? `第 ${pinyinLesson.order} 课 · ${pinyinLesson.title}`
              : '请选择当前课';
  function resume() {
    stopVoice();
    if (saved.last === 'lesson') openLesson(pinyinLesson.id);
    else if (saved.last) section.open(saved.last);
    else if (currentLesson) void act(() => beginLesson(currentLesson.id));
  }
  const mastery = progress?.mastery ?? [];
  const masteryById = new Map(mastery.map((item) => [item.knowledgeId, item]));
  return (
    <main className="home-page">
      <header className="topbar">
        {parentOpen && (
          <HomeButton
            onClick={() => {
              setParentOpen(false);
              setLessonViewId(null);
            }}
          />
        )}
        <div className="brand">
          <img className="brand-mark" src={playPinyin ? '/play.svg' : '/logo.svg'} alt="" />
          <span>{productName}</span>
        </div>
        {(!lessonViewId || parentOpen) && (
          <GuidanceSwitch enabled={guidanceEnabled} onChange={changeGuidance} label="语音" />
        )}
        {boot.isLocalHost && !parentOpen && (
          <button
            className="parent-button"
            onClick={() => {
              setParentGateOpen(true);
            }}
          >
            家长管理
          </button>
        )}
      </header>
      <AdultConfirmDialog
        open={Boolean(boot.isLocalHost && parentGateOpen)}
        onConfirm={() => {
          setParentGateOpen(false);
          setParentOpen(true);
        }}
        onCancel={() => setParentGateOpen(false)}
      />
      {progress && curriculum && (
        <>
          {parentOpen && (
            <section className="welcome parent-welcome">
              <div>
                <h1>家长管理</h1>
                <p>
                  {boot.device?.label} · {boot.guest ? '临时学习设置' : '家庭学习设置'}
                </p>
              </div>
            </section>
          )}
          {!parentOpen && !lessonViewId && (
            <div className="study-home">
              <div className="study-heading">
                <h1>{saved.last ? '接着学' : '今天学什么？'}</h1>
                <ContextHelp label="学习帮助">
                  <VoiceButton id="ui-lesson" voice={voice} label="听拼音玩法" />
                  <VoiceButton id="word-ui-read" voice={voice} label="听词语玩法" />
                  <VoiceButton id="word-ui-recite" voice={voice} label="听课文玩法" />
                </ContextHelp>
              </div>
              <div className="study-continue">
                <div>
                  <h2 className="current-course">
                    {!currentLesson && !saved.last ? '请选择当前课' : resumeTitle}
                  </h2>
                  {!currentLesson && (
                    <p className="current-course-help">
                      保存的当前课不在此课程版本中。已有学习记录会保留，请家长重新选择学校正在学习的课程。
                    </p>
                  )}
                </div>
                <button
                  className="start-button"
                  disabled={busy || (!saved.last && !canPracticeCurrent)}
                  onClick={resume}
                >
                  {saved.last
                    ? '继续上次学习'
                    : !currentLesson
                      ? '请家长先选择当前课'
                      : canPracticeCurrent
                        ? '开始今天的练习'
                        : '课程资料准备中'}{' '}
                  <span aria-hidden="true">▶</span>
                </button>
              </div>
              <nav className="study-tracks" aria-label="学习内容">
                <button
                  id="entry-pinyin"
                  className="listen-lesson-button"
                  aria-label="拼音 · 课堂学习"
                  onClick={() => {
                    stopVoice();
                    openLesson(pinyinLesson.id);
                  }}
                >
                  <span className="track-icon" aria-hidden="true">
                    <svg viewBox="0 0 80 64">
                      <path
                        d="M5 14H75M5 27H75M5 40H75M5 53H75"
                        stroke="currentColor"
                        opacity=".35"
                        fill="none"
                      />
                      <text x="40" y="40" textAnchor="middle" fontSize="32" fill="currentColor">
                        ā
                      </text>
                    </svg>
                  </span>
                  <strong>拼音</strong>
                  <small>听读 · 书写 · 练习</small>
                </button>
                <button
                  id="entry-word-practice"
                  aria-label="词语 · 进入词语天天练 →"
                  onClick={() => {
                    stopVoice();
                    section.open('word-practice');
                  }}
                >
                  <span className="track-icon" aria-hidden="true">
                    <svg viewBox="0 0 80 64" fill="none" stroke="currentColor" strokeWidth="3">
                      <rect
                        x="14"
                        y="10"
                        width="36"
                        height="44"
                        rx="6"
                        transform="rotate(-12 32 32)"
                      />
                      <rect
                        x="29"
                        y="10"
                        width="36"
                        height="44"
                        rx="6"
                        fill="var(--tile)"
                        transform="rotate(8 47 32)"
                      />
                      <path d="M39 23l18 3M38 32l18 3M37 41l11 2" />
                    </svg>
                  </span>
                  <strong>词语</strong>
                  <small>拼读 · 听写</small>
                </button>
                <button
                  id="entry-texts"
                  aria-label="课文 · 朗读与背诵"
                  onClick={() => {
                    stopVoice();
                    section.open('texts');
                  }}
                >
                  <span className="track-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 80 64"
                      stroke="currentColor"
                      strokeWidth="3"
                      fill="none"
                      strokeLinejoin="round"
                    >
                      <path d="M40 18Q26 8 8 13V49Q26 44 40 54Q54 44 72 49V13Q54 8 40 18V54M16 22Q24 20 32 24M16 32Q24 30 32 34M48 24Q56 20 64 22M48 34Q56 30 64 32" />
                    </svg>
                  </span>
                  <strong>课文</strong>
                  <small>朗读 · 背诵 · 古诗</small>
                </button>
              </nav>
              <VoiceFailure voice={voice} />
            </div>
          )}
          {!parentOpen && progress.clockSkewDetected && (
            <div className="error-notice" role="alert">
              {isNativeApp()
                ? '设备时间似乎回退了。练习仍可继续，但新记录暂不计入掌握度。'
                : '家庭电脑时间似乎回退了。练习仍可继续，但新记录暂不计入掌握度；请家长检查服务器时间。'}
            </div>
          )}
          {parentOpen && !/^(BACKUP_|IMPORT_)/.test(error) && (
            <Notice error={error} onReconnect={() => void act(refresh)} />
          )}
          {parentOpen ? (
            isNativeApp() ? (
              <IOSClassroomSettings
                lessons={lessons}
                contentVersion={curriculum.contentVersion}
                progress={progress}
                lessonChoice={lessonChoice}
                setLessonChoice={setLessonChoice}
                busy={busy}
                refresh={refresh}
                act={act}
                advancedSettings={advancedSettings}
                materialInfo={<MaterialInfo packs={practicePacks} />}
              />
            ) : boot.guest ? (
              <GuestPanel
                curriculum={curriculum}
                progress={progress}
                lessonChoice={lessonChoice}
                setLessonChoice={setLessonChoice}
                busy={busy}
                refresh={refresh}
                act={act}
              />
            ) : (
              <ParentPanel
                boot={boot}
                error={error}
                curriculum={curriculum}
                progress={progress}
                lessonChoice={lessonChoice}
                setLessonChoice={setLessonChoice}
                busy={busy}
                refresh={refresh}
                act={act}
                advancedSettings={advancedSettings}
                materialInfo={<MaterialInfo packs={practicePacks} />}
                learningAudio={
                  learningAudio && activePractice
                    ? { ...learningAudio, lessons: activePractice.lessons }
                    : learningAudio
                }
                onGuidanceChange={changeGuidance}
              />
            )
          ) : lessonViewId ? (
            <>
              <details className="course-browser" key={lessonViewId}>
                <summary>查看全部课程</summary>
                <LessonNavigation
                  lessons={lessons}
                  currentLesson={currentLesson}
                  viewedLessonId={lessonViewId}
                  masteryById={masteryById}
                  onSelect={(id) => openLesson(id)}
                />
              </details>
              <div className="lesson-workspace">
                <LessonDetail
                  key={lessonViewId}
                  lesson={lessonById.get(lessonViewId)}
                  knowledge={
                    curriculum?.knowledgeItems.filter((item) => item.lessonId === lessonViewId) ??
                    []
                  }
                  audioRequirements={(curriculum?.audioRequirements ?? []).map((asset) =>
                    activePractice?.audioPrefix
                      ? {
                          ...asset,
                          standardSource: {
                            title: 'audio-cmn · 王琛',
                            exampleTone: asset.standardSource?.exampleTone ?? null,
                          },
                        }
                      : asset,
                  )}
                  familyAudio={activePractice?.lessons[lessonViewId]}
                  illustrations={curriculum?.illustrations}
                  writingCatalog={curriculum?.writing}
                  soundEnabled={guidanceEnabled}
                  onGuidanceChange={changeGuidance}
                  masteryById={masteryById}
                  busy={busy}
                  withinCurrentRange={Boolean(
                    lessonById.get(lessonViewId) &&
                    currentLesson &&
                    lessonById.get(lessonViewId)!.order <= currentLesson.order,
                  )}
                  canPractice={Boolean(
                    lessonById.get(lessonViewId) &&
                    currentLesson &&
                    lessonById.get(lessonViewId)!.order <= currentLesson.order &&
                    lessonById
                      .get(lessonViewId)
                      ?.exerciseIds.some((exerciseId) =>
                        curriculum?.exercises.some(
                          (exercise) =>
                            exercise.id === exerciseId &&
                            [
                              'listen-choice',
                              'symbol-choice',
                              'tone-choice',
                              'blend-choice',
                            ].includes(exercise.type),
                        ),
                      ),
                  )}
                  onDaily={() => {
                    const day = materials.activeDaily?.days.find(
                      (d) => d.number === lessonById.get(lessonViewId)?.order,
                    );
                    if (day && day.id !== saved.day)
                      rememberPosition({
                        last: 'daily-reading',
                        day: day.id,
                        section: undefined,
                        item: undefined,
                      });
                    setLessonViewId(null);
                    section.open('daily-reading');
                  }}
                  onBack={() => setLessonViewId(null)}
                  onReview={(knowledgeId: string) =>
                    void act(async () => {
                      await beginReview(knowledgeId);
                      setLessonViewId(null);
                    })
                  }
                  onStart={() =>
                    void act(async () => {
                      await beginLesson(lessonViewId);
                      setLessonViewId(null);
                    })
                  }
                />
              </div>
              {(progress.reviewRecommendations ?? []).length > 0 && (
                <section className="map-card review-recommendations" aria-label="今日推荐复习">
                  <h2>再练一练</h2>
                  <div className="recommendation-list">
                    {progress.reviewRecommendations!.map((recommendation) => (
                      <article className="recommendation-item" key={recommendation.knowledgeId}>
                        <div>
                          <strong>{recommendation.symbol}</strong>
                          <span>{recommendation.lessonTitle}</span>
                        </div>
                        <button
                          className="review-start-button"
                          disabled={busy}
                          onClick={() =>
                            void act(async () => {
                              await beginReview(recommendation.knowledgeId);
                              setLessonViewId(null);
                            })
                          }
                        >
                          开始复习 →
                        </button>
                      </article>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : null}
          {parentOpen && boot.guest && !isMacApp() && !isNativeApp() && (
            <details className="management-section">
              <summary>连接其他设备</summary>
              <PairingManagement />
            </details>
          )}
        </>
      )}
      {!parentOpen && <Notice error={error} onReconnect={() => void act(refresh)} />}
    </main>
  );
}
