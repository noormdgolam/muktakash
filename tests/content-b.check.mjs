import { readFileSync } from 'node:fs';

// Names of other products that must not appear: FOREIGN_NAMES="Some App,Other App" node tests/content-b.check.mjs
const foreign = (process.env.FOREIGN_NAMES ?? '').split(',').map((n) => n.trim()).filter(Boolean);
const banned = foreign.length ? new RegExp(`\\b(?:${foreign.join('|')})\\b`, 'iu') : /(?!)/;
const forbidden = /[!—\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u20E3]/u;
const errors = [];
function check(ok, path, message) {
  if (!ok) errors.push(`${path}: ${message}`);
}

function list(value, path, min, max = min) {
  if (!Array.isArray(value)) {
    errors.push(`${path}: expected an array`);
    return [];
  }
  check(value.length >= min && value.length <= max, path,
    `expected ${min === max ? min : min + '-' + max} items, found ${value.length}`);
  return value;
}

function scan(value, path) {
  if (typeof value === 'string') {
    check(!forbidden.test(value), path, 'em dash, emoji or exclamation mark');
    check(!banned.test(value), path, 'banned name');
    check(!/\b(?:remember that|it is important to)\b/i.test(value), path, 'filler phrase');
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) scan(child, path + '.' + key);
  }
}

const words = s => s.trim().split(/\s+/u).filter(Boolean);
const normalized = s => s.trim().toLowerCase().replaceAll('’', "'").replace(/\s+/gu, ' ');
function string(value, path) {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(path + ': expected nonempty text');
    return '';
  }
  check(value === value.trim(), path, 'extra whitespace');
  return value;
}

function countWords(s, path, min, max) {
  const n = words(s).length;
  check(n >= min && n <= max, path, `expected ${min}-${max} words, found ${n}`);
}

function file(name, size, validate) {
  const data = JSON.parse(readFileSync(new URL('../src/content/' + name + '.json', import.meta.url), 'utf8'));
  scan(data, name);
  const starts = new Map();
  const texts = new Set();
  const ids = new Set();
  function prose(value, path, min, max) {
    const s = string(value, path);
    if (min) countWords(s, path, min, max);
    const key = normalized(s);
    check(!texts.has(key), path, 'duplicate text');
    texts.add(key);
    const tokens = key.match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu) || [];
    if (tokens.length >= 4) {
      const opening = tokens.slice(0, 4).join(' ');
      starts.set(opening, (starts.get(opening) || 0) + 1);
      check(starts.get(opening) <= 3, path, 'repeated opening ' + opening);
    }
    return s;
  }
  for (const [i, row] of list(data, name, size).entries()) {
    const path = `${name}[${i}]`;
    if (name !== 'affirmations') {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        errors.push(path + ': expected an object');
        continue;
      }
      if (name === 'pieces') {
        check(Number.isInteger(row.id) && row.id >= 1 && row.id <= 9, path, 'invalid piece id');
      } else {
        check(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(string(row.id, path + '.id')), path, 'invalid id');
      }
      check(!ids.has(row.id), path, 'duplicate id ' + row.id);
      ids.add(row.id);
      if (name !== 'guides') string(row.name, path + '.name');
    }
    validate(row, path, prose);
  }
  return ids;
}

file('affirmations', 200, (value, path, prose) => {
  const s = prose(value, path, 6, 18);
  check(/\b(?:I|me|my|mine|myself)\b/i.test(s), path, 'expected first person');
  check(!/\bI am a magnet|\bI['’]m a magnet/i.test(s), path, 'magnet affirmation');
});

const groups = new Set('nature animal people place object action body event'.split(' '));
const matches = new Map();
const symbolIds = file('symbols', 180, (row, path, prose) => {
  check(groups.has(row.group), path, 'invalid symbol group');
  list(row.match, path + '.match', 2, 8).forEach((value, i) => {
    const p = path + '.match.' + i;
    const term = normalized(string(value, p));
    check(term === value && /^\p{Ll}+(?:[ '-]\p{Ll}+)*$/u.test(term), p, 'expected lowercase words');
    check(!matches.has(term), p, `match "${term}" already used by ${matches.get(term)}`);
    matches.set(term, row.id);
  });
  list(row.readings, path + '.readings', 2, 3).forEach((s, i) => {
    prose(s, path + '.readings.' + i, 12, 22);
  });
  const ask = prose(row.ask, path + '.ask');
  check(/^[^?]+\?$/u.test(ask), path, 'expected one question');
});
const required = 'water sea flood flying falling teeth being-chased house unknown-room school exam late baby death snake dog cat bird fire bridge train car phone door key money mirror stairs lost naked ex mother father grandparent stranger wedding mosque church temple rain moon sun stars kite boat river forest mountain food blood weapon';
for (const id of required.split(' ')) {
  check(symbolIds.has(id), 'symbols', 'missing ' + id);
  check(matches.get(id.replaceAll('-', ' ')) === id, 'symbols', 'missing primary match for ' + id);
}

const tones = [174, 285, 396, 417, 528, 639, 741, 852, 963];
const expected = {
  solfeggio: Object.fromEntries(tones.map(hz => ['solfeggio-' + hz, hz])),
  schumann: { 'schumann-1': 7.83, 'schumann-2': 14.3, 'schumann-3': 20.8, 'schumann-4': 27.3, 'schumann-5': 33.8 },
  brainwave: { delta: [0.5, 4], theta: [4, 8], alpha: [8, 13], beta: [13, 30], gamma: [30, 100] },
  planet: { 'earth-day': 194.18, 'earth-year': 136.1, 'synodic-moon': 210.42, mercury: 141.27,
    venus: 221.23, mars: 144.72, jupiter: 183.58, saturn: 147.85, uranus: 207.36, neptune: 211.44, pluto: 140.25 },
  history: { a440: 440, a432: 432, a435: 435, a415: 415, rife: 0 }
};
file('frequencies', 35, (row, path, prose) => {
  const { group, id, hz, band } = row;
  const ref = typeof group === 'string' && Object.hasOwn(expected, group) ? expected[group] : {};
  check(Object.hasOwn(ref, id), path, 'invalid frequency group or id');
  check(Number.isFinite(hz), path, 'invalid frequency');
  if (group === 'brainwave') {
    const [lo, hi] = list(band, path + '.band', 2);
    check(lo === ref[id]?.[0] && hi === ref[id]?.[1] && lo <= hz && hz <= hi, path, 'invalid EEG band or example');
  } else {
    check(band === null && hz === ref[id], path, 'wrong hz or band');
  }
  if (id === 'rife') check(row.name === 'Rife', path, 'expected Rife');
  prose(row.said, path + '.said', 20, 35);
  prose(row.known, path + '.known', 25, 45);
});

const unused = new Set(tones);
file('pieces', 9, (row, path, prose) => {
  check(unused.delete(row.tone), path, 'invalid or repeated tone');
  prose(row.text, path + '.text', 20, 30);
});

const guideIds = file('guides', 12, (row, path, prose) => {
  prose(row.title, path + '.title');
  const paragraphs = list(row.body, path + '.body', 3, 6).map((s, i) => prose(s, path + '.body.' + i));
  countWords(paragraphs.join(' '), path + '.body', 220, 320);
});
for (const id of 'remembering-dreams dream-journal tarot pamela-colman-smith sun-moon-rising precession master-numbers frequency-illusion coincidence concert-pitch voice-notes journal-privacy'.split(' ')) {
  check(guideIds.has(id), 'guides', 'missing ' + id);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Passed: 200 affirmations, 180 symbols, 35 frequencies, 9 pieces, 12 guides.');
}
