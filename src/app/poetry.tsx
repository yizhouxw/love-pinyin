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
  const [id, select] = useState(() => poems.find((item) => item.category === '课内')!.id);
  const [hidden, hide] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = player.current;
    return () => audio?.pause();
  }, [id]);
  const poem = poems.find((item) => item.id === id)!;
  function openPoem(nextId: number) {
    select(nextId);
    hide(false);
    setFailed(false);
  }
  return (
    <main className="home-page poetry" id="page-poetry" tabIndex={-1}>
      <header className="poetry-toolbar">
        <button className="quiet" onClick={onBack}>
          返回首页
        </button>
        <h1>古诗词积累</h1>
        <div className="poetry-categories" role="group" aria-label="篇目分类">
          {['课内', '课外'].map((category) => (
            <button
              key={category}
              aria-pressed={poem.category === category}
              onClick={() => {
                if (poem.category !== category)
                  openPoem(poems.find((item) => item.category === category)!.id);
              }}
            >
              {category}
            </button>
          ))}
        </div>
        <label>
          选择篇目
          <select value={id} onChange={(event) => openPoem(Number(event.target.value))}>
            {poems
              .filter((item) => item.category === poem.category)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {item.author}
                </option>
              ))}
          </select>
        </label>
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
        {!hidden && (
          <div className="poetry-lines">
            {poem.lines.map(({ text, pinyin }) => (
              <p key={text}>
                <AnnotatedText text={text} pinyin={pinyin} />
              </p>
            ))}
          </div>
        )}
      </article>
    </main>
  );
}
