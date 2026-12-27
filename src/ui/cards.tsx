import { useState } from 'preact/hooks';
import { cryptoRng, spread } from '../core/draw';
import type { Card } from '../core/types';
import tarotJson from '../content/tarot.json';
import { Back, Chips, go, problem, toast } from './bits';
import { localIso, newId, saveEntry, shortDay, useStore } from './store';

export type TarotText = { id: number; name: string; suit: string | null; keywords: string[]; upright: string; reversed: string; question: string; picture: string };
export const tarot = tarotJson as TarotText[];

/** The back is ours: rows of small paper kites. */
const BackArt = () => (
  <svg viewBox="0 0 100 171" width="100%" height="100%" aria-hidden="true" preserveAspectRatio="none">
    <rect width="100" height="171" fill="#17394a" />
    <defs><pattern id="kites" width="25" height="28.500" patternUnits="userSpaceOnUse"><path d="M12.500 5 19 12.500 12.500 24 6 12.500Z" fill="#8fc3d6" opacity=".9" /><path d="M12.500 5 19 12.500H6Z" fill="#f2b21b" /></pattern></defs>
    <rect x="0" y="0" width="100" height="171" fill="url(#kites)" /><rect x="3" y="3" width="94" height="165" fill="none" stroke="#eaf2f2" stroke-width="1.500" />
  </svg>
);

export function CardFace({ card, up, onTurn, label }: { card: Card; up: boolean; onTurn?: () => void; label?: string }) {
  const t = tarot[card.id];
  const [broken, setBroken] = useState(false);
  return (
    <button class={`card${up ? ' up' : ''}`} onClick={onTurn} aria-label={up ? `${t.name}${card.reversed ? ', reversed' : ''}. Read about this card` : `Turn ${label ?? 'the card'}`}>
      <span class="turn">
        <span class="face"><BackArt /></span>
        <span class={`face front${card.reversed ? ' rev' : ''}`}>{up && (broken ? <span class="small" style={{ color: '#14262f', padding: '12px', display: 'block' }}>{t.name}</span> : <img src={`./cards/${card.id}.webp`} alt="" onError={() => setBroken(true)} />)}</span>
      </span>
    </button>
  );
}

const SPREADS = {
  '1': { name: 'One card', places: ['Your card'] },
  '3': { name: 'Three cards', places: ['Behind you', 'With you now', 'In front of you'] },
  '5': { name: 'Five cards', places: ['Where you stand', 'What helps', 'What holds back', 'What you may miss', 'One next step'] },
} as const;
type SpreadKey = keyof typeof SPREADS;

export function Cards() {
  const { entries } = useStore();
  const [kind, setKind] = useState<SpreadKey>('3');
  const [ask, setAsk] = useState('');
  const [hand, setHand] = useState<Card[] | null>(null);
  const [up, setUp] = useState<number[]>([]);
  const [kept, setKept] = useState(false);
  const places = SPREADS[kind].places;
  const deal = () => { setHand(spread(places.length, cryptoRng)); setUp([]); setKept(false); };
  const keep = async () => {
    const at = localIso(), base = newId();
    try {
      for (const [i, c] of hand!.entries()) await saveEntry({ id: `${base}-${i}`, kind: 'card', at, saved: at, title: places[i], text: ask.trim() || undefined, card: c });
      setKept(true); toast('Kept in your journal');
    } catch (e) { problem(e); }
  };
  const past = entries.filter((e) => e.kind === 'card').slice(0, 5);
  return (
    <main class="screen plain">
      <h1>Cards</h1>
      <p class="lead">Seventy-eight pictures to think with. The draw is random, and the thinking is yours.</p>
      <div class="gap2"><Chips label="How many cards" all={Object.entries(SPREADS).map(([k, s]) => [k as SpreadKey, s.name] as const)} value={kind} onPick={(k) => { setKind(k); setHand(null); }} /></div>
      <label class="field">Is there a question?<span class="help">Open questions work best: "What am I not seeing about this move?"</span>
        <textarea class="input short" rows={2} maxLength={300} value={ask} onInput={(e) => setAsk(e.currentTarget.value)} /></label>
      <button class="btn gap" onClick={deal}>{hand ? 'Shuffle and deal again' : 'Shuffle and deal'}</button>

      {hand && <section class="gap2" aria-live="polite">
        <div class="spread">{hand.map((c, i) => <CardFace key={c.id} card={c} up={up.includes(i)} label={places[i].toLowerCase()} onTurn={() => (up.includes(i) ? go(`card/${c.id}`) : setUp([...up, i]))} />)}</div>
        {up.length < hand.length && <p class="small soft gap">Tap a card to turn it.</p>}
        {hand.map((c, i) => up.includes(i) && (
          <div class="gap2" key={c.id}><h2>{places[i]}: {tarot[c.id].name}{c.reversed ? ', reversed' : ''}</h2>
            <p class="read gap">{c.reversed ? tarot[c.id].reversed : tarot[c.id].upright}</p><p class="ask">{tarot[c.id].question}</p></div>
        ))}
        {up.length === hand.length && <button class="btn calm gap2" disabled={kept} onClick={keep}>{kept ? 'Kept' : 'Keep this reading'}</button>}
      </section>}

      {past.length > 0 && <><h2 class="gap3">Lately on your table</h2>
        <ul class="list gap">{past.map((e) => <li key={e.id}><button class="item" onClick={() => go(`entry/${e.id}`)}><span class="body"><b>{tarot[e.card!.id].name}{e.card!.reversed ? ', reversed' : ''}</b><span class="small soft">{e.title}</span></span><span class="end">{shortDay(e.at)}</span></button></li>)}</ul></>}
      <button class="btn line gap2" onClick={() => go('deck')}>Look through the deck</button>
    </main>
  );
}

const SUITS = [['all', 'All'], ['major', 'Major'], ['wands', 'Wands'], ['cups', 'Cups'], ['swords', 'Swords'], ['pentacles', 'Pentacles']] as const;
export function Deck() {
  const [suit, setSuit] = useState<(typeof SUITS)[number][0]>('major');
  const shown = tarot.filter((t) => suit === 'all' || (suit === 'major' ? !t.suit : t.suit === suit));
  return (
    <main class="screen plain">
      <Back to="cards">Cards</Back>
      <h1>The deck</h1>
      <p class="lead">Drawn by Pamela Colman Smith in 1909. The pictures now belong to everyone.</p>
      <div class="gap2"><Chips label="Part of the deck" all={SUITS} value={suit} onPick={setSuit} /></div>
      <ul class="gap2" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '18px 12px' }}>
        {shown.map((t) => <li key={t.id}><button onClick={() => go(`card/${t.id}`)} style={{ border: 0, padding: 0, background: 'none', width: '100%', cursor: 'pointer', textAlign: 'left' }}>
          <img src={`./cards/${t.id}.webp`} alt="" loading="lazy" width="400" height="686" style={{ borderRadius: '7px', height: 'auto', width: '100%' }} /><span class="small" style={{ display: 'block', marginTop: '6px', fontWeight: 560 }}>{t.name}</span></button></li>)}
      </ul>
    </main>
  );
}

export function CardPage({ id }: { id: number }) {
  const { entries } = useStore();
  const t = tarot[id];
  if (!t) return <main class="screen plain"><Back to="deck">The deck</Back><h1>No such card</h1></main>;
  const times = entries.filter((e) => e.card?.id === id);
  return (
    <main class="screen plain">
      <Back to="deck" />
      <h1>{t.name}</h1><p class="lead">{t.keywords.join(', ')}</p>
      <img class="gap" src={`./cards/${id}.webp`} alt={t.picture} width="400" height="686" style={{ width: '230px', height: 'auto', borderRadius: '11px' }} />
      <h2 class="gap2">In the picture</h2><p class="read gap">{t.picture}</p>
      <h2 class="gap2">Upright</h2><p class="read gap">{t.upright}</p>
      <h2 class="gap2">Reversed</h2><p class="read gap">{t.reversed}</p>
      <p class="ask">{t.question}</p>
      {times.length > 0 && <p class="note gap2">You have drawn it {times.length === 1 ? 'once' : `${times.length} times`}, last on {shortDay(times[0].at)}.</p>}
    </main>
  );
}
