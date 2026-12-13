import {
  riverLayout,
  rhythmNote,
  type PlaygroundConfig,
  dock,
  planet,
  playgrounds,
  tree,
  type Playground,
  type PlaygroundState,
} from '../domain/playgrounds';
import { LevelLandmarks } from './level-landmarks';
import type { RouteTheme } from '../domain/game-levels';
import type { Option } from '../domain/learning-api';
function Duck() {
  return (
    <g>
      <ellipse rx="12" ry="8" fill="#ffdf71" />
      <circle cx="8" cy="-8" r="8" fill="#ffe592" />
      <path d="M14-10l9 4-9 2" fill="#db8844" />
      <circle cx="10" cy="-10" r="1.5" fill="#394553" />
    </g>
  );
}

function Arrival({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <g className="adventure-sparks">
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d="M0 -64l3 8 7 3-7 3-3 9-3-9-7-3 7-3Z"
            transform={`rotate(${36 * i})`}
            fill={i % 2 ? '#fffad0' : '#ffbc47'}
          />
        ))}
      </g>
    </g>
  );
}
function Fox({ x, y, step }: { x: number; y: number; step: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-12 0Q-55 8-32-34L-18-22" fill="#e17636" />
      <path d="M-36-28l4-6 14 12-6 5" fill="#fff0ce" />
      <ellipse cy="-18" rx="19" ry="25" fill="#e8863b" />
      <path d="M-19-40l-3-29 20 13L20-69 19-40" fill="#d96b30" />
      <path d="M-22-46Q0-66 22-46L15-27Q0-19-15-27Z" fill="#f39746" />
      <path d="M-18-37L0-30 18-37Q14-22 0-23-14-22-18-37" fill="#fff0d5" />
      <circle cx="-8" cy="-43" r="2.4" fill="#332b39" />
      <circle cx="8" cy="-43" r="2.4" fill="#332b39" />
      <circle cy="-31" r="3" fill="#332b39" />
      <path
        d={`M-10-2l${step} 8M10-2l${-step} 8`}
        stroke="#663d32"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path d={`M-36 ${-22 + step}L-16-21h32`} stroke="#68adb1" strokeWidth="7" />
    </g>
  );
}

export function AdventureArt({
  scene,
  options,
  world,
  label,
  course,
  readyToJump,
  canPlay,
  done,
}: {
  course: {
    level: number;
    chapter: number;
    theme: RouteTheme;
    difficulty: PlaygroundConfig['difficulty'];
  };
  readyToJump: boolean;
  canPlay: boolean;
  done: boolean;
  scene: Playground;
  options: Option[];
  world: PlaygroundState;
  label: string;
}) {
  const fruit = tree(world, options.length);
  const river = riverLayout(course);
  const { level, chapter, theme } = course;
  const vista = (
    <LevelLandmarks theme={theme} scene={scene} level={level} chapter={chapter} time={world.time} />
  );
  const finish = world.hit !== null && done;
  const arrival =
    scene === 'runner'
      ? { x: 110, y: 237 }
      : scene === 'drum'
        ? { ...dock(world.hit ?? 0, options.length), y: 310 }
        : scene === 'space'
          ? planet(world.hit ?? 0, options.length, course, world.time)
          : world;
  return (
    <svg viewBox="0 0 480 400" aria-label={label} role="img">
      <defs>
        <linearGradient id={`sky-${scene}`} x2="0" y2="1">
          <stop stopColor={theme.sky} />
          <stop offset="1" stopColor={scene === 'boat' ? '#319fad' : theme.horizon} />
        </linearGradient>
        <pattern id="river-ripples" width="85" height="55" patternUnits="userSpaceOnUse">
          <path
            d="M10 25q15 6 30 0m12 20h14"
            stroke="#d1ffff"
            strokeOpacity=".35"
            strokeWidth="2"
            fill="none"
          />
        </pattern>
        <radialGradient id="nebula">
          <stop stopColor="#366194" stopOpacity=".6" />
          <stop offset="1" stopColor="#101a37" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="480" height="400" fill={`url(#sky-${scene})`} />
      {scene === 'runner' && (
        <>
          {vista}
          {[0, 1, 2, 3, 4].map((i) => {
            const x = i * 150 - ((world.distance * 0.25) % 150);
            return (
              <g key={i} transform={`translate(${x} 155) scale(.54)`}>
                <path d="M18 110v220" stroke="#668064" strokeWidth="12" />
                <ellipse cx="18" cy="105" rx="49" ry="72" fill="#37846e" />
                <ellipse cx="30" cy="85" rx="28" ry="44" fill="#4f9c78" />
              </g>
            );
          })}
          <path d="M0 330Q100 320 200 332T480 330V400H0" fill={theme.land} />
          <path d="M0 352h480" stroke="#e4d298" strokeWidth="34" />
          {Array.from({ length: 4 }, (_, offset) => {
            const ordinal = Math.max(0, fruit.ordinal - 1) + offset;
            const x =
              playgrounds.runner.firstTree +
              ordinal * playgrounds.runner.treeSpacing -
              world.distance;
            return (
              <g key={ordinal} transform={`translate(${x} 0)`}>
                <path d="M0 330V210" stroke="#9a7951" strokeWidth="10" />
                <ellipse cy="205" rx="55" ry="38" fill="#5c9d6b" />
                {readyToJump && fruit.ordinal === ordinal && (
                  <circle cy="251" r="40" stroke="#fff7b2" strokeWidth="6" fill="none" />
                )}
                <circle cy="251" r="33" fill="#ffda6f" stroke="#986227" strokeWidth="2" />
                <path d="M0 223q-5-12 8-15" fill="none" stroke="#4d794a" strokeWidth="4" />
                <text
                  y="258"
                  textAnchor="middle"
                  fontSize={(options[ordinal % options.length]?.label.length ?? 0) > 4 ? 18 : 23}
                  fill="#463b30"
                >
                  {options[ordinal % options.length]?.label}
                </text>
                <g transform="translate(-120 318)">
                  <rect x="-18" y="-8" width="36" height="20" rx="7" fill="#ae7752" />
                  <circle cx="15" cy="2" r="9" fill="#d6aa76" />
                </g>
              </g>
            );
          })}
          {Array.from({ length: 12 }, (_, i) => {
            const x = i * 48 - ((world.distance * 1.15) % 48);
            return (
              <g key={i} transform={`translate(${x} 380)`}>
                <path d="M0 20V-12M0 2L-12-8M0 8L15-6" stroke="#1e574c" strokeWidth="4" />
                <path d="M0 0L-16-18 0-10 15-22Z" fill="#337764" />
              </g>
            );
          })}
          <path d="M0 367H480M0 347H480" stroke="#806b49" strokeWidth="1" opacity=".4" />
          {readyToJump && (
            <g stroke="#fff9b8" strokeWidth="6" strokeLinecap="round" fill="none">
              <path d="M92 205l18-17 18 17M92 224l18-17 18 17" />
              <ellipse cx="110" cy="337" rx="30" ry="6" />
            </g>
          )}
          <Fox x={110} y={world.y} step={world.jumping ? 6 : Math.sin(world.distance / 9) * 6} />
        </>
      )}
      {scene === 'boat' && (
        <>
          <rect width="480" height="400" fill="url(#river-ripples)" />
          <path d="M0 0H480V31Q370 55 240 33T0 42Z" fill="#9fc987" />
          <path d="M0 0Q35 200 12 400H0M480 0Q448 260 475 400H480" fill={theme.land} />
          {vista}
          {options.map((o, i) => {
            const at = dock(i, options.length);
            return (
              <g key={o.id} transform={`translate(${at.x} ${at.y})`}>
                <rect x="-30" y="-8" width="60" height="50" rx="8" fill="#bb8e61" />
                <path d="M-24 8h48m-48 14h48" stroke="#e5bf82" strokeWidth="3" />
                <path d="M-43-15v-35h86v35Z" fill="#fff5d4" stroke="#58866f" strokeWidth="3" />
                <text
                  y="-26"
                  textAnchor="middle"
                  fontSize={o.label.length > 4 ? 19 : 23}
                  fill="#254b47"
                >
                  {o.label}
                </text>
              </g>
            );
          })}
          {river.rocks.map((r, i) => (
            <g key={i}>
              <ellipse
                cx={r.x}
                cy={r.y + 10}
                rx={r.radius + 10}
                ry={r.radius * 0.6}
                fill="#dcffff"
                opacity=".4"
              />
              <path d={`M${r.x - r.radius} ${r.y + 10}l12 -32 27 -6 22 27-12 20Z`} fill="#738b8f" />
              <path d={`M${r.x - 15} ${r.y - 22}l15 -5 18 20-30 -3Z`} fill="#a8bbb6" />
            </g>
          ))}
          {river.ducklings.map((d, i) =>
            world.collected.includes(i) ? null : (
              <g key={i} transform={`translate(${d.x} ${d.y})`}>
                <Duck />
              </g>
            ),
          )}
          {world.destination && (
            <>
              <polyline
                points={[world, world.destination, ...world.route]
                  .map((p) => p.x + ',' + p.y)
                  .join(' ')}
                stroke="#fff4bd"
                strokeWidth="3"
                strokeDasharray="5 8"
                fill="none"
              />
              <circle
                cx={world.destination.x}
                cy={world.destination.y}
                r="12"
                fill="none"
                stroke="#fff"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
            </>
          )}
          <g transform={`translate(${world.x} ${world.y})`}>
            <ellipse cy="7" rx="25" ry="33" fill="#176c88" opacity=".35" />
            <path
              d="M0-32Q35-8 18 29Q0 40-18 29-35-8 0-32"
              fill="#e8aa61"
              stroke="#825d48"
              strokeWidth="3"
            />
            <path d="M-15 8h30" stroke="#f6d393" strokeWidth="8" />
            <circle cy="-7" r="11" fill="#e9793c" />
            <path d="M-9-13l-4-12 12 7 11-7-2 13" fill="#e9793c" />
            <path d="M-9-6L0-1 9-6" fill="#fff2d2" />
            {world.collected.map((id, i) => (
              <g
                key={id}
                transform={`translate(${(i - (world.collected.length - 1) / 2) * 15} 22) scale(.58)`}
              >
                <Duck />
              </g>
            ))}
          </g>
        </>
      )}
      {scene === 'space' && (
        <>
          <ellipse cx="380" cy="180" rx="280" ry="210" fill="url(#nebula)" />
          {vista}
          {canPlay && (
            <path
              d={`M${world.x} ${world.y - 24}V46`}
              stroke="#a2f8ff"
              strokeWidth="2"
              strokeDasharray="5 9"
              opacity=".48"
            />
          )}
          {Array.from({ length: 32 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 137 + 31) % 480}
              cy={(i * 67 + 12 + world.time * (12 + (i % 4) * 8)) % 400}
              r={i % 3 === 0 ? 2 : 1}
              fill="#fff4c7"
              opacity=".7"
            />
          ))}
          {options.map((o, i) => {
            const at = planet(i, options.length, course, world.time);
            const linedUp = Math.abs(at.x - world.x) < 22;
            return (
              <g key={o.id} transform={`translate(${at.x} ${at.y})`}>
                {linedUp && canPlay && (
                  <ellipse
                    rx="48"
                    ry="36"
                    fill="none"
                    stroke="#c8ffd8"
                    strokeDasharray="8 5"
                    strokeWidth="2"
                  />
                )}
                <path
                  d="M-42 12L-31-15-15-24H15L31-15 42 12 24 21H-24Z"
                  fill="#193651"
                  stroke="#6ebeda"
                  strokeWidth="2"
                />
                <path
                  d="M-38 10H-24M24 10H38M-12-24L-7-32H7L12-24"
                  stroke="#f4ce79"
                  strokeWidth="4"
                />
                <rect x="-36" y="-17" width="72" height="34" rx="5" fill="#cef2ef" />
                <text
                  textAnchor="middle"
                  y="8"
                  fill="#293255"
                  fontSize={o.label.length > 4 ? 18 : 22}
                >
                  {o.label}
                </text>
              </g>
            );
          })}
          <g transform={`translate(${world.x} ${world.y})`}>
            <path d="M0-30L22 22 0 10-22 22Z" fill="#bdefff" stroke="#63d9ff" strokeWidth="2" />
            <path d="M-7 18L0 40 7 18" fill="#ffb754" />
            <path d="M0-10v16" stroke="#1a3964" strokeWidth="5" />
          </g>
          {world.shot && (
            <g transform={`translate(${world.shot.x} ${world.shot.y})`}>
              <path d="M0 3v32" stroke="#7bffff" strokeWidth="5" strokeLinecap="round" />
              <rect
                x="-11"
                y="-9"
                width="22"
                height="18"
                rx="3"
                fill="#ffd278"
                stroke="#fffbe3"
                strokeWidth="2"
              />
              <path d="M-11 0h22M0-9V9" stroke="#bb673b" strokeWidth="3" />
            </g>
          )}
        </>
      )}
      {scene === 'drum' && (
        <>
          <rect width="480" height="400" fill="#101d38" />
          {vista}
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${(i * 40 + world.time * 25) % 400}H480`}
              stroke="#32496c"
              opacity=".3"
            />
          ))}
          <path d="M15 310H465" stroke="#ffe18b" strokeWidth="3" />
          {options.map((o, i) => {
            const x = 60 + (i * 360) / Math.max(1, options.length - 1);
            const y = rhythmNote(world.time, i);
            const lit =
              canPlay && Math.abs(y - playgrounds.drum.strikeY) <= playgrounds.drum.window;
            const color = [theme.accent, '#70e2dd', '#d7acff', '#a3eab6'][i];
            return (
              <g key={o.id}>
                <path
                  d={`M${x} 0V400`}
                  stroke={color}
                  strokeWidth="88"
                  opacity={lit ? 0.26 : 0.08}
                />
                {lit && (
                  <circle
                    cx={x}
                    cy="310"
                    r="52"
                    fill="none"
                    stroke="#fff7c7"
                    strokeWidth="3"
                    strokeDasharray="3 8"
                  />
                )}
                <rect
                  x={x - 38}
                  y="275"
                  width="76"
                  height="70"
                  rx="8"
                  fill={lit ? '#795721' : '#233959'}
                  stroke={lit ? '#ffe996' : color}
                  strokeWidth="2"
                />
                <path d={`M${x - 44} 310h88`} stroke="#ffe18b" strokeWidth="4" />
                <rect
                  x={x - 44}
                  y={y - 23}
                  width="88"
                  height="46"
                  rx="12"
                  fill={lit ? '#ffe28b' : color}
                />
                <text
                  x={x}
                  y={y + 8}
                  textAnchor="middle"
                  fontSize={o.label.length > 4 ? 20 : 25}
                  fill="#10263d"
                >
                  {o.label}
                </text>
              </g>
            );
          })}
        </>
      )}
      {finish && <Arrival x={arrival.x} y={arrival.y} />}
    </svg>
  );
}
