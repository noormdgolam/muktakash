import { useEffect, useState } from 'preact/hooks';
import type { Entry } from '../core/types';

export type City = { name: string; region: string; lat: number; lon: number; tz: string };
export type Settings = {
  name: string;
  theme: 'sky' | 'day' | 'night';
  birth: null | { date: string; time: string | null; place: City | null };
  place: City | null;
  reminder: string | null;
  seed: string;
  started: boolean;
  ai: null | { url: string; key: string; model: string };
};

const KEY = 'muktakash.settings';
const fresh = (): Settings => ({
  name: '', theme: 'sky', birth: null, place: null, reminder: null,
  seed: Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''),
  started: false, ai: null,
});

export let settings: Settings = fresh();
export let entries: Entry[] = [];
export let storageProblem = '';
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** Redraws the component whenever settings or entries change. */
export function useStore() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return { settings, entries };
}

export function saveSettings(part: Partial<Settings>) {
  settings = { ...settings, ...part };
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { storageProblem = 'Your phone has no room left, so settings were not saved.'; }
  changed();
}

let handle: IDBDatabase | null = null;
function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('muktakash', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('entries', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    if (!handle) return no(new Error('The journal could not be opened.'));
    const t = handle.transaction('entries', mode);
    const r = f(t.objectStore('entries'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => no(t.error ?? new Error('The journal could not be saved.'));
  });
}
const byTime = (a: Entry, b: Entry) => Date.parse(b.at) - Date.parse(a.at) || Date.parse(b.saved) - Date.parse(a.saved);

export async function boot() {
  guessPlace();
  try {
    const s = localStorage.getItem(KEY);
    if (s) settings = { ...settings, ...JSON.parse(s) };
    else localStorage.setItem(KEY, JSON.stringify(settings));
  } catch { /* first start, or storage switched off: the fresh settings stay */ }
  try {
    handle = await open();
    entries = ((await run('readonly', (s) => s.getAll())) as Entry[]).sort(byTime);
    navigator.storage?.persist?.().catch(() => {});
  } catch { storageProblem = 'The journal could not be opened on this phone. New entries will not be kept.'; }
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function saveEntry(e: Entry) {
  await run('readwrite', (s) => s.put(e));
  entries = [e, ...entries.filter((x) => x.id !== e.id)].sort(byTime);
  changed();
}
export async function removeEntry(id: string) {
  await run('readwrite', (s) => s.delete(id));
  entries = entries.filter((x) => x.id !== id);
  changed();
}

const KINDS = ['dream', 'sync', 'gratitude', 'card', 'number', 'voice', 'note'];
/** Everything the person wrote, as one readable file. The login for an AI service never goes in. */
export const backupText = () => JSON.stringify({ app: 'muktakash', version: 1, settings: { ...settings, ai: null }, entries }, null, 2);

export async function restore(text: string): Promise<number> {
  let d: { app?: string; entries?: Entry[]; settings?: Partial<Settings> };
  try { d = JSON.parse(text); } catch { throw new Error('This file is not a Muktakash backup.'); }
  if (d?.app !== 'muktakash' || !Array.isArray(d.entries)) throw new Error('This file is not a Muktakash backup.');
  const good = d.entries.filter((e) => e && typeof e.id === 'string' && KINDS.includes(e.kind) && !isNaN(Date.parse(e.at)));
  for (const e of good) await run('readwrite', (s) => s.put({ ...e, saved: e.saved ?? e.at }));
  entries = ((await run('readonly', (s) => s.getAll())) as Entry[]).sort(byTime);
  const { ai: _ai, seed, ...rest } = d.settings ?? {};
  saveSettings({ ...rest, ...(seed ? { seed } : {}), started: true });
  return good.length;
}
export async function eraseAll() {
  await run('readwrite', (s) => s.clear());
  entries = [];
  localStorage.removeItem(KEY);
  settings = fresh();
  saveSettings({});
}

/* ---- days and places ---- */
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The moment with the phone's own clock and offset, so a dream at 5 in the morning stays on its own day. */
export function localIso(d = new Date()) {
  const o = -d.getTimezoneOffset(), p = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  return `${isoDay(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${o < 0 ? '-' : '+'}${p(o / 60)}:${p(o % 60)}`;
}
export const longDay = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};

let cityList: City[] | null = null;
export async function cities(): Promise<City[]> {
  if (cityList) return cityList;
  const r = await fetch('./cities.json');
  const d = (await r.json()) as { zones: string[]; regions: string[]; rows: [string, number, number, number, number][] };
  cityList = d.rows.map(([name, reg, lat, lon, z]) => ({ name, region: d.regions[reg], lat, lon, tz: d.zones[z] }));
  return cityList;
}
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export async function findCity(q: string): Promise<City[]> {
  const k = plain(q.trim());
  if (k.length < 2) return [];
  const all = await cities();
  const a: City[] = [], b: City[] = [];
  for (const c of all) {
    const n = plain(c.name);
    if (n.startsWith(k)) a.push(c); else if (n.includes(k) || plain(c.name + ', ' + c.region).includes(k)) b.push(c);
    if (a.length >= 12) break;
  }
  return [...a, ...b].slice(0, 12);
}
/** Whose sky to show: the town the person chose, else the largest one in the phone's time zone (no location permission needed), else the equator. */
let guess: City | null = null;
export const here = (): City => settings.place ?? guess ?? { name: 'the equator', region: '', lat: 0, lon: -new Date().getTimezoneOffset() / 4, tz: 'UTC' };
async function guessPlace() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try { guess = (await cities()).find((c) => c.tz === tz) ?? null; changed(); } catch { /* the equator will do */ }
}
