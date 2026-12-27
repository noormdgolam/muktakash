import { useMemo, useState } from 'preact/hooks';
import { longitude, natalChart, signOf, yearAhead } from '../core/astro';
import { zonedToUtc } from '../core/localtime';
import { expression, lifePath, personalYear, soulUrge } from '../core/numerology';
import type { NatalChart } from '../core/types';
import signsJson from '../content/signs.json';
import planetsJson from '../content/planets.json';
import housesJson from '../content/houses.json';
import aspectsJson from '../content/aspects.json';
import numbersJson from '../content/numbers.json';
import { Back, Chips, PlacePicker, Sure, go, problem, toast } from './bits';
import { backupText, eraseAll, isoDay, restore, saveSettings, shortDay, useStore, type City, type Settings } from './store';
import { giveFile, onPhone, setReminder } from './native';

type SignText = { name: string; element: string; mode: string; ruler: string; sun: string; moon: string; rising: string; keywords: string[] };
const signs = signsJson as SignText[];
const signText = (n: string) => signs.find((s) => s.name === n)!;
const paths = numbersJson.path as Record<string, { title: string; text: string }>;
const WORD: Record<string, string> = { conjunction: 'meets', sextile: 'is sextile to', square: 'is square to', trine: 'is trine to', opposition: 'is opposite' };
// short words for the year page, so that no paragraph has to be read twice
const ABOUT: Record<string, string> = { Sun: 'who you are', Moon: 'how you feel', Mercury: 'how you think and speak', Venus: 'whom and what you love', Mars: 'how you act', Asc: 'how you meet people', MC: 'your work and your name' };
const BRINGS: Record<string, string> = { Jupiter: 'room to grow', Saturn: 'a slow and honest test', Uranus: 'a sudden change of direction', Neptune: 'dreams, and some fog', Pluto: 'a deep clearing out' };
const MOOD: Record<string, string> = { conjunction: 'a beginning in', sextile: 'a small opening in', square: 'some friction in', trine: 'an easy stretch in', opposition: 'a pull from the other side on' };
const point = (p: string) => (p === 'Asc' ? 'rising sign' : p === 'MC' ? 'midheaven' : p);

/** The chart, with what the missing pieces make unsure. Without a time the middle of the day is used and nothing about rising or houses is claimed. */
function chartOf(b: NonNullable<Settings['birth']>) {
  const [y, m, d] = b.date.split('-').map(Number);
  const zone = b.place?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const at = (t: string) => { const [h, n] = t.split(':').map(Number); return zonedToUtc(y, m, d, h, n, zone); };
  const when = at(b.time ?? '12:00');
  const full = !!(b.time && b.place);
  const chart = natalChart(when, b.place?.lat ?? 0, b.place?.lon ?? 0);
  const moons = b.time ? [] : [...new Set([at('00:00'), at('23:59')].map((t) => signOf(longitude('Moon', t)).name))];
  const suns = b.time ? [] : [...new Set([at('00:00'), at('23:59')].map((t) => signOf(longitude('Sun', t)).name))];
  return { chart, full, moons, suns, when };
}

export function You() {
  const { settings } = useStore();
  const b = settings.birth;
  const c = useMemo(() => (b ? chartOf(b) : null), [b]);
  if (!b || !c) return (
    <main class="screen plain"><h1>You</h1>
      <p class="lead">Your birth date gives your numbers and your Sun sign. With the time and the town, the app can also draw your Moon, your rising sign and the whole chart.</p>
      <button class="btn gap2" onClick={() => go('birth')}>Add your birth date</button>
      <button class="btn line gap2" style={{ marginLeft: '10px' }} onClick={() => go('settings')}>Settings</button>
    </main>
  );
  const [y, m, d] = b.date.split('-').map(Number);
  const sun = c.chart.planets.find((p) => p.body === 'Sun')!, moon = c.chart.planets.find((p) => p.body === 'Moon')!;
  const rising = signOf(c.chart.asc).name;
  const lp = lifePath(y, m, d), py = personalYear(m, d, new Date().getFullYear());
  return (
    <main class="screen plain">
      <h1>{settings.name || 'You'}</h1>
      <p class="lead">{new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}{b.time ? `, ${b.time}` : ''}{b.place ? `, ${b.place.name}` : ''}</p>
      <button class="link" onClick={() => go('birth')}>Change</button>
      <ol class="three gap">
        <Big glyph={glyph(sun.sign)} head={c.suns.length > 1 ? `Sun in ${c.suns.join(' or ')}` : `Sun in ${sun.sign}`} text={c.suns.length > 1 ? 'The Sun changed sign on your birth day. Your birth time will settle it.' : signText(sun.sign).sun} />
        <Big glyph={glyph(moon.sign)} head={c.moons.length > 1 ? `Moon in ${c.moons.join(' or ')}` : `Moon in ${moon.sign}`} text={c.moons.length > 1 ? 'The Moon changed sign on your birth day. Your birth time will settle it.' : signText(moon.sign).moon} />
        {c.full ? <Big glyph={glyph(rising)} head={`${rising} rising`} text={signText(rising).rising} />
          : <li><span class="glyph" aria-hidden="true">?</span><div><h2>Rising sign</h2><p class="soft gap">It changes about every two hours, so it needs your birth time and town.</p><button class="link" onClick={() => go('birth')}>Add them</button></div></li>}
        <li><span class="glyph" style={{ fontWeight: 700 }}>{lp.value}</span><div><h2>Life path {lp.value}, {paths[lp.value].title}</h2><p class="read gap">{paths[lp.value].text}</p><p class="small soft gap">{lp.steps.join('; ')}</p></div></li>
      </ol>
      <div class="row gap2">
        <button class="btn" onClick={() => go('year')}>The year ahead</button>
        <button class="btn calm" onClick={() => go('chart')}>Your whole chart</button>
      </div>
      <h2 class="gap3">More numbers</h2>
      <dl class="facts gap"><div><dt>Your year {new Date().getFullYear()}</dt><dd>{py.value}, {paths[py.value]?.title}</dd></div>
        <NameNumbers name={settings.name} /></dl>
      <button class="btn line gap3" onClick={() => go('settings')}>Settings and backup</button>
    </main>
  );
}
function NameNumbers({ name }: { name: string }) {
  if (!/[a-z]/i.test(name)) return <div><dt>From your name</dt><dd class="small" style={{ fontWeight: 400 }}>Write your name in Latin letters in Settings to see it.</dd></div>;
  const e = expression(name), s = soulUrge(name);
  return <>{e.value > 0 && <div><dt>All letters of "{name}"</dt><dd>{e.value}, {paths[e.value]?.title}</dd></div>}{s.value > 0 && <div><dt>Its vowels</dt><dd>{s.value}, {paths[s.value]?.title}</dd></div>}</>;
}
const GLYPHS = '♈♉♊♋♌♍♎♏♐♑♒♓';
const glyph = (n: string) => GLYPHS[signs.findIndex((s) => s.name === n)] + '\uFE0E';
const Big = ({ glyph: g, head, text }: { glyph: string; head: string; text: string }) => <li><span class="glyph" aria-hidden="true">{g}</span><div><h2>{head}</h2><p class="read gap">{text}</p></div></li>;

const SHORT: Record<string, string> = { Sun: 'Su', Moon: 'Mo', Mercury: 'Me', Venus: 'Ve', Mars: 'Ma', Jupiter: 'Ju', Saturn: 'Sa', Uranus: 'Ur', Neptune: 'Ne', Pluto: 'Pl' };
function Wheel({ chart, full }: { chart: NatalChart; full: boolean }) {
  const start = full ? chart.asc : 0;
  const at = (lon: number, r: number) => { const a = ((180 - (lon - start)) * Math.PI) / 180; return [200 + r * Math.cos(a), 200 + r * Math.sin(a)] as const; };
  const line = (lon: number, a: number, b: number) => { const [x1, y1] = at(lon, a), [x2, y2] = at(lon, b); return { x1, y1, x2, y2 }; };
  // planets close together step inwards so that every name can be read
  const placed: { lon: number; r: number }[] = [];
  const marks = [...chart.planets].sort((a, b) => a.lon - b.lon).map((p) => {
    let r = 136;
    while (placed.some((q) => q.r === r && Math.abs(((p.lon - q.lon + 540) % 360) - 180) < 10)) r -= 21;
    placed.push({ lon: p.lon, r }); return { ...p, r };
  });
  const lonOf = (id: string) => chart.planets.find((p) => p.body === id)?.lon;
  return (
    <svg class="wheel" viewBox="0 0 400 400" role="img" aria-label={`Chart wheel. ${chart.planets.map((p) => `${p.body} in ${p.sign}`).join(', ')}.`}>
      <circle cx="200" cy="200" r="192" fill="var(--raised)" stroke="var(--ink)" stroke-width="1.5" /><circle cx="200" cy="200" r="156" fill="none" stroke="var(--line)" /><circle cx="200" cy="200" r="66" fill="none" stroke="var(--line)" />
      {signs.map((s, i) => { const [x, y] = at(i * 30 + 15, 174); return <g key={s.name}><line {...line(i * 30, 156, 192)} stroke="var(--ink)" /><text x={x} y={y + 7} text-anchor="middle" font-size="20" fill="var(--kite)">{glyph(s.name)}</text></g>; })}
      {chart.aspects.map((a) => { const p = lonOf(a.a), q = lonOf(a.b); if (p === undefined || q === undefined || a.type === 'conjunction') return null; const [x1, y1] = at(p, 66), [x2, y2] = at(q, 66); const hard = a.type === 'square' || a.type === 'opposition'; return <line key={a.a + a.b + a.type} {...{ x1, y1, x2, y2 }} stroke={hard ? 'var(--kite)' : 'var(--leaf)'} stroke-width="1.3" stroke-dasharray={a.type === 'sextile' ? '4 4' : undefined} />; })}
      {marks.map((p) => { const [x, y] = at(p.lon, p.r); return <g key={p.body}><line {...line(p.lon, 150, 156)} stroke="var(--ink)" stroke-width="2" /><text x={x} y={y + 5} text-anchor="middle" font-size="15" font-weight="650" fill="var(--ink)">{SHORT[p.body]}</text></g>; })}
      {full && <><line {...line(chart.asc, 66, 192)} stroke="var(--turmeric)" stroke-width="2.5" /><line {...line(chart.mc, 66, 192)} stroke="var(--turmeric)" stroke-width="2.5" /></>}
    </svg>
  );
}

export function Chart() {
  const { settings } = useStore();
  const c = useMemo(() => (settings.birth ? chartOf(settings.birth) : null), [settings.birth]);
  if (!c) return <NoBirth />;
  const { chart, full } = c;
  const planetsText = planetsJson as { body: string; theme: string }[];
  const rooms = new Set<number>();
  const newRoom = (h: number) => !rooms.has(h) && !!rooms.add(h);
  return (
    <main class="screen plain">
      <Back to="you">You</Back>
      <h1>Your whole chart</h1>
      <p class="lead">{full ? 'The sky at the minute and place of your birth. The golden lines are your rising sign on the left and your midheaven.' : 'The planets on the day you were born. Houses and the rising sign need your birth time and town, so they are left out.'}</p>
      <div class="gap2"><Wheel chart={chart} full={full} /></div>
      {chart.planets.map((p) => (
        <section class="gap2" key={p.body}><h2>{p.body} in {p.sign}{full ? `, house ${p.house}` : ''}</h2>
          <p class="small soft">{Math.floor(p.degree)}°{String(Math.floor((p.degree % 1) * 60)).padStart(2, '0')}′{p.retro ? ', looking backward that day' : ''}</p>
          <p class="read gap">{planetsText.find((t) => t.body === p.body)?.theme} In {p.sign} it takes on {signText(p.sign).keywords.join(', ')}.{full && newRoom(p.house) ? ` ${housesJson.find((h) => h.house === p.house)?.text}` : ''}</p></section>
      ))}
      <h2 class="gap3">How they stand to each other</h2>
      <ul class="list gap">{[...chart.aspects].sort((a, b) => a.orb - b.orb).slice(0, 14).map((a) => <li key={a.a + a.b + a.type} style={{ padding: '13px 0' }}><b>{a.a} {WORD[a.type]} {a.b}</b><p class="soft">{aspectsJson.find((t) => t.type === a.type)?.text}</p></li>)}</ul>
      <p class="note small gap2">Whole-sign houses, tropical zodiac. The positions can be checked against any astronomy table. The meanings are tradition.</p>
    </main>
  );
}

export function Year() {
  const { settings } = useStore();
  const data = useMemo(() => {
    if (!settings.birth) return null;
    const c = chartOf(settings.birth);
    const keep = (n: string) => c.full || (n !== 'Asc' && n !== 'MC' && (n !== 'Moon' || !!settings.birth?.time));
    return yearAhead(c.chart, new Date(), 12).map((m) => ({ ...m, events: m.events.filter((e) => keep(e.natal)) }));
  }, [settings.birth, isoDay()]);
  if (!data) return <NoBirth />;
  const planetsText = planetsJson as { body: string; transit: string }[];
  const met = new Set<string>();
  const first = (b: string) => !met.has(b) && !!met.add(b);
  return (
    <main class="screen plain">
      <Back to="you">You</Back>
      <h1>The year ahead</h1>
      <p class="lead">The days when a slow planet, or the Sun, stands at an exact angle to a place in your own chart.</p>
      {data.map((m) => { const slow = m.events.filter((e) => e.body !== 'Sun'), sun = m.events.filter((e) => e.body === 'Sun'); return (
        <section class="gap3" key={m.month}><h2>{new Date(m.month + '-15').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          {slow.map((e) => <div class="gap2" key={e.body + e.natal + e.type + +e.exact}><h3>{shortDay(e.exact.toISOString())}: {e.body} {WORD[e.type]} your {point(e.natal)}</h3><p class="read gap">Tradition speaks of {MOOD[e.type]} {ABOUT[e.natal]}, and of {BRINGS[e.body]}.{first(e.body) ? ` ${planetsText.find((p) => p.body === e.body)?.transit}` : ''}</p></div>)}
          {!slow.length && <p class="lead">A quiet month for the slow planets.</p>}
          {sun.some((e) => e.type === 'conjunction' || e.type === 'opposition') && <p class="small soft gap">The Sun {sun.filter((e) => e.type === 'conjunction' || e.type === 'opposition').map((e) => `${WORD[e.type]} your ${point(e.natal)} on ${shortDay(e.exact.toISOString())}`).join('; ')}.</p>}</section>); })}
      <p class="note small gap3">The dates are astronomy. What they mean is tradition, and nobody has shown that it predicts events. Please do not plan money, health or law by it.</p>
    </main>
  );
}
const NoBirth = () => <main class="screen plain"><Back to="you">You</Back><h1>Your birth date comes first</h1><button class="btn gap2" onClick={() => go('birth')}>Add it</button></main>;

export function Birth() {
  const { settings } = useStore();
  const b = settings.birth;
  const [date, setDate] = useState(b?.date ?? '');
  const [time, setTime] = useState(b?.time ?? '');
  const [place, setPlace] = useState<City | null>(b?.place ?? null);
  const ok = /^\d{4}-\d\d-\d\d$/.test(date) && date >= '1900-01-01' && date <= isoDay();
  return (
    <main class="screen plain">
      <Back to="you" />
      <h1>When were you born?</h1>
      <p class="lead">It stays on this phone.</p>
      <label class="field">Birth date<input class="input" type="date" min="1900-01-01" max={isoDay()} value={date} onInput={(e) => setDate(e.currentTarget.value)} /></label>
      <label class="field">Birth time<span class="help">If you know it. Your birth certificate or an older relative may help.</span><input class="input" type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} /></label>
      <PlacePicker label="Birth town" help="For the right time zone and the right horizon. Works without internet." value={place} onPick={setPlace} />
      {place && <p class="gap">{place.name}, {place.region}</p>}
      <div class="row gap2"><button class="btn" disabled={!ok} onClick={() => { saveSettings({ birth: { date, time: time || null, place } }); toast('Saved'); go('you'); }}>Save</button>
        {b && <Sure ask="Remove my birth date" yes="Remove" onYes={() => { saveSettings({ birth: null }); go('you'); }} />}</div>
    </main>
  );
}

export function SettingsPage() {
  const { settings: s, entries } = useStore();
  const [name, setName] = useState(s.name);
  const [ai, setAi] = useState(s.ai ?? { url: '', key: '', model: '' });
  const [time, setTime] = useState(s.reminder ?? '07:30');
  const goodUrl = /^https:\/\/[^\s/]+\.[^\s]+$/.test(ai.url);
  const remind = async (t: string | null) => { if (await setReminder(t)) { saveSettings({ reminder: t }); toast(t ? `You will be asked at ${t}` : 'No more reminders'); } else toast('Notifications are switched off for Muktakash. Allow them in the settings of your phone.'); };
  return (
    <main class="screen plain">
      <Back to="you" />
      <h1>Settings</h1>
      <label class="field">Your name<input class="input" maxLength={40} value={name} onInput={(e) => setName(e.currentTarget.value)} onBlur={() => name.trim() !== s.name && saveSettings({ name: name.trim() })} /></label>
      <PlacePicker label="Your sky" help="The town whose sky you see on the first page." value={s.place} onPick={(place) => { saveSettings({ place }); toast(`The sky over ${place.name}`); }} />
      <p class="field">Colours</p><div class="gap"><Chips label="Colours" all={[['sky', 'Follow the sun'], ['day', 'Day'], ['night', 'Night']] as const} value={s.theme} onPick={(theme) => saveSettings({ theme })} /></div>
      {onPhone && <><label class="field">Ask me about my dream at<input class="input" type="time" value={time} onInput={(e) => setTime(e.currentTarget.value)} /></label>
        <div class="row gap"><button class="btn calm" onClick={() => remind(time).catch(problem)}>{s.reminder ? 'Change the time' : 'Switch on'}</button>{s.reminder && <button class="link" onClick={() => remind(null).catch(problem)}>Switch off</button>}</div></>}

      <h2 class="gap3">Your journal is yours</h2>
      <p class="lead">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}, only on this phone. If you lose the phone without a backup, they are gone, so take a copy now and then.</p>
      <div class="row gap"><button class="btn" onClick={() => giveFile(`muktakash-${isoDay()}.json`, backupText(), 'Muktakash backup').catch(problem)}>Save a backup</button>
        <label class="btn line" style={{ position: 'relative' }}>Bring one back<input type="file" accept=".json,application/json" style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) try { toast(`${await restore(await f.text())} entries are back`); } catch (x) { problem(x); } }} /></label></div>

      <h2 class="gap3">A second reading by AI</h2>
      <p class="lead">Off unless you fill this in. It works with any service that speaks the common "chat completions" format, also one that runs on your own computer behind https. A dream is sent only when you press the button, one at a time.</p>
      <label class="field">Address<input class="input" type="url" placeholder="https://service.example/v1" value={ai.url} onInput={(e) => setAi({ ...ai, url: e.currentTarget.value.trim() })} /></label>
      <label class="field">Model name<input class="input" autocapitalize="off" value={ai.model} onInput={(e) => setAi({ ...ai, model: e.currentTarget.value.trim() })} /></label>
      <label class="field">Your key<span class="help">Kept on this phone and left out of backups.</span><input class="input" type="password" autocomplete="off" value={ai.key} onInput={(e) => setAi({ ...ai, key: e.currentTarget.value.trim() })} /></label>
      <div class="row gap"><button class="btn calm" disabled={!goodUrl || !ai.model} onClick={() => { saveSettings({ ai }); toast('Saved'); }}>Save</button>{s.ai && <button class="link" onClick={() => { saveSettings({ ai: null }); setAi({ url: '', key: '', model: '' }); toast('Switched off'); }}>Switch off</button>}</div>

      <h2 class="gap3">About</h2>
      <p class="read gap">Muktakash (মুক্তাকাশ) is Bangla for open, free sky. It is free, it has no adverts and no account, and its code is open under the MIT licence, so anybody may read it, check it, change it and pass it on.</p>
      <p class="small soft gap">Cards: Pamela Colman Smith, 1909, public domain. Planet positions: Astronomy Engine. Towns: GeoNames, CC BY 4.0. Letters: Anek and Tiro Bangla, Open Font License. Radio: Radio Browser.</p>
      <div class="gap3"><Sure ask="Erase everything on this phone" yes="Erase it all" onYes={() => eraseAll().then(() => go('today'), problem)} /></div>
    </main>
  );
}
