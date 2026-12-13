import { readingLesson } from '../domain/practice-packs';
import { readPosition, rememberPosition } from '../platform/study-position';
import type { PracticePacks, PracticeSource } from '../domain/practice-packs';
import { rememberPoem } from '../platform/poetry-preference';
import poems from '../../content/poetry.json';
import { TeachingHeader, CourseNavigation, PracticeSettings } from './teaching-controls';
import { usePlaybackInterruption } from './use-playback-interruption';
import { useReadingMode } from './use-playback-settings';
import { ContextHelp } from './quick-settings';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  highlightWords,
  practiceKey,
  type WordPracticeContent,
  type WordMode,
} from '../domain/word-practice';
import { readWordProgress, saveWordProgress } from '../platform/word-practice-progress';
import { WordPlayback } from '../platform/audio/word-playback';
import { audioPlayer } from '../platform/audio/browser-audio-player';
import { WordCoursePicker } from './word-course-picker';
import { WordImage } from './word-image';
import { PinyinLegend, PhoneticText, ReadingModeControl } from './pinyin-reading';
import { pinyinSyllables, spellingPlan } from '../domain/pinyin-spelling';
import { playSpelling } from '../platform/audio/spelling-playback';
import './word-practice.css';
import { useReadingFollow } from './use-reading-follow';

const modes: { id: WordMode; title: string }[] = [
  { id: 'read', title: '词语拼读' },
  { id: 'write', title: '词语听写' },
  { id: 'recite', title: '课文背诵' },
];
export function WordPractice({
  content: wordPractice,
  contentId: activeSource,
  packs,
  texts,
  onPoetry,
  onReadingChange,
  spellingSyllables,
  onBack,
  guidanceEnabled,
  onGuidanceChange,
  gapSeconds,
  onGapChange,
}: {
  content: WordPracticeContent;
  contentId: PracticeSource;
  packs: PracticePacks;
  texts: boolean;
  onPoetry: () => void;
  onReadingChange: (text: boolean) => void;
  spellingSyllables: readonly string[];
  onBack: () => void;
  guidanceEnabled: boolean;
  onGuidanceChange: (enabled: boolean) => void;
  gapSeconds: number;
  onGapChange: (seconds: number) => void;
}) {
  const wordPane = useRef<HTMLDivElement>(null);
  const passagePane = useRef<HTMLDivElement>(null);
  const [saved] = useState(readPosition);
  const [lessonId, setLessonId] = useState(() =>
    texts
      ? readingLesson(packs, saved.book).lesson.id
      : (wordPractice.lessons.find((l) => l.id === saved.book)?.id ?? wordPractice.lessons[0]!.id),
  );
  const entry = wordPractice.lessons.find((l) => l.id === lessonId)!;
  const [mode, setMode] = useState<WordMode>(
    texts
      ? 'recite'
      : saved.book === lessonId && saved.writing && entry.write.length
        ? 'write'
        : 'read',
  );
  const [extension, setExtension] = useState(saved.book === lessonId && saved.extension === true);
  const reading = readingLesson(packs, lessonId, extension);
  const lesson = mode === 'recite' ? reading.lesson : entry;
  const isOriginal = reading.original;
  const contentId = mode === 'recite' ? (isOriginal ? 'original' : 'household') : activeSource;
  const [readingMode, setReadingMode] = useReadingMode('wordMode');
  const [revealed, setRevealed] = useState(false);
  const [index, setIndex] = useState(() =>
    saved.book === lessonId && saved.dictation && entry.write[saved.dictation]
      ? saved.dictation
      : 0,
  );
  const [hidden, setHidden] = useState(false);
  const [selectedText, setSelectedText] = useState(() =>
    saved.book === lessonId && saved.word ? (entry.read[saved.word]?.text ?? '') : '',
  );
  const poem = poems.find((p) => p.category === '课内' && p.title === lesson.passages[0]?.title);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const selection = useRef(0);
  const [marks, setMarks] = useState(() => {
    const load = (id: string) => {
      try {
        return readWordProgress(id);
      } catch {
        return [];
      }
    };
    return { original: load('original'), household: load('household') };
  });
  const done = marks[contentId];
  function completed(activity: WordMode) {
    const source =
      activity === 'recite' ? (reading.original ? 'original' : 'household') : activeSource;
    return marks[source].includes(practiceKey(lesson.id, activity));
  }
  const lessonIndex = wordPractice.lessons.indexOf(entry);
  const [voice] = useState(
    () => new WordPlayback((id, signal) => audioPlayer.playPrivate(id, signal)),
  );
  const playWord = (id: string, signal: AbortSignal) => {
    const word = lesson.read.find((item) => item.audioId === id);
    return readingMode === 'spelling' && word
      ? playSpelling(spellingPlan(pinyinSyllables(word.pinyin), spellingSyllables), id, signal)
      : audioPlayer.playPrivate(id, signal);
  };
  const playback = useSyncExternalStore(voice.subscribe, voice.snapshot);
  usePlaybackInterruption(voice.stop);
  useEffect(() => voice.stop, [voice]);
  useEffect(() => {
    if (!guidanceEnabled && voice.snapshot().playingId?.startsWith('word-ui-')) voice.stop();
  }, [guidanceEnabled, voice]);
  useEffect(
    () =>
      voice.subscribe(() => {
        const word = lesson.read.find((word) => word.audioId === voice.snapshot().playingId);
        if (word) setSelectedText(word.text);
      }),
    [voice, lesson],
  );
  function reset() {
    selection.current++;
    voice.stop();
    setIndex(0);
    setRevealed(false);
    setHidden(false);
    setNotice('');
    setSelectedText('');
  }
  function selectLesson(id: string) {
    reset();
    setLessonId(id);
    setExtension(false);
    if (mode === 'write' && !wordPractice.lessons.find((l) => l.id === id)?.write.length)
      setMode('read');
  }
  const target = lesson.write[index];
  const selected =
    lesson.read.find((word) => word.audioId === playback.playingId) ??
    lesson.read.find((word) => word.text === selectedText) ??
    lesson.read[0]!;
  const word = lesson.read.indexOf(selected);
  useEffect(() => {
    rememberPosition({
      last: mode === 'recite' ? 'texts' : 'word-practice',
      book: lessonId,
      extension,
      word,
      dictation: index,
      writing: mode === 'write',
    });
  }, [mode, lessonId, extension, word, index]);
  useReadingFollow(wordPane, `${mode}:${lessonId}:${selected.text}`, '[aria-pressed="true"]');
  useReadingFollow(
    passagePane,
    `${mode}:${lessonId}:${playback.playingId}`,
    '[aria-current="true"]',
  );
  useEffect(() => {
    if (passagePane.current) passagePane.current.scrollTop = 0;
  }, [lessonId, mode]);
  const available =
    mode === 'read'
      ? lesson.read.length > 0
      : mode === 'write'
        ? lesson.write.length > 0
        : lesson.passages.length > 0;
  function chooseMode(next: WordMode) {
    reset();
    setMode(next);
    onReadingChange(next === 'recite');
    if (guidanceEnabled && (next !== 'write' || lesson.write.length)) voice.play(`word-ui-${next}`);
  }
  const selectedKey = practiceKey(lesson.id, mode);
  const playbackSettings = (
    <PracticeSettings
      guidanceEnabled={guidanceEnabled}
      onGuidanceChange={onGuidanceChange}
      gapSeconds={gapSeconds}
      words
      onGapChange={(seconds) => {
        voice.stop();
        onGapChange(seconds);
      }}
    >
      {mode === 'read' && (
        <ReadingModeControl
          mode={readingMode}
          onChange={(nextMode) => {
            if (nextMode === readingMode) return;
            voice.stop();

            setReadingMode(nextMode);
          }}
        />
      )}
    </PracticeSettings>
  );
  const playbackControls = (
    <div className="word-toolbar">
      {mode === 'read' && (
        <button
          className="word-play-primary"
          aria-label="连读本课"
          aria-pressed={playback.continuous}
          onClick={() =>
            voice.playSequence(
              lesson.read.map((word) => word.audioId),
              gapSeconds,
              true,
              playWord,
            )
          }
        >
          ▶ 连读本课
        </button>
      )}
      {mode === 'write' && target && (
        <button className="word-play-primary" onClick={() => voice.play(target.audioId)}>
          🔊 听词语 / 重听
        </button>
      )}
      <button aria-label="停止播放" onClick={voice.stop}>
        ■<span> 停止</span>
      </button>
      {playbackSettings}
    </div>
  );
  const audioStatus = (
    <div className="word-audio-status">
      <p className="word-playback" aria-live="polite">
        {playback.playingId
          ? playback.continuous
            ? `连读 ${playback.index + 1} / ${playback.total}${playback.waiting ? ' · 跟着读一读' : ' · 正在播放…'}`
            : '正在播放…'
          : mode === 'read'
            ? '点词语听读、看图，也可以连读本课。'
            : mode === 'write'
              ? '先听词语，在纸上写好后揭晓。'
              : isOriginal
                ? '听一遍，再跟着读一读。'
                : '听一遍，再试着背一背。'}
      </p>
      <div
        className={`word-audio-error${playback.failureId ? '' : ' word-invisible'}`}
        aria-hidden={!playback.failureId}
        role={playback.failureId ? 'alert' : undefined}
      >
        <span>声音暂时不可用。</span>
        <button onClick={voice.retry} disabled={!playback.failureId}>
          重试声音
        </button>
      </div>
    </div>
  );
  return (
    <section className="word-practice">
      <TeachingHeader
        className="word-header"
        onBack={() => {
          voice.stop();
          onBack();
        }}
        title={mode === 'recite' ? '课文' : '词语天天练'}
      >
        <ContextHelp label="玩法与提示">
          <p>{wordPractice.ui[mode]}</p>
          {mode === 'read' && (
            <>
              <p>{wordPractice.pinyinNote}</p>
              <PinyinLegend />
            </>
          )}
          <button onClick={() => voice.play(`word-ui-${mode}`)}>🔊 听玩法</button>
          <details className="word-about">
            <summary>记录与材料来源</summary>
            <p>练习标记仅保存在当前设备；访客退出后清除，不计入拼音成绩或同步家庭档案。</p>
            {wordPractice.source.textbook ? (
              <>
                <p>
                  词目来自家长提供的《{wordPractice.source.file}》，本课在第 {lesson.page}{' '}
                  页。课序及生字依据{wordPractice.source.edition}。
                  {isOriginal && '拓展朗读短文由爱拼音自编。'}
                </p>
                <a href={wordPractice.source.textbook} target="_blank" rel="noreferrer">
                  查看国家智慧教育平台教材
                </a>
              </>
            ) : (
              <p>词目与阅读短文由爱拼音自编。插图为原创情景示意。</p>
            )}
          </details>
        </ContextHelp>
      </TeachingHeader>
      <CourseNavigation
        unit="课"
        index={lessonIndex}
        items={wordPractice.lessons}
        onSelect={selectLesson}
        extra={
          <button aria-label="听本课课名" onClick={() => voice.play(lesson.audioId)}>
            🔊
          </button>
        }
      >
        <WordCoursePicker
          lessons={wordPractice.lessons}
          lesson={lesson}
          onSelect={selectLesson}
          onListen={voice.play}
          onPickerChange={voice.stop}
        />
      </CourseNavigation>
      <nav className="word-modes" aria-label="练习分类">
        {modes
          .filter((item) => item.id !== 'write' || lesson.write.length)
          .map((item) => (
            <button
              key={item.id}
              aria-pressed={mode === item.id}
              onClick={() => chooseMode(item.id)}
            >
              {item.id === 'recite' && isOriginal ? '拓展朗读' : item.title}
              <span className="word-mode-mark" aria-hidden={!completed(item.id)}>
                {completed(item.id) ? ' ✓' : '\u00a0'}
              </span>
            </button>
          ))}
        {mode === 'recite' && (
          <button
            id="entry-poetry"
            aria-label="进入古诗词积累"
            onClick={() => {
              voice.stop();
              if (poem) rememberPoem(poem.id);
              onPoetry();
            }}
          >
            {poem ? '古诗解读' : '古诗词'}
          </button>
        )}
      </nav>
      {mode === 'read' && (
        <div className="word-reading-layout">
          <WordImage word={selected} />
          <div className="word-reading-main">
            {playbackControls}
            {audioStatus}
            <div
              className="word-grid"
              ref={wordPane}
              role="region"
              aria-label="本课词语"
              tabIndex={0}
            >
              {lesson.read.map((word) => (
                <button
                  key={word.text}
                  data-word-width={
                    Array.from(word.text).length >= 4
                      ? 'long'
                      : Array.from(word.text).length === 3
                        ? 'medium'
                        : undefined
                  }
                  aria-label={`听读${word.text}`}
                  aria-pressed={selected.text === word.text}
                  aria-current={playback.playingId === word.audioId ? 'true' : undefined}
                  onClick={() => {
                    setSelectedText(word.text);
                    voice.play(word.audioId, playWord);
                  }}
                >
                  <PhoneticText text={word.text} pinyin={word.pinyin} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {mode === 'write' && target && (
        <article className="word-dictation">
          <div className="word-dictation-main">
            <p>
              第 {index + 1} / {lesson.write.length} 个词
            </p>
            {playbackControls}
            <p className="word-answer" aria-live="polite">
              <span className={revealed ? undefined : 'word-invisible'} aria-hidden={!revealed}>
                <PhoneticText text={target.text} pinyin={target.pinyin} />
              </span>
              {!revealed && <span className="word-answer-placeholder">听一听，在纸上写一写</span>}
            </p>
            <div className="word-dictation-controls">
              <button
                aria-label="上一个"
                disabled={index === 0}
                onClick={() => {
                  voice.stop();
                  setIndex(index - 1);
                  setRevealed(false);
                }}
              >
                ‹ 上一词
              </button>
              <button className="word-reveal" onClick={() => setRevealed(!revealed)}>
                {revealed ? '收起答案' : '揭晓答案'}
              </button>
              <button
                aria-label="下一个"
                disabled={index === lesson.write.length - 1}
                onClick={() => {
                  voice.stop();
                  setIndex(index + 1);
                  setRevealed(false);
                }}
              >
                下一词 ›
              </button>
            </div>
            {audioStatus}
            <small>请和大人核对纸上书写，本练习不自动评分。</small>
          </div>
          <WordImage word={target} concealed={!revealed} />
        </article>
      )}
      {mode === 'recite' && (
        <section className="word-recite-workspace">
          <div className="word-recite-toolbar">
            <div className="word-toolbar">
              <button disabled={!lesson.passages.length} onClick={() => setHidden(!hidden)}>
                {hidden ? '显示正文' : isOriginal ? '隐藏短文' : '隐藏正文，试着背'}
              </button>
              <button aria-label="停止播放" onClick={voice.stop}>
                ■ 停止
              </button>
            </div>
            {playbackSettings}
            <span>
              <mark className="word-mark-character">生字</mark> ·{' '}
              <mark className="word-mark-word">本课词语</mark>
            </span>
          </div>
          {audioStatus}
          {!lesson.passages.length && <p className="word-empty">{wordPractice.ui.emptyRecite}</p>}
          <div
            className="word-passage-scroll"
            ref={passagePane}
            role="region"
            aria-label="本课朗读正文"
            tabIndex={0}
          >
            {lesson.passages.map((passage) => (
              <article className="word-passage" key={passage.title}>
                <header>
                  <div>
                    <h2>{passage.title}</h2>
                    {isOriginal && <small>自编短文 · </small>}
                    {reading.family && (
                      <button
                        className="switch-passage"
                        onClick={() => {
                          reset();
                          setExtension(!extension);
                        }}
                      >
                        {isOriginal ? '读教材原文' : '读拓展短文'}
                      </button>
                    )}
                    <small>
                      {passage.required
                        ? '材料要求背诵'
                        : passage.readingOnly
                          ? '拓展朗读'
                          : '自选背诵'}
                      {passage.page > 0 && ` · 教材第 ${passage.page} 页`}
                    </small>
                  </div>
                  <button
                    onClick={() =>
                      voice.playSequence(passage.paragraphs.map((paragraph) => paragraph.audioId))
                    }
                  >
                    🔊 听全文
                  </button>
                </header>
                {passage.paragraphs.map((paragraph, i) => (
                  <div
                    key={paragraph.audioId}
                    className="word-paragraph"
                    aria-current={playback.playingId === paragraph.audioId ? 'true' : undefined}
                  >
                    <button
                      aria-label={`听第${i + 1}段`}
                      onClick={() => voice.play(paragraph.audioId)}
                    >
                      🔊<small>{i + 1}</small>
                    </button>
                    <div className="word-text-space">
                      <p className={hidden ? 'word-hidden-text' : ''} aria-hidden={hidden}>
                        {highlightWords(
                          paragraph.text,
                          lesson.read.map((word) => word.text),
                          lesson.characters,
                        ).map((part, j) =>
                          part.kind === 'plain' ? (
                            <span key={j}>{part.text}</span>
                          ) : (
                            <mark className={`word-mark-${part.kind}`} key={j}>
                              {part.text}
                            </mark>
                          ),
                        )}
                      </p>
                      {hidden && (
                        <span className="word-hidden-prompt">正文已隐藏，听一听再背一背。</span>
                      )}
                    </div>
                  </div>
                ))}
              </article>
            ))}
          </div>
          <details className="word-vocabulary">
            <summary>本课生字词 · 点字听读</summary>
            <h3>生字</h3>
            <div className="word-character-list">
              {lesson.characterItems.map((item) => (
                <button
                  key={item.text}
                  aria-label={`听${item.text}，示例${item.example}`}
                  onClick={() => voice.play(item.audioId)}
                >
                  {item.text}
                </button>
              ))}
            </div>
            <h3>词语</h3>
            <div className="word-character-list">
              {lesson.read.map((item) => (
                <button key={item.text} onClick={() => voice.play(item.audioId)}>
                  {item.text}
                </button>
              ))}
            </div>
          </details>
        </section>
      )}
      <footer className="word-footer">
        {available && (
          <button
            className="word-complete"
            disabled={saving || done.includes(selectedKey)}
            onClick={async () => {
              const current = selection.current;
              setSaving(true);
              const next = [...new Set([...done, selectedKey])];
              try {
                await saveWordProgress(next, contentId);
                setMarks((old) => ({ ...old, [contentId]: next }));
                if (current === selection.current) setNotice('已记录本次练习。');
              } catch {
                if (current === selection.current)
                  setNotice('设备存储不可用，练习记录未保存，请重试。');
              } finally {
                setSaving(false);
              }
            }}
          >
            {done.includes(selectedKey) ? '本部分已练习 ✓' : '这部分我练习过了'}
          </button>
        )}
        <span className="word-save-status" role="status">
          {notice}
        </span>
      </footer>
    </section>
  );
}
