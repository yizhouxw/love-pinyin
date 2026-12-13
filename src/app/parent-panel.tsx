import { gameCatalog } from '../domain/games';
import { FamilyDataSettings } from './family-data-settings';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { LearningAudio } from '../domain/learning-api';
import type { LearningSettingsProps } from './settings-types';
import playback from '../../content/playback.json';
import type { AudioRequirement, Bootstrap, Json, Lesson } from '../domain/learning-api';
import { api } from '../platform/api-client';
import { lazy, Suspense } from 'react';
import { playPinyin } from '../platform/product';
const GameSettings = lazy(async () => ({
  default: (await import('./game-settings')).GameSettings,
}));
import { KnowledgeProgress } from './knowledge-progress';
import { PlaybackGapControl } from './playback-gap-control';
import { ReleaseHistory } from './release-history';
import { ModelSettings } from './model-settings';

export function ParentPanel({
  boot,
  error = '',
  onGuidanceChange,
  curriculum,
  progress,
  lessonChoice,
  setLessonChoice,
  busy,
  refresh,
  act,
  advancedSettings,
  materialInfo,
  learningAudio,
}: LearningSettingsProps & {
  advancedSettings?: ReactNode;
  materialInfo?: ReactNode;
  boot: Bootstrap;
  error?: string;
  onGuidanceChange: (enabled: boolean) => void;
  learningAudio: LearningAudio | null;
}) {
  const [clockResolutionConfirm, setClockResolutionConfirm] = useState('');

  const isParent = Boolean(boot.device?.isParent);
  const audioRequirements = (curriculum?.audioRequirements ?? []) as AudioRequirement[];
  const savedLessonExists = curriculum.lessons.some(
    (lesson: Lesson) => lesson.id === progress.selectedLessonId,
  );
  const selectedLessonChoice = lessonChoice || (savedLessonExists ? progress.selectedLessonId : '');
  return (
    <section className="parent-panel family-settings" aria-label="学习与隐私设置">
      <div className="parent-summary">
        <div className="parent-setting">
          <div>
            <strong>当前课程</strong>
            <p>
              {savedLessonExists
                ? '孩子只可学习当前课及之前内容。'
                : '已保存的课程不在此版本中；原有进度会保留，请重新选择学校当前课。'}
            </p>
          </div>
          <div className="inline-control">
            <select
              aria-label="当前课程"
              value={selectedLessonChoice}
              disabled={busy}
              onChange={(event) => setLessonChoice(event.target.value)}
            >
              <option value="">请选择当前课程</option>
              {curriculum.lessons.map((lesson: Json) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.order}. {lesson.title}
                </option>
              ))}
            </select>
            <button
              className="quiet"
              disabled={busy || !isParent || !selectedLessonChoice}
              onClick={() =>
                void act(async () => {
                  await api('/household/current-lesson', {
                    method: 'PUT',
                    body: JSON.stringify({
                      lessonId: selectedLessonChoice,
                      expectedRevision: progress.revision,
                    }),
                  });
                  await refresh();
                })
              }
            >
              保存
            </button>
          </div>
        </div>
        <section className="parent-overview" aria-label="学习概览">
          <p>
            已完成 {progress.completedSessions} 轮练习 · {progress.attemptCount ?? 0} 次作答
          </p>
          {playPinyin ? (
            <p>
              每次最多 {progress.settings.gameSessionMinutes ?? gameCatalog.policy.sessionMinutes}{' '}
              分钟 · 每天最多{' '}
              {progress.settings.gameDailyMinutes ?? gameCatalog.policy.dailyMinutes} 分钟
            </p>
          ) : (
            <p>
              {(progress.reviewRecommendations?.length ?? 0) > 0
                ? `待复习：${progress.reviewRecommendations?.map((item) => item.symbol).join('、')}。回到学习页可开始复习。`
                : '暂时没有到期复习，按当前课程继续学习即可。'}
            </p>
          )}
        </section>
      </div>
      <div className="parent-settings-group">
        <h2 className="parent-category">学习与体验</h2>
        {playPinyin && (
          <Suspense>
            <GameSettings
              progress={progress}
              curriculum={curriculum}
              busy={busy}
              disabled={!isParent}
              act={act}
              refresh={refresh}
            />
          </Suspense>
        )}
        <details className="parent-section">
          <summary>声音与播放设置</summary>
          <div className="parent-setting">
            <div>
              <strong>自动朗读题目</strong>
              <p>
                开启后，新题、练习反馈和天天练操作说明会自动朗读。关闭后天天练直接播放示范，仍可点喇叭听题；学习页面也可快捷切换。
              </p>
            </div>
            <label>
              <input
                type="checkbox"
                aria-label="自动朗读题目"
                checked={progress.settings?.soundEnabled !== false}
                disabled={!isParent || busy}
                onChange={(event) => {
                  const soundEnabled = event.target.checked;
                  onGuidanceChange(soundEnabled);
                  void act(async () => {
                    await api('/household/settings', {
                      method: 'PUT',
                      body: JSON.stringify({
                        soundEnabled,
                      }),
                    });
                    await refresh();
                  });
                }}
              />
              开启自动朗读
            </label>
          </div>
          <PlaybackGapControl
            key={progress.settings.playbackGapSeconds ?? playback.gap.defaultSeconds}
            seconds={progress.settings.playbackGapSeconds ?? playback.gap.defaultSeconds}
            disabled={!isParent || busy}
            onSave={(playbackGapSeconds) =>
              void act(async () => {
                await api('/household/settings', {
                  method: 'PUT',
                  body: JSON.stringify({
                    soundEnabled: progress.settings.soundEnabled !== false,
                    playbackGapSeconds,
                  }),
                });
                await refresh();
              })
            }
          />
          <button className="quiet" disabled={busy} onClick={() => void act(refresh)}>
            重新检查音频
          </button>
        </details>
        {(progress.clockSkewDetected || (progress.pendingClockAttempts ?? 0) > 0) && (
          <div className="parent-setting clock-pending-setting">
            <div>
              <strong>服务器时间与待校时练习</strong>
              <p>
                {progress.clockSkewDetected
                  ? '家庭电脑时间比先前记录回退超过 5 分钟。请先校准系统时间；期间的新练习不会计入掌握度。'
                  : '系统时间已恢复。请决定如何处理待校时练习；保留的记录始终不计入掌握度。'}
              </p>
              <p>待处理练习：{progress.pendingClockAttempts ?? 0} 条</p>
            </div>
            {(progress.pendingClockAttempts ?? 0) > 0 && !progress.clockSkewDetected && (
              <div className="clock-pending-actions">
                <label>
                  输入处理方式确认
                  <input
                    aria-label="确认处理待校时练习"
                    value={clockResolutionConfirm}
                    onChange={(event) => setClockResolutionConfirm(event.target.value)}
                  />
                </label>
                <button
                  className="quiet"
                  disabled={!isParent || clockResolutionConfirm !== '保留为不计分练习' || busy}
                  onClick={() =>
                    void act(async () => {
                      await api('/profiles/clock-pending/resolve', {
                        method: 'POST',
                        body: JSON.stringify({
                          resolution: 'keep-unscored',
                          confirmation: clockResolutionConfirm,
                        }),
                      });
                      setClockResolutionConfirm('');
                      await refresh();
                    })
                  }
                >
                  保留为不计分练习
                </button>
                <button
                  className="danger-button"
                  disabled={!isParent || clockResolutionConfirm !== '删除待校时练习' || busy}
                  onClick={() =>
                    void act(async () => {
                      await api('/profiles/clock-pending/resolve', {
                        method: 'POST',
                        body: JSON.stringify({
                          resolution: 'discard',
                          confirmation: clockResolutionConfirm,
                        }),
                      });
                      setClockResolutionConfirm('');
                      await refresh();
                    })
                  }
                >
                  删除待校时练习
                </button>
              </div>
            )}
          </div>
        )}

        {isParent && (
          <details className="parent-section">
            <summary>本地语音识别模型</summary>
            <ModelSettings />
          </details>
        )}
      </div>
      <FamilyDataSettings
        boot={boot}
        busy={busy}
        act={act}
        refresh={refresh}
        progress={progress}
        error={error}
        advancedSettings={advancedSettings}
      />
      <div className="parent-settings-group">
        <h2 className="parent-category">信息与记录</h2>
        <details className="parent-section">
          <summary>详细学习记录</summary>
          <KnowledgeProgress curriculum={curriculum} progress={progress} />
        </details>
        <details className="parent-section">
          <summary>音频状态</summary>
          <section className="parent-audio-status" aria-label="学习音频准备状态">
            <h3>学习音频准备状态</h3>
            <p>
              中文引导：{Object.values(learningAudio?.narration ?? {}).filter(Boolean).length} /{' '}
              {Object.keys(learningAudio?.narration ?? {}).length} 条可播放； 家庭课程录音：
              {
                Object.values(learningAudio?.lessons ?? {}).filter(
                  (item) => (item as { available: boolean }).available,
                ).length
              }{' '}
              / {curriculum.lessons.length} 课可播放。
            </p>
            <p>
              中文引导由本地开源模型生成，只读中文操作提示；拼音示范使用独立音频文件。跟读录音留在家庭
              电脑和浏览器内存中临时处理，不保存。
            </p>
            <p>
              拼音标准音：
              {audioRequirements.filter((asset) => asset.available).length} 项可播放。
            </p>
            {(!learningAudio ||
              Object.values(learningAudio.narration ?? {}).some((ready) => !ready)) && (
              <p className="audio-error">
                学习音频尚未全部就绪。请检查应用安装，再点重新检查；音频未就绪时不适合孩子独立使用。
              </p>
            )}
          </section>
        </details>
        {materialInfo}
        <ReleaseHistory contentVersion={curriculum.contentVersion} />
      </div>
    </section>
  );
}
