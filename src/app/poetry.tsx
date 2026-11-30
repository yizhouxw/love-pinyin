import { readPoemId, rememberPoem } from '../platform/poetry-preference';
import { PracticeCoursePicker } from './practice-course-picker';
import { HomeButton } from './home-button';
import { useEffect, useRef, useState } from 'react';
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
  const [hidden, hide] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = player.current;
    return () => audio?.pause();
  }, [id]);
  const poem = poems.find((item) => item.id === id)!;
  const [category, setCategory] = useState(poem.category);
  function openPoem(nextId: number) {
    rememberPoem(nextId);
    select(nextId);
    hide(false);
    setFailed(false);
  }
  return (
    <main className="home-page poetry" id="page-poetry" tabIndex={-1}>
      <header className="poetry-toolbar learning-header">
        <HomeButton onClick={onBack} />
        <h1>古诗词积累</h1>
        <PracticeCoursePicker
          label={`选择篇目，当前${poem.title} · ${poem.author}`}
          title="选择篇目"
          closeLabel="关闭选篇"
          subtitle={poem.category + ' · 选择篇目'}
          selected={poem.title}
          instruction="先选课内或课外，再点诗题进入。"
          onOpenChange={(open) => {
            if (open) setCategory(poem.category);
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
      </header>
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
            controls
            preload="none"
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
          <button aria-pressed={hidden} onClick={() => hide(!hidden)}>
            {hidden ? '显示原文' : '遮住原文背诵'}
          </button>
        </div>
        <div className="poetry-lines" style={{ visibility: hidden ? 'hidden' : 'visible' }}>
          {poem.lines.map(({ text, pinyin }) => (
            <p key={text}>
              <AnnotatedText text={text} pinyin={pinyin} />
            </p>
          ))}
        </div>
      </article>
    </main>
  );
}
