import { isles, stages } from './course';
import type { Flight } from './flight';
import './chart.css';

// The SVG route and HTML touch targets share this 400 × 380 coordinate space.
const stops = [
  [66, 59],
  [186, 44],
  [302, 61],
  [350, 147],
  [245, 132],
  [146, 152],
  [49, 135],
  [52, 237],
  [150, 246],
  [253, 228],
  [350, 244],
  [305, 329],
  [187, 318],
  [68, 332],
] as const;
const colors = [
  ['#c8ef56', '#69ab23', '#299241', '#b3e136'],
  ['#f8eba0', '#68bc79', '#e24872', '#ff9ca8'],
  ['#ffd35a', '#ce7b23', '#df4826', '#ffa21f'],
  ['#f7ffff', '#64cdc2', '#127f8c', '#b7ffea'],
] as const;

function IslandStamp({ theme, id }: { theme: number; id: number }) {
  const [grass, edge, leaf, tip] = colors[theme]!;
  const snowy = theme === 3;
  const beacon = theme === 1 || snowy;
  return (
    <svg viewBox="0 0 100 92" className="atlas-stamp" aria-hidden="true">
      <path fill="#76577a" d="M6 51Q10 69 28 74L39 87L53 91L65 81L70 75Q87 74 94 51Z" />
      <path fill="#ab7781" d="M8 54L31 61L38 83L25 70L17 69Z" />
      <path fill="#ceb293" d="M13 55L31 61L26 72L18 68Z" />
      <path fill="#9c7788" d="M45 60L66 59L61 75L51 87Z" />
      <path fill={edge} d="M5 49Q4 62 15 62Q20 70 30 65Q37 73 48 68Q67 75 72 64Q91 67 95 50Z" />
      <ellipse cx="50" cy="49" rx="45" ry="15" fill={grass} />
      <path fill="#51c7ef" d="M21 60Q35 57 37 47L50 48L34 63L31 78Q27 84 21 80Z" />
      <path
        fill="none"
        stroke="#e6ffff"
        strokeWidth="3"
        strokeLinecap="round"
        d="M25 75L26 63L36 58M33 65L31 71"
      />
      <ellipse cx="55" cy="48" rx="30" ry="6" fill="#385a65" opacity=".23" />
      {[16, 30, 81].map((x, i) => (
        <g
          key={x}
          transform={`translate(${x} ${44 + (i % 2) * 4}) scale(${0.8 + ((id + i) % 3) * 0.17})`}
        >
          <path d="M0 2V-12" stroke="#824025" strokeWidth="4" />
          {snowy ? (
            <>
              <path fill={leaf} d="M0-35L-13-4H13Z" />
              <path fill="white" d="M0-35L-10-12L0-15L10-12Z" />
            </>
          ) : (
            <>
              <circle cy="-13" r="12" fill={leaf} />
              <circle cy="-18" cx="-2" r="10" fill={tip} />
              <circle cy="-21" cx="-5" r="3" fill="#fff9b3" opacity=".8" />
            </>
          )}
        </g>
      ))}
      {id % 3 === 1 ? (
        <g transform="translate(50 0)">
          <path d="M-16 49V29L0 13L16 29V49Z" fill="#fff0bc" stroke="#a75937" strokeWidth="2" />
          <path d="M9 23V11H16V27" fill="#ac6141" />
          <path
            d="M-21 30L0 10L21 30"
            fill="none"
            stroke="#e74828"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          <path
            d="M-21 26L0 6L21 26"
            fill="none"
            stroke={snowy ? 'white' : '#ffac49'}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path fill="#844024" d="M-11 49V34H-2V49Z" />
          <rect x="3" y="33" width="9" height="9" fill="#ffc335" stroke="#934625" strokeWidth="2" />
        </g>
      ) : (
        <g transform={`translate(${id % 2 ? 49 : 57} 0)`}>
          <path fill="#ffeec4" stroke="#ac5527" strokeWidth="1.7" d="M-14 48L-9 17H9L14 48Z" />
          <path fill="#c78b61" d="M6 19L9 17L14 48H6Z" />
          <path fill="#ff5139" d="M-16 19L-1 4Q12 8 16 19Z" />
          <path fill="#763828" d="M-4 49V42A4 4 0 0 1 4 42V49Z" />
          {beacon ? (
            <>
              <path fill="#eb4535" d="M-11 29H11L12 36H-12Z" />
              <rect x="-11" y="16" width="22" height="11" rx="2" fill="#2f4c68" />
              <rect x="-7" y="17" width="13" height="8" rx="1" fill="#ffda48" />
              <path d="M0 17V26" stroke="#2f4c68" strokeWidth="2" />
            </>
          ) : (
            <g transform={`translate(0 23) rotate(${34 + id * 7})`}>
              {[0, 90, 180, 270].map((a) => (
                <path
                  key={a}
                  transform={`rotate(${a})`}
                  d="M0 0V6H4L5 23H-5L-4 6H0"
                  fill="#fffcdf"
                  stroke="#8c482b"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              ))}
              <circle r="4" fill="#ffb021" stroke="#8c482b" strokeWidth="2" />
            </g>
          )}
        </g>
      )}
      <path fill="#39a858" d="M59 57Q60 45 71 49Q81 42 87 54Z" />
      <path
        stroke="#fff7b1"
        strokeWidth="5"
        strokeLinecap="round"
        d="M65 52h.1M73 50h.1M80 51h.1"
      />
    </svg>
  );
}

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

function Route({ current }: { current: number }) {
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
              stroke={i < current ? '#f58824' : '#2589b5'}
              strokeWidth="4"
              strokeDasharray={i < current ? undefined : '5 9'}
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
  const completed = book.medals.length;
  const mission = book.run?.level ?? completed;
  const planeAt = Math.min(isles.length - 1, Math.floor(mission / 3));
  const repaired = Math.floor(completed / 3);
  const route =
    book.run && index === planeAt
      ? book.run
      : book.parked?.find((run) => Math.floor(run.level / 3) === index);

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
          <Route current={repaired} />
          {isles.map((item, i) => {
            const [x, y] = stops[i]!;
            const locked = i * 3 > completed;
            return (
              <button
                key={item.name}
                className="atlas-stop"
                data-left={x < 65}
                style={{ left: x / 4 + '%', top: y / 3.8 + '%' }}
                aria-label={'第 ' + (i + 1) + ' 岛 ' + item.name}
                aria-pressed={index === i}
                aria-current={i === planeAt ? 'step' : undefined}
                data-status={locked ? 'locked' : i < repaired ? 'repaired' : 'open'}
                disabled={busy}
                onClick={() => game.menu('map', i * 3)}
              >
                <IslandStamp theme={item.theme} id={i} />
                <span>
                  {i + 1}
                  {locked ? <Mark name="lock" /> : i < repaired ? <Mark name="star" /> : null}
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
          <p className="atlas-task">
            {route
              ? stages[route.level % 3] + ' · 第 ' + (route.step + 1) + ' 步'
              : index < repaired
                ? '已修复 · 可以再飞一次'
                : index * 3 > completed
                  ? '飞完上一岛后解锁'
                  : '下一段 · ' + stages[completed % 3]}
          </p>
        </div>
        <div className="atlas-stages">
          {stages.map((label, i) => {
            const key = index * 3 + i;
            const locked = key > completed;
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
