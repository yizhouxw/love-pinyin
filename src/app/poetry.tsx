import { pacePoem } from '../platform/audio/recitation';
import { rememberPosition } from '../platform/study-position';
import { TeachingHeader } from './teaching-controls';
import { audioPlayer } from '../platform/audio/browser-audio-player';
import { usePlaybackInterruption } from './use-playback-interruption';
import { readPoemId, rememberPoem } from '../platform/poetry-preference';
import { PracticeCoursePicker } from './practice-course-picker';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import poems from '../../content/poetry.json';
import './poetry.css';

function AnnotatedText({ text, pinyin }: { text: string; pinyin: string[] }) {
  return (
    <>
      {Array.from(text).map((ch, index) =>
        pinyin[index] ? (
          <span className="poetry-cell" key={index}>
            <ruby>
              {ch}
              <rt>{pinyin[index]}</rt>
            </ruby>
          </span>
        ) : (
          ch
        ),
      )}
    </>
  );
}

export function Poetry({ onBack }: { onBack: () => void }) {
  const [id, select] = useState(() => {
    const lastId = readPoemId();
    return (
      poems.find((item) => item.id === lastId) ?? poems.find((item) => item.category === '课内')!
    ).id;
  });
  useEffect(() => {
    rememberPosition({ last: 'poetry' });
  }, []);
  const [hidden, hide] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const clip = useRef<AbortController | null>(null);
  const [active, setActive] = useState(-1);
  const [showNotes, setShowNotes] = useState(false);
  const [clipId, setClipId] = useState<string | null>(null);
  const [clipError, setClipError] = useState(false);

  function stopClip() {
    clip.current?.abort();
    clip.current = null;
    setClipId(null);
    setActive(-1);
  }

  function playLine(index: number, explain: boolean) {
    const nextId = `${index}:${explain}`;
    if (clipId === nextId) {
      stopClip();
      return;
    }
    player.current?.pause();
    stopClip();
    setClipId(nextId);
    setClipError(false);
    const request = new AbortController();
    clip.current = request;
    void audioPlayer
      .playClip(`/poetry/${id}-${index + 1}${explain ? '-meaning' : ''}.wav`, request.signal, {
        onStart: () => {
          if (clip.current === request) setActive(index);
        },
      })
      .then(
        () => {
          if (clip.current === request) stopClip();
        },
        (error: unknown) => {
          if (clip.current !== request) return;
          stopClip();
          if (!(error instanceof Error && error.name === 'AbortError')) setClipError(true);
        },
      );
  }
  usePlaybackInterruption(() => {
    player.current?.pause();
    stopClip();
  });
  const poem = poems.find((item) => item.id === id)!;
  useEffect(() => {
    const detachPace = player.current && pacePoem(player.current, id, poem.lines);
    const detach = player.current && audioPlayer.registerExternalMedia(player.current);
    return () => {
      detachPace?.();
      detach?.();
      clip.current?.abort();
      clip.current = null;
    };
  }, [id, poem]);
  const linesRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const lines = linesRef.current!;
    const verses = Array.from(lines.querySelectorAll<HTMLButtonElement>('.poetry-verse'));
    const meaning = lines.querySelector<HTMLButtonElement>('.poetry-meaning')!;
    const measure = () => {
      const longest = Math.max(...verses.map((verse) => verse.getBoundingClientRect().width));
      const gap = parseFloat(getComputedStyle(lines).columnGap);
      lines.toggleAttribute(
        'data-side-controls',
        longest + gap + meaning.getBoundingClientRect().width <= lines.clientWidth,
      );
    };
    const observer = new ResizeObserver(measure);
    for (const element of [lines, meaning, ...verses]) observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [id]);
  const [category, setCategory] = useState(poem.category);
  function openPoem(nextId: number) {
    stopClip();
    setClipError(false);
    rememberPoem(nextId);
    select(nextId);
    hide(false);
    setFailed(false);
  }
  return (
    <main className="home-page poetry" id="page-poetry" tabIndex={-1}>
      <TeachingHeader className="poetry-toolbar" onBack={onBack} title="诗词积累">
        <PracticeCoursePicker
          label={`选择篇目，当前${poem.title} · ${poem.author}`}
          title="选择篇目"
          closeLabel="关闭选篇"
          subtitle={poem.category + ' · 选择篇目'}
          selected={poem.title}
          instruction="先选课内或课外，再点诗题进入。"
          onOpenChange={(open) => {
            if (open) {
              player.current?.pause();
              stopClip();
              setCategory(poem.category);
            }
          }}
        >
          {(close) => (
            <>
              <nav className="word-unit-tabs poetry-tabs" aria-label="篇目分类">
                {Array.from(new Set(poems.map((item) => item.category))).map((value) => (
                  <button
                    key={value}
                    aria-pressed={category === value}
                    onClick={() => setCategory(value)}
                  >
                    {value}
                  </button>
                ))}
              </nav>
              <div className="word-course-list">
                <div className="word-course-options">
                  {poems
                    .filter((item) => item.category === category)
                    .map((item) => (
                      <div className="word-course-option poetry-option" key={item.id}>
                        <button
                          aria-current={item.id === id ? 'true' : undefined}
                          onClick={() => {
                            if (item.id !== id) openPoem(item.id);
                            close();
                          }}
                        >
                          <strong>{item.title}</strong>
                          <span>{item.author}</span>
                          {item.id === id && <small>当前篇</small>}
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </>
          )}
        </PracticeCoursePicker>
      </TeachingHeader>
      <article>
        <div className="poetry-byline">
          <h2 aria-label={poem.title}>
            <AnnotatedText text={poem.title} pinyin={poem.titlePinyin} />
          </h2>
          <p>{poem.author}</p>
        </div>
        {poem.textbookLocation && <p className="poetry-location">{poem.textbookLocation}</p>}
        <div className="poetry-controls">
          <audio
            ref={player}
            key={id}
            onError={() => setFailed(true)}
            onPlay={() => {
              stopClip();
              setClipError(false);
            }}
            onTimeUpdate={({ currentTarget: audio }) => {
              if (!audio.paused && !clip.current) {
                const next = poem.lines.findIndex((line) => line.start > audio.currentTime);
                setActive(next === -1 ? poem.lines.length - 1 : next - 1);
              }
            }}
            onPause={() => {
              if (!clip.current) setActive(-1);
            }}
            controls
            preload="metadata"
            aria-label={poem.title + '朗读'}
            src={'./poetry/' + id + '.wav'}
          />
          {failed && (
            <button
              onClick={() => {
                setFailed(false);
                player.current?.load();
              }}
            >
              朗读加载失败，重新载入
            </button>
          )}
          <button
            aria-pressed={hidden}
            onClick={() => {
              stopClip();
              hide(!hidden);
            }}
          >
            {hidden ? '显示原文' : '遮住原文背诵'}
          </button>
          <button
            aria-pressed={showNotes}
            disabled={hidden}
            onClick={() => setShowNotes(!showNotes)}
          >
            {showNotes ? '收起解读' : '显示解读'}
          </button>
        </div>
        {clipError && <p role="status">播放失败，请再点一次。</p>}
        <div
          ref={linesRef}
          className="poetry-lines"
          style={{ visibility: hidden ? 'hidden' : 'visible' }}
        >
          {poem.lines.map(({ text, pinyin, explanation }, index) => (
            <p key={text} className={active === index ? 'poetry-active' : undefined}>
              <button
                type="button"
                className="poetry-verse"
                aria-pressed={clipId === `${index}:false`}
                aria-label={(clipId === `${index}:false` ? '停止朗读：' : '朗读：') + text}
                onClick={() => playLine(index, false)}
              >
                <AnnotatedText text={text} pinyin={pinyin} />
              </button>
              <button
                className="poetry-meaning"
                aria-pressed={clipId === `${index}:true`}
                aria-label={(clipId === `${index}:true` ? '停止解读：' : '听解读：') + text}
                onClick={() => playLine(index, true)}
              >
                {clipId === `${index}:true` ? '停止' : '听解读'}
              </button>
              {showNotes && <span className="poetry-note">{explanation}</span>}
            </p>
          ))}
        </div>
      </article>
    </main>
  );
}
