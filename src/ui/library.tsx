import { useState } from 'preact/hooks';
import guidesJson from '../content/guides.json';
import sightingsJson from '../content/sightings.json';
import { Back, Chips, go } from './bits';
import { symbols } from './journal';

type Guide = { id: string; title: string; body: string[] };
const guides = guidesJson as Guide[];
const sightings = sightingsJson as { n: string; words: string[]; text: string; fact: string }[];
const TABS = [['read', 'To read'], ['symbols', 'Dream signs'], ['numbers', 'Numbers']] as const;

export function Library({ tab }: { tab?: string }) {
  const t = (TABS.some(([k]) => k === tab) ? tab : 'read') as (typeof TABS)[number][0];
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  const k = q.trim().toLowerCase();
  const signs = symbols.filter((s) => !k || s.name.toLowerCase().includes(k) || s.match.some((m) => m.includes(k)));
  const nums = sightings.filter((s) => !k || s.n.includes(k.replace(':', '')));
  return (
    <main class="screen plain">
      <Back to="today">Today</Back>
      <h1>Library</h1>
      <div class="gap2"><Chips label="Shelf" all={TABS} value={t} onPick={(x) => { setQ(''); setOpen(''); location.replace(`#library/${x}`); }} /></div>
      {t === 'read' ? <ul class="list gap">{guides.map((g) => <li key={g.id}><button class="item" onClick={() => go(`guide/${g.id}`)}><span class="body"><b>{g.title}</b><span class="cut soft">{g.body[0]}</span></span></button></li>)}</ul> : <>
        <label class="field">{t === 'symbols' ? 'What was in your dream?' : 'Which number did you see?'}<input class="input" type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <ul class="list gap">
          {t === 'symbols' ? signs.map((s) => <li key={s.id}><button class="item" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? '' : s.id)}><span class="body"><b>{s.name}</b></span></button>
            {open === s.id && <div style={{ paddingBottom: '20px' }}>{s.readings.map((r) => <p class="read" key={r}>{r}</p>)}<p class="ask">{s.ask}</p></div>}</li>)
            : nums.map((s) => <li key={s.n}><button class="item" aria-expanded={open === s.n} onClick={() => setOpen(open === s.n ? '' : s.n)}><span class="body"><b>{s.n}</b><span class="soft">{s.words.join(', ')}</span></span></button>
              {open === s.n && <div style={{ paddingBottom: '20px' }}><p class="read">{s.text}</p><p class="note small gap">{s.fact}</p></div>}</li>)}
        </ul>
        {!(t === 'symbols' ? signs : nums).length && <p class="lead">Not on this shelf. Your own meaning for it is a good place to start: write it in the dream itself.</p>}
      </>}
    </main>
  );
}
export function GuidePage({ id }: { id: string }) {
  const g = guides.find((x) => x.id === id) ?? guides.find((x) => x.id.includes(id.split('-')[0]));
  return <main class="screen plain"><Back to="library">Library</Back>{g ? <><h1>{g.title}</h1>{g.body.map((p) => <p class="read gap" key={p}>{p}</p>)}</> : <h1>Not on this shelf</h1>}</main>;
}
