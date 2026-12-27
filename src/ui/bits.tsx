import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { findCity, type City } from './store';

/* ---- where we are: a tiny history-backed router, so the phone's back button works ---- */
export const go = (to: string) => { location.hash = to; };
export const back = (fallback: string) => { if (history.length > 1) history.back(); else go(fallback); };
export function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '') || 'today';
  const [r, set] = useState(read);
  useEffect(() => {
    const f = () => { set(read()); scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}

/* ---- one short message at the bottom ---- */
let say: (t: string) => void = () => {};
export const toast = (t: string) => say(t);
export function Toast() {
  const [t, set] = useState('');
  const timer = useRef(0);
  say = (m) => { set(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => set(''), 3600); };
  return <div role="status" aria-live="polite">{t && <div class="toast">{t}</div>}</div>;
}
export const problem = (e: unknown) => toast(e instanceof Error ? e.message : String(e));

const I = ({ d, fill }: { d: string; fill?: boolean }) => (
  <svg viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const icon = {
  today: <I d="M13.500 2.500 20 8.500 12.500 17 6.500 9.500ZM12.500 17C11 20 8 18.500 4 21.500M20 8.500 6.500 9.500M13.500 2.500 12.500 17" />,
  cards: <I d="M8 4.500h9.500v15H8ZM5 7v12.500M12.700 9l2 3-2 3-2-3Z" />,
  journal: <I d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2ZM9 4v16M12.500 9h3.500M12.500 12.500h3.500" />,
  sound: <I d="M3 12h2.500M8 7v10M12 3.500v17M16 7v10M18.500 12H21" />,
  you: <I d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM12 3v5.500M12 15.500V21M3 12h5.500M15.500 12H21" />,
  back: <I d="M14.500 5 8 12l6.500 7" />,
  play: <I d="M7 4.500v15l12-7.500Z" fill />,
  stop: <I d="M6.500 6.500h11v11h-11Z" fill />,
};

export const Back = ({ to, children = 'Back' }: { to: string; children?: ComponentChildren }) => (
  <button class="back" onClick={() => back(to)}>{icon.back}{children}</button>
);
export function Chips<T extends string>({ all, value, onPick, label }: { all: readonly (readonly [T, string])[]; value: T | T[]; onPick: (v: T) => void; label: string }) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return <div class="chips" role="group" aria-label={label}>{all.map(([v, t]) => <button key={v} type="button" class="chip" aria-pressed={on(v)} onClick={() => onPick(v)}>{t}</button>)}</div>;
}

export function PlacePicker({ value, onPick, label, help }: { value: City | null; onPick: (c: City) => void; label: string; help?: string }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<City[] | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let live = true;
    if (q.trim().length < 2) { setFound(null); return; }
    findCity(q).then((r) => live && setFound(r), () => live && setBad(true));
    return () => { live = false; };
  }, [q]);
  return (
    <div>
      <label class="field">{label}{help && <span class="help">{help}</span>}
        <input class="input" type="text" autocomplete="off" placeholder={value ? `${value.name}, ${value.region}` : 'Type a town or city'} value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      </label>
      {bad && <p class="small gap" role="alert">The list of places could not be read. Close the app and open it again.</p>}
      {found && (found.length
        ? <div class="options">{found.map((c) => <button type="button" key={c.name + c.region + c.lat} onClick={() => { onPick(c); setQ(''); setFound(null); }}>{c.name}<span class="soft">, {c.region}</span></button>)}</div>
        : <p class="small soft gap">No town with that name in the list. Try the nearest larger one.</p>)}
    </div>
  );
}

/** Asks twice in place, never with a system dialog. */
export function Sure({ ask, yes, onYes, cls = 'link' }: { ask: string; yes: string; onYes: () => void; cls?: string }) {
  const [open, set] = useState(false);
  if (!open) return <button class={cls} onClick={() => set(true)}>{ask}</button>;
  return <div class="row"><button class="btn" onClick={() => { set(false); onYes(); }}>{yes}</button><button class="btn calm" onClick={() => set(false)}>Keep</button></div>;
}
