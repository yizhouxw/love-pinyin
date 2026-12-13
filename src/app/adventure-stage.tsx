import { AdventureArt } from './adventure-art';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  clamp,
  fireBeam,
  rhythmNote,
  rhythmBeat,
  jumpCue,
  riverLayout,
  dock,
  jump,
  planet,
  playgrounds,
  sail,
  sailToDock,
  startPlayground,
  stepPlayground,
  tree,
  type Playground,
  type PlaygroundState,
  type Point,
} from '../domain/playgrounds';
import type { RouteTheme } from '../domain/game-levels';
import type { Option } from '../domain/learning-api';
import { GamePercussion } from '../platform/audio/game-percussion';
import './adventure-stage.css';

type Props = {
  taskKey: string;
  running: boolean;
  scene: Playground;
  options: Option[];
  disabled: boolean;
  paused: boolean;
  started: boolean;
  onStart: () => void;
  onJumpChange: (jumping: boolean) => void;
  assist: boolean;
  speed: number;
  difficulty: 'gentle' | 'steady' | 'challenge';
  index: number;
  level: number;
  chapter: number;
  theme: RouteTheme;
  speaking: boolean;
  highlight?: string;
  done: boolean;
  onChoose: (i: number) => void;
  onResume: () => void;
  onPause: () => void;
};
export function AdventureStage(p: Props) {
  const [store] = useState(() => {
    let state = { ...startPlayground(), y: p.scene === 'runner' ? 330 : 350 };
    const listeners = new Set<() => void>();
    return {
      read: () => state,
      write: (next: PlaygroundState) => {
        state = next;
        listeners.forEach((fn) => fn());
      },
      subscribe: (fn: () => void) => {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
    };
  });
  const world = useSyncExternalStore(store.subscribe, store.read);
  const { onJumpChange } = p;
  useEffect(() => {
    onJumpChange(world.jumping);
    return () => onJumpChange(false);
  }, [onJumpChange, world.jumping]);
  const config = useRef(p);
  useEffect(() => {
    config.current = p;
  });
  const sent = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; start: Point; last: Point; moved: boolean } | null>(null);
  const drums = useRef<GamePercussion | null>(null);
  const held = useRef(new Set<string>());
  const trip = useRef(-1);
  useEffect(() => {
    sent.current = false;
    const old = store.read();
    const launch = p.scene === 'boat' && trip.current !== p.index;
    trip.current = p.index;
    store.write({
      ...old,
      ...(launch
        ? { x: riverLayout({ level: p.level, chapter: p.chapter }).launchX, y: 350, collected: [] }
        : {}),
      ...(p.scene === 'runner' ? { y: playgrounds.runner.ground, vy: 0 } : {}),
      destination: null,
      route: [],
      hit: null,
      shot: null,
      chosen: null,
      misses: 0,
      flash: 0,
      timing: null,
      jumping: false,
    });
  }, [p.taskKey, p.index, p.chapter, p.level, p.scene, store]);
  useEffect(() => {
    const clear = () => held.current.clear();
    const down = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element &&
          e.target.closest('input,select,textarea,[contenteditable=true]'))
      )
        return;
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyP'].includes(e.code))
        return;
      if (
        e.code === 'Space' &&
        e.target instanceof Element &&
        e.target.closest('button') &&
        !e.target.closest('[data-fire]')
      )
        return;
      e.preventDefault();
      const c = config.current;
      if (e.code === 'KeyP') {
        if (!e.repeat) {
          if (c.paused) drums.current?.unlock();
          c.onPause();
        }
        return;
      }
      if (!c.running || c.disabled) return;
      // A held key may repeat after a task change. Require a fresh press to launch.
      if (e.code === 'Space' && e.repeat) return;
      if (c.scene === 'boat' && e.code.startsWith('Arrow')) {
        const current = store.read();
        const dx = Number(e.code === 'ArrowRight') - Number(e.code === 'ArrowLeft');
        const dy = Number(e.code === 'ArrowDown') - Number(e.code === 'ArrowUp');
        store.write(sail(current, { x: current.x + dx * 60, y: current.y + dy * 60 }));
      }
      held.current.add(e.code);
      if (c.scene === 'space' && e.code === 'Space') store.write(fireBeam(store.read()));
      if (c.scene === 'runner' && ['ArrowUp', 'Space'].includes(e.code) && !e.repeat)
        store.write(jump(store.read()));
    };
    const up = (e: KeyboardEvent) => held.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [store]);
  useEffect(() => {
    const cancel = () => {
      pointer.current = null;

      store.write({ ...store.read(), destination: null, route: [] });
    };
    window.addEventListener('resize', cancel);
    return () => window.removeEventListener('resize', cancel);
  }, [store]);

  useEffect(() => {
    drums.current = new GamePercussion();
    return () => drums.current?.close();
  }, []);
  useEffect(() => {
    if (!p.running || p.paused || p.speaking) drums.current?.stop();
  }, [p.paused, p.running, p.speaking]);
  const played = useRef('');
  useEffect(() => {
    if (p.done && p.scene === 'drum' && p.running && !p.speaking && played.current !== p.taskKey) {
      played.current = p.taskKey;
      drums.current?.finish(p.level);
    }
  }, [p.done, p.scene, p.running, p.speaking, p.taskKey, p.level]);
  useEffect(() => {
    if (p.disabled || p.paused) {
      held.current.clear();
      pointer.current = null;
      store.write({ ...store.read(), destination: null, route: [] });
    }
  }, [p.disabled, p.paused, store]);
  useEffect(() => {
    if (!p.running || p.paused || p.done) return;
    let raf = 0,
      last = 0;
    const tick = (time: number) => {
      const dt = last ? (time - last) / 1000 : 0;
      last = time;
      if (!document.hidden) {
        let current = store.read();
        if (p.scene === 'space' && !p.disabled) {
          const dx = Number(held.current.has('ArrowRight')) - Number(held.current.has('ArrowLeft'));
          const dy = Number(held.current.has('ArrowDown')) - Number(held.current.has('ArrowUp'));
          current = {
            ...current,
            x: clamp(current.x + dx * dt * 280, 25, 455),
            y: clamp(current.y + dy * dt * 280, 180, 370),
          };
          if (held.current.has('Space')) current = fireBeam(current);
        }
        const next = stepPlayground(current, dt, {
          interactive: !p.disabled,
          scene: p.scene,
          difficulty: p.difficulty,
          chapter: p.chapter,
          level: p.level,
          count: p.options.length,
          speed: p.speed * (p.scene === 'boat' && pointer.current?.moved ? 2.5 : 1),
          assist: p.assist,
        });
        if (p.scene === 'drum' && !p.disabled && !sent.current) {
          const { beat, lane } = rhythmBeat(next.time);
          if (beat !== rhythmBeat(current.time).beat && lane < p.options.length)
            drums.current?.beat(beat, p.level);
        }
        if (next.collected.length > current.collected.length && !p.disabled)
          drums.current?.hit(true);
        store.write(next);
        if (!p.disabled && next.hit !== null && !sent.current) {
          sent.current = true;
          config.current.onChoose(next.hit);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    p.running,
    p.level,
    p.chapter,
    p.done,
    p.disabled,
    p.paused,
    p.scene,
    p.options.length,
    p.speed,
    p.assist,
    p.difficulty,
    store,
  ]);
  function choose(i: number) {
    if (p.disabled || p.paused || sent.current) return;
    stage.current?.focus({ preventScroll: true });
    if (p.scene === 'drum') {
      drums.current?.hit(i % 2 === 1);
      const current = store.read();
      const delta = rhythmNote(current.time, i) - playgrounds.drum.strikeY;
      if (Math.abs(delta) > playgrounds.drum.window) {
        store.write({ ...current, timing: delta < 0 ? 'early' : 'late', flash: 0.85 });
        return;
      }
      sent.current = true;
      store.write({ ...store.read(), hit: i });
      p.onChoose(i);
    } else if (p.scene === 'boat') store.write(sailToDock(store.read(), i, p.options.length, p));
    else if (p.scene === 'space')
      store.write({ ...store.read(), x: planet(i, p.options.length, p).x });
    else {
      const s = store.read();
      const current = tree(s, p.options.length);
      const ordinal = current.ordinal + ((i - current.index + p.options.length) % p.options.length);
      store.write(
        jump({
          ...s,
          distance: playgrounds.runner.firstTree + ordinal * playgrounds.runner.treeSpacing - 170,
          y: 330,
        }),
      );
    }
  }
  function point(e: React.PointerEvent<HTMLDivElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 480,
      y: ((e.clientY - rect.top) / rect.height) * 400,
    };
  }
  const firing = world.shot !== null;
  useEffect(() => {
    if (p.scene === 'space' && firing && !p.disabled && !p.paused) drums.current?.hit(true);
  }, [firing, p.disabled, p.scene, p.paused]);
  const canPlay = !p.disabled && !p.paused;
  const readyToJump = canPlay && p.scene === 'runner' && jumpCue(world, p.speed, p.options.length);
  const names = {
    runner: '森林跳跃冒险',
    boat: '河湾救援航行',
    drum: '拼音节奏轨道',
    space: '星际飞行射击',
  };
  return (
    <div className={`adventure adventure-${p.scene}`}>
      <div
        className="adventure-canvas"
        ref={stage}
        role="group"
        tabIndex={0}
        aria-label={names[p.scene]}
        data-scene={p.scene}
        data-started={p.started}
        data-in-flight={firing}
        data-speed-factor={p.speed}
        data-world-distance={world.distance}
        data-world-x={world.x}
        data-world-y={world.y}
        data-world-hit={world.hit ?? ''}
        data-motor-misses={world.misses}
        data-rhythm-index={rhythmBeat(world.time).beat}
        data-aboard={world.collected.length}
        data-jump-ready={readyToJump}
        onPointerDown={(e) => {
          if (
            pointer.current ||
            !e.isPrimary ||
            !canPlay ||
            (e.target instanceof Element && e.target.closest('button'))
          )
            return;
          e.preventDefault();
          const at = point(e);
          pointer.current = { id: e.pointerId, start: at, last: at, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
          stage.current?.focus({ preventScroll: true });
          if (p.scene === 'runner') {
            drums.current?.hit();
            store.write(jump(store.read()));
          }
          if (p.scene === 'boat') store.write(sail(store.read(), at));
          if (p.scene === 'space')
            store.write({ ...store.read(), x: clamp(at.x, 25, 455), y: clamp(at.y, 180, 370) });
        }}
        onPointerMove={(e) => {
          const active = pointer.current;
          if (!active || active.id !== e.pointerId || !canPlay) return;
          const at = point(e);
          active.last = at;
          if (Math.hypot(at.x - active.start.x, at.y - active.start.y) > 5) active.moved = true;
          if (p.scene === 'boat') store.write(sail(store.read(), at));
          if (p.scene === 'space')
            store.write({ ...store.read(), x: clamp(at.x, 25, 455), y: clamp(at.y, 180, 370) });
        }}
        onPointerUp={(e) => {
          const active = pointer.current;
          if (!active || active.id !== e.pointerId) return;

          pointer.current = null;

          if (p.scene === 'boat' && active.moved)
            store.write({ ...store.read(), destination: null, route: [] });
        }}
        onPointerCancel={() => {
          pointer.current = null;

          store.write({ ...store.read(), destination: null, route: [] });
        }}
        onLostPointerCapture={() => {
          if (pointer.current) {
            pointer.current = null;

            store.write({ ...store.read(), destination: null, route: [] });
          }
        }}
      >
        <AdventureArt
          world={world}
          scene={p.scene}
          options={p.options}
          label={names[p.scene]}
          course={p}
          readyToJump={readyToJump}
          canPlay={canPlay}
          done={p.done}
        />
        {(p.scene === 'boat' || p.scene === 'space') && (
          <div className="adventure-targets">
            {p.options.map((o, i) => {
              const at =
                p.scene === 'boat' ? dock(i, p.options.length) : planet(i, p.options.length, p);
              return (
                <button
                  key={o.id}
                  data-option-id={o.id}
                  disabled={!canPlay}
                  className={o.id === p.highlight ? 'highlight' : ''}
                  style={{ left: `${at.x / 4.8}%`, top: `${at.y / 4}%` }}
                  aria-label={`${p.scene === 'boat' ? '驶向' : '投递到'} ${o.label}`}
                  onClick={() => choose(i)}
                >
                  <span className="screen-reader-only">{o.label}</span>
                </button>
              );
            })}
          </div>
        )}
        {!p.started && (
          <div className="adventure-overlay">
            <strong>准备好了吗？</strong>
            <button
              onClick={() => {
                drums.current?.unlock();
                p.onStart();
              }}
            >
              ▶ 开始游戏
            </button>
          </div>
        )}
        {p.started && p.paused && (
          <div className="adventure-overlay">
            <strong>先停一停</strong>
            <button
              onClick={() => {
                drums.current?.unlock();
                p.onResume();
              }}
            >
              ▶ 继续游戏
            </button>
          </div>
        )}
        {world.hit !== null && (
          <div className="adventure-arrival" role="status">
            {p.done
              ? {
                  runner: '✦ 摘到啦！',
                  boat: world.collected.length
                    ? `✦ 送到 ${world.collected.length} 只小鸭！`
                    : '✦ 靠岸啦！',
                  drum: '✦ 一起合奏！',
                  space: '✦ 送到啦！',
                }[p.scene]
              : '已选择'}{' '}
            {p.options[world.hit]?.label}
          </div>
        )}
      </div>
      {p.scene === 'runner' && (
        <div className="adventure-run-controls">
          <button
            data-jump={readyToJump}
            disabled={!canPlay || world.y < playgrounds.runner.ground}
            onClick={() => {
              stage.current?.focus({ preventScroll: true });
              store.write(jump(store.read()));
            }}
          >
            跳起来 ↑
          </button>
          <div aria-label="选择果树">
            {p.options.map((o, i) => (
              <button
                className={o.id === p.highlight ? 'highlight' : 'quiet'}
                disabled={!canPlay}
                key={o.id}
                data-option-id={o.id}
                onClick={() => choose(i)}
              >
                摘 {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {p.scene === 'boat' && (
        <div className="adventure-caption">
          <span>🦆 {world.collected.length} / 3</span>
          <span>
            {world.collected.length ? '小鸭上船了，去码头吧！' : '手指带着小船走 · 松手停船'}
          </span>
          <button
            className="quiet"
            disabled={!canPlay}
            onClick={() => store.write({ ...world, destination: null, route: [] })}
          >
            停船
          </button>
        </div>
      )}
      {p.scene === 'space' && (
        <div className="flight-controls">
          <button
            disabled={!canPlay}
            onClick={() => store.write({ ...store.read(), x: clamp(world.x - 45, 25, 455) })}
          >
            ←
          </button>
          <button
            data-fire=""
            disabled={!canPlay}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              held.current.add('Space');
              store.write(fireBeam(store.read()));
            }}
            onPointerUp={() => held.current.delete('Space')}
            onPointerCancel={() => held.current.delete('Space')}
            onLostPointerCapture={() => held.current.delete('Space')}
            onClick={(event) => {
              if (event.detail === 0) store.write(fireBeam(store.read()));
            }}
          >
            发射 · 空格
          </button>
          <button
            disabled={!canPlay}
            onClick={() => store.write({ ...store.read(), x: clamp(world.x + 45, 25, 455) })}
          >
            →
          </button>
        </div>
      )}
      {p.scene === 'drum' && (
        <div className="adventure-drum-picks">
          {p.options.map((o, i) => (
            <button
              disabled={!canPlay}
              key={o.id}
              data-option-id={o.id}
              data-beat={
                Math.abs(rhythmNote(world.time, i) - playgrounds.drum.strikeY) <=
                  playgrounds.drum.window && canPlay
              }
              className={o.id === p.highlight ? 'highlight' : ''}
              style={{
                left: `${(60 + (i * 360) / Math.max(1, p.options.length - 1)) / 4.8}%`,
                top: '50%',
              }}
              onClick={() => choose(i)}
              aria-label={`敲响 ${o.label}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}

      {world.flash > 0 && world.timing && world.hit === null && (
        <p className="adventure-motor-note" role="status">
          {world.timing === 'early' ? '再等一拍，亮起来再敲。' : '慢了一点，下一轮再来！'}
        </p>
      )}
      {world.flash > 0 && (world.misses > 0 || p.scene === 'space') && world.hit === null && (
        <p className="adventure-motor-note" role="status">
          {p.scene === 'boat'
            ? '碰到礁石啦，绕个弯继续。'
            : p.scene === 'space'
              ? '包裹回来啦，换个方向再试。'
              : '绊了一下，继续跳起来！'}
        </p>
      )}
    </div>
  );
}
