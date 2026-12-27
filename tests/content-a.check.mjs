import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const contentDir = path.join(rootDir, 'src', 'content');

const errors = [];

function fail(msg) {
  errors.push(msg);
}

function wordCount(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function firstFourWords(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\w\s'-]/g, '')
    .split(/\s+/)
    .slice(0, 4)
    .join(' ');
}

// Names of other products that must not appear: FOREIGN_NAMES="Some App,Other App" node tests/content-a.check.mjs
const BANNED_NAMES = (process.env.FOREIGN_NAMES ?? '').split(',').filter(Boolean).map((n) => new RegExp(`\\b${n.trim()}\\b`, 'i'));

const BANNED_PHRASES = [
  /\bthe universe is telling you\b/i,
  /\bremember that\b/i,
  /\bit is important to\b/i,
];

const EMOJI_RE = /\p{Extended_Pictographic}/u;

function checkTextRules(label, text, fileOpenings) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    fail(`${label}: expected non-empty string`);
    return;
  }
  if (text.includes('\u2014')) {
    fail(`${label}: contains banned em dash`);
  }
  if (text.includes('\u2013')) {
    fail(`${label}: contains en dash`);
  }
  if (text.includes('!')) {
    fail(`${label}: contains banned exclamation mark`);
  }
  if (EMOJI_RE.test(text)) {
    fail(`${label}: contains banned emoji`);
  }
  for (const re of BANNED_NAMES) {
    if (re.test(text)) {
      fail(`${label}: contains banned name matching ${re}`);
    }
  }
  for (const re of BANNED_PHRASES) {
    if (re.test(text)) {
      fail(`${label}: contains banned phrase matching ${re}`);
    }
  }
  if (fileOpenings && wordCount(text) >= 4) {
    const key = firstFourWords(text);
    const list = fileOpenings.get(key) ?? [];
    list.push(label);
    fileOpenings.set(key, list);
  }
}

function checkWordsRange(label, text, min, max, fileOpenings) {
  checkTextRules(label, text, fileOpenings);
  const count = wordCount(text);
  if (count < min || count > max) {
    fail(`${label}: word count ${count} outside [${min}, ${max}]`);
  }
}

function checkWordArray(label, arr, expectedLen) {
  if (!Array.isArray(arr) || arr.length !== expectedLen) {
    fail(`${label}: expected array of length ${expectedLen}`);
    return;
  }
  for (let i = 0; i < arr.length; i++) {
    const w = arr[i];
    if (typeof w !== 'string' || w.trim().length === 0 || /\s/.test(w.trim())) {
      fail(`${label}[${i}]: expected single word, got ${JSON.stringify(w)}`);
    } else {
      checkTextRules(`${label}[${i}]`, w, null);
    }
  }
}

function checkOpenings(fileName, fileOpenings) {
  for (const [opening, labels] of fileOpenings.entries()) {
    if (labels.length > 3) {
      fail(
        `${fileName}: opening "${opening}" repeated ${labels.length} times (>3): ${labels.join(', ')}`
      );
    }
  }
}

function readJson(fileName) {
  const filePath = path.join(contentDir, fileName);
  if (!fs.existsSync(filePath)) {
    fail(`${fileName}: file missing at ${filePath}`);
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  if (raw.includes('\t')) {
    fail(`${fileName}: contains tabs instead of 2-space indent`);
  }
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^( +)/);
    if (match && match[1].length % 2 !== 0) {
      fail(`${fileName}:${i + 1}: indentation is not a multiple of 2 spaces`);
      break;
    }
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    fail(`${fileName}: invalid JSON (${err.message})`);
    return null;
  }
}

// 1. tarot.json
{
  const data = readJson('tarot.json');
  if (Array.isArray(data)) {
    if (data.length !== 78) {
      fail(`tarot.json: expected 78 cards, got ${data.length}`);
    }
    const expectedMajors = [
      'The Fool',
      'The Magician',
      'The High Priestess',
      'The Empress',
      'The Emperor',
      'The Hierophant',
      'The Lovers',
      'The Chariot',
      'Strength',
      'The Hermit',
      'Wheel of Fortune',
      'Justice',
      'The Hanged Man',
      'Death',
      'Temperance',
      'The Devil',
      'The Tower',
      'The Star',
      'The Moon',
      'The Sun',
      'Judgement',
      'The World',
    ];
    const ranks = [
      'Ace',
      'Two',
      'Three',
      'Four',
      'Five',
      'Six',
      'Seven',
      'Eight',
      'Nine',
      'Ten',
      'Page',
      'Knight',
      'Queen',
      'King',
    ];
    const suits = ['wands', 'cups', 'swords', 'pentacles'];
    const openings = new Map();

    for (let i = 0; i < data.length; i++) {
      const card = data[i];
      const label = `tarot.json[${i}]`;
      if (!card || typeof card !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      if (card.id !== i) {
        fail(`${label}: expected id ${i}, got ${card.id}`);
      }
      if (i < 22) {
        if (card.suit !== null) {
          fail(`${label}: major arcana should have suit null`);
        }
        if (card.name !== expectedMajors[i]) {
          fail(`${label}: expected major "${expectedMajors[i]}", got "${card.name}"`);
        }
      } else {
        const suitIdx = Math.floor((i - 22) / 14);
        const rankIdx = (i - 22) % 14;
        const expectedSuit = suits[suitIdx];
        const capSuit = expectedSuit[0].toUpperCase() + expectedSuit.slice(1);
        const expectedName = `${ranks[rankIdx]} of ${capSuit}`;
        if (card.suit !== expectedSuit) {
          fail(`${label}: expected suit "${expectedSuit}", got "${card.suit}"`);
        }
        if (card.name !== expectedName) {
          fail(`${label}: expected name "${expectedName}", got "${card.name}"`);
        }
      }
      checkTextRules(`${label}.name`, card.name, null);
      checkWordArray(`${label}.keywords`, card.keywords, 3);
      checkWordsRange(`${label}.upright`, card.upright, 45, 70, openings);
      checkWordsRange(`${label}.reversed`, card.reversed, 35, 55, openings);
      checkTextRules(`${label}.question`, card.question, openings);
      if (typeof card.question === 'string' && !card.question.trim().endsWith('?')) {
        fail(`${label}.question: should end with '?'`);
      }
      checkTextRules(`${label}.picture`, card.picture, openings);
      if (typeof card.picture === 'string') {
        const p = card.picture.trim();
        if (!p.endsWith('.')) {
          fail(`${label}.picture: should end with '.'`);
        }
        const sentences = p.split(/[.!?]+\s+/).filter(Boolean);
        if (sentences.length !== 1) {
          fail(`${label}.picture: expected 1 sentence, found ${sentences.length}`);
        }
      }
    }
    checkOpenings('tarot.json', openings);
  } else if (data !== null) {
    fail('tarot.json: expected array');
  }
}

// 2. signs.json
{
  const data = readJson('signs.json');
  const expectedSigns = [
    ['Aries', 'Fire', 'Cardinal', 'Mars'],
    ['Taurus', 'Earth', 'Fixed', 'Venus'],
    ['Gemini', 'Air', 'Mutable', 'Mercury'],
    ['Cancer', 'Water', 'Cardinal', 'Moon'],
    ['Leo', 'Fire', 'Fixed', 'Sun'],
    ['Virgo', 'Earth', 'Mutable', 'Mercury'],
    ['Libra', 'Air', 'Cardinal', 'Venus'],
    ['Scorpio', 'Water', 'Fixed', 'Mars'],
    ['Sagittarius', 'Fire', 'Mutable', 'Jupiter'],
    ['Capricorn', 'Earth', 'Cardinal', 'Saturn'],
    ['Aquarius', 'Air', 'Fixed', 'Saturn'],
    ['Pisces', 'Water', 'Mutable', 'Jupiter'],
  ];
  if (Array.isArray(data)) {
    if (data.length !== 12) {
      fail(`signs.json: expected 12 signs, got ${data.length}`);
    }
    const openings = new Map();
    for (let i = 0; i < data.length; i++) {
      const s = data[i];
      const label = `signs.json[${i}]`;
      if (!s || typeof s !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      const [name, element, mode, ruler] = expectedSigns[i] ?? [];
      if (s.name !== name) fail(`${label}: expected name "${name}", got "${s.name}"`);
      if (s.element !== element) fail(`${label}: expected element "${element}", got "${s.element}"`);
      if (s.mode !== mode) fail(`${label}: expected mode "${mode}", got "${s.mode}"`);
      if (s.ruler !== ruler) fail(`${label}: expected ruler "${ruler}", got "${s.ruler}"`);
      checkWordsRange(`${label}.sun`, s.sun, 45, 60, openings);
      checkWordsRange(`${label}.moon`, s.moon, 45, 60, openings);
      checkWordsRange(`${label}.rising`, s.rising, 45, 60, openings);
      checkWordArray(`${label}.keywords`, s.keywords, 3);
    }
    checkOpenings('signs.json', openings);
  } else if (data !== null) {
    fail('signs.json: expected array');
  }
}

// 3a. planets.json
{
  const data = readJson('planets.json');
  const expectedBodies = [
    'Sun',
    'Moon',
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn',
    'Uranus',
    'Neptune',
    'Pluto',
  ];
  if (Array.isArray(data)) {
    if (data.length !== 10) {
      fail(`planets.json: expected 10 bodies, got ${data.length}`);
    }
    const openings = new Map();
    for (let i = 0; i < data.length; i++) {
      const p = data[i];
      const label = `planets.json[${i}]`;
      if (!p || typeof p !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      if (p.body !== expectedBodies[i]) {
        fail(`${label}: expected body "${expectedBodies[i]}", got "${p.body}"`);
      }
      checkWordsRange(`${label}.theme`, p.theme, 12, 20, openings);
      checkWordsRange(`${label}.transit`, p.transit, 20, 30, openings);
      if (p.body === 'Sun' || p.body === 'Moon') {
        if (p.retro !== null) {
          fail(`${label}.retro: expected null for ${p.body}`);
        }
      } else {
        checkWordsRange(`${label}.retro`, p.retro, 25, 40, openings);
        if (typeof p.retro === 'string') {
          if (!/optical/i.test(p.retro) || !/earth/i.test(p.retro)) {
            fail(`${label}.retro: must mention optical effect seen from Earth`);
          }
        }
      }
    }
    checkOpenings('planets.json', openings);
  } else if (data !== null) {
    fail('planets.json: expected array');
  }
}

// 3b. houses.json
{
  const data = readJson('houses.json');
  if (Array.isArray(data)) {
    if (data.length !== 12) {
      fail(`houses.json: expected 12 houses, got ${data.length}`);
    }
    const openings = new Map();
    for (let i = 0; i < data.length; i++) {
      const h = data[i];
      const label = `houses.json[${i}]`;
      if (!h || typeof h !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      if (h.house !== i + 1) {
        fail(`${label}: expected house ${i + 1}, got ${h.house}`);
      }
      checkTextRules(`${label}.area`, h.area, null);
      checkWordsRange(`${label}.text`, h.text, 20, 30, openings);
    }
    checkOpenings('houses.json', openings);
  } else if (data !== null) {
    fail('houses.json: expected array');
  }
}

// 3c. aspects.json
{
  const data = readJson('aspects.json');
  const expectedAspects = [
    ['conjunction', 0],
    ['sextile', 60],
    ['square', 90],
    ['trine', 120],
    ['opposition', 180],
  ];
  if (Array.isArray(data)) {
    if (data.length !== 5) {
      fail(`aspects.json: expected 5 aspects, got ${data.length}`);
    }
    const openings = new Map();
    for (let i = 0; i < data.length; i++) {
      const a = data[i];
      const label = `aspects.json[${i}]`;
      if (!a || typeof a !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      const [type, angle] = expectedAspects[i] ?? [];
      if (a.type !== type) fail(`${label}: expected type "${type}", got "${a.type}"`);
      if (a.angle !== angle) fail(`${label}: expected angle ${angle}, got ${a.angle}`);
      checkWordsRange(`${label}.text`, a.text, 20, 30, openings);
    }
    checkOpenings('aspects.json', openings);
  } else if (data !== null) {
    fail('aspects.json: expected array');
  }
}

// 3d. phases.json
{
  const data = readJson('phases.json');
  const expectedPhases = [
    'New Moon',
    'Waxing Crescent',
    'First Quarter',
    'Waxing Gibbous',
    'Full Moon',
    'Waning Gibbous',
    'Last Quarter',
    'Waning Crescent',
  ];
  if (Array.isArray(data)) {
    if (data.length !== 8) {
      fail(`phases.json: expected 8 phases, got ${data.length}`);
    }
    const openings = new Map();
    for (let i = 0; i < data.length; i++) {
      const ph = data[i];
      const label = `phases.json[${i}]`;
      if (!ph || typeof ph !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      if (ph.name !== expectedPhases[i]) {
        fail(`${label}: expected name "${expectedPhases[i]}", got "${ph.name}"`);
      }
      checkWordsRange(`${label}.text`, ph.text, 35, 50, openings);
      checkTextRules(`${label}.prompt`, ph.prompt, openings);
      if (typeof ph.prompt === 'string' && !ph.prompt.trim().endsWith('?')) {
        fail(`${label}.prompt: should end with '?'`);
      }
    }
    checkOpenings('phases.json', openings);
  } else if (data !== null) {
    fail('phases.json: expected array');
  }
}

// 4. numbers.json
{
  const data = readJson('numbers.json');
  const expectedKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '11', '22', '33'];
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const openings = new Map();
    if (!data.path || typeof data.path !== 'object') {
      fail('numbers.json: missing path object');
    } else {
      const keys = Object.keys(data.path);
      if (keys.length !== 12 || expectedKeys.some((k) => !(k in data.path))) {
        fail(`numbers.json.path: expected keys ${expectedKeys.join(',')}`);
      }
      for (const k of expectedKeys) {
        const entry = data.path[k];
        if (!entry || typeof entry !== 'object') {
          fail(`numbers.json.path.${k}: expected object`);
          continue;
        }
        checkTextRules(`numbers.json.path.${k}.title`, entry.title, null);
        checkWordsRange(`numbers.json.path.${k}.text`, entry.text, 50, 70, openings);
      }
    }
    if (!data.day || typeof data.day !== 'object') {
      fail('numbers.json: missing day object');
    } else {
      const keys = Object.keys(data.day);
      if (keys.length !== 12 || expectedKeys.some((k) => !(k in data.day))) {
        fail(`numbers.json.day: expected keys ${expectedKeys.join(',')}`);
      }
      for (const k of expectedKeys) {
        checkWordsRange(`numbers.json.day.${k}`, data.day[k], 30, 45, openings);
      }
    }
    checkOpenings('numbers.json', openings);
  } else if (data !== null) {
    fail('numbers.json: expected object');
  }
}

// 5. sightings.json
{
  const data = readJson('sightings.json');
  const requiredSightings = [
    '000',
    '111',
    '222',
    '333',
    '444',
    '555',
    '666',
    '777',
    '888',
    '999',
    '1111',
    '1212',
    '1234',
    '123',
    '321',
    '1010',
    '2222',
    '3333',
    '4444',
    '5555',
    '6666',
    '7777',
    '8888',
    '9999',
    '911',
    '1221',
    '2112',
    '369',
    '144',
  ];
  for (let h = 1; h <= 23; h++) {
    const hh = String(h).padStart(2, '0');
    requiredSightings.push(`${hh}${hh}`);
  }
  if (Array.isArray(data)) {
    if (data.length !== 60) {
      fail(`sightings.json: expected 60 sightings, got ${data.length}`);
    }
    const seen = new Set();
    const openings = new Map();
    for (let i = 0; i < data.length; i++) {
      const s = data[i];
      const label = `sightings.json[${i}]`;
      if (!s || typeof s !== 'object') {
        fail(`${label}: expected object`);
        continue;
      }
      if (typeof s.n !== 'string' || s.n.trim().length === 0) {
        fail(`${label}.n: expected non-empty string`);
      } else if (seen.has(s.n)) {
        fail(`${label}.n: duplicate sighting "${s.n}"`);
      } else {
        seen.add(s.n);
      }
      checkWordArray(`${label}.words`, s.words, 3);
      checkWordsRange(`${label}.text`, s.text, 35, 55, openings);
      checkTextRules(`${label}.fact`, s.fact, null);
    }
    for (const req of requiredSightings) {
      if (!seen.has(req)) {
        fail(`sightings.json: missing required sighting "${req}"`);
      }
    }
    checkOpenings('sightings.json', openings);
  } else if (data !== null) {
    fail('sightings.json: expected array');
  }
}

if (errors.length > 0) {
  console.error(`FAIL: ${errors.length} issue(s) found:\n` + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
} else {
  console.log('PASS: All 8 content files passed counts, schemas, word limits, openings, and clean-room/tone checks.');
}
