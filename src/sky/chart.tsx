import { isles, stages, currentLevel, unlockedLevel, islandComplete } from './course';
import type { Flight } from './flight';
import { IslandStamp } from './stamps';
import './chart.css';

// The SVG route and HTML touch targets share this 400 × 380 coordinate space.
const stops = [
  [66, 51],
  [186, 44],
  [302, 54],
  [350, 147],
  [245, 132],
  [146, 152],
  [49, 145],
  [52, 237],
  [150, 239],
  [253, 228],
  [350, 244],
  [305, 329],
  [187, 327],
  [68, 332],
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
    <svg className="atlas-route" aria-hidden="true" viewBox="0 0 400 380">
      <defs>
        <g id="atlas-cloud" fill="#fff">
          <ellipse rx="43" ry="9" />
          <circle cx="-14" cy="-6" r="13" />
          <circle cx="6" cy="-11" r="19" />
          <circle cx="24" cy="-6" r="12" />
        </g>
      </defs>
      <g opacity=".65">
        <use href="#atlas-cloud" x="10" y="33" />
        <use href="#atlas-cloud" x="389" y="64" />
        <use href="#atlas-cloud" x="117" y="201" />
        <use href="#atlas-cloud" x="264" y="286" />
        <use href="#atlas-cloud" x="367" y="370" />
      </g>
      <path
        d="M0 361Q18 328 41 349Q71 333 95 370Q112 356 131 380H0ZM400 24Q365 30 354 8Q343 18 320 0H400Z"
        fill="white"
        opacity=".75"
      />
      {stops.slice(1).map(([x, y], i) => {
        const [prevX, prevY] = stops[i]!;
        const bend = i === 2 || i === 10 ? 42 : i === 6 ? -44 : 0;
        const d = `M${prevX} ${prevY}Q${(prevX + x) / 2 + bend} ${(prevY + y) / 2 + (bend ? 0 : i % 2 ? 36 : -36)} ${x} ${y}`;
        return (
          <g key={i} fill="none" strokeLinecap="round">
            <path d={d} stroke="white" strokeWidth="8" opacity=".83" />
            <path
              d={d}
              stroke={fixed[i] ? '#f58824' : '#2589b5'}
              strokeWidth="4"
              strokeDasharray={fixed[i] ? undefined : '5 9'}
            />
          </g>
        );
      })}
    </svg>
  );
}

function Plane() {
  return (
    <svg className="atlas-plane" viewBox="0 0 52 44" aria-hidden="true">
      <g transform="rotate(-24 26 22)" strokeLinejoin="round">
        <path
          d="M32 21L19 2L13 4L20 25M33 25L17 41L12 39L21 24"
          stroke="white"
          strokeWidth="3"
          fill="#e43929"
        />
        <path
          d="M5 26L2 13Q8 10 13 19Q39 11 44 21Q45 34 5 26Z"
          fill="#ff502d"
          stroke="white"
          strokeWidth="2"
        />
        <path d="M31 17L30 28M37 17L36 28" stroke="#ffc72c" strokeWidth="4" />
        <path d="M45 14V30" stroke="#73452a" strokeWidth="3" strokeLinecap="round" />
        <circle cx="24" cy="17" r="4" fill="#38688c" stroke="white" strokeWidth="2" />
      </g>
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
                style={{ left: x / 4 + '%', top: y / 3.8 + '%' }}
                aria-label={'第 ' + (i + 1) + ' 岛 ' + item.name}
                aria-pressed={index === i}
                aria-current={i === planeAt ? 'step' : undefined}
                data-status={locked ? 'locked' : fixed[i] ? 'repaired' : 'open'}
                disabled={busy}
                onClick={() => game.menu('map', i * 3)}
              >
                <IslandStamp theme={item.theme} id={i} />
                <span>
                  {i + 1}
                  {locked ? <Mark name="lock" /> : fixed[i] ? <Mark name="star" /> : null}
                </span>
                {i === planeAt && <Plane />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="atlas-log">
        <div aria-live="polite">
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
