import { isles, stages, currentLevel, unlockedLevel, islandComplete } from './course';
import type { Flight } from './flight';
import pilot from './atlas/pilot.webp';
import './chart.css';

// Vite only includes these renders in the independent sky game.
const islands = import.meta.glob<string>('./atlas/island-*.webp', {
  eager: true,
  import: 'default',
});
const portrait = (index: number) => islands[`./atlas/island-${index}.webp`];

// Positions are shared by the flight path and HTML touch targets.
const stops = [
  [70, 51],
  [188, 60],
  [307, 48],
  [348, 153],
  [246, 165],
  [147, 151],
  [52, 160],
  [52, 265],
  [151, 253],
  [252, 268],
  [349, 256],
  [309, 362],
  [190, 353],
  [73, 365],
] as const;

function Mark({ name }: { name: 'star' | 'lock' | 'play' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
      strokeLinejoin="round"
      stroke="currentColor"
      strokeWidth="2"
    >
      {name === 'star' ? (
        <path d="M12 2L15 9L22 10L17 15L18 22L12 19L6 22L7 15L2 10L9 9Z" />
      ) : name === 'play' ? (
        <path d="M6 3L20 12L6 21Z" />
      ) : (
        <>
          <path d="M7 12V8a5 5 0 0 1 10 0v4" fill="none" strokeWidth="3" />
          <rect x="4" y="11" width="16" height="10" rx="2" />
        </>
      )}
    </svg>
  );
}

function Route({ fixed }: { fixed: boolean[] }) {
  return (
    <svg className="atlas-route" aria-hidden="true" viewBox="0 0 400 420">
      {stops.slice(1).map(([x, y], i) => {
        const [prevX, prevY] = stops[i]!;
        const bend = i === 2 || i === 10 ? 42 : i === 6 ? -44 : 0;
        const d = `M${prevX} ${prevY}Q${(prevX + x) / 2 + bend} ${(prevY + y) / 2 + (bend ? 0 : i % 2 ? 36 : -36)} ${x} ${y}`;
        return (
          <g key={i} fill="none" strokeLinecap="round">
            <path d={d} stroke="#14466a" strokeWidth="5" opacity=".36" />
            <path
              d={d}
              stroke={fixed[i] ? '#ffdb6e' : '#fffef1'}
              strokeWidth="3"
              strokeDasharray={fixed[i] ? undefined : '3 6'}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function Chart({ game }: { game: Flight }) {
  const { level, book, busy } = game.get();
  const index = Math.floor(level / 3);
  const selected = isles[index]!;
  const labels = stages.map((label, i) => (i === 2 ? selected.mission : label));
  const unlocked = unlockedLevel(book);
  const mission = currentLevel(book);
  const planeAt = Math.min(isles.length - 1, Math.floor(mission / 3));
  const fixed = isles.map((_, i) => islandComplete(book, i));
  const repaired = fixed.filter(Boolean).length;
  const runs = [book.run, ...(book.parked ?? [])];
  const route =
    index === planeAt
      ? runs.find((r) => r?.level === mission)
      : runs.find((r) => r && Math.floor(r.level / 3) === index);
  const next =
    index === planeAt
      ? mission % 3
      : Math.max(
          0,
          stages.findIndex((_, i) => !book.medals[index * 3 + i]),
        );

  return (
    <section className="atlas" aria-label="飞行地图">
      <header className="atlas-heading">
        <svg aria-hidden="true" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="16" stroke="#c97c29" strokeWidth="3" fill="#ffd05f" />
          <circle cx="18" cy="18" r="13" fill="white" />
          <path d="M26 6L22 21L14 15Z" fill="#e9452c" />
          <path d="M10 30L22 21L14 15Z" fill="#2288b5" />
        </svg>
        飞行地图
        <span>
          已修复 {repaired} / {isles.length}
        </span>
      </header>
      <div className="atlas-sea">
        <div className="atlas-drawing">
          <Route fixed={fixed} />
          {isles.map((item, i) => {
            const [x, y] = stops[i]!;
            const locked = i * 3 > unlocked;
            return (
              <button
                key={item.name}
                className="atlas-stop"
                data-left={x < 65}
                style={{ left: x / 4 + '%', top: y / 4.2 + '%' }}
                aria-label={'第 ' + (i + 1) + ' 岛 ' + item.name}
                aria-description={locked ? '未解锁' : fixed[i] ? '已修复' : '已解锁'}
                aria-pressed={index === i}
                aria-current={i === planeAt ? 'step' : undefined}
                data-status={locked ? 'locked' : fixed[i] ? 'repaired' : 'open'}
                disabled={busy}
                onClick={() => game.menu('map', i * 3)}
              >
                <img className="atlas-stamp" src={portrait(i)} alt="" draggable={false} />
                <span>
                  {i + 1}
                  {locked ? <Mark name="lock" /> : fixed[i] ? <Mark name="star" /> : null}
                </span>
                {i === planeAt && (
                  <img className="atlas-plane" src={pilot} alt="" draggable={false} />
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="atlas-log">
        <div className="atlas-detail" aria-live="polite">
          <img className="atlas-portrait" src={portrait(index)} alt="" draggable={false} />
          <div>
            <h2>
              {index + 1} · {selected.name}
            </h2>
            <p className="atlas-letters">{selected.title}</p>
            <p className="atlas-focus">{selected.focus}</p>
            <p className="atlas-task">
              {route
                ? labels[route.level % 3] + ' · 第 ' + (route.step + 1) + ' 步'
                : fixed[index]
                  ? '已修复 · 可以再飞一次'
                  : index * 3 > unlocked
                    ? '飞完上一岛后解锁'
                    : '下一段 · ' + labels[next]}
            </p>
          </div>
        </div>
        <div className="atlas-stages">
          {labels.map((label, i) => {
            const key = index * 3 + i;
            const locked = key > unlocked;
            const count = book.medals[key];
            return (
              <button
                key={label}
                disabled={locked || busy}
                aria-current={key === mission ? 'step' : undefined}
                onClick={() => void game.start(key)}
              >
                <span>{label}</span>
                {locked ? (
                  <Mark name="lock" />
                ) : count ? (
                  <span className="atlas-stars" aria-label={count + ' 颗星'}>
                    {[0, 1, 2].map((k) => (
                      <i key={k} data-earned={k < count}>
                        <Mark name="star" />
                      </i>
                    ))}
                  </span>
                ) : (
                  <Mark name="play" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
