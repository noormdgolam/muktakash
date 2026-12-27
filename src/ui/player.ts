import { useEffect, useState } from 'preact/hooks';
import { playAmbient } from '../audio/ambient';
import { ToneMixer, type ToneLayer } from '../audio/tones';
import { keepPlaying, letGo, onStopTapped } from './native';
import { toast } from './bits';

/** One thing sounds at a time: a piece (with tones laid over it), a set of tones, or a radio station. */
export type Playing = { kind: 'piece' | 'tones' | 'radio'; id: string; title: string; until: number | null; state: 'starting' | 'on' };
let now: Playing | null = null;
let ctx: AudioContext | null = null;
let piece: { stop(s?: number): void } | null = null;
let mixer: ToneMixer | null = null;
let radio: HTMLAudioElement | null = null;
let timer = 0;
const seen = new Set<() => void>();
const tell = () => seen.forEach((f) => f());
export let layers: ToneLayer[] = [];

export function usePlayer() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); seen.add(f); return () => { seen.delete(f); }; }, []);
  return { now, layers };
}
async function context() {
  if (!ctx || ctx.state === 'closed') ctx = new AudioContext({ latencyHint: 'playback' });
  if (ctx.state !== 'running') await ctx.resume();
  return ctx;
}
export function stop(fade = 1) {
  clearInterval(timer);
  piece?.stop(fade); piece = null;
  const m = mixer; mixer = null; layers = [];
  if (m) m.fadeOut(fade);
  if (radio) { radio.pause(); radio.removeAttribute('src'); radio.load(); radio = null; }
  now = null;
  letGo(); tell();
}
onStopTapped(() => stop());

function begin(p: Omit<Playing, 'until' | 'state'>, minutes: number | null, state: Playing['state'] = 'on') {
  now = { ...p, until: minutes ? Date.now() + minutes * 60_000 : null, state };
  clearInterval(timer);
  timer = window.setInterval(() => { if (now?.until && Date.now() >= now.until) stop(8); else tell(); }, 1000);
  keepPlaying(p.title); tell();
}
export const setTimer = (minutes: number | null) => { if (now) { now = { ...now, until: minutes ? Date.now() + minutes * 60_000 : null }; tell(); } };

export async function playPiece(id: number, title: string, minutes: number | null) {
  stop(0.4);
  const c = await context();
  piece = playAmbient(c, id);
  begin({ kind: 'piece', id: String(id), title }, minutes);
}
export async function addTone(l: ToneLayer, title: string, minutes: number | null = null) {
  if (layers.length >= 12) { toast('Twelve tones at once is the most. Remove one first.'); return; }
  if (now?.kind === 'radio') stop(0.3);
  const c = await context();
  if (!mixer) mixer = new ToneMixer(c);
  mixer.add(l); layers = [...layers, l];
  if (!now) begin({ kind: 'tones', id: 'tones', title }, minutes); else tell();
}
export function changeTone(id: string, part: Partial<Omit<ToneLayer, 'id'>>) {
  layers = layers.map((l) => (l.id === id ? { ...l, ...part } : l));
  mixer?.update(id, part); tell();
}
export function removeTone(id: string) {
  mixer?.remove(id); layers = layers.filter((l) => l.id !== id);
  if (!layers.length && now?.kind === 'tones') stop(0.3); else tell();
}
export function playRadio(id: string, title: string, url: string) {
  stop(0.3);
  const a = new Audio(url);
  radio = a;
  begin({ kind: 'radio', id, title }, null, 'starting');
  a.onplaying = () => { if (now?.id === id) { now = { ...now, state: 'on' }; tell(); } };
  const fail = () => { if (radio === a) { stop(0); toast(navigator.onLine ? 'That station does not answer. Try another one.' : 'Radio needs the internet. The pieces and tones work without it.'); } };
  a.onerror = fail;
  a.play().catch(fail);
}
export const left = (until: number) => { const s = Math.max(0, Math.round((until - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
