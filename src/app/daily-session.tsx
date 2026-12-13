import { PracticeSettings } from './teaching-controls';
import { useEffect, useState } from 'react';
import { readingHanzi } from '../domain/daily-reading';
import { isNativeApp } from '../platform/ios-app';
import recognitionContent from '../../content/reading-recognition.json';

import { PinyinLegend, PhoneticText, PinyinText, ReadingModeControl } from './pinyin-reading';

import { useDailySession, type ReadingSessionProps } from './use-daily-session';
function FollowWait({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds);
  useEffect(() => {
    const end = performance.now() + seconds * 1000;
    const timer = window.setInterval(
      () => setRemaining(Math.max(0, (end - performance.now()) / 1000)),
      100,
    );
    return () => window.clearInterval(timer);
  }, [seconds]);
  return (
    <div className="daily-follow-wait" role="status" aria-label="请跟读">
      <div>
        <span>请跟读</span>
        <span aria-hidden="true">{remaining.toFixed(1)} 秒</span>
      </div>
      <progress max={seconds} value={remaining} aria-label="跟读剩余时间" />
    </div>
  );
}

export function ReadingSession(props: ReadingSessionProps) {
  const {
    day,
    guidanceEnabled,
    gapSeconds,
    onGuidanceChange,
    onGapChange,
    section,
    readingMode,
    onReadingModeChange,
    characterReading,
    onCharacterReadingChange,
    onNextSection,
    onChooseMaterials,
    marks,
    canRecognize,
    onMark,
  } = props;
  const {
    index,
    phase,
    waiting,
    highlight,
    audioStage,
    instructionPlaying,
    failure,
    setFailure,
    recording,
    setRecording,
    recordError,
    recordUrl,
    adultOpen,
    setAdultOpen,
    recordOpen,
    setRecordOpen,
    exampleOpen,
    setExampleOpen,
    examplesPlaying,
    exampleFailure,
    setExampleFailure,
    recognizing,
    recognition,
    recorder,
    replay,
    listRef,
    item,
    groups,
    stop,
    clearCapture,
    play,
    select,
    playExamples,
    next,
    record,
    judge,
    summary,
  } = useDailySession(props);
  return (
    <div
      className="daily-workspace"
      data-section-kind={section.kind}
      data-short-directory={
        (groups.length === 1 && groups[0]?.compact && section.items.length <= 4) || undefined
      }
    >
      <section className="daily-reader" aria-label="当前跟读内容">
        <div className="daily-reading-content">
          <div className="daily-reader-top">
            <span>{section.title}</span>
            <strong>
              第 {index + 1} / {section.items.length} 条
            </strong>
          </div>
          <p>{section.instruction}</p>
          <button
            className={`quiet daily-target${item.syllables.length > 6 ? ' daily-target-sentence' : ''}`}
            aria-label={item.display}
            disabled={recording !== 'idle'}
            onClick={() => void play()}
          >
            {readingHanzi(item.id, item.hanzi) ? (
              <PhoneticText
                text={readingHanzi(item.id, item.hanzi)!}
                pinyin={item.syllables.join(' ')}
                primary="pinyin"
                activeIndex={highlight}
              />
            ) : (
              item.syllables.map((syllable, position) => (
                <span
                  key={position}
                  data-phonetic-syllable
                  className={highlight === position ? 'daily-highlight' : undefined}
                  aria-current={highlight === position ? 'true' : undefined}
                >
                  <PinyinText value={syllable} />
                </span>
              ))
            )}
          </button>

          <div className="daily-status-strip">
            {failure ? (
              <>
                <p role="alert">{failure}</p>
                <div className="daily-static-track" aria-hidden="true" />
              </>
            ) : waiting ? (
              <FollowWait key={waiting.id} seconds={waiting.seconds} />
            ) : (
              <>
                <p role="status" aria-live="polite">
                  {recording === 'requesting'
                    ? '正在准备录音，请允许麦克风…'
                    : recording === 'recording'
                      ? '正在录音，读完点停止。'
                      : recording === 'stopping'
                        ? '正在结束录音…'
                        : phase === 'playing'
                          ? waiting
                            ? '轮到你读啦，可以随时停止。'
                            : audioStage === 'loading'
                              ? '正在准备这段声音，请稍等…'
                              : instructionPlaying
                                ? '正在听本节说明…'
                                : '仔细听一听…'
                          : phase === 'follow'
                            ? '轮到你读啦，读完点下一条。'
                            : phase === 'finished'
                              ? '这一节结束啦，可以休息，也可以再读一遍。'
                              : '点开始跟读，先听示范。'}
                </p>
                <div className="daily-static-track" aria-hidden="true" />
              </>
            )}
          </div>
        </div>
        <div className="daily-reader-controls">
          <div className="daily-actions">
            {phase === 'playing' ? (
              <button onClick={stop}>■ 停止示范</button>
            ) : (
              <button disabled={recording !== 'idle'} onClick={() => void play()}>
                {failure ? '重试示范' : phase === 'ready' ? '🔊 开始跟读' : '🔊 再听示范'}
              </button>
            )}
            <button
              className="quiet"
              disabled={recording !== 'idle' || phase === 'playing'}
              onClick={() => void play(true)}
            >
              ▶ 连播本节
            </button>
            <PracticeSettings
              guidanceEnabled={guidanceEnabled}
              onGuidanceChange={onGuidanceChange}
              gapSeconds={gapSeconds}
              item={item}
              disabled={recording !== 'idle' || recognizing}
              legend={<PinyinLegend />}
              onGapChange={(seconds) => {
                stop();
                onGapChange(seconds);
              }}
            >
              {section.kind !== 'sentences' && (
                <ReadingModeControl
                  mode={readingMode}
                  disabled={recording !== 'idle' || recognizing}
                  onChange={(mode) => {
                    if (mode === readingMode) return;
                    stop();
                    setFailure('');
                    setExampleFailure(false);
                    onReadingModeChange(mode);
                  }}
                />
              )}
              {section.kind === 'sentences' && (
                <label className="guidance-switch">
                  <input
                    type="checkbox"
                    checked={characterReading}
                    disabled={recording !== 'idle' || recognizing}
                    onChange={(event) => {
                      stop();
                      setFailure('');
                      onCharacterReadingChange(event.currentTarget.checked);
                    }}
                  />
                  <span>逐字读</span>
                </label>
              )}
            </PracticeSettings>
          </div>
          <div className="daily-next">
            <button className="quiet" disabled={index === 0} onClick={() => select(index - 1)}>
              ← 上一条
            </button>
            <button className="quiet" onClick={() => next(true)}>
              读过了，{index + 1 === section.items.length ? '完成本节' : '下一条 →'}
            </button>
            <button className="quiet" onClick={() => next(false)}>
              先跳过
            </button>
          </div>
        </div>
        <p className="daily-source-kind">
          {section.kind === 'sentences'
            ? characterReading
              ? '逐字读 · 字间留停顿'
              : '整句连读 · 普通话示范'
            : readingMode === 'spelling'
              ? '拼读 · 分解音节，整体认读直接读'
              : item.narrationId
                ? '中文词句朗读 · 普通话示范'
                : item.derivedAudio
                  ? '拼音派生示范 · 一声'
                  : '拼音标准音 · 逐音节示范'}
        </p>
        {item.audioNotes.length > 0 && (
          <p className="daily-audio-note">{item.audioNotes.join('；')}</p>
        )}

        {item.wordExample && (
          <div className="daily-word-examples">
            <button
              className="quiet"
              aria-expanded={exampleOpen}
              aria-controls={`${item.id}-examples`}
              disabled={recording !== 'idle' || recognizing}
              onClick={() => {
                if (exampleOpen) {
                  if (examplesPlaying) stop();
                  setExampleOpen(false);
                } else void playExamples();
              }}
            >
              {exampleOpen ? '收起组词样例' : '展开组词样例'}{' '}
            </button>
            {exampleOpen && (
              <div id={`${item.id}-examples`}>
                <p>可以这样组词，也可以想到别的词语。</p>
                <div className="daily-example-words">
                  {item.wordExample.examples.map((example) => (
                    <div key={example.text}>
                      <PhoneticText text={example.text} pinyin={example.pinyin} />
                    </div>
                  ))}
                </div>
                <button
                  className="quiet"
                  disabled={recording !== 'idle' || recognizing}
                  onClick={() => void playExamples()}
                >
                  再听组词样例
                </button>
                {exampleFailure && <p role="alert">组词声音没有响起来，请点“再听组词样例”重试。</p>}
              </div>
            )}
          </div>
        )}
        {(!isNativeApp() || canRecognize) && (
          <details
            className="daily-optional-recording"
            open={recordOpen}
            onToggle={(event) => {
              setRecordOpen(event.currentTarget.open);
              if (!event.currentTarget.open) clearCapture();
            }}
          >
            <summary>录音比较（可选）</summary>
            <div className="daily-record-actions">
              {recording === 'recording' ? (
                <button
                  onClick={() => {
                    setRecording('stopping');
                    recorder.current.stop();
                  }}
                >
                  ■ 停止录音
                </button>
              ) : (
                <button
                  className="quiet"
                  disabled={recording !== 'idle' || phase === 'playing'}
                  onClick={() => void record()}
                >
                  🎙 {recordUrl ? '重新录音' : '录下我的跟读'}
                </button>
              )}
            </div>
            <p className="daily-privacy">
              {isNativeApp()
                ? '录音和识别仅在本设备内存处理。换条、退出或后台会清除；每次最多三十秒。'
                : '录音仅在浏览器和家庭电脑内存处理。换条、退出或后台会清除；识别最多三十秒，录音两分钟自动停止。'}
              识别只核对音节。
            </p>
            <div
              className="daily-record-preview"
              role="group"
              aria-label="跟读录音结果"
              tabIndex={recordUrl ? 0 : undefined}
            >
              {recordError && <p role="alert">{recordError}</p>}
              {!recordError && !recordUrl && (
                <p className="daily-privacy">录完后可以在这里听回放。</p>
              )}
              {recordUrl && (
                <div className="daily-recording">
                  <strong>我的跟读 · 听回放比较</strong>
                  <audio ref={replay} src={recordUrl} controls aria-label="回放我的跟读" />
                  <button className="quiet" onClick={clearCapture}>
                    清除这段录音
                  </button>
                  {canRecognize ? (
                    <p>{isNativeApp() ? '本设备核对识别出的音节。' : '电脑核对识别出的音节。'}</p>
                  ) : (
                    <p>请听回放，用下方的家长判断确认本条跟读。</p>
                  )}
                  {canRecognize && (
                    <button
                      className="quiet"
                      disabled={recognizing}
                      onClick={() => void judge(recordUrl)}
                    >
                      重新识别这段跟读
                    </button>
                  )}
                  {recognizing && <p role="status">正在识别你的跟读…</p>}
                  {recognition && (
                    <div
                      className={`daily-recognition daily-recognition-${recognition.status}`}
                      role="status"
                    >
                      <strong>
                        音节对照（Qwen）：
                        {
                          (isNativeApp() ? recognitionContent.iosUI : recognitionContent.ui)[
                            recognition.status
                          ]
                        }
                      </strong>
                      {recognition.transcript && <p>识别文字：{recognition.transcript}</p>}
                      {recognition.recognizedPinyin && (
                        <p>识别文字的拼音：{recognition.recognizedPinyin}</p>
                      )}
                      {recognition.reason === 'READING_TOO_LONG' && (
                        <p>这段超过三十秒，请分条录音再试。</p>
                      )}
                      <small>仅识别匹配，不是发音分数；字典标调不代表录音的实际声调。</small>
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>
        )}
        <details
          open={adultOpen}
          onToggle={(event) => setAdultOpen(event.currentTarget.open)}
          className="daily-parent"
        >
          <summary>家长帮助判断</summary>
          <p>仅记录本次页面里的家长观察，不是自动判音，不计入课程成绩。</p>
          <div className="daily-actions">
            <button
              className="quiet"
              aria-pressed={marks[item.id] === 'fluent'}
              onClick={() => onMark(item.id, 'fluent')}
            >
              家长判断：熟练
            </button>
            <button
              className="quiet"
              aria-pressed={marks[item.id] === 'again'}
              onClick={() => onMark(item.id, 'again')}
            >
              家长判断：再练一练
            </button>
          </div>
        </details>
        {phase === 'finished' && (
          <div className="daily-summary">
            <p>
              本次练过 {summary.practiced} / {summary.total} 条；家长标记熟练 {summary.parentFluent}{' '}
              条，再练 {summary.parentAgain} 条。只听示范不算跟读完成。
            </p>
            <div className="daily-actions">
              <button onClick={onNextSection ?? onChooseMaterials}>
                {onNextSection ? '进入下一节 →' : '返回本份目录'}
              </button>
              <button className="quiet" onClick={() => select(0)}>
                再读一遍
              </button>
            </div>
          </div>
        )}
      </section>
      <aside ref={listRef} className="daily-list" aria-label={`第${day.number}份本节内容`}>
        <h3>本节内容</h3>
        {groups.map((group) => (
          <div className="daily-nav-group" key={group.itemIds[0]}>
            <p className="daily-nav-heading">
              {section.kind !== 'phonics' && group.family + ' · '}第{' '}
              {section.items.findIndex((value) => value.id === group.itemIds[0]) + 1}–
              {section.items.findIndex((value) => value.id === group.itemIds.at(-1)) + 1} 条
            </p>
            <div className={group.compact ? 'daily-nav-grid' : 'daily-nav-phrases'}>
              {group.itemIds.map((id) => {
                const position = section.items.findIndex((value) => value.id === id);
                const value = section.items[position]!;
                return (
                  <button
                    key={value.id}
                    className="quiet"
                    aria-current={position === index ? 'step' : undefined}
                    onClick={() => {
                      select(position);
                      void play(false, position);
                    }}
                  >
                    <span>{position + 1}</span>
                    <strong>
                      {readingHanzi(value.id, value.hanzi) ? (
                        <PhoneticText
                          text={readingHanzi(value.id, value.hanzi)!}
                          pinyin={value.syllables.join(' ')}
                          primary="pinyin"
                        />
                      ) : (
                        <PinyinText value={value.display} />
                      )}
                    </strong>
                    <small>
                      {marks[value.id] === 'fluent'
                        ? '家长：熟练'
                        : marks[value.id] === 'again'
                          ? '家长：再练'
                          : marks[value.id]
                            ? '练过'
                            : value.available
                              ? ''
                              : '缺少声音'}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </aside>
    </div>
  );
}
