// Walks through the built app in real Chromium at phone size and takes a picture of every screen.
// Usage: PW=<folder with playwright> DIST=dist node tests/walk.mjs <outdir> [day|night]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const { chromium } = createRequire(path.resolve(process.env.PW ?? 'node_modules') + '/')('playwright');
const out = process.argv[2] ?? 'walk';
const night = process.argv[3] === 'night';
const width = +(process.env.WIDTH ?? 390);
fs.mkdirSync(out, { recursive: true });
const root = process.env.DIST ?? 'dist';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const name = decodeURIComponent(q.url.split('?')[0]);
  fs.readFile(path.join(root, name === '/' ? 'index.html' : name), (e, b) => {
    if (e) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(name)] ?? 'text/html' }); r.end(b);
  });
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const cx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1.5, locale: 'en-US', timezoneId: 'Asia/Dhaka', permissions: ['microphone'], hasTouch: true, isMobile: true });
const p = await cx.newPage();
const bad = [];
p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
p.on('pageerror', (e) => bad.push('PAGE ' + e.message));
p.on('requestfailed', (q) => bad.push('REQUEST ' + q.url()));
await p.clock.install({ time: new Date(night ? '2026-12-27T20:30:00+06:00' : '2026-12-27T10:15:00+06:00') });

let n = 0;
const shot = async (name, full = true) => {
  await p.waitForTimeout(250);
  const w = await p.evaluate(() => document.documentElement.scrollWidth);
  if (w > width) bad.push(`TOO WIDE ${name} ${w}`);
  const small = await p.evaluate(() => [...document.querySelectorAll('button, a[href], input:not([type=file])')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 34; }).map((e) => e.textContent.slice(0, 30)));
  if (small.length) bad.push(`SMALL TARGET ${name}: ${small.join(' | ')}`);
  await p.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage: full });
};
const at = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(150); };

await p.goto(base);
await p.waitForSelector('h1');
await shot('welcome');
await p.fill('input', 'Noor');
await p.click('text=Open the sky');
await p.waitForTimeout(500);
await p.click('.card');
await p.waitForTimeout(1200);
await shot('today');

await at('birth');
await p.fill('input[type=date]', '1990-05-15');
await p.fill('input[type=time]', '08:20');
await p.fill('input[type=text]', 'Dhak');
await p.waitForSelector('.options button');
await p.click('.options button');
await p.click('text="Save"');
await p.waitForTimeout(300);
await shot('you');
await at('chart'); await shot('chart');
await at('year'); await shot('year');

await at('write/dream');
await p.fill('textarea', 'I was flying a kite over a wide river. A bird came close, then the string broke and I was falling into the water.');
await p.click('text="freedom"');
await shot('write');
await p.click('text=Tie it to the string');
await p.waitForTimeout(400);
await shot('entry');
await at('write/number');
await p.fill('input[inputmode=numeric]', '11:11');
await p.fill('textarea', 'On the oven clock');
await p.click('text=Tie it to the string');
await p.waitForTimeout(300);
await shot('number');

await at('cards');
await p.click('text=Shuffle and deal');
for (const c of await p.$$('.card')) { await c.click(); await p.waitForTimeout(800); }
await shot('spread');
await at('deck'); await shot('deck', false);
await at('card/9'); await shot('hermit');
await at('journal'); await shot('journal');
// a full journal comes in through the restore button, so that is tested too
const many = Array.from({ length: 48 }, (_, i) => {
  const day = (n) => new Date(Date.UTC(2026, 5, 1 + i * 4 + n, 1)).toISOString();
  const [text, symbols, feelings] = [['Water came up to the door and my mother laughed', ['water', 'door', 'mother'], ['calm']], ['The train was late and I had lost the key', ['train', 'key'], ['panic']], ['A bird showed me an unknown room', ['bird'], ['wonder']], ['We ate on the roof of the old house', ['house', 'food'], ['joy']]][i % 4];
  return [{ id: `d${i}`, kind: 'dream', at: day(0), saved: day(0), text, symbols, feelings }, ...(i % 4 ? [] : [{ id: `n${i}`, kind: 'number', at: day(1), saved: day(1), number: '1111', text: 'On a receipt' }]), { id: `c${i}`, kind: 'card', at: day(2), saved: day(2), title: 'Card of the day', card: { id: i % 6 ? (i * 7) % 78 : 9, reversed: i % 3 === 0 } }];
}).flat();
await at('settings');
await p.setInputFiles('input[type=file]', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'muktakash', version: 1, settings: {}, entries: many })) });
await p.waitForSelector(`text=${many.length} entries are back`);
await at('journal'); await shot('journal-full');
await at('patterns'); await shot('patterns');
const strong = await p.evaluate(() => { const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === 'Hard to explain by chance'); return h ? h.parentElement.textContent : ''; });
if (!strong.includes('1111 came on the day of a dream with water in it')) bad.push('The planted pattern (1111 after water) was not found: ' + strong.slice(0, 200));
if (/train|bird|key/.test(strong)) bad.push('A pattern that was not planted was called strong: ' + strong);
await at('today'); await shot('today-full');
await at('sound/listen');
await p.click('.list .item');
await p.waitForTimeout(500);
await shot('listen');
for (const s of ['tones', 'retune', 'voice']) { await at(`sound/${s}`); await shot(s); }
await at('sky'); await shot('sky');
await at('library'); await shot('library');
await at('library/symbols'); await shot('symbols', false);
await at('settings'); await shot('settings');

console.log(n, 'screens at', width, 'px; problems:', bad.length ? '\n' + [...new Set(bad)].join('\n') : 'none');
await browser.close();
server.close();
process.exit(bad.length ? 1 : 0);
