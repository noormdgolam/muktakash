# Muktakash - specification

One free, open source (MIT), offline-first app: readings + journal + sky + sound. TypeScript, Preact, Vite, Capacitor (Android).
No account, no server, no tracking, no locked feature. Everything stays on the phone unless the person exports it.

## Clean room rule
Everything here is written from scratch: code, texts, music and drawings. Nobody opens another app's code to write ours, and no text,
picture, sound, product name or trademark of another product goes in. What we use from others is listed in THIRD-PARTY.md, with its licence.

## Tone of every text
Plain, warm, second person, American English, sentence case. Offers a thought or a question; never a prediction, a
promise, a diagnosis, a medical, legal or money claim. No "the universe is telling you". Tradition is named as tradition
("In tarot tradition ..."). No em dashes, no emoji, no exclamation marks.

## src/core (pure functions, no DOM, no Date.now() inside: time is always a parameter)
- `astro.ts` (library: astronomy-engine, MIT). Tropical zodiac, geocentric apparent ecliptic longitude OF DATE.
  `type Body = 'Sun'|'Moon'|'Mercury'|'Venus'|'Mars'|'Jupiter'|'Saturn'|'Uranus'|'Neptune'|'Pluto'`
  `longitude(body: Body, date: Date): number` degrees 0..360
  `isRetrograde(body: Body, date: Date): boolean`
  `signOf(lon: number): { index: number; name: SignName; degree: number }` Aries = 0
  `angles(date: Date, latDeg: number, lonDeg: number): { asc: number; mc: number }`
  `natalChart(date, lat, lon): { planets: {body, lon, sign, degree, house, retro}[]; asc; mc; aspects: Aspect[] }` whole-sign houses
  `aspectsBetween(a: {id,lon}[], b: {id,lon}[], orbs?): Aspect[]` with `{a, b, type:'conjunction'|'sextile'|'square'|'trine'|'opposition', orb}`
  `moonPhase(date): { angle: number; illumination: number; name: PhaseName; ageDays: number }` eight names, the four main
  phases only within 12 hours either side of the exact moment
  `nextPhases(date, count): { name; date }[]` exact new moon / first quarter / full moon / last quarter
  `altAz(body, date, lat, lon): { altitude; azimuth }`
  `skyToday(date): { moonSign, sunSign, phase, retrogrades: Body[], aspects: Aspect[] (orb <= 2, Moon included), ingress: {body, sign, date}[] (next 7 days) }`
  `yearAhead(natal, from: Date, months = 12): { month: string; events: { body: Body; type; natal: string; exact: Date; }[] }[]`
  exact transits of Jupiter, Saturn, Uranus, Neptune, Pluto and the Sun to natal Sun, Moon, Asc, MC, Mercury, Venus, Mars
- `localtime.ts`: `zonedToUtc(y, m, d, hh, mm, ianaZone): Date`, right for historic offsets through Intl, DST gaps go forward
- `numerology.ts`: `lifePath(y,m,d)`, `personalYear`, `personalMonth`, `personalDay`, `expression(name)`, `soulUrge(name)`; each returns
  `{ value: number; steps: string[] }`. Master numbers 11, 22, 33 are kept at every stage. lifePath = reduce month, day and year each,
  add, reduce.
- `draw.ts`: `dailyCard(seed: string, isoDay: string): { id: number; reversed: boolean }` (stable per person and day, even spread
  over the 78 cards), `spread(count, rng): ...` without repeats; `cryptoRng()`.
- `patterns.ts`: input `Entry[]`, output `Finding[]`. Finds: a card seen more often than chance, a number noted again and again, a dream
  symbol or feeling that returns, words that return, two things on the same or next day, dreams near a full moon, weekday habits,
  same day in earlier years. Every finding says what was counted, over how many entries and what chance alone would give
  (binomial, exact tail), and a strength: 'worth a look' only if tail < 0.05 after Bonferroni over the tests run, else 'just a count'.
  Nothing is claimed below 5 entries.
  `type Entry = { id: string; kind: 'dream'|'sync'|'gratitude'|'card'|'number'|'voice'|'note'; at: string (ISO, when it happened); saved: string (ISO); title?: string; text?: string; feelings?: string[]; symbols?: string[]; card?: {id:number; reversed:boolean}; number?: string; voice?: number[] (12) }`
- `dreams.ts`: `findSymbols(text, dictionary): {id, count, matched: string[]}[]` whole words, simple English inflections, longest phrase wins,
  handles negation "no water" by leaving it out.

## src/audio
- `notes.ts`: `freqToPitchClass(f, a4 = 440): { pc: number (0 = C); cents: number }`, `NOTE_NAMES`.
- `voice.ts`: `analyseVoice(samples: Float32Array, sampleRate, a4): { share: number[] (12, sums to 1); seconds: number; voicedSeconds: number; medianHz: number; lowHz: number; highHz: number; strongest: number[]; quietest: number[]; missing: number[]; tooShort: boolean }`
  (library: pitchy, MIT; only frames with clarity > 0.9 and 65..1100 Hz count; missing = under 1 % of the voiced time).
- `tones.ts`: class `ToneMixer(ctx)`: up to 12 layers `{ id, hz, wave, gain, mode: 'pure'|'binaural'|'pulse', beatHz }`, click-free 60 ms ramps, master limiter,
  add/update/remove, `fadeOut(seconds)`.
- `retune.ts`: `retune(channels: Float32Array[], sampleRate, from = 440, to = 432, onProgress): Promise<Float32Array[]>` pitch only, same length
  (library: signalsmith-stretch, MIT), `encodeWav(channels, sampleRate): Blob`.
- `ambient.ts`: endless generated music, nine pieces, seeded, tuned to A = 432, each with one embedded tone; built only from oscillators,
  noise, filters, delay and a generated impulse; `renderOffline(piece, seconds, sampleRate)` for tests.

## src/content (JSON, original texts) - see docs/CONTENT.md
