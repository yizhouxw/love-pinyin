import { useState } from 'react';
import { currentLevel, isles, lastLevel, stageName, stages, type Logbook } from './course';
import type { Flight } from './flight';
import { wordHanzi } from './words';
import { plainSyllable } from '../domain/pinyin-spelling';
import './parents.css';

const tabs = ['学习进度', '作答记录', '时长与备份'];
const modes: Record<string, string> = {
  hear: '听辨',
  tone: '声调',
  whole: '听选',
  join: '拼读',
  phrase: '词句',
  letter: '字母',
};
function Records({ book }: { book: Logbook }) {
  const [filter, select] = useState('全部');
  const [search, find] = useState('');
  const [page, turn] = useState(0);
  const all = Object.entries(book.history);
  const weak = all.filter(([, v]) => !v.streak).length;
  const visible = all
    .filter(([key, v]) => {
      const [mode, word] = key.split('/') as [string, string];
      const match =
        filter === '全部' ||
        (filter === '需复习' && !v.streak) ||
        (filter === '词句' && (mode === 'phrase' || mode === 'letter'));
      const text = [word, wordHanzi(word) ?? '', modes[mode]].join(' ');
      return match && plainSyllable(text).includes(plainSyllable(search.trim()));
    })
    .sort((a, b) => b[1].last - a[1].last || a[1].streak - b[1].streak);
  const size = 4;
  const pages = Math.max(1, Math.ceil(visible.length / size));
  return (
    <>
      <div className="row filters">
        <select
          aria-label="筛选记录"
          value={filter}
          onChange={(e) => {
            select(e.target.value);
            turn(0);
          }}
        >
          <option value="全部">全部 {all.length}</option>
          <option value="需复习">需复习 {weak}</option>
          <option>词句</option>
        </select>
        <input
          type="search"
          value={search}
          aria-label="搜索拼音或词语"
          placeholder="拼音或词语"
          onChange={(e) => {
            find(e.target.value);
            turn(0);
          }}
        />
      </div>
      {visible.length ? (
        <>
          <div className="logrows">
            {visible.slice(page * size, (page + 1) * size).map(([key, score]) => {
              const [mode, word, position] = key.split('/') as [string, string, string?];
              const part = Number(position);
              return (
                <div key={key} className="logitem" data-review={!score.streak}>
                  <div>
                    <strong>{word}</strong> {wordHanzi(word)}
                    <small>
                      {modes[mode]} {position !== undefined && '第 ' + (part + 1) + ' 音'}
                      {!score.streak &&
                        (score.confusion === '提示' ? ' · 用了提示' : ' · 选了 ' + score.confusion)}
                    </small>
                  </div>
                  <b aria-label={'独立完成 ' + score.solo + ' 次，共 ' + score.tries + ' 次'}>
                    {score.solo} / {score.tries}
                  </b>
                </div>
              );
            })}
          </div>
          <div className="row pager">
            <button disabled={!page} onClick={() => turn(page - 1)}>
              上一页
            </button>
            <span>
              {page + 1} / {pages}
            </span>
            <button disabled={page + 1 >= pages} onClick={() => turn(page + 1)}>
              下一页
            </button>
          </div>
          <small>独立答对次数 / 作答次数。只算首答，示范和飞行不计分。</small>
        </>
      ) : (
        <p>{all.length ? '没有符合条件的记录。' : '完成一次练习后，这里会显示首答情况。'}</p>
      )}
    </>
  );
}
export function Parents({ game }: { game: Flight }) {
  const { clock, book, busy, message } = game.get();
  const [tab, setTab] = useState(0);
  const [session, setSession] = useState(String(clock?.sessionMinutes));
  const [day, setDay] = useState(String(clock?.dailyMinutes));
  const [level, choose] = useState(currentLevel(book));
  const index = Math.floor(level / 3);
  const island = isles[index]!;
  return (
    <section className="parents">
      <header>
        <h2>家长设置</h2>
        <span>
          已完成 {book.medals.filter(Boolean).length} / {lastLevel + 1} 关
        </span>
      </header>
      <nav aria-label="家长设置分类">
        {tabs.map((title, i) => (
          <button
            key={title}
            disabled={busy}
            aria-pressed={tab === i}
            onClick={() => {
              setTab(i);
              game.clearMessage();
            }}
          >
            {title}
          </button>
        ))}
      </nav>
      <div className="family-view" key={tab}>
        {tab === 0 ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void game.setStart(level);
            }}
          >
            <p>
              下次从第 {currentLevel(book) + 1} 关出发 · {stageName(currentLevel(book))}
            </p>
            <label>
              学习岛屿
              <select value={index} onChange={(e) => choose(Number(e.target.value) * 3)}>
                {isles.map((s, i) => (
                  <option key={s.name} value={i}>
                    第 {i + 1} 岛 · {s.name} · {s.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              起飞关卡
              <select value={level} onChange={(e) => choose(Number(e.target.value))}>
                {stages.map((_, i) => {
                  const n = index * 3 + i;
                  return (
                    <option key={n} value={n}>
                      第 {n + 1} 关 · {stageName(n)}
                      {book.medals[n] ? ' · 已完成' : ''}
                    </option>
                  );
                })}
              </select>
            </label>
            <small>
              {island.focus}。已学过的内容可以跳过，跳过不发星。已获星星和未完成的航程都会保留。
            </small>
            <button className="save" disabled={busy || level === currentLevel(book)}>
              保存学习进度
            </button>
          </form>
        ) : tab === 1 ? (
          <Records book={book} />
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void game.parent({ session: Number(session), daily: Number(day) });
              }}
            >
              <div className="row limits">
                <label>
                  每次（分钟）
                  <input
                    type="number"
                    value={session}
                    min="1"
                    max="60"
                    required
                    onChange={(e) => setSession(e.target.value)}
                  />
                </label>
                <label>
                  每天（分钟）
                  <input
                    type="number"
                    value={day}
                    min="1"
                    max="180"
                    required
                    onChange={(e) => setDay(e.target.value)}
                  />
                </label>
              </div>
              <small>
                当前还可连续飞行约 {Math.ceil((clock?.remainingSeconds ?? 0) / 60)}{' '}
                分钟。每次用完后休息十分钟。
              </small>
              <button className="save" disabled={busy}>
                保存时长
              </button>
            </form>
            <h3>本机备份</h3>
            <small>恢复会替换本机进度，建议先导出备份。</small>
            <div className="row backup">
              <button disabled={busy} onClick={() => void game.parent('export')}>
                导出备份
              </button>
              <button disabled={busy} onClick={() => void game.parent('restore')}>
                恢复备份
              </button>
            </div>
          </>
        )}
        {message && (
          <p className="saved" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
