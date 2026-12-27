import { useMemo, useState } from 'preact/hooks';
import { patterns } from '../core/patterns';
import { findSymbols } from '../core/dreams';
import type { Entry, Finding } from '../core/types';
import symbolsJson from '../content/symbols.json';
import sightings from '../content/sightings.json';
import { Back, Chips, Sure, go, problem, toast } from './bits';
import { entries as all, isoDay, localIso, newId, removeEntry, saveEntry, shortDay, storageProblem, useStore } from './store';
import { tarot } from './cards';
import { askAi } from './native';
import { NOTE_NAMES } from '../audio/notes';

export type SymbolText = { id: string; name: string; match: string[]; group: string; readings: string[]; ask: string };
export const symbols = symbolsJson as SymbolText[];
export const symbolOf = (id: string) => symbols.find((s) => s.id === id);

export const FEELINGS = ['calm', 'joy', 'wonder', 'love', 'relief', 'pride', 'curiosity', 'freedom', 'longing', 'nostalgia', 'confusion', 'unease', 'fear', 'panic', 'sadness', 'grief', 'anger', 'guilt', 'shame', 'loneliness'] as const;
const KIND: Record<Entry['kind'], { name: string; plural: string; bow: string }> = {
  dream: { name: 'Dream', plural: 'Dreams', bow: 'var(--kite)' },
  sync: { name: 'Coincidence', plural: 'Coincidences', bow: 'var(--turmeric)' },
  gratitude: { name: 'Something good', plural: 'Good things', bow: 'var(--leaf)' },
  number: { name: 'Number', plural: 'Numbers', bow: 'var(--turmeric)' },
  card: { name: 'Card', plural: 'Cards', bow: 'var(--ink)' },
  voice: { name: 'Voice', plural: 'Voice', bow: 'var(--leaf)' },
  note: { name: 'Note', plural: 'Notes', bow: 'var(--soft)' },
};
const titleOf = (e: Entry) => e.kind === 'card' && e.card ? `${tarot[e.card.id].name}${e.card.reversed ? ', reversed' : ''}`
  : e.kind === 'number' ? e.number ?? 'Number' : e.kind === 'voice' ? 'Your voice' : e.title || (e.text ?? '').split(/[.\n]/)[0].slice(0, 70) || KIND[e.kind].name;
const month = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

const nf = (x: number) => (x < 0.1 ? 'less than one in ten' : x < 1 ? 'less than one' : `about ${x < 10 ? x.toFixed(1).replace(/\.0$/, '') : Math.round(x)}`);
/** Says what was counted, out of how many, and what chance would give. */
export function findingText(f: Finding, verdict = true): string {
  const chance = ` Chance alone would give ${nf(f.expected)}.`;
  const end = verdict && f.strength === 'worth a look' ? ' That is hard to explain by chance, so it may be worth a look.' : '';
  switch (f.kind) {
    case 'card': return `${tarot[+f.label.replace(/\D/g, '')].name} came up ${f.count} times in your ${f.entries} cards.${chance}${end}`;
    case 'number': return `You noted ${f.label} ${f.count} times, out of ${f.entries} numbers. The more you look for a number, the more you see it.`;
    case 'symbol': return `${symbolOf(f.label)?.name ?? f.label} came back in ${f.count} of your ${f.entries} dreams.`;
    case 'feeling': return `You felt ${f.label} in ${f.count} of your ${f.entries} dreams.`;
    case 'word': return `You used the word "${f.label}" in ${f.count} of your ${f.entries} entries.`;
    case 'fullMoon': return `${f.count} of your ${f.entries} dreams fell within twelve hours of a full moon.${chance}${end}`;
    case 'weekday': { const [k, d] = f.label.split(' on '); return `${f.count} of your ${f.entries} ${KIND[k as Entry['kind']]?.plural.toLowerCase() ?? 'entries'} fall on a ${d}.${chance}${f.strength === 'worth a look' ? ' A habit can do that. Is there one?' : ''}`; }
    case 'pair': {
      const m = f.label.match(/^(card|number) (\S+) on the same day as (symbol|feeling) (.+) or the next day$/);
      if (!m) return `${f.label}: ${f.count} times.`;
      const what = m[1] === 'card' ? tarot[+m[2]].name : m[2];
      const dream = m[3] === 'symbol' ? `with ${(symbolOf(m[4])?.name ?? m[4]).toLowerCase()} in it` : `that felt like ${m[4]}`;
      return `${what} came on the day of a dream ${dream}, or the day after, ${f.count} of ${f.entries} times.${chance}${end}`;
    }
    default: return `${f.label}: ${f.count} times.`;
  }
}

export function Journal() {
  const { entries } = useStore();
  const [kind, setKind] = useState<'all' | Entry['kind']>('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(40);
  const have = (Object.keys(KIND) as Entry['kind'][]).filter((k) => entries.some((e) => e.kind === k));
  const k = q.trim().toLowerCase();
  const shown = useMemo(() => entries.filter((e) => (kind === 'all' || e.kind === kind) && (!k || [titleOf(e), e.title, e.text, e.number, ...(e.feelings ?? []), ...(e.symbols ?? [])].join(' ').toLowerCase().includes(k))), [entries, kind, k]);
  const today = isoDay().slice(5);
  const before = entries.filter((e) => e.at.slice(5, 10) === today && e.at.slice(0, 4) !== isoDay().slice(0, 4));
  let last = '';
  return (
    <main class="screen plain">
      <h1>Your string</h1>
      <p class="lead">{entries.length ? `${entries.length} ${entries.length === 1 ? 'thing' : 'things'} tied to it since ${shortDay(entries[entries.length - 1].at)}.` : 'Nothing is tied to it yet. Start with last night, even if it is one word.'}</p>
      {storageProblem && <p class="note warn gap" role="alert">{storageProblem}</p>}
      <div class="row gap2">
        <button class="btn" onClick={() => go('write/dream')}>Write a dream</button>
        <button class="btn calm" onClick={() => go('write/sync')}>A coincidence</button>
        <button class="btn calm" onClick={() => go('write/number')}>A number</button>
        <button class="btn calm" onClick={() => go('write/gratitude')}>Something good</button>
      </div>
      {entries.length > 0 && <>
        <button class="link" onClick={() => go('patterns')}>What keeps coming back</button>
        {entries.length > 6 && <label class="field" style={{ marginTop: '6px' }}>Find in your journal<input class="input" type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>}
        {have.length > 1 && <div class="gap"><Chips label="Show" all={[['all', 'All'] as const, ...have.map((h) => [h, KIND[h].plural] as const)]} value={kind} onPick={setKind} /></div>}
      </>}
      {before.length > 0 && !k && <section class="note gap2"><h3>On this day before</h3>{before.map((e) => <button key={e.id} class="link" onClick={() => go(`entry/${e.id}`)}>{e.at.slice(0, 4)}: {titleOf(e)}</button>)}</section>}
      <ol class="thread gap">
        {shown.slice(0, limit).map((e) => {
          const m = month(e.at), head = m !== last; last = m;
          return <li key={e.id} class="knot" style={{ '--bow': KIND[e.kind].bow, paddingTop: '22px' }}>
            {head && <h2 style={{ margin: '4px 0 14px' }}>{m}</h2>}
            <button class="item" style={{ padding: 0, alignItems: 'flex-start' }} onClick={() => go(`entry/${e.id}`)}>
              <span class="body"><b>{titleOf(e)}</b>{e.text && e.text !== titleOf(e) && <span class="cut soft">{e.text}</span>}
                {!!e.symbols?.length && <span class="small soft">{e.symbols.map((s) => symbolOf(s)?.name ?? s).join(', ')}</span>}</span>
              <span class="end">{shortDay(e.at)}</span>
            </button></li>;
        })}
      </ol>
      {entries.length > 0 && shown.length === 0 && <p class="lead">Nothing in your journal matches that. <button class="link" onClick={() => { setQ(''); setKind('all'); }}>Show everything</button></p>}
      {shown.length > limit && <button class="btn calm gap2" onClick={() => setLimit(limit + 60)}>Show older ones</button>}
    </main>
  );
}

const ASK: Record<string, { head: string; text: string; help?: string }> = {
  dream: { head: 'A dream', text: 'What happened?', help: 'Write it in the order it comes back. Bits and pieces are fine.' },
  sync: { head: 'A coincidence', text: 'What came together?', help: 'What you noticed, and what was on your mind just before.' },
  gratitude: { head: 'Something good', text: 'What was good?', help: 'Small counts: a cup of tea, a message, a quiet hour.' },
  number: { head: 'A number', text: 'Where was it?', help: 'And what were you thinking about?' },
  note: { head: 'A note', text: 'Your note' },
};
export function Write({ kind, id }: { kind?: string; id?: string }) {
  const old = id ? all.find((e) => e.id === id) : undefined;
  const k = (old?.kind ?? (kind && kind in ASK ? kind : 'note')) as Entry['kind'];
  const ask = ASK[k] ?? ASK.note;
  const draftKey = `draft.${k}`;
  const draft = old ? null : (() => { try { return JSON.parse(sessionStorage.getItem(draftKey) ?? 'null'); } catch { return null; } })();
  const [title, setTitle] = useState<string>(old?.title ?? draft?.title ?? '');
  const [text, setText] = useState<string>(old?.text ?? draft?.text ?? '');
  const [number, setNumber] = useState<string>(old?.number ?? '');
  const [date, setDate] = useState(old ? old.at.slice(0, 10) : isoDay());
  const [feel, setFeel] = useState<string[]>(old?.feelings ?? []);
  const [off, setOff] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const keepDraft = (t: string, x: string) => { if (!old) try { sessionStorage.setItem(draftKey, JSON.stringify({ title: t, text: x })); } catch { /* the draft is a comfort, not a need */ } };
  const found = useMemo(() => (k === 'dream' ? findSymbols(`${title}. ${text}`, symbols).map((h) => h.id) : []), [title, text, k]);
  const signs = found.filter((s) => !off.includes(s));
  const ready = k === 'number' ? /^\d{1,6}$/.test(number.replace(/[:\s]/g, '')) : text.trim().length > 0;

  const save = async () => {
    setBusy(true);
    const now = new Date();
    const at = old && old.at.slice(0, 10) === date ? old.at : date === isoDay(now) ? localIso(now) : `${date}T07:00:00${localIso(new Date(date + 'T07:00:00')).slice(19)}`;
    const e: Entry = { ...old, id: old?.id ?? newId(), kind: k, at, saved: old?.saved ?? localIso(now) };
    e.title = title.trim() || undefined; e.text = text.trim() || undefined;
    if (k === 'dream') { e.feelings = feel; e.symbols = signs; }
    if (k === 'number') e.number = number.replace(/[:\s]/g, '');
    try { await saveEntry(e); sessionStorage.removeItem(draftKey); toast(old ? 'Changed' : 'Tied to your string'); location.replace(`#entry/${e.id}`); } catch (x) { problem(x); setBusy(false); }
  };
  return (
    <main class="screen plain">
      <Back to="journal" />
      <h1>{ask.head}</h1>
      {k === 'number' && <label class="field">The number you saw<input class="input" inputMode="numeric" maxLength={8} placeholder="1111 or 11:11" value={number} onInput={(e) => setNumber(e.currentTarget.value)} /></label>}
      <label class="field">{ask.text}{ask.help && <span class="help">{ask.help}</span>}
        <textarea class={`input${k === 'dream' ? '' : ' short'}`} value={text} onInput={(e) => { setText(e.currentTarget.value); keepDraft(title, e.currentTarget.value); }} /></label>
      {k === 'dream' && <>
        <label class="field">A name for it<span class="help">You can leave this empty.</span><input class="input" maxLength={90} value={title} onInput={(e) => { setTitle(e.currentTarget.value); keepDraft(e.currentTarget.value, text); }} /></label>
        <p class="field" style={{ fontWeight: 600, marginTop: '22px' }}>How did it feel?</p>
        <div class="gap"><Chips label="Feelings" all={FEELINGS.map((f) => [f, f] as const)} value={feel as (typeof FEELINGS)[number][]} onPick={(f) => setFeel(feel.includes(f) ? feel.filter((x) => x !== f) : [...feel, f])} /></div>
        {found.length > 0 && <><p class="field" style={{ fontWeight: 600, marginTop: '22px' }}>Found in your words</p><p class="small soft">Tap one that does not belong.</p>
          <div class="gap"><Chips label="Symbols" all={found.map((s) => [s, symbolOf(s)?.name ?? s] as const)} value={signs} onPick={(s) => setOff(off.includes(s) ? off.filter((x) => x !== s) : [...off, s])} /></div></>}
      </>}
      <label class="field">When was it?<input class="input" type="date" max={isoDay()} value={date} onInput={(e) => e.currentTarget.value && setDate(e.currentTarget.value)} /></label>
      <button class="btn gap2" disabled={!ready || busy} onClick={save}>{old ? 'Save changes' : 'Tie it to the string'}</button>
    </main>
  );
}

export function EntryPage({ id }: { id: string }) {
  const { entries, settings } = useStore();
  const [reading, setReading] = useState('');
  const [state, setState] = useState<'idle' | 'consent' | 'wait'>('idle');
  const e = entries.find((x) => x.id === id);
  if (!e) return <main class="screen plain"><Back to="journal">Journal</Back><h1>This one is gone</h1><p class="lead">It was removed from your journal.</p></main>;
  const editable = ['dream', 'sync', 'gratitude', 'number', 'note'].includes(e.kind);
  const alike = e.symbols?.length ? entries.filter((x) => x.id !== e.id && x.kind === 'dream' && x.symbols?.some((s) => e.symbols!.includes(s))).slice(0, 5) : [];
  const sight = e.number ? (sightings as { n: string; text: string; fact: string }[]).find((s) => s.n === e.number) : undefined;
  const ai = settings.ai;
  const ask = async () => {
    setState('wait');
    try {
      const text = await askAi(ai!, 'You help a person reflect on their own dream. Offer two or three different possible readings in plain, warm words, under 220 words, then one open question. Never predict, diagnose or give medical advice. Say "might" and "could".', `Dream: ${e.title ?? ''}\n${e.text ?? ''}\nFeelings: ${(e.feelings ?? []).join(', ') || 'not noted'}`);
      setReading(text);
    } catch (x) { problem(x); }
    setState('idle');
  };
  return (
    <main class="screen plain">
      <Back to="journal">Journal</Back>
      <p class="soft">{KIND[e.kind].name}, {new Date(e.at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h1>{titleOf(e)}</h1>
      {e.kind === 'card' && e.card && <><img class="gap" src={`./cards/${e.card.id}.webp`} alt={tarot[e.card.id].picture} width="400" height="686" style={{ width: '170px', height: 'auto', borderRadius: '9px', transform: e.card.reversed ? 'rotate(180deg)' : undefined }} />
        <p class="lead">{e.title}</p><p class="read gap">{e.card.reversed ? tarot[e.card.id].reversed : tarot[e.card.id].upright}</p></>}
      {e.text && e.text !== titleOf(e) && e.text.split(/\n+/).map((p, i) => <p class="read gap" key={i}>{p}</p>)}
      {!!e.feelings?.length && <p class="gap"><b>Felt</b> {e.feelings.join(', ')}</p>}
      {sight && <section class="gap2"><p class="read">{sight.text}</p><p class="note small gap">{sight.fact}</p></section>}
      {e.voice && <VoiceBars share={e.voice} />}
      {!!e.symbols?.length && <section class="gap3"><h2>What was in it</h2>{e.symbols.map((s) => { const t = symbolOf(s); return t && <div class="gap2" key={s}><h3>{t.name}</h3><ul class="gap" style={{ display: 'grid', gap: '10px' }}>{t.readings.map((r) => <li class="read" key={r}>{r}</li>)}</ul><p class="ask">{t.ask}</p></div>; })}
        <p class="note small gap2">These are starting points from many traditions. What the thing means to you counts for more.</p></section>}
      {alike.length > 0 && <section class="gap3"><h2>Dreams that share something</h2><ul class="list gap">{alike.map((x) => <li key={x.id}><button class="item" onClick={() => go(`entry/${x.id}`)}><span class="body"><b>{titleOf(x)}</b><span class="small soft">{x.symbols!.filter((s) => e.symbols!.includes(s)).map((s) => symbolOf(s)?.name).join(', ')}</span></span><span class="end">{shortDay(x.at)}</span></button></li>)}</ul></section>}
      {e.kind === 'dream' && ai && <section class="gap3">
        {reading ? <><h2>From {new URL(ai.url).host}</h2>{reading.split(/\n+/).map((p, i) => <p class="read gap" key={i}>{p}</p>)}
          <button class="btn calm gap" onClick={() => saveEntry({ ...e, text: `${e.text ?? ''}\n\nA reading: ${reading}` }).then(() => { setReading(''); toast('Added to this dream'); }, problem)}>Add it to this dream</button></>
          : state === 'consent' ? <div class="note"><p>The words and feelings of this one dream go to {new URL(ai.url).host}. Nothing else is sent.</p><div class="row gap"><button class="btn" onClick={ask}>Send it</button><button class="btn calm" onClick={() => setState('idle')}>Keep it here</button></div></div>
            : <button class="btn line" disabled={state === 'wait'} onClick={() => setState('consent')}>{state === 'wait' ? 'Waiting for an answer' : 'Ask your AI service about it'}</button>}
      </section>}
      <div class="row gap3">
        {editable && <button class="btn line" onClick={() => go(`edit/${e.id}`)}>Change it</button>}
        <Sure ask="Remove it" yes="Remove for good" onYes={() => removeEntry(e.id).then(() => { toast('Removed'); go('journal'); }, problem)} />
      </div>
    </main>
  );
}

export function VoiceBars({ share }: { share: number[] }) {
  const top = Math.max(...share, 0.001);
  return <div class="notes gap2" role="img" aria-label={share.map((s, i) => `${NOTE_NAMES[i]} ${Math.round(s * 100)} percent`).join(', ')}>
    {share.map((s, i) => <div key={i} class={s < 0.01 ? 'miss' : ''}><i style={{ height: `${(s / top) * 82}%` }} />{NOTE_NAMES[i]}</div>)}</div>;
}

export function Patterns() {
  const { entries } = useStore();
  const found = useMemo(() => patterns(entries).filter((f) => f.kind !== 'anniversary'), [entries]);
  const strong = found.filter((f) => f.strength === 'worth a look');
  const plainCounts = found.filter((f) => f.strength !== 'worth a look' && !['pair', 'weekday', 'fullMoon'].includes(f.kind)).sort((a, b) => b.count - a.count);
  const rest = [...plainCounts.filter((f) => f.kind !== 'word').slice(0, 14), ...plainCounts.filter((f) => f.kind === 'word' && f.count >= 3).slice(0, 8)];
  return (
    <main class="screen plain">
      <Back to="journal">Journal</Back>
      <h1>What keeps coming back</h1>
      {entries.length < 5 ? <p class="lead">Write five things first. With fewer than that, anything can look like a pattern. You have {entries.length} so far.</p> : <>
        {strong.length > 0 ? <section class="gap2"><h2>Hard to explain by chance</h2><p class="lead">Worth a look, and maybe worth a page of its own.</p>{strong.slice(0, 8).map((f) => <p class="read gap" key={f.kind + f.label}>{findingText(f, false)}</p>)}</section>
          : <p class="lead">Nothing here is stronger than chance right now. That is the usual answer, and an honest one.</p>}
        {rest.length > 0 && <section class="gap3"><h2>Simply counted</h2><ul class="list gap">{rest.map((f) => <li key={f.kind + f.label} style={{ padding: '14px 0' }}>{findingText(f)}</li>)}</ul></section>}
      </>}
      <p class="note small gap2">How this works: the app compares each count with what an even, random spread would give, and is stricter the more things it checks at once. Even so, a pattern in a journal is a reason to think, never a forecast.</p>
      <button class="link" onClick={() => go('guide/coincidence')}>Read about coincidence and chance</button>
    </main>
  );
}
