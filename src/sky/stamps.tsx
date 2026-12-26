// The lower band of each stamp sits behind the numbered progress badge.
const shores = [
  ['#bcea49', '#499a39'],
  ['#ffdf88', '#ef9067'],
  ['#ffc443', '#c25836'],
  ['#f4ffff', '#54c5db'],
] as const;

function Fir({ snow = false }: { snow?: boolean }) {
  return (
    <>
      <path d="M-3 0v-10h6V0" fill="#934436" />
      <path
        d="M0-40L-10-19H-6L-14-5Q0 0 14-5L6-19H10Z"
        fill="#0b797a"
        stroke="#18506a"
        strokeWidth="2"
      />
      <path d="M0-41L-10-20L-4-22L0-18L5-22L10-20Z" fill={snow ? 'white' : '#56ca70'} />
    </>
  );
}
function Cottage() {
  return (
    <>
      <path fill="#ffce66" stroke="#813346" strokeWidth="3" d="M-20 0V-26L0-43L20-26V0Z" />
      <path fill="#994548" d="M7-34V-50H15V-30M-6 0V-16A6 6 0 0 1 6-16V0" />
      <path d="M-25-23L0-46L25-23" fill="none" stroke="#d83232" strokeWidth="9" />
      <circle cy="-29" r="5" fill="#fff8ad" />
    </>
  );
}
function Blossom() {
  return (
    <>
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse
          key={angle}
          transform={`rotate(${angle})`}
          cy="-13"
          rx="10"
          ry="13"
          fill="#ff8baa"
          stroke="#cb3466"
          strokeWidth="2"
        />
      ))}
      <circle r="10" fill="#ffbd26" stroke="#fff4c9" strokeWidth="4" />
    </>
  );
}
function Peaks() {
  return (
    <>
      <path d="M7 61L36 11L52 39L68 21L94 62Z" fill="#8064a9" stroke="#514583" strokeWidth="3" />
      <path fill="#524784" d="M36 11V61H67L68 21L52 39Z" />
      <path d="M23 34L36 11L48 32L40 30L35 36L31 31ZM57 33L68 21L79 38L66 32L62 36Z" fill="white" />
    </>
  );
}
function Spark() {
  return <path d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12" fill="#fffca2" />;
}
const landmarks = [
  // 风车牧场
  <>
    <g transform="translate(21 65) scale(.8)">
      <Fir />
    </g>
    <path d="M36 64L43 28L53 19L64 28L71 64Z" fill="#fff1bd" stroke="#874433" strokeWidth="3" />
    <path d="M47 65V55A6 6 0 0 1 59 55V65" fill="#943432" />
    {[0, 90, 180, 270].map((a) => (
      <path
        key={a}
        transform={`rotate(${a} 53 31)`}
        d="M53 31L35 7L25 17L44 28Z"
        fill="#ff5131"
        stroke="#a52e1e"
        strokeWidth="2.5"
      />
    ))}
    <circle cx="53" cy="31" r="7" fill="#ffd421" stroke="#fff" strokeWidth="3" />
  </>,
  // 溪流驿站
  <>
    <g transform="translate(32 53)">
      <Fir />
    </g>
    <g transform="translate(68 61) scale(.85)">
      <Fir />
    </g>
    <path
      d="M39 47Q60 49 51 56T57 68L58 89H29V69Q29 62 41 58T39 47"
      fill="#27bdf9"
      stroke="#ddfffe"
      strokeWidth="3"
    />
    <path d="M14 59Q48 28 86 59" fill="none" stroke="#9c4024" strokeWidth="11" />
    <path d="M14 54Q48 23 86 54M18 43V62M82 43V62" fill="none" stroke="#ff9231" strokeWidth="5" />
  </>,
  // 稻米磨坊
  <>
    <g transform="translate(39 60)">
      <Cottage />
    </g>
    <circle cx="63" cy="47" r="23" stroke="#793328" strokeWidth="7" fill="#ffc348" />
    {[0, 45, 90, 135].map((a) => (
      <path
        key={a}
        transform={`rotate(${a} 63 47)`}
        d="M63 24V70"
        stroke="#963d2b"
        strokeWidth="5"
      />
    ))}
    <circle cx="63" cy="47" r="5" fill="#fff3ba" />
  </>,
  // 桃花灯塔
  <>
    <path d="M44 65L50 23H68L75 65Z" fill="#fff" stroke="#8d3562" strokeWidth="3" />
    <path fill="#f43353" d="M48 35H70L72 48H46ZM39 17L59 3L79 17V20H39Z" />
    <path d="M45 19H73V31H45Z" fill="#ffed63" stroke="#713654" strokeWidth="4" />
    <g transform="translate(29 49) scale(.8)">
      <Blossom />
    </g>
  </>,
  // 瓜田港湾
  <g transform="rotate(12 50 42)">
    <path d="M11 31A39 39 0 0 0 89 31Z" fill="#0b8754" stroke="#086454" strokeWidth="3" />
    <path d="M17 30A33 33 0 0 0 83 30Z" fill="#fb3551" stroke="#ecff9d" strokeWidth="5" />
    <path d="M33 40l2 3M65 40l-2 3M49 47v4" stroke="#521c39" strokeWidth="5" />
  </g>,
  // 珍珠浅滩
  <>
    <path
      d="M36 63Q-4 34 21 29Q19 11 36 19Q50-3 64 19Q81 11 79 29Q104 34 64 63Z"
      fill="#bd77ea"
      stroke="#8042ac"
      strokeWidth="3"
    />
    <path d="M28 25L45 51L43 20M72 25L55 51L57 20" stroke="#efbffa" fill="none" strokeWidth="4" />
    <circle cx="50" cy="47" r="17" fill="#d1edff" stroke="#8149bd" strokeWidth="3" />
    <circle cx="46" cy="42" r="11" fill="white" />
    <path
      d="M15 51Q50 69 85 51Q75 76 50 71Q25 76 15 51Z"
      fill="#ff99bc"
      stroke="#b53287"
      strokeWidth="3"
    />
  </>,
  // 花瓣小港
  <>
    <path d="M9 49Q50 57 91 49L77 67H23Z" fill="#1860a5" stroke="#163e79" strokeWidth="3" />
    <path d="M27 59H73" stroke="#ffdf40" strokeWidth="4" />
    <g transform="translate(50 30)">
      <Blossom />
    </g>
  </>,
  // 红叶山谷
  <>
    <Peaks />
    <path
      d="M49 70L46 61L21 53L27 48L17 32L34 36L37 29L42 38L39 21L45 22L50 8L57 23L64 21L59 39L65 29L68 37L84 33L74 48L80 53L55 61L54 70"
      fill="#ee3024"
      stroke="#a52326"
      strokeWidth="2.5"
    />
    <path d="M51 64V30M35 45L51 56L68 45" stroke="#ff9636" strokeWidth="3" fill="none" />
  </>,
  // 萤火营地
  <>
    <path d="M18 56A36 36 0 1 1 82 56Z" fill="#323279" />
    <g transform="translate(73 58) scale(.8)">
      <Fir />
    </g>
    <path d="M15 65L43 23L73 65Z" fill="#ff9821" stroke="#ffda54" strokeWidth="4" />
    <path d="M33 66L43 40L54 66Z" fill="#642745" />
    <g transform="translate(25 25)">
      <Spark />
    </g>
    <g transform="translate(60 19) scale(.8)">
      <Spark />
    </g>
  </>,
  // 金穗果园
  <>
    <path d="M44 66L47 36H55L59 66Z" fill="#864328" />
    <path
      d="M28 52C5 47 12 19 29 22C35 0 66 0 71 22C94 22 90 53 72 52Q50 63 28 52"
      stroke="#406b29"
      strokeWidth="3"
      fill="#74aa22"
    />
    {[
      [30, 36],
      [50, 22],
      [65, 41],
    ].map(([x, y]) => (
      <g key={x} transform={`translate(${x} ${y})`}>
        <circle r="10" fill="#ffac16" stroke="#bc591d" strokeWidth="2" />
        <circle cx="-3" cy="-3" r="3" fill="#ffffa7" />
      </g>
    ))}
  </>,
  // 枫糖小镇
  <>
    <g transform="translate(67 52) scale(.86)">
      <Cottage />
    </g>
    <g transform="translate(32 62) scale(.86)">
      <Cottage />
    </g>
    <g transform="translate(59 68) scale(.73)">
      <Cottage />
    </g>
    <path
      d="M12 41L32 23L53 41M48 31L67 13L88 31M41 51L59 35L77 51"
      fill="none"
      stroke="#ffefba"
      strokeWidth="4"
    />
  </>,
  // 初雪山庄
  <>
    <g transform="translate(61 65)">
      <Cottage />
    </g>
    <path d="M36 38L61 15L86 38" stroke="white" fill="none" strokeWidth="8" />
    <g transform="translate(27 65) scale(1.35)">
      <Fir snow />
    </g>
  </>,
  // 银霜云海
  <>
    <Peaks />
    <path
      d="M16 68A10 10 0 0 1 21 48A16 16 0 0 1 51 53A12 12 0 0 1 69 56A10 10 0 0 1 76 73Z"
      fill="white"
      stroke="#598ac1"
      strokeWidth="3"
    />
    <g transform="translate(51 38)" fill="none">
      {[7, 4].map((width) => (
        <g key={width} stroke={width === 7 ? 'white' : '#1380cc'} strokeWidth={width}>
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <path key={a} transform={`rotate(${a})`} d="M0 0V-26M-6-21L0-16L6-21" />
          ))}
        </g>
      ))}{' '}
    </g>
  </>,
  // 极光雪港
  <>
    <path d="M16 56A37 37 0 1 1 84 56Z" fill="#273782" />
    <path d="M19 44Q33 10 49 23T81 19" stroke="#20ffca" fill="none" strokeWidth="8" />
    <path d="M21 32Q34 3 50 14T76 14" stroke="#b897ff" fill="none" strokeWidth="5" />
    <path d="M18 56H87L73 69H30Z" fill="#f4473b" stroke="#91264d" strokeWidth="3" />
    <path d="M49 17V51H24ZM55 27L75 51H55Z" fill="white" />
  </>,
];
export function IslandStamp({ theme, id }: { theme: number; id: number }) {
  const [top, edge] = shores[theme]!;
  return (
    <svg
      className="atlas-stamp"
      viewBox="0 0 100 100"
      aria-hidden="true"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M5 59Q5 81 46 91Q74 91 92 73L95 59" fill={edge} stroke="#fff" strokeWidth="3" />
      <ellipse cx="50" cy="59" rx="45" ry="17" fill={top} stroke={edge} strokeWidth="3" />
      {landmarks[id]}
    </svg>
  );
}
