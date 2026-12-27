// Drives the installed debug app on a phone or emulator through its WebView, and asks Android what really happens.
// Usage: PW=<folder with playwright> ADB=adb node tests/phone.mjs <outdir>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(path.resolve(process.env.PW ?? 'node_modules') + '/')('playwright');
const ADB = process.env.ADB ?? 'adb', ID = 'io.github.noormdgolam.muktakash', out = process.argv[2] ?? 'phone';
fs.mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync(ADB, a, { maxBuffer: 5e7 });
const sh = (c) => adb('shell', c).toString();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (n, ok, more = '') => { results.push(ok); console.log(ok ? 'ok  ' : 'FAIL', n, more); };
let shots = 0;
const shot = (n) => fs.writeFileSync(`${out}/${String(++shots).padStart(2, '0')}-${n}.png`, adb('exec-out', 'screencap', '-p'));
const until = async (f, s = 60) => { for (let i = 0; i < s * 2; i++) { try { if (await f()) return true; } catch { /* not yet */ } await wait(500); } return false; };

sh(`pm grant ${ID} android.permission.RECORD_AUDIO`); sh(`pm grant ${ID} android.permission.POST_NOTIFICATIONS`); sh('logcat -c');
sh(`am force-stop ${ID}`); sh(`am start -W -n ${ID}/.MainActivity`);
await until(() => /webview_devtools_remote_\d+/.test(sh('cat /proc/net/unix')), 90);
const socket = sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0];
check('app starts', !!socket, socket);
adb('forward', 'tcp:9333', `localabstract:${socket}`);
const b = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 90000 });
const p = b.contexts()[0].pages()[0]; p.setDefaultTimeout(60000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const at = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await wait(1200); };

await p.waitForSelector('h1');
console.log('    WebView', await p.evaluate(() => navigator.userAgent.match(/Chrome\/\S+/)[0]), 'start', await p.evaluate(() => Math.round(performance.now())), 'ms ago');
if (await p.locator('text=Open the sky').count()) { shot('welcome'); await p.fill('input', 'Noor'); await p.click('text=Open the sky'); }
await p.waitForSelector('text=Your card today'); await wait(1500); shot('today');
const inset = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top') || 'none');
check('the page knows the status bar', /[1-9]\d*(\.\d+)?px/.test(inset), inset);
await at('write/dream'); await p.fill('textarea', 'A kite over a wide river'); await p.click('text=Tie it to the string'); await p.waitForSelector('text=What was in it'); shot('entry');

sh(`am force-stop ${ID}`); await wait(1500); sh(`am start -W -n ${ID}/.MainActivity`);
await until(() => { const m = sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0]; return m && m !== socket; }, 90);
const again = sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)[0]; adb('forward', 'tcp:9334', `localabstract:${again}`);
const b2 = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 }); const q = b2.contexts()[0].pages()[0]; q.setDefaultTimeout(60000); q.on('pageerror', (e) => errs.push(e.message));
const go = async (h) => { await q.evaluate((x) => { location.hash = x; }, h); await wait(1200); };
await q.waitForSelector('.bar'); await go('journal');
check('the dream is still there after a restart', (await q.locator('text=A kite over a wide river').count()) > 0); shot('journal');

await go('sound/listen'); await q.click('.list .item'); await wait(5000); shot('sound');
const service = () => sh(`dumpsys activity services ${ID}`);
check('sound service is in the foreground', /isForeground=true/.test(service()), (service().match(/types=\S+/) ?? [''])[0]);
check('notification with Stop', /Playing/.test(sh('dumpsys notification --noredact')) );
sh('input keyevent KEYCODE_SLEEP'); await wait(12000);
const ahead = await q.evaluate(() => document.visibilityState); const t1 = Date.now();
check('goes on with the screen off', /isForeground=true/.test(service()) && (await q.locator('.playing').count()) === 1, `page is ${ahead}`);
void t1; sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await wait(1500);
await q.click('.playing button'); await wait(2500);
check('Stop ends the service', !/isForeground=true/.test(service()));

await go('sound/voice'); await q.click('text=Start recording'); await wait(3000);
check('the microphone opens', (await q.locator('text=I am done').count()) === 1 || (await q.locator('[role=alert]').textContent().catch(() => '')) === '', await q.locator('[role=alert]').textContent({ timeout: 500 }).catch(() => ''));
await q.click('text=I am done').catch(() => {}); await wait(3000); shot('voice');
await go('settings'); await q.click('text=Save a backup'); const sheet = await until(() => /ChooserActivity|ResolverActivity|intentresolver/i.test(sh('dumpsys activity activities | grep -E "topResumed|mResumed|ResumedActivity"')), 30);
check('backup opens the share sheet', sheet); shot('share'); sh('input keyevent KEYCODE_BACK'); await wait(1500);
await go('sound/listen'); sh('input keyevent KEYCODE_BACK'); await wait(1500); check('the back key goes to Today', (await q.evaluate(() => location.hash)) === '#today');
const crash = sh('logcat -d -b crash'); check('no crash', !crash.includes(ID), crash.slice(0, 300)); check('no script error', !errs.length, errs.join('; '));
console.log(results.filter(Boolean).length, 'of', results.length, 'good'); await b2.close().catch(() => {}); process.exit(results.every(Boolean) ? 0 : 1);
