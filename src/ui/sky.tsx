import type { ComponentChildren } from 'preact';
import { altAz, moonPhase } from '../core/astro';
import type { City } from './store';

const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
const W = 390, H = 330, GROUND = 286;

type Tone = { at: number; top: string; low: string; ink: string };
// sun height in degrees -> colours of the sky at the top and at the horizon
const TONES: Tone[] = [
  { at: -18, top: '#0b1b28', low: '#1f3b4a', ink: '#f1f4ee' },
  { at: -8, top: '#132c40', low: '#4b5f74', ink: '#f1f4ee' },
  { at: -2, top: '#2b4a66', low: '#d98f73', ink: '#ffffff' },
  { at: 5, top: '#7fb0c6', low: '#f3cf9b', ink: '#10212b' },
  { at: 18, top: '#7fbbd2', low: '#d9ebe8', ink: '#10212b' },
  { at: 90, top: '#68add0', low: '#d3e8ea', ink: '#10212b' },
];
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
}).join('');

export function skyTone(sunHeight: number) {
  if (sunHeight <= TONES[0].at) return TONES[0];
  const i = TONES.findIndex((t) => sunHeight < t.at);
  if (i < 0) return TONES[TONES.length - 1];
  const a = TONES[i - 1], b = TONES[i], t = (sunHeight - a.at) / (b.at - a.at);
  return { top: mix(a.top, b.top, t), low: mix(a.low, b.low, t), ink: t < 0.5 ? a.ink : b.ink };
}

// fixed little stars: the same quiet pattern every night
const STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1) * W, y: 76 + r(2) * 190, s: 0.5 + r(3) * 1.1 };
});

/** Path of the lit part of the moon. angle: 0 new, 180 full. South of the equator the picture is mirrored. */
export function moonPath(angle: number, r: number, south = false) {
  const waxing = angle < 180;
  const k = Math.cos((angle * Math.PI) / 180);
  const right = waxing !== south;
  return `M0 ${-r}A${r} ${r} 0 0 ${right ? 1 : 0} 0 ${r}A${Math.abs(k) * r} ${r} 0 0 ${(k > 0) === right ? 0 : 1} 0 ${-r}Z`;
}
export const MoonIcon = ({ angle, r = 26, south }: { angle: number; r?: number; south?: boolean }) => (
  <svg width={r * 2 + 2} height={r * 2 + 2} viewBox={`${-r - 1} ${-r - 1} ${r * 2 + 2} ${r * 2 + 2}`} aria-hidden="true">
    <circle r={r} fill="#5a6f7a" /><path d={moonPath(angle, r, south)} fill="#fbf3d9" />
  </svg>
);

/** The sky over one place at one moment. Left to right is the horizon with the midday side in the middle. */
export function Sky({ now, place, bows, children }: { now: Date; place: City; bows: number; children: ComponentChildren }) {
  const south = place.lat < 0;
  const seen = BODIES.map((b) => ({ b, ...altAz(b, now, place.lat, place.lon) }));
  const sun = seen[0].altitude;
  const tone = skyTone(sun);
  const middle = south ? 0 : 180;
  const x = (az: number) => 18 + (((az - middle + 540) % 360) / 360) * (W - 36);
  const y = (alt: number) => GROUND - (alt / 90) * (GROUND - 104);
  const up = seen.filter((s) => s.altitude > -1 && (s.b === 'Sun' || s.b === 'Moon' || sun < -4));
  const stars = Math.max(0, Math.min(1, (-sun - 6) / 8));
  const phase = moonPhase(now).angle;
  const names = up.map((s) => s.b).join(', ') || 'none of the bright bodies';
  return (
    <header class="sky" style={{ '--sky-ink': tone.ink }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The sky over ${place.name} now. Above the horizon: ${names}.`}>
        <defs><linearGradient id="air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={tone.top} /><stop offset="1" stop-color={tone.low} /></linearGradient></defs>
        <rect width={W} height={H} fill="url(#air)" />
        {stars > 0 && <g fill="#fff" opacity={stars * 0.8}>{STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.s} />)}</g>}
        {up.map((s) => (
          <g key={s.b} transform={`translate(${x(s.azimuth).toFixed(1)} ${y(Math.max(0, s.altitude)).toFixed(1)})`}>
            {s.b === 'Sun' ? <circle r="15" fill="#f2b21b" /> : s.b === 'Moon'
              ? <><circle r="11" fill={sun > 0 ? tone.top : '#33505f'} opacity=".7" /><path d={moonPath(phase, 11, south)} fill="#fbf3d9" /></>
              : <circle r={s.b === 'Venus' || s.b === 'Jupiter' ? 3.4 : 2.5} fill={s.b === 'Mars' ? '#ff9a76' : '#fff6d8'} />}
            {s.b !== 'Sun' && <text y={s.b === 'Moon' ? 23 : 14} text-anchor="middle" fill={tone.ink}>{s.b}</text>}
          </g>
        ))}
        <Kite ink={tone.ink} bows={bows} />
        <path d={`M0 ${GROUND + 6}C60 ${GROUND - 5} 120 ${GROUND + 12} 190 ${GROUND + 2}S330 ${GROUND - 6} ${W} ${GROUND + 5}V${H}H0Z`} fill="var(--paper)" />
        {/* below the hills the string goes on as the thread of the page */}
        <clipPath id="below"><rect y={GROUND + 2} width={W} height={H} /></clipPath>
        <path d={STRING} fill="none" stroke="var(--thread)" stroke-width="1.5" opacity=".55" clip-path="url(#below)" />
      </svg>
      <div class="words">{children}</div>
    </header>
  );
}

const STRING = 'M285 196C262 226 214 214 176 238S30 262 27.5 331';
/** Our mark. The string runs down into the thread of the day; every bow is something written in the last seven days. */
function Kite({ ink, bows }: { ink: string; bows: number }) {
  const n = Math.min(bows, 7);
  const at = [[272, 209], [246, 218], [216, 222], [186, 232], [152, 243], [118, 250], [84, 262]];
  return (
    <g>
      <path d={STRING} fill="none" stroke={ink} stroke-width="1.3" opacity=".75" />
      {at.slice(0, n).map(([cx, cy], i) => <path key={i} d={`M${cx - 6} ${cy - 4}L${cx + 6} ${cy + 4}V${cy - 4}L${cx - 6} ${cy + 4}Z`} fill={['#c2255c', '#f2b21b', '#1f7a5a'][i % 3]} />)}
      <g transform="translate(255 122)">
        <path d="M36 0 62 24 30 74 6 38Z" fill="#c2255c" /><path d="M36 0 62 24 34 34Z" fill="#f2b21b" /><path d="M30 74 6 38 34 34Z" fill="#1f7a5a" />
        <path d="M36 0 30 74M6 38 62 24" stroke="#10212b" stroke-width="1" opacity=".55" />
      </g>
    </g>
  );
}
