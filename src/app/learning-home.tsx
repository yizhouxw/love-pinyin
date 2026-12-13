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
import { ReleaseHistory } from './release-history';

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
  const { voice, enableVoice, playVoice, stopVoice, beginLesson, beginReview } = exercise;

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
    lessonFromCatalogue,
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
          <img className="brand-mark" src="/logo.svg" alt="" />
          <span>爱拼音</span>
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
          {(!lessonViewId || parentOpen) && (
            <section className={`welcome ${parentOpen ? 'parent-welcome' : 'learning-welcome'}`}>
              <div>
                {parentOpen && (
                  <p className="eyebrow">{boot.guest ? '访客学习空间' : '家庭学习空间'}</p>
                )}
                <div className="context-title-row learning-header">
                  <h1>{parentOpen ? '家长管理' : <>今天学拼音</>}</h1>
                  {!parentOpen && (
                    <ContextHelp label="学习帮助">
                      <VoiceButton id="ui-welcome" voice={voice} label="听怎么玩" />
                    </ContextHelp>
                  )}
                </div>
                {parentOpen ? (
                  <p>
                    {boot.device?.label} · {boot.guest ? '临时学习设置' : '家庭学习设置'}
                  </p>
                ) : (
                  <h2 className="current-course">
                    {currentLesson
                      ? `第 ${currentLesson.order} 课 · ${currentLesson.title}`
                      : '请选择当前课'}
                  </h2>
                )}
                {!parentOpen && (
                  <>
                    {!currentLesson && (
                      <p className="current-course-help">
                        保存的当前课不在此课程版本中。已有学习记录会保留，请家长重新选择学校正在学习的课程。
                      </p>
                    )}
                    <div className="start-actions">
                      <button
                        className="start-button"
                        disabled={busy || !currentLesson || !canPracticeCurrent}
                        onClick={() =>
                          void act(async () => {
                            await beginLesson(progress.selectedLessonId);
                          })
                        }
                      >
                        {!currentLesson
                          ? '请家长先选择当前课'
                          : canPracticeCurrent
                            ? '开始今天的练习'
                            : '课程资料准备中'}{' '}
                        <span aria-hidden="true">▶</span>
                      </button>
                      <button
                        className="listen-lesson-button"
                        disabled={!currentLesson || busy}
                        onClick={() => currentLesson && openLesson(currentLesson.id)}
                      >
                        课堂学习 <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>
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
            <div className="lesson-workspace">
              {isNativeApp() && (
                <aside className="ios-course-sidebar" aria-label="课程列表">
                  <LessonNavigation
                    lessons={lessons}
                    currentLesson={currentLesson}
                    viewedLessonId={lessonViewId}
                    masteryById={masteryById}
                    onSelect={(id) => openLesson(id, lessonFromCatalogue.current)}
                  />
                </aside>
              )}
              <LessonDetail
                key={lessonViewId}
                lesson={lessonById.get(lessonViewId)}
                knowledge={
                  curriculum?.knowledgeItems.filter((item) => item.lessonId === lessonViewId) ?? []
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
          ) : (
            <>
              <nav className="practice-entries" aria-label="练习与游戏">
                <button
                  id="entry-daily-reading"
                  aria-label="进入天天练拼音"
                  onClick={() => {
                    stopVoice();
                    section.open('daily-reading');
                  }}
                >
                  <span aria-hidden="true">🎧</span>
                  <span>
                    <strong>天天练拼音</strong>
                    <small>听一听，跟着读</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  id="entry-word-practice"
                  aria-label="进入词语天天练 →"
                  onClick={() => {
                    stopVoice();
                    section.open('word-practice');
                  }}
                >
                  <span aria-hidden="true">📖</span>
                  <span>
                    <strong>词语天天练</strong>
                    <small>拼读、听写、背诵</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  id="entry-poetry"
                  aria-label="进入古诗词积累"
                  onClick={() => {
                    stopVoice();
                    section.open('poetry');
                  }}
                >
                  <span aria-hidden="true">📜</span>
                  <span>
                    <strong>古诗词积累</strong>
                    <small>听古诗，读一读，背一背</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
                <button
                  id="entry-games"
                  aria-label="进入游戏乐园"
                  onClick={() => {
                    stopVoice();
                    enableVoice();
                    section.open('games');
                    if (guidanceEnabled) playVoice('ui-game_welcome');
                  }}
                >
                  <span aria-hidden="true">🎮</span>
                  <span>
                    <strong>拼音游戏乐园</strong>
                    <small>四款游戏练拼音</small>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              </nav>
              <details className="course-browser">
                <summary>查看全部课程</summary>
                <LessonNavigation
                  lessons={lessons}
                  currentLesson={currentLesson}
                  masteryById={masteryById}
                  onSelect={(id) => openLesson(id, true)}
                />
              </details>

              <VoiceFailure voice={voice} />
              <details className="home-progress-note">
                <summary>我的拼音花园 · {progress.completedSessions} 片叶子</summary>
                <span role="img" aria-label={`拼音花园已长出 ${progress.completedSessions} 片叶子`}>
                  🌱 {progress.completedSessions} 片叶子
                </span>
                <p>每完成一轮长出一片叶子。可以随时休息。</p>
              </details>
              {(progress.reviewRecommendations ?? []).length > 0 && (
                <section className="map-card review-recommendations" aria-label="今日推荐复习">
                  <div className="section-heading">
                    <div>
                      <span className="eyebrow">逾期优先 · 每次两题</span>
                      <h2>今日推荐复习</h2>
                    </div>
                    <span className="map-count">最多 3 项</span>
                  </div>
                  <div className="recommendation-list">
                    {progress.reviewRecommendations!.map((recommendation) => (
                      <article className="recommendation-item" key={recommendation.knowledgeId}>
                        <div>
                          <strong>{recommendation.symbol}</strong>
                          <span>{recommendation.lessonTitle}</span>
                          <small>
                            {recommendation.overdueDays > 0
                              ? `已逾期 ${recommendation.overdueDays} 天`
                              : '今天到期'}
                          </small>
                        </div>
                        <button
                          className="review-start-button"
                          disabled={busy}
                          onClick={() =>
                            void act(async () => {
                              await beginReview(recommendation.knowledgeId);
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
          )}
          {parentOpen && boot.guest && !isMacApp() && !isNativeApp() && (
            <details className="management-section">
              <summary>连接其他设备</summary>
              <PairingManagement />
            </details>
          )}
          {!parentOpen && (
            <footer>
              <ReleaseHistory contentVersion={curriculum?.contentVersion} />
            </footer>
          )}
        </>
      )}
      {!parentOpen && <Notice error={error} onReconnect={() => void act(refresh)} />}
    </main>
  );
}
