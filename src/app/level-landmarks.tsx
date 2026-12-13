import { memo } from 'react';
import type { RouteTheme } from '../domain/game-levels';
import type { Playground } from '../domain/playgrounds';

type Vista = { scene: Playground; level: number; chapter: number; theme: RouteTheme };

// These silhouettes have their origin at ground level, so the same buildings
// can appear on a distant ridge or in miniature along the bank.
function Cottage() {
  return (
    <>
      <path d="M-29 0v-34L0-55l29 21V0Z" fill="#ffedbe" />
      <path d="M0-53l29 19V0H0Z" fill="#e3b87d" />
      <path d="M-22-38v-17h8v10M-37-30L0-61l37 31-6 3L0-50l-31 23Z" fill="#ac5f42" />
      <path d="M-17 0v-15a6 6 0 0 1 12 0V0M9-23h11v11H9Z" fill="#526459" />
      <circle cy="-34" r="5" fill="#fff7ba" />
    </>
  );
}

function Beacon() {
  return (
    <>
      <path d="M-13 0l6-52H7l6 52Z" fill="#fff1cd" />
      <path d="M-10-25l19-9 1 12-21 9Zm-2-20v-6h24v6ZM-12-64L0-75l12 11Z" fill="#c5604a" />
      <path d="M-7-52v-11H7v11Z" fill="#ffdf81" stroke="#505174" strokeWidth="3" />
    </>
  );
}

function ForestRidge({ level, chapter }: Pick<Vista, 'level' | 'chapter'>) {
  switch (level) {
    case 2:
      return (
        <g transform="translate(270 150)">
          {[
            [-60, 0.66],
            [53, 0.53],
            [0, 1],
          ].map(([x, scale]) => (
            <g key={x} transform={`translate(${x} 0) scale(${scale})`}>
              <path d="M-17 0q8-25 6-51h23L20 0" fill="#fff1cf" />
              <path d="M-12-48H12l1 15-25-5" fill="#edcca7" />
              <path d="M-48-53Q-32-105 0-105T48-53C50-34-50-34-48-53" fill="#d77c59" />
              <path
                d="M-37-61q12-36 38-37"
                fill="none"
                stroke="#eea26b"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <circle cx="-16" cy="-66" r="7" fill="#ffecc5" />
              <circle cx="5" cy="-84" r="9" fill="#ffecc5" />
              <circle cx="25" cy="-62" r="5" fill="#ffecc5" />
            </g>
          ))}
        </g>
      );
    case 3:
      return (
        <>
          <path d="M120 165L157 95l29-7 16-32 111-3 23 33 30 5 27 76Z" fill="#7aa59c" />
          <path d="M181 97l21-41 111-3 23 33-25-12-89 2-6 18Z" fill="#669580" />
          <path d="M240 56h47q-1 70 22 115h-93q22-50 24-115" fill="#a8dde3" />
          <path
            d="M243 57q-5 74-16 84m52-85q0 30 4 50m-25-50-3 47"
            stroke="#eefcfc"
            strokeWidth="6"
            fill="none"
          />
          <path
            d="M180 145Q269 97 348 145M192 138v15m141-15v15"
            fill="none"
            stroke="#926e53"
            strokeWidth="8"
          />
        </>
      );
    case 4:
      return (
        <g transform="translate(287 151)">
          <path d="M-32 0l11-75h42L32 0Z" fill="#fff3cf" />
          <path d="M0-75h21L32 0H7Z" fill="#e5cb93" />
          <path d="M-32-70L0-99l32 29Z" fill="#bd6048" />
          <path d="M-9 0v-19a9 9 0 1 1 18 0V0M-5-47H5v11H-5Z" fill="#836957" />
        </g>
      );
    case 5:
      return (
        <>
          <circle cx="272" cy="100" r="79" fill="#ffb565" opacity=".35" />
          <circle cx="272" cy="100" r="54" fill="#ffe294" />
          <path d="M145 104h118l23 5H154Zm123-17h110l-18 4h-77" fill="#f4b08b" />
          <path
            d="M119 165l32-88 30 88 25-59 21 59M310 165l38-115 36 115 30-83 32 83"
            fill="#615675"
          />
        </>
      );
    case 6:
      return (
        <>
          <path d="M54 172l85-95 56 45L281 64l44-3 106 110" fill="#7184a3" />
          <path
            d="M108 111l31-34 36 29-30-9-9 10-10-9ZM235 95l46-31 44-3 46 48-46-22-13 12-16-23-22 20-9-9"
            fill="#eef2ed"
          />
          <path d="M301 28L132 12v43Z" fill="#fff5bc" opacity=".45" />
          <g transform="translate(303 68) scale(.7)">
            <Beacon />
          </g>
        </>
      );
    default:
      return (
        <>
          <path d="M205 156l27-93 28 93m55 0 31-118 34 118m-16 0 27-82 24 82" fill="#529179" />
          <g transform="translate(284 148) scale(1.38)">
            <Cottage />
          </g>
          <path
            d="M256 75q-13-9-4-17t-8-16"
            stroke="white"
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
            opacity=".6"
          />
          <path
            d={`M126 65q7-5 14 3 7-8 14-3m10 ${chapter * 3 + 9}q5-4 9 2 5-6 10-2`}
            fill="none"
            stroke="#618779"
            strokeWidth="2.5"
          />
        </>
      );
  }
}

function Forest({ level, chapter, theme }: Omit<Vista, 'scene'>) {
  const { land } = theme;
  return (
    <>
      {level >= 5 && (
        <path
          d="M0 0H480V195H0Z"
          fill={level === 5 ? '#ad5e77' : '#1f3269'}
          opacity={level === 5 ? 0.4 : 0.83}
        />
      )}
      <path d="M0 100Q68 48 183 109T480 71V235H0Z" fill={land} opacity=".45" />
      <g transform={`translate(${(1 - chapter) * 22} 0)`}>
        <ForestRidge level={level} chapter={chapter} />
      </g>
      <path d="M0 132Q92 175 219 146T480 142V330H0Z" fill={land} />
      <path d="M0 175Q90 138 241 185T480 160V330H0Z" fill="#2d776b" opacity=".5" />
      <path d="M0 228Q93 174 224 228T480 209V340H0Z" fill="#215c58" opacity=".35" />
    </>
  );
}

// Keep the channel empty. Only the bank above the docks and the outer
// vegetation strip contain silhouettes, never shapes resembling extra reefs.
function Riverbank({ level }: { level: number }) {
  switch (level) {
    case 2:
      return (
        <>
          {[0, 1].map((i) => (
            <g key={i} transform={i ? 'translate(480 84) scale(-1 1)' : undefined}>
              {[103, 167, 212, 287].map((y, index) => (
                <g key={y} transform={`translate(${index % 2 ? 18 : 8} ${y}) rotate(${y})`}>
                  <path d="M0 0l17 4a18 13 0 1 1-1-10Z" fill="#438b6f" />
                  {index % 2 === 1 && (
                    <path d="M0 5Q-13 9-14-6L-6-3 0-14 6-3 14-6Q13 9 0 5" fill="#ffc7c6" />
                  )}
                </g>
              ))}
            </g>
          ))}
          <path d="M128 32V18h28v14m-14 0V15" fill="none" stroke="#8e6447" strokeWidth="4" />
          <path d="M116 15Q130 16 142 2Q154 16 168 15L160 20H124Z" fill="#376b5c" />
        </>
      );
    case 3:
      return (
        <>
          <path d="M0 32q78-33 149-2T345 21Q400 8 480 36V0H0Z" fill="#f5dab0" />
          {[134, 326].map((x) => (
            <g key={x} transform={`translate(${x} 33)`}>
              <path d="M0 0Q-7-16 1-22" stroke="#906e4b" strokeWidth="4" fill="none" />
              <path
                d="M1-22Q-3-37-19-29L-6-23Q-20-26-24-11L-3-19-9-6 2-19 18-8 12-20 24-17Q21-32 1-22"
                fill="#448d68"
              />
            </g>
          ))}
        </>
      );
    case 4:
      return (
        <>
          <path
            d="M0 0h90L37 35 16 117 28 173 9 255 24 298 7 400H0ZM480 0h-85l55 71 19 69-16 72 18 88-12 100h21Z"
            fill="#a07361"
          />
          <path d="M0 0h64L25 28 0 112 9 169 0 201ZM480 0h-64l42 39 22 75Z" fill="#dfac7e" />
          {[118, 154].map((x) => (
            <g key={x} transform={`translate(${x} 32)`}>
              <path d="M-14 0v-18H14V0Z" fill="#edc485" />
              <path d="M-18-17L0-30l18 13ZM-4 0v-11H4V0" fill="#9c6647" />
            </g>
          ))}
        </>
      );
    case 5:
      return (
        <>
          <path d="M0 40Q134 17 232 35T480 33V0H0Z" fill="#edb58a" />
          <circle cx="240" cy="24" r="20" fill="#ffe9ac" />
          <path d="M0 37Q126 12 259 36T480 26V45Q350 57 240 37T0 45" fill="#878a76" />
          {[307, 340, 368].map((x) => (
            <g key={x} transform={`translate(${x} 40) scale(.48)`}>
              <Cottage />
            </g>
          ))}
        </>
      );
    case 6:
      return (
        <>
          <path d="M0 0H480V34Q337 55 249 33T0 39Z" fill="#4f6583" />
          <path d="M143 11l-95-7v14Zm0 0 144-9v20Z" fill="#ffebb3" opacity=".6" />
          <g transform="translate(143 36) scale(.45)">
            <Beacon />
          </g>
          <path d="M92 37q46-19 99-6m99 8q73-13 104 6" fill="#374f5c" />
        </>
      );
    default:
      return (
        <>
          <path
            d="M88 31Q144 0 200 29M287 31Q339 3 393 40"
            fill="none"
            stroke="#926448"
            strokeWidth="8"
          />
          <path
            d="M88 20Q144-10 200 18M287 20Q339-8 393 29M100 15v13m22-21v13m22-15v12m22-10v12m22-6v12M298 15v13m22-20v12m21-11v12m22-6v12m20-5v14"
            fill="none"
            stroke="#ffe4a8"
            strokeWidth="3"
          />
        </>
      );
  }
}

function DrumStage({ level }: { level: number }) {
  switch (level) {
    case 2:
      return (
        <>
          {[0, 1].map((i) => (
            <g key={i} transform={i ? 'translate(480 0) scale(-1 1)' : undefined} fill="#76cb91">
              <path
                d="M22 254L85-36M121 250L145-27M13 161L-7 47"
                stroke="#70cca0"
                strokeWidth="9"
                strokeDasharray="47 4"
              />
              <path d="M42 145Q93 126 115 76Q59 93 42 145Q43 76 5 63Q7 112 42 145M140 55Q198 60 216 24Q183 21 140 55Q154 18 102-4Q105 35 140 55M130 139Q146 193 186 200Q182 158 130 139" />
            </g>
          ))}
        </>
      );
    case 3:
      return (
        <>
          <circle cx="240" cy="143" r="80" fill="#97e7f6" />
          <path d="M0 140q45-33 96 0t96 0 96 0 96 0 96 0v88H0Z" fill="#4c9ece" />
          <path d="M0 190q43 43 120 0t120 0 120 0 120 0v49H0Z" fill="#85dfe6" />
          <path d="M0 208q45-36 96 0t96 0 96 0 96 0 96 0v36H0Z" fill="#1c4269" />
        </>
      );
    case 4:
      return (
        <>
          {[128, 235, 364].map((x, i) => (
            <g
              key={x}
              transform={`translate(${x} ${i === 1 ? 67 : 142}) scale(${i === 1 ? 0.63 : 1})`}
              stroke={i === 1 ? '#ffe7a7' : '#ff949e'}
              strokeWidth="4"
              strokeLinecap="round"
            >
              {Array.from({ length: 12 }, (_, n) => (
                <path
                  key={n}
                  transform={`rotate(${30 * n})`}
                  d={n % 2 === 0 ? 'M0-20V-53 M0-68v-2' : 'M0-13V-39 M0-50v-1'}
                />
              ))}
            </g>
          ))}
        </>
      );
    case 5:
      return (
        <>
          {[10, 126, 352, 470].map((x) => (
            <g key={x} transform={`translate(${x} ${x === 10 || x === 470 ? 135 : 67})`}>
              <path d="M0-157V53" stroke="#f2ae79" strokeWidth="5" />
              <ellipse rx="27" ry="35" fill="#ff786b" />
              <path d="M-11-35H11M-11 35H11" stroke="#ffcd73" strokeWidth="6" />
              <ellipse rx="12" ry="33" fill="#ffb777" />
            </g>
          ))}
          <path
            d="M58 73l8-34m118 178 9-37m48-39 13-54m49 97 6-29m102-88 8-38M79 188l5-21M391 174l8-35"
            stroke="#add9fa"
            strokeWidth="3"
          />
        </>
      );
    case 6:
      return (
        <>
          <path
            d="M118 137l66-52 55 55 51-80 73 24-23 76-101-20"
            stroke="#b3c1fd"
            strokeWidth="2.5"
            fill="none"
          />
          <path d="M0 116L199 4 70 92ZM242 230L458 104 315 198Z" fill="#c3d6ff" />
          {[
            [118, 137],
            [184, 85],
            [239, 140],
            [290, 60],
            [363, 84],
            [340, 160],
          ].map(([x, y]) => (
            <path
              key={x}
              transform={`translate(${x} ${y})`}
              d="M0-15L4-4 15 0 4 4 0 15-4 4-15 0-4-4Z"
              fill="#fff1bc"
            />
          ))}
        </>
      );
    default:
      return (
        <>
          <path d="M-12 3Q240 143 492 3" stroke="#ffdaa5" strokeWidth="3" fill="none" />
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              transform={`translate(${40 * i + 40} ${73 - 0.0011 * (40 * i - 200) ** 2}) rotate(${(5 - i) * 5})`}
              d="M-14 0L0 29 14 0Z"
              fill={['#ff9972', '#82f4d9', '#ffda82'][i % 3]}
            />
          ))}
        </>
      );
  }
}

function DeepSpace({ level }: { level: number }) {
  switch (level) {
    case 2:
      return (
        <g transform="translate(366 215) rotate(-25)">
          <ellipse rx="134" ry="28" fill="none" stroke="#ffc198" strokeWidth="6" />
          <circle r="70" fill="#efad85" />
          <path
            d="M-67-19Q0-7 67-19M-68 11Q0 22 68 11M-60 35Q0 42 60 35"
            fill="none"
            stroke="#d17077"
            strokeWidth="9"
          />
          <path d="M0-70A70 70 0 0 1 0 70Q72 0 0-70" fill="#9b5883" />
          <path d="M-115 0a115 19 0 0 0 230 0" stroke="#ffe493" strokeWidth="14" fill="none" />
        </g>
      );
    case 3:
      return (
        <g transform="translate(96 218) rotate(-28)">
          <path d="M0-29L300-19 78 0 235 9 0 29Z" fill="#75f3ff" />
          <path d="M0-15L210-7 0 15Z" fill="#eeffff" />
          <circle r="42" fill="#96fcff" opacity=".35" />
          <path d="M-34-3L-24-25 0-29 21-14 22 15 0 28-25 20Z" fill="#95d2ee" />
          <path d="M-34-3L-16-15 21-14-3-1-25 20Z" fill="#ddffff" />
        </g>
      );
    case 4:
      return (
        <>
          <path
            d="M-30 150L510 261M-30 165L510 309"
            stroke="#ffbc99"
            strokeWidth="2"
            strokeDasharray="4 9"
          />
          {[14, 66, 156, 200, 281, 347, 425, 473].map((x, i) => (
            <g
              key={x}
              transform={`translate(${x} ${131 + x * 0.22 + (i % 2) * 55}) rotate(${i * 77}) scale(${0.35 + (i % 3) * 0.4})`}
            >
              <path d="M-28-8L-17-25 9-31 29-12 23 19-6 27-21 13Z" fill="#b698aa" />
              <path d="M-28-8L-17-25 9-31 12-16-9 2Z" fill="#ffccb4" />
              <path d="M12-16L29-12 23 19-6 27-9 2Z" fill="#976d83" />
            </g>
          ))}
        </>
      );
    case 5:
      return (
        <g transform="translate(263 185) rotate(-23) scale(1 .46)">
          {[0, 180].map((angle) => (
            <g key={angle} transform={`rotate(${angle})`}>
              <path
                d="M-36 0C2-76 214-19 99 80Q49 119-128 123C29 140 199 122 202 11C206-138-72-104-36 0"
                fill="#827eea"
              />
              <path
                d="M-20 0C1-54 147-20 100 54Q65 117-124 123C37 141 181 100 168 11C161-55-5-85-20 0"
                fill="#98cdf6"
              />
            </g>
          ))}
          <ellipse rx="55" ry="30" fill="#ffeac2" />
        </g>
      );
    case 6:
      return (
        <>
          <path d="M0-26H480V172C307 67 224 357 0 184Z" fill="#ab7ddd" />
          <path d="M0 69C166 275 328 32 480 88V128C275 32 147 378 0 165Z" fill="#5ccec6" />
          <path d="M0 164C147 377 275 31 480 127" stroke="#96ffdb" strokeWidth="7" fill="none" />
          <path
            d="M363 175L373 214 446 226 373 238 363 277 353 238 280 226 353 214Z"
            fill="#ffeec1"
          />
        </>
      );
    default:
      return (
        <g transform="translate(90 182)">
          <circle r="83" fill="#d6dff6" />
          <path d="M-57-60A83 83 0 0 0 60 57Q-66 57-57-60" fill="#8996ce" />
          <g fill="#a0add6">
            <circle cx="34" cy="-9" r="18" />
            <circle cx="18" cy="-37" r="9" />
            <circle cx="-12" cy="22" r="13" />
          </g>
          <path d="M0-83A83 83 0 0 1 83 0Q64-69 0-83" fill="white" />
        </g>
      );
  }
}

// Repaint only the small moving details as the game clock advances.
const Landscape = memo(function Landscape({ scene, level, chapter, theme }: Vista) {
  switch (scene) {
    case 'runner':
      return <Forest level={level} chapter={chapter} theme={theme} />;
    case 'boat':
      return (
        <>
          <rect
            width="480"
            height="400"
            fill={level === 5 ? '#ef8f74' : level === 6 ? '#263969' : theme.horizon}
            opacity={level === 6 ? 0.36 : 0.17}
          />
          <Riverbank level={level} />
          <g transform={`translate(0 ${chapter * 44})`} fill="#497f5b">
            <path d="M0 168V92l13 55 10-30 1 51ZM480 312v-64l-9 44-13-26 4 46Z" />
          </g>
        </>
      );
    case 'drum':
      return (
        <>
          <rect width="480" height="400" fill={theme.sky} opacity=".085" />
          <g transform={`translate(0 ${chapter * 6})`} opacity=".31">
            <DrumStage level={level} />
            <path d="M0 233L152 243H328L480 233V249H0Z" fill={theme.accent} opacity=".32" />
          </g>
        </>
      );
    case 'space':
      return (
        <g transform={`translate(0 ${chapter * 12})`} opacity=".43">
          <DeepSpace level={level} />
        </g>
      );
  }
});

export function LevelLandmarks({ scene, level, chapter, time, theme }: Vista & { time: number }) {
  const drift = Math.sin(time * 0.4);
  return (
    <g
      data-landmark={`${scene}-${level}`}
      data-chapter={chapter}
      aria-hidden="true"
      pointerEvents="none"
    >
      <Landscape scene={scene} level={level} chapter={chapter} theme={theme} />
      {scene === 'runner' && (
        <>
          <path
            transform={`translate(${drift * 7} 0)`}
            d="M37 91q4-15 19-14 19-36 43 0 28-8 34 14ZM353 53q2-10 13-9 18-26 37 0 22-4 26 9Z"
            fill="white"
            opacity=".48"
          />
          {level === 4 && (
            <g transform={`translate(${287 + (1 - chapter) * 22} 81) rotate(${30 + time * 9})`}>
              {[0, 90, 180, 270].map((angle) => (
                <path
                  key={angle}
                  transform={`rotate(${angle})`}
                  d="M-1 0V-62H17L7-19H2V0"
                  fill="#fffdf2"
                  stroke="#977257"
                  strokeWidth="2"
                />
              ))}
              <circle r="7" fill="#bb6a44" />
            </g>
          )}
          {level >= 5 && (
            <path
              transform={`translate(0 ${drift * 3})`}
              d="M46 132h1m69-94h1m20 105h1m66-111h1m164 78h1m68 11h1m-26-98h1"
              stroke="#fff5aa"
              strokeWidth="5"
              strokeLinecap="round"
              opacity={0.78 + drift * 0.18}
            />
          )}
        </>
      )}
      {scene === 'boat' && (
        <path
          transform={`translate(${drift * 5} 0)`}
          d="M47 160h18m-24 6h10m351 19h27m-20 6h11M30 337h22m354 15h20"
          stroke="#efffff"
          strokeWidth="3"
          strokeLinecap="round"
          opacity=".5"
        />
      )}
      {scene === 'drum' && (
        <path
          d="M0 0H40L240 248H80ZM480 0H440L240 248H400Z"
          fill="#d8edff"
          opacity={0.055 + drift * 0.012}
        />
      )}
    </g>
  );
}
