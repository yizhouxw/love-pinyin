import { Parents } from './parents';
import { Chart } from './chart';
import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { isles, stages, lastLevel, toneIndex, type Task, currentLevel } from './course';
import { Flight } from './flight';
import { opening, journeyMs } from './voyage';
import { iosPort, Speaker, skyPreferences } from './ports';
import { SkyWorld, altitude } from './world';
import { nativeOperation } from '../platform/ios-app';
import '../app/styles/base.css';
import './sky.css';

const game = new Flight(iosPort(), new Speaker(), skyPreferences);
const icons = {
  talk: 'M6 18H5Q2 18 2 15V6Q2 3 5 3H19Q22 3 22 6V15Q22 18 19 18H12L6 22ZM7 10V12M12 7V14M17 9V12',
  quiet: 'M6 18H5Q2 18 2 15V6M7 3H19Q22 3 22 6V14M15 18H12L6 22V18M2 2L22 22',
  movie:
    'M4 3H20Q22 3 22 5V19Q22 21 20 21H4Q2 21 2 19V5Q2 3 4 3ZM2 8H22M8 3L6 8M15 3L13 8M10 12L15 14.5L10 17Z',
  pause: 'M6 4h4v16H6zm8 0h4v16h-4z',
  speaker: 'M3 9h4l5-4v14l-5-4H3z M15 8q4 4 0 8 M18 5q7 7 0 14',
  hint: 'M9 18h6m-5 3h4M9 15c0-3-4-3-4-7 0-8 14-8 14 0 0 4-4 5-4 7z',
  play: 'M7 4l13 8-13 8z',
  home: 'M2 11 12 3l10 8M5 10v11h5v-7h4v7h5V10',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3z M9 2v17m6-14v17',
  parent: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-1a8 6 0 0 1 16 0v1z',
  star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  close: 'M5 5l14 14M19 5 5 19',
  skip: 'M5 6l10 6-10 6zM19 5v14',
};
type SymbolName = keyof typeof icons;
function Icon({ name }: { name: SymbolName }) {
  const solid = ['play', 'star', 'pause'].includes(name);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill={solid ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={solid ? 1.5 : 2.25}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
function Orb({
  name,
  label,
  click,
  disabled = false,
}: {
  name: SymbolName;
  label: string;
  click: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={'orb ' + name}
      aria-label={label}
      onClick={click}
      disabled={disabled}
    >
      <Icon name={name} />
    </button>
  );
}

function Dart({
  label,
  go,
  disabled = false,
}: {
  label: string;
  go: () => void;
  disabled?: boolean;
}) {
  return (
    <button className="dart" aria-label={label} disabled={disabled} onClick={go}>
      <Icon name="play" />
      {label}
    </button>
  );
}
function Stars({ count }: { count: number }) {
  return (
    <span className="stars" aria-label={count + ' 颗星'}>
      {[0, 1, 2].map((k) => (
        <i key={k} className={k < count ? 'earned' : ''}>
          <Icon name="star" />
        </i>
      ))}
    </span>
  );
}
function PhraseTrack({ task, joy, complete }: { task: Task; joy: boolean; complete: boolean }) {
  const { parts, index } = task;
  const { mode } = task.phrase!;
  const slots = parts.map((part, i) => {
    if (i === index && !joy) return mode === 'letter' ? '＿' + part.slice(1) : '?';
    return mode === 'chain' && i > index ? '·' : part;
  });
  // Size from visible letters only so a blank never hints at the answer length.
  const units = slots.reduce((n, slot) => n + Math.max(2, slot.length * 0.77 + 0.65), 1);
  return (
    <div
      className="phrase-track"
      role="status"
      aria-atomic="true"
      style={{ fontSize: 'min(var(--slot-size), calc(var(--track-width) / ' + units + '))' }}
    >
      {slots.map((slot, i) => (
        <span
          key={i}
          role="img"
          aria-label={
            '第 ' +
            (i + 1) +
            ' 音，' +
            (slot === '?' ? '待补' : slot === '·' ? '未到达' : slot.replace('＿', '补首字母，'))
          }
          aria-current={i === index && !joy ? 'step' : undefined}
          data-filled={complete || (mode === 'chain' && i < index) || (joy && i === index)}
          className={i === index && joy ? 'cheer' : undefined}
        >
          {slot}
        </span>
      ))}
    </div>
  );
}

function Game() {
  const s = useSyncExternalStore(game.subscribe, game.get);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<SkyWorld | null>(null);
  const [lost, setLost] = useState(false);
  const pointer = useRef<number | null>(null);
  useEffect(() => {
    const surface = canvas.current!;
    const unavailable = () => {
      game.pause();
      setLost(true);
    };
    try {
      world.current = new SkyWorld(surface, game.world, game.landed, game.note, game.crossed);
    } catch (e) {
      console.error(e);
      unavailable();
      return;
    }
    void game
      .load()
      .then(() => nativeOperation('classroomReady'))
      .catch(() => {});
    const pause = () => game.pause();
    const visibility = () => {
      if (document.hidden) pause();
    };
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (game.get().page === 'cinema' && e.key === 'Escape') game.skipScene();
      if (!game.active) return;
      if (e.key === 'Escape') {
        game.pause(true);
        return;
      }
      if (game.get().busy || game.get().audioError) return;
      if (/^[1-4]$/.test(e.key)) void game.choose(Number(e.key) - 1);
      if (game.get().page === 'glide' && e.key === 'ArrowRight') world.current?.fly();
      if (game.get().page === 'rings' && e.key === 'ArrowRight') world.current?.guide();
    };
    surface.addEventListener('webglcontextlost', unavailable);
    document.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pause);
    window.addEventListener('lp-ios-audio-interrupted', pause);
    return () => {
      surface.removeEventListener('webglcontextlost', unavailable);
      document.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('lp-ios-audio-interrupted', pause);
      world.current?.dispose();
      game.pause();
    };
  }, []);
  const coords = (e: PointerEvent<HTMLCanvasElement>) =>
    [e.clientX / e.currentTarget.clientWidth, e.clientY / e.currentTarget.clientHeight] as const;
  const steer = (e: PointerEvent<HTMLCanvasElement>) => {
    if (pointer.current === e.pointerId && !s.busy) world.current?.steer(...coords(e));
  };
  const release = () => {
    pointer.current = null;
    world.current?.release();
  };
  const { page, book, level, busy, joy, shot, guidance } = s;
  const island = isles[Math.floor(level / 3)]!;
  const home = () => game.menu('home', currentLevel(book));
  const task = game.task;
  const playing = game.active;
  const phrase = page === 'hunt' ? task.phrase : undefined;
  const showWord =
    !!phrase && joy && (phrase.mode !== 'chain' || task.index === task.parts.length - 1);
  const ready = !busy && !s.audioError;
  const last = level === lastLevel;
  return (
    <div className={'sky theme-' + island.theme} data-view={page} data-phrase={!!phrase}>
      <canvas
        ref={canvas}
        aria-hidden="true"
        onPointerDown={(e) => {
          if (!playing || !ready || !e.isPrimary) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          steer(e);
        }}
        onPointerMove={steer}
        onPointerCancel={release}
        onPointerUp={(e) => {
          if (e.pointerId !== pointer.current) return;
          release();
          if (page === 'hunt') void game.choose(world.current?.pick(...coords(e)) ?? -1);
        }}
      />
      {lost ? (
        <div className="shade">
          <div className="card">
            <h2>画面暂时中断</h2>
            <Dart label="重新载入" go={() => location.reload()} />
          </div>
        </div>
      ) : page === 'boot' ? (
        <div className="loading-sky">正在准备飞机…</div>
      ) : page === 'cinema' && shot ? (
        <div className={'movie-frame ' + shot.kind}>
          {shot.kind === 'intro' ? (
            <div className="dialogue" role="status">
              <strong>栗栗</strong>
              <span key={shot.beat}>{opening[shot.beat]!.text}</span>
            </div>
          ) : (
            <div className="arrival" role="status" style={{ animationDuration: journeyMs + 'ms' }}>
              <span>从{isles[shot.from]!.name}飞往</span>
              <h2>{island.name}</h2>
              <i />
            </div>
          )}
          <button className="skip-scene" onClick={() => game.skipScene()}>
            跳过
            <Icon name="skip" />
          </button>
        </div>
      ) : page === 'home' || page === 'finish' ? (
        <>
          <div className="corners">
            <Orb name="map" label="飞行地图" click={() => game.menu('map')} />
            {page === 'home' && (
              <button
                className="replay-intro"
                disabled={busy}
                onClick={() => void game.introduce()}
              >
                <Icon name="movie" />
                重看开场
              </button>
            )}
            <Orb name="parent" label="家长设置" click={() => game.menu('gate')} />
          </div>
          <div className="title">
            {page === 'home' ? (
              <>
                <div className="badge">
                  <b />
                  栗栗的空中冒险
                  <b />
                </div>
                <h1>
                  拼音<span>飞行岛</span>
                </h1>
              </>
            ) : (
              <>
                <Stars count={book.medals[level] ?? 0} />
                <h1>
                  {book.medals.filter(Boolean).length === lastLevel + 1 ? '星光满天' : '送到啦！'}
                </h1>
              </>
            )}
          </div>
          <div className="depart">
            <div className="destination">
              {page === 'home' && '第 ' + (level + 1) + ' 关 · '}
              {island.name} · {island.title}
            </div>
            <Dart
              label={
                page === 'finish'
                  ? last
                    ? '飞行地图'
                    : '下一段'
                  : book.run || book.medals.length || level > 0
                    ? '继续飞行'
                    : '开始飞行'
              }
              disabled={busy}
              go={() =>
                page === 'finish' && last
                  ? game.menu('map')
                  : void game.start(page === 'home' ? undefined : level + 1)
              }
            />
          </div>
        </>
      ) : playing ? (
        <>
          <header className="corners">
            <div className="flight-controls">
              <Orb name="pause" label="暂停飞行" click={() => game.pause(true)} />
              <button
                className="guidance"
                aria-label={guidance ? '关闭提示音' : '开启提示音'}
                aria-pressed={guidance}
                onClick={() => game.toggleGuidance()}
              >
                <Icon name={guidance ? 'talk' : 'quiet'} />
                <span>提示{guidance ? '开' : '关'}</span>
              </button>
            </div>
            <div
              className="progress"
              role="img"
              aria-label={'第 ' + (book.run!.step + 1) + ' 步，共 ' + s.tasks.length + ' 步'}
            >
              <Icon name="star" />
              <span>
                {s.tasks.map((_, i) => (
                  <i
                    key={i}
                    className={
                      i < book.run!.step ? 'collected' : i === book.run!.step ? 'here' : ''
                    }
                  />
                ))}
              </span>
            </div>
            <Orb
              name="speaker"
              label="再听一次"
              disabled={busy}
              click={() => void game.prompt(true)}
            />
          </header>
          {phrase && <PhraseTrack task={task} joy={joy} complete={showWord} />}
          <div
            className={'caption' + (joy ? ' cheer' : '') + (s.audioError ? ' problem' : '')}
            role="status"
          >
            {showWord && !s.audioError ? phrase?.hanzi : s.spoken}
          </div>
          {page === 'rings' ? (
            <button
              className="cloud-gate"
              disabled={!ready}
              onClick={() => world.current?.guide()}
              aria-label={'穿过光环 ' + game.ringWord}
            >
              {game.ringWord}
            </button>
          ) : page === 'hunt' ? (
            <>
              {task.choices.map((letter, i) => (
                <button
                  key={i}
                  data-friend={i}
                  disabled={!ready}
                  aria-label={'伙伴 ' + letter}
                  onClick={() => void game.choose(i)}
                  className={'buddy' + (joy && s.approach === i ? ' caught' : '')}
                >
                  <span className={task.kind === 'tone' ? 'tone-mark' : ''}>
                    {task.kind === 'tone' ? (
                      <svg viewBox="0 0 32 20" aria-hidden="true">
                        <path
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="4.3"
                          d={['M4 9H28', 'M5 16L27 4', 'M4 4L16 16L28 4', 'M5 4L27 16'][i]}
                        />
                      </svg>
                    ) : (
                      letter
                    )}
                  </span>
                </button>
              ))}
              <div className="corners low">
                <Orb
                  name="hint"
                  label="帮帮我"
                  disabled={!ready}
                  click={() => void game.assist()}
                />
                <Orb
                  name="skip"
                  label="跟着示范飞"
                  disabled={!ready}
                  click={() => void game.assist(true)}
                />
              </div>
            </>
          ) : (
            <button
              className="goal"
              style={{ top: altitude(toneIndex(task.word), 1) * 100 + '%' }}
              aria-label="飞到终点"
              disabled={!ready}
              onClick={() => world.current?.fly()}
            >
              <Icon name="star" />
            </button>
          )}
        </>
      ) : (
        <div className="shade">
          <div className="card">
            {page === 'map' ? (
              <Chart game={game} />
            ) : page === 'parent' ? (
              <Parents game={game} />
            ) : page === 'gate' ? (
              <>
                <h2>家长设置</h2>
                <p>请把设备交给家长</p>
                <Dart label="我是家长，继续" go={() => game.menu('parent')} />
              </>
            ) : page === 'pause' ? (
              <>
                <h2>歇一歇</h2>
                <p>
                  {island.name} · {level % 3 === 2 ? island.mission : stages[level % 3]} ·{' '}
                  {island.focus}
                </p>
                <Dart label="继续飞行" disabled={busy} go={() => void game.start()} />
                <button className="back" onClick={() => void game.load()}>
                  <Icon name="home" />
                  回到机场
                </button>
              </>
            ) : (
              <>
                <h2>稍等一下</h2>
                <p>{s.message}</p>
                <Dart label="重新读取" go={() => void game.load()} />
              </>
            )}
          </div>
          {page !== 'error' && page !== 'pause' && (
            <Orb name="close" label="返回机场" disabled={busy} click={home} />
          )}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Game />);
