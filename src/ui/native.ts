import { Capacitor, registerPlugin, CapacitorHttp } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';

export const onPhone = Capacitor.isNativePlatform();

/** Our own small Android service: keeps the sound alive when the screen goes off. */
const Keeper = registerPlugin<{ start(o: { title: string }): Promise<void>; stop(): Promise<void>; addListener(e: 'stop', f: () => void): Promise<unknown> }>('SoundKeeper');
export const keepPlaying = (title: string) => { if (onPhone) Keeper.start({ title }).catch(() => {}); };
export const letGo = () => { if (onPhone) Keeper.stop().catch(() => {}); };
export const onStopTapped = (f: () => void) => { if (onPhone) Keeper.addListener('stop', f).catch(() => {}); };

const Frame = registerPlugin<{ paint(o: { color: string }): Promise<void> }>('Frame');
/** Colour behind the status bar, and dark or light signs on it. */
export function frame(color: string, darkSigns: boolean) {
  if (!onPhone) return;
  Frame.paint({ color }).catch(() => {});
  StatusBar.setStyle({ style: darkSigns ? Style.Light : Style.Dark }).catch(() => {});
}

const toBase64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] ?? '');
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

/** Phone: writes the file and opens the share sheet, so the person picks where it goes. Browser: a normal download. */
export async function giveFile(name: string, data: Blob | string, title: string) {
  if (!onPhone) {
    const u = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'text/plain' }) : data);
    const a = Object.assign(document.createElement('a'), { href: u, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 60_000);
    return;
  }
  const at = { path: name, directory: Directory.Cache };
  if (typeof data === 'string') await Filesystem.writeFile({ ...at, data, encoding: Encoding.UTF8 });
  else {
    const step = 3 * 512 * 1024; // divisible by 3, so the base64 pieces join without padding
    await Filesystem.writeFile({ ...at, data: await toBase64(data.slice(0, step)) });
    for (let i = step; i < data.size; i += step) await Filesystem.appendFile({ ...at, data: await toBase64(data.slice(i, i + step)) });
  }
  const { uri } = await Filesystem.getUri(at);
  try { await Share.share({ title, files: [uri] }); } catch (e) { if (!/cancel/i.test(String(e))) throw e; }
}

export async function setReminder(time: string | null): Promise<boolean> {
  if (!onPhone) return false;
  await LocalNotifications.cancel({ notifications: [{ id: 1 }] }).catch(() => {});
  if (!time) return true;
  if ((await LocalNotifications.requestPermissions()).display !== 'granted') return false;
  const [hour, minute] = time.split(':').map(Number);
  await LocalNotifications.schedule({
    notifications: [{ id: 1, title: 'Muktakash', body: 'Did you dream? Write one line before it goes.', schedule: { on: { hour, minute }, allowWhileIdle: true } }],
  });
  return true;
}

/** Only used when the person has entered their own AI service. Speaks the common "chat completions" format. */
export async function askAi(service: { url: string; key: string; model: string }, system: string, user: string): Promise<string> {
  const url = service.url.replace(/\/+$/, '') + '/chat/completions';
  const data = { model: service.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (service.key) headers.Authorization = 'Bearer ' + service.key;
  let status = 0;
  let body: any = null;
  if (onPhone) {
    const r = await CapacitorHttp.post({ url, headers, data, connectTimeout: 20000, readTimeout: 90000 });
    status = r.status; body = r.data;
  } else {
    const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(data) });
    status = r.status; body = await r.json().catch(() => null);
  }
  const text = body?.choices?.[0]?.message?.content;
  if (status === 401 || status === 403) throw new Error('The service did not accept the key. Check it under You, Settings.');
  if (status === 429) throw new Error('The service says you have reached its limit. Try again later.');
  if (status >= 400 || typeof text !== 'string') throw new Error(`The service gave no reading (answer ${status || 'none'}). Check its address and model name.`);
  return text.trim();
}
