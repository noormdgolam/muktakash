import { useEffect, useMemo, useState } from 'preact/hooks';
import { nextPhases, skyToday, signOf, longitude } from '../core/astro';
import { personalDay } from '../core/numerology';
import { dailyCard } from '../core/draw';
import { patterns } from '../core/patterns';
import { bodies } from '../core/types';
import phasesText from '../content/phases.json';
import planetsText from '../content/planets.json';
import aspectsText from '../content/aspects.json';
import numbersText from '../content/numbers.json';
import affirmations from '../content/affirmations.json';
import { Sky, MoonIcon } from './sky';
import { Sure, go, icon, problem, toast } from './bits';
import { guessPlace, isoDay, localIso, longDay, saveEntry, saveSettings, shortDay, storageProblem, useStore, type City } from './store';
import { CardFace, tarot } from './cards';
import { findingText } from './journal';

const ASPECT_WORD: Record<string, string> = { conjunction: 'meets', sextile: 'sextile', square: 'square', trine: 'trine', opposition: 'opposite' };
export const dayNumber = (d: number) => (numbersText.day as Record<string, string>)[String(d)];

/** Same line for the whole day, another one tomorrow, no repeat until all were shown. */
export const lineFor = (day: string) => affirmations[Math.floor(Date.parse(day + 'T12:00:00Z') / 864e5) % affirmations.length];

export function useNow(everyMs = 60_000) {
  const [n, set] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => set(new Date()), everyMs); return () => clearInterval(t); }, []);
  return n;
}
const NOWHERE: City = { name: 'the equator', region: '', lat: 0, lon: 0, tz: 'UTC' };

export function Today() {
  const { settings, entries } = useStore();
  const now = useNow();
  const day = isoDay(now);
  const [guess, setGuess] = useState<City | null>(null);
  useEffect(() => { if (!settings.place) guessPlace().then(setGuess); }, [settings.place]);
  const place = settings.place ?? guess ?? { ...NOWHERE, lon: -now.getTimezoneOffset() / 4 };
  const sky = useMemo(() => skyToday(now), [day, now.getHours()]);
  const nextFull = useMemo(() => nextPhases(now, 4).filter((p) => /New|Full/.test(p.name))[0], [day]);
  const card = dailyCard(settings.seed, day);
  const drawn = entries.some((e) => e.id === `card-${day}`);
  const week = entries.filter((e) => now.getTime() - Date.parse(e.saved) < 7 * 864e5).length;
  const finding = useMemo(() => {
    const all = patterns(entries).filter((f) => f.kind !== 'anniversary' && f.kind !== 'weekday');
    return all.find((f) => f.strength === 'worth a look') ?? all.filter((f) => f.count >= 3 && f.kind !== 'word').sort((a, b) => b.count - a.count)[0];
  }, [entries]);
  const line = lineFor(day);
  const kept = entries.some((e) => e.id === `line-${day}`);

  const birth = settings.birth;
  const [by, bm, bd] = birth ? birth.date.split('-').map(Number) : [0, 0, 0];
  const num = birth && by ? personalDay(bm, bd, now.getFullYear(), now.getMonth() + 1, now.getDate()) : null;

  const phase = phasesText.find((p) => p.name === sky.phase.name);
  const tight = sky.aspects.filter((a) => a.a !== 'Moon' && a.b !== 'Moon').sort((a, b) => a.orb - b.orb)[0];
  const lead = tight && planetsText.find((p) => p.body === tight.a);
  const hour = now.getHours();
  const hello = hour < 5 ? 'Still night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const turn = async () => {
    try { await saveEntry({ id: `card-${day}`, kind: 'card', at: localIso(now), saved: localIso(), title: 'Card of the day', card }); } catch (e) { problem(e); }
  };

  return (
    <main class="screen">
      <Sky now={now} place={place} bows={week}>
        <h1>{hello}{settings.name ? `, ${settings.name}` : ''}</h1>
        <p class="where">{longDay(now)}, the sky over {place.name}</p>
      </Sky>

      {storageProblem && <p class="note warn gap" role="alert">{storageProblem}</p>}

      <div class="thread">
        <section class="knot">
          <h2>What stayed with you?</h2>
          <div class="row">
            <button class="btn" onClick={() => go('write/dream')}>Write a dream</button>
            <button class="btn calm" onClick={() => go('write/sync')}>A coincidence</button>
            <button class="btn calm" onClick={() => go('write/number')}>A number</button>
            <button class="btn calm" onClick={() => go('write/gratitude')}>Something good</button>
          </div>
          {week > 0 && <p class="small soft gap">{week === 1 ? 'One bow on your kite string this week.' : `${week} bows on your kite string this week.`}</p>}
        </section>

        <section class="knot" style={{ '--bow': 'var(--turmeric)' }}>
          <h2>Your card today</h2>
          <div class="drawn">
            <CardFace card={card} up={drawn} onTurn={drawn ? () => go(`card/${card.id}`) : turn} />
            <div>
              {drawn ? <>
                <h3>{tarot[card.id].name}{card.reversed ? ', reversed' : ''}</h3>
                <p class="soft small">{tarot[card.id].keywords.join(', ')}</p>
              </> : <p class="lead" style={{ marginTop: 0 }}>Tap the card to turn it. It is yours until midnight.</p>}
            </div>
          </div>
          {drawn && <>
            <p class="read gap">{card.reversed ? tarot[card.id].reversed : tarot[card.id].upright}</p>
            <p class="ask">{tarot[card.id].question}</p>
          </>}
        </section>

        <section class="knot" style={{ '--bow': 'var(--leaf)' }}>
          <h2>The sky today</h2>
          <div class="row" style={{ flexWrap: 'nowrap', gap: '16px' }}>
            <MoonIcon angle={sky.phase.angle} r={34} south={place.lat < 0} />
            <div><h3>{sky.phase.name}, {Math.round(sky.phase.illumination * 100)}% lit</h3>
              <p class="soft small">{nextFull ? `${nextFull.name} on ${shortDay(nextFull.date.toISOString())}, ${nextFull.date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}</p></div>
          </div>
          <p class="read gap">{phase?.text}</p>
          <dl class="facts gap2">
            <div><dt>Moon in</dt><dd>{sky.moonSign}</dd></div>
            <div><dt>Sun in</dt><dd>{sky.sunSign}</dd></div>
            <div><dt>Looks backward</dt><dd>{sky.retrogrades.length ? sky.retrogrades.join(', ') : 'No planet'}</dd></div>
            <div><dt>Closest pair</dt><dd>{tight ? `${tight.a} ${ASPECT_WORD[tight.type]} ${tight.b}` : 'None today'}</dd></div>
          </dl>
          {tight && lead && <p class="read gap">{aspectsText.find((a) => a.type === tight.type)?.text} {lead.transit}</p>}
          <button class="link" onClick={() => go('sky')}>Every planet, and how this is worked out</button>
          {!settings.place && <p class="small soft">The app took {place.name} from the time zone of your phone. <button class="link small" onClick={() => go('settings')}>Choose your own town</button></p>}
        </section>

        <section class="knot">
          <h2>{num ? `Your day number is ${num.value}` : 'Your day number'}</h2>
          {num ? <><p class="read">{dayNumber(num.value)}</p><p class="small soft gap">{num.steps.join('; ')}</p></>
            : <><p class="lead">Add your birth date and the app works out your number, your chart and your year.</p><button class="btn line gap" onClick={() => go('birth')}>Add birth date</button></>}
        </section>

        {finding && <section class="knot" style={{ '--bow': 'var(--turmeric)' }}>
          <h2>Something came back</h2>
          <p class="read">{findingText(finding)}</p>
          <button class="link" onClick={() => go('patterns')}>See everything that returns</button>
        </section>}

        <section class="knot" style={{ '--bow': 'var(--leaf)' }}>
          <h2>A line to carry</h2>
          <p class="read" style={{ fontSize: '24px', lineHeight: 1.4 }}>{line}</p>
          <div class="row gap">
            <button class="btn calm" disabled={kept} onClick={() => saveEntry({ id: `line-${day}`, kind: 'note', at: localIso(now), saved: localIso(), title: 'A line to carry', text: line }).then(() => toast('Kept in your journal'), problem)}>{kept ? 'Kept' : 'Keep it'}</button>
            <button class="link" onClick={() => go('library')}>Open the library</button>
          </div>
        </section>
      </div>
    </main>
  );
}

/** Every body now, with the working shown. */
export function SkyNow() {
  const now = useNow();
  const { settings } = useStore();
  const sky = skyToday(now);
  const next = nextPhases(now, 4);
  return (
    <main class="screen plain">
      <button class="back" onClick={() => go('today')}>{icon.back}Today</button>
      <h1>Where everything is</h1>
      <p class="lead">Worked out on your phone from the real positions of the planets, not from a ready-made horoscope.</p>
      <table class="gap2"><thead><tr><th>Body</th><th>Sign</th><th>Moving</th></tr></thead><tbody>
        {bodies.map((b) => { const s = signOf(longitude(b, now)); return <tr key={b}><td><b>{b}</b></td><td>{s.name} {Math.floor(s.degree)}°</td><td>{sky.retrogrades.includes(b) ? 'Backward' : 'Forward'}</td></tr>; })}
      </tbody></table>
      <h2 class="gap3">Next moons</h2>
      <ul class="list gap">{next.map((p) => <li class="item" key={p.name + p.date}><span class="body"><b>{p.name}</b></span><span class="end">{shortDay(p.date.toISOString())}, {p.date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></li>)}</ul>
      {sky.ingress.length > 0 && <><h2 class="gap3">Changing sign this week</h2>
        <ul class="list gap">{sky.ingress.map((i) => <li class="item" key={i.body + i.date}><span class="body"><b>{i.body} enters {i.sign}</b></span><span class="end">{shortDay(i.date.toISOString())}</span></li>)}</ul></>}
      <h2 class="gap3">Planets that look backward</h2>
      {sky.retrogrades.length ? sky.retrogrades.map((b) => <p class="read gap" key={b}><b>{b}.</b> {planetsText.find((p) => p.body === b)?.retro}</p>) : <p class="lead">No planet looks backward from Earth today.</p>}
      <p class="note small gap2">Positions are astronomy and can be checked. What they mean for a person is tradition, and no study has shown that it predicts events. Use it to think, not to decide.</p>
      {!settings.place && <button class="btn line gap2" onClick={() => go('settings')}>Choose your place</button>}
    </main>
  );
}

export function Welcome() {
  const [name, setName] = useState('');
  return (
    <main class="screen">
      <Sky now={new Date()} place={{ ...NOWHERE, lat: 23, lon: -new Date().getTimezoneOffset() / 4 }} bows={5}><h1>Muktakash</h1><p class="where">Bangla for open sky</p></Sky>
      <p class="read gap">Dreams, cards, numbers, the real sky and sound, in one place that belongs to you.</p>
      <ul class="gap2" style={{ display: 'grid', gap: '14px' }}>
        <li><h3>Free, all of it</h3><p class="soft">No account, no adverts, no paid part.</p></li>
        <li><h3>It stays on this phone</h3><p class="soft">Nobody else can read your journal. You can take a copy out at any time.</p></li>
        <li><h3>It counts honestly</h3><p class="soft">When something keeps coming back, you see how often, and what chance alone would give.</p></li>
      </ul>
      <label class="field gap2">What should we call you?<span class="help">You can leave this empty.</span>
        <input class="input" maxLength={40} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
      <button class="btn gap2" onClick={() => { saveSettings({ name: name.trim(), started: true }); go('today'); }}>Open the sky</button>
      <p class="small soft gap2">For reflection and enjoyment. It is not medical, legal or money advice.</p>
      <Sure ask="I have a backup from another phone" yes="Choose the backup file" onYes={() => { saveSettings({ started: true }); go('settings'); }} />
    </main>
  );
}
