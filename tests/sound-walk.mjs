// Real Chromium, real sound: retunes a known file, listens to a known voice, plays a piece and a tone.
// Usage: PW=<folder with playwright> DIST=dist node tests/sound-walk.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';

const { chromium } = createRequire(path.resolve(process.env.PW ?? 'node_modules') + '/')('playwright');
const root = process.env.DIST ?? 'dist';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-'));
function wav(name, seconds, f, rate = 44100) {
  const n = rate * seconds, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(f(i / rate) * 32000), 44 + i * 2);
  const p = path.join(tmp, name); fs.writeFileSync(p, b); return p;
}
const s = (hz, t) => Math.sin(2 * Math.PI * hz * t);
const music = wav('tune.wav', 60, (t) => 0.5 * s(440, t) + 0.2 * s(660, t));
const voice = wav('voice.wav', 30, (t) => { const f = t % 10 < 7 ? 220 : 146.83; return 0.4 * s(f, t) + 0.2 * s(2 * f, t) + 0.1 * s(3 * f, t); }); // A for 70 %, D for 30 %

const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const u = q.url.split('?')[0]; fs.readFile(path.join(root, u === '/' ? 'index.html' : u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(u)] ?? 'text/html' }); r.end(b); }); }).listen(0);
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${voice}`, '--autoplay-policy=no-user-gesture-required'] });
const results = [];
const check = (name, ok, more = '') => { results.push(ok); console.log(ok ? 'ok  ' : 'FAIL', name, more); };
async function open(hash) {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
  const p = await cx.newPage(); p.on('pageerror', (e) => check('no script error', false, e.message));
  await p.addInitScript(() => {
    localStorage.setItem('muktakash.settings', JSON.stringify({ started: true, name: '' }));
    // taps whatever goes to the loudspeaker
    const real = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...a) { if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) { const an = this.context.createAnalyser(); an.fftSize = 8192; real.call(this, an); (window.taps ??= []).push(an); } return real.call(this, to, ...a); };
  });
  await p.goto(`http://localhost:${server.address().port}/#${hash}`); return p;
}
const loud = (p) => p.evaluate(() => Math.max(0, ...(window.taps ?? []).map((a) => { const b = new Float32Array(a.fftSize); a.getFloatTimeDomainData(b); return Math.sqrt(b.reduce((x, y) => x + y * y, 0) / b.length); })));

await Promise.all([
  (async () => {
    const p = await open('sound/retune'); const t0 = Date.now();
    await p.setInputFiles('input[type=file]', music);
    await p.waitForSelector('text=Save or share', { timeout: 50000 }); const took = (Date.now() - t0) / 1000;
    const r = await p.evaluate(async () => {
      const src = document.querySelectorAll('audio')[1].src; const blob = await (await fetch(src)).blob();
      const a = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer()); const d = a.getChannelData(0), at = 20 * a.sampleRate, n = 131072;
      const power = (f) => { let x = 0, y = 0; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), z = (2 * Math.PI * f * i) / a.sampleRate; x += d[at + i] * w * Math.cos(z); y += d[at + i] * w * Math.sin(z); } return x * x + y * y; };
      let best = 0, top = 0; for (let f = 425; f < 446; f += 0.02) { const v = power(f); if (v > top) { top = v; best = f; } }
      return { hz: best, seconds: a.duration, type: blob.type, size: blob.size };
    });
    check('retune 440 -> 432', Math.abs(1200 * Math.log2(r.hz / 432)) < 1, `${r.hz.toFixed(2)} Hz`); check('same length', Math.abs(r.seconds - 60) < 0.1, `${r.seconds.toFixed(3)} s of 60, ${r.type}, ${Math.round(r.size / 1024)} KB, done in ${took.toFixed(1)} s`);
  })(),
  (async () => {
    const p = await open('sound/voice'); await p.click('text=Start recording'); await p.waitForTimeout(11000); await p.click('text=I am done');
    await p.waitForSelector('.notes', { timeout: 20000 }); const label = await p.getAttribute('.notes', 'aria-label'); const h = await p.textContent('h2');
    const share = Object.fromEntries(label.split(', ').map((x) => { const m = x.match(/^(\S+) (\d+)/); return [m[1], +m[2]]; }));
    check('voice: A then D', h === 'Mostly A' && share.A > 55 && share.D > 10 && share.A + share.D > 95, `${h}; A ${share.A} %, D ${share.D} %`);
    await p.click('text="Keep it"'); await p.waitForSelector('text=Tied to your string'); check('voice kept', true);
  })(),
  (async () => {
    const p = await open('sound/listen'); await p.click('.list .item'); await p.waitForTimeout(6000); const a = await loud(p); check('a piece sounds', a > 0.005, `level ${a.toFixed(3)}`);
    await p.click('text="528"'); await p.waitForTimeout(800); check('a tone lies over it', (await p.locator('input[type=range]').count()) === 1);
    await p.evaluate(() => { location.hash = 'journal'; }); await p.waitForTimeout(1500); check('goes on while reading', (await loud(p)) > 0.003); await p.click('text=Stop'); await p.waitForTimeout(2500); const z = await loud(p); check('Stop is silence', z < 0.0005, `level ${z.toFixed(5)}`);
  })(),
  (async () => {
    const p = await open('sound/tones'); await p.fill('input[type=number]', '432'); await p.click('text=Add this tone'); await p.waitForTimeout(1200);
    const hz = await p.evaluate(() => { const a = window.taps.at(-1), b = new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(b); return (b.indexOf(Math.max(...b)) * a.context.sampleRate) / a.fftSize; });
    check('432 Hz tone', Math.abs(hz - 432) < 6, `peak at ${hz.toFixed(0)} Hz`); await p.click('text="Two ears"'); await p.waitForTimeout(600); check('two-ear beat', (await p.locator('text=between your ears').count()) === 1);
  })(),
]);
await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true });
process.exit(results.every(Boolean) ? 0 : 1);
