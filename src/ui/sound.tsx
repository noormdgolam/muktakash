import { useEffect, useRef, useState } from 'preact/hooks';
import type { ToneLayer } from '../audio/tones';
import { analyseVoice } from '../audio/voice';
import { encodeWav, retune } from '../audio/retune';
import { NOTE_NAMES, freqToPitchClass } from '../audio/notes';
import piecesJson from '../content/pieces.json';
import freqJson from '../content/frequencies.json';
import { Back, Chips, go, icon, problem, toast } from './bits';
import { localIso, newId, saveEntry, shortDay, useStore } from './store';
import { addTone, changeTone, layers as liveLayers, left, playPiece, playRadio, removeTone, setTimer, stop, usePlayer } from './player';
import { VoiceBars } from './journal';
import { giveFile } from './native';

type Freq = { id: string; group: string; name: string; hz: number; band: [number, number] | null; said: string; known: string };
const freqs = freqJson as Freq[];
const pieces = piecesJson as { id: number; name: string; tone: number; text: string }[];
const SOLFEGGIO = [174, 285, 396, 417, 528, 639, 741, 852, 963];
const TIMES = [['0', 'No end'], ['5', '5 min'], ['10', '10 min'], ['20', '20 min'], ['60', '1 hour']] as const;
const PARTS = [['listen', 'Listen'], ['tones', 'Tones'], ['voice', 'Voice'], ['retune', 'Retune'], ['radio', 'Radio']] as const;
type Part = (typeof PARTS)[number][0];

export function Sound({ part }: { part: string }) {
  const p = (PARTS.some(([k]) => k === part) ? part : 'listen') as Part;
  return (
    <main class="screen plain">
      <h1>Sound</h1>
      <div class="gap"><Chips label="Part of sound" all={PARTS} value={p} onPick={(k) => location.replace(`#sound/${k}`)} /></div>
      <div class="gap2">{p === 'listen' ? <Listen /> : p === 'tones' ? <Tones /> : p === 'voice' ? <Voice /> : p === 'retune' ? <Retune /> : <Radio />}</div>
    </main>
  );
}

function Listen() {
  const { now, layers } = usePlayer();
  const [mins, setMins] = useState<(typeof TIMES)[number][0]>('0');
  const minutes = +mins || null;
  const on = now?.kind === 'piece' ? pieces.find((p) => String(p.id) === now.id) : undefined;
  return (
    <>
      <p class="lead" style={{ marginTop: 0 }}>Nine pieces your phone plays live, tuned to A = 432 Hz. They are made as you listen, so they never end and need no internet.</p>
      <div class="gap2"><Chips label="Stop after" all={TIMES} value={mins} onPick={(m) => { setMins(m); if (now?.kind === 'piece') setTimer(+m || null); }} /></div>
      <ul class="list gap">
        {pieces.map((p) => { const live = on?.id === p.id; return (
          <li key={p.id}><button class="item" aria-pressed={live} onClick={() => (live ? stop(2) : playPiece(p.id, p.name, minutes).catch(problem))}>
            <span style={{ width: '26px', color: 'var(--kite)' }}>{live ? icon.stop : icon.play}</span>
            <span class="body"><b>{p.name}</b><span class="soft">{p.text}</span></span><span class="end">{p.tone} Hz</span></button>
            {live && <div style={{ padding: '0 0 22px 40px' }}>
              <h3>Lay tones over it</h3><p class="small soft">The {p.tone} Hz tone is already inside this piece.</p>
              <div class="gap"><Chips label="Extra tones" all={SOLFEGGIO.filter((h) => h !== p.tone).map((h) => [`s${h}`, `${h}`] as const)} value={layers.map((l) => l.id)}
                onPick={(id) => (liveLayers.some((l) => l.id === id) ? removeTone(id) : addTone({ id, hz: +id.slice(1), wave: 'sine', gain: 0.05, mode: 'pure', beatHz: 0 }, p.name).catch(problem))} /></div>
              {layers.map((l) => <label key={l.id} class="small" style={{ display: 'block', marginTop: '10px' }}>{l.hz} Hz, how loud<input type="range" min="0" max="0.25" step="0.005" value={l.gain} onInput={(e) => changeTone(l.id, { gain: +e.currentTarget.value })} /></label>)}
            </div>}
          </li>); })}
      </ul>
    </>
  );
}

const WAVES = [['sine', 'Soft'], ['triangle', 'Warm'], ['square', 'Hollow'], ['sawtooth', 'Bright']] as const;
const MODES = [['pure', 'Steady'], ['pulse', 'Pulsing'], ['binaural', 'Two ears']] as const;
function Tones() {
  const { layers, now } = usePlayer();
  const mine = now?.kind === 'piece' ? [] : layers;
  const [hz, setHz] = useState('432');
  const add = (l: Omit<ToneLayer, 'id'>, name: string) => { if (now?.kind === 'piece') stop(0.4); addTone({ id: newId(), ...l }, name).catch(problem); };
  const value = Number(hz);
  const ok = value >= 20 && value <= 16000;
  return (
    <>
      <p class="lead" style={{ marginTop: 0 }}>Build your own sound from up to twelve tones. Start quietly. Stop if it feels unpleasant.</p>
      <label class="field">Frequency in Hz<span class="help">From 20 to 16000.</span><input class="input" type="number" inputMode="decimal" min="20" max="16000" step="any" value={hz} onInput={(e) => setHz(e.currentTarget.value)} /></label>
      {ok && <p class="small soft gap">Nearest note: {NOTE_NAMES[freqToPitchClass(value).pc]}, {centsText(freqToPitchClass(value).cents)} when A is 440.</p>}
      <button class="btn gap" disabled={!ok} onClick={() => add({ hz: value, wave: 'sine', gain: 0.12, mode: 'pure', beatHz: 6 }, 'Your tones')}>Add this tone</button>
      {mine.map((l) => (
        <section class="gap2" key={l.id} style={{ borderTop: '1px solid var(--line)', paddingTop: '18px' }}>
          <div class="row" style={{ justifyContent: 'space-between' }}><h2>{+l.hz.toFixed(2)} Hz</h2><button class="link" onClick={() => removeTone(l.id)}>Remove</button></div>
          <input aria-label="Change the frequency" type="range" min={Math.log2(20)} max={Math.log2(4000)} step="0.001" value={Math.log2(l.hz)} onInput={(e) => changeTone(l.id, { hz: +(2 ** +e.currentTarget.value).toFixed(1) })} />
          <label class="small">How loud<input type="range" min="0" max="0.4" step="0.005" value={l.gain} onInput={(e) => changeTone(l.id, { gain: +e.currentTarget.value })} /></label>
          <Chips label="Colour of the tone" all={WAVES} value={l.wave as 'sine'} onPick={(wave) => { const n = { ...l, wave, gain: Math.min(l.gain, wave === 'sine' ? 0.4 : 0.08) }; removeTone(l.id); addTone(n, 'Your tones').catch(problem); }} />
          <div class="gap"><Chips label="How it moves" all={MODES} value={l.mode} onPick={(mode) => { const n = { ...l, mode, beatHz: l.beatHz || 6 }; removeTone(l.id); addTone(n, 'Your tones').catch(problem); }} /></div>
          {l.mode !== 'pure' && <label class="small gap" style={{ display: 'block' }}>{l.mode === 'binaural' ? `${l.beatHz} Hz between your ears. Needs headphones.` : `${l.beatHz} pulses a second`}<input type="range" min="0.5" max="40" step="0.5" value={l.beatHz} onInput={(e) => changeTone(l.id, { beatHz: +e.currentTarget.value })} /></label>}
        </section>
      ))}
      <h2 class="gap3">Known frequencies</h2>
      <p class="lead">What people say about each one, and what is really known.</p>
      <FreqList onPlay={(f) => add(f.hz < 40 ? { hz: 200, wave: 'sine', gain: 0.12, mode: 'binaural', beatHz: f.hz } : { hz: f.hz, wave: 'sine', gain: 0.12, mode: 'pure', beatHz: 6 }, f.name)} />
    </>
  );
}

const centsText = (c: number) => (Math.abs(c) < 1 ? 'exactly' : `${Math.round(Math.abs(c))} cents ${c < 0 ? 'below' : 'above'} it`);
const GROUPS = [['solfeggio', 'Solfeggio'], ['schumann', 'Schumann'], ['brainwave', 'Brain rhythms'], ['planet', 'Planets'], ['history', 'Tuning and history']] as const;
function FreqList({ onPlay }: { onPlay: (f: Freq) => void }) {
  const [g, setG] = useState<(typeof GROUPS)[number][0]>('solfeggio');
  const [open, setOpen] = useState('');
  return <>
    <div class="gap"><Chips label="Group" all={GROUPS} value={g} onPick={setG} /></div>
    <ul class="list gap">{freqs.filter((f) => f.group === g).map((f) => (
      <li key={f.id}><button class="item" aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? '' : f.id)}><span class="body"><b>{f.name}</b></span><span class="end">{f.band ? `${f.band[0]} to ${f.band[1]} Hz` : f.hz && !f.name.includes(String(f.hz)) ? `${f.hz} Hz` : ''}</span></button>
        {open === f.id && <div style={{ paddingBottom: '20px' }}><h3>What people say</h3><p class="read">{f.said}</p><h3 class="gap">What is known</h3><p class="read">{f.known}</p>
          {f.hz > 0 && <><button class="btn calm gap" onClick={() => onPlay(f)}>{f.hz < 40 ? 'Hear it as a beat' : 'Hear it'}</button>{f.hz < 40 && <p class="small soft gap">Too low to hear by itself, so each ear gets a slightly different tone. Use headphones.</p>}</>}</div>}
      </li>))}</ul>
  </>;
}

/* ---- voice ---- */
type VoiceResult = ReturnType<typeof analyseVoice>;
function Voice() {
  const { entries } = useStore();
  const before = entries.filter((e) => e.kind === 'voice' && e.voice);
  const [state, setState] = useState<'idle' | 'on' | 'work'>('idle');
  const [level, setLevel] = useState(0);
  const [sec, setSec] = useState(0);
  const [res, setRes] = useState<VoiceResult | null>(null);
  const [kept, setKept] = useState(false);
  const [said, setSaid] = useState('');
  const end = useRef<(() => void) | null>(null);
  useEffect(() => () => end.current?.(), []);
  const LONG = 20;

  const start = async () => {
    setSaid(''); setRes(null); setKept(false);
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { setSaid((e as Error)?.name === 'NotFoundError' ? 'This device has no microphone.' : 'The microphone is switched off for this app. Allow it in the settings of your phone, then try again.'); return; }
    stop(0.2);
    const c = new AudioContext();
    const look = c.createAnalyser(); look.fftSize = 1024;
    c.createMediaStreamSource(stream).connect(look);
    const rec = new MediaRecorder(stream);
    const bits: Blob[] = [];
    rec.ondataavailable = (e) => bits.push(e.data);
    const buf = new Float32Array(look.fftSize), t0 = performance.now();
    let over = false;
    const tick = setInterval(() => {
      look.getFloatTimeDomainData(buf);
      setLevel(Math.min(1, Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length) * 6));
      const s = (performance.now() - t0) / 1000; setSec(s);
      if (s >= LONG) end.current?.();
    }, 100);
    end.current = () => { if (over) return; over = true; clearInterval(tick); end.current = null; if (rec.state !== 'inactive') rec.stop(); };
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setState('work');
      try {
        const audio = await c.decodeAudioData(await new Blob(bits).arrayBuffer());
        await new Promise((r) => setTimeout(r, 30)); // lets the "working" text appear
        const r = analyseVoice(audio.getChannelData(0), audio.sampleRate);
        if (r.tooShort) setSaid('There was too little voice in that recording. Move closer, find a quiet spot and speak or hum for the whole time.');
        else setRes(r);
      } catch { setSaid('The recording could not be read. Please try once more.'); }
      c.close(); setState('idle');
    };
    rec.start(); setState('on'); setSec(0);
  };
  const keep = async () => { try { await saveEntry({ id: newId(), kind: 'voice', at: localIso(), saved: localIso(), voice: res!.share.map((s) => +s.toFixed(4)), text: summary(res!) }); setKept(true); toast('Tied to your string'); } catch (e) { problem(e); } };
  const last = before[0];
  return (
    <>
      <p class="lead" style={{ marginTop: 0 }}>Speak, read or hum for {LONG} seconds and see which of the twelve notes your voice spent its time on. The recording is measured on your phone and then dropped.</p>
      {state === 'on' ? <div class="gap2"><p class="big" aria-live="off">{Math.max(0, Math.ceil(LONG - sec))}</p>
        <div class="meter gap" role="img" aria-label="How loud you are"><i style={{ width: `${level * 100}%` }} /></div>
        <p class="read gap">Need words? "This morning the sky was wide open. I walked slowly, and I counted the birds until there were none left to count."</p>
        <button class="btn gap2" onClick={() => end.current?.()}>I am done</button></div>
        : <button class="btn gap2" disabled={state === 'work'} onClick={start}>{state === 'work' ? 'Listening back' : res ? 'Record again' : 'Start recording'}</button>}
      {said && <p class="note warn gap2" role="alert">{said}</p>}
      {res && <section class="gap3" aria-live="polite">
        <h2>Mostly {NOTE_NAMES[res.strongest[0]]}</h2><p class="lead">{summary(res)}</p>
        <VoiceBars share={res.share} />
        <dl class="facts gap2"><div><dt>Middle of your voice</dt><dd>{Math.round(res.medianHz)} Hz</dd></div><div><dt>Lowest to highest</dt><dd>{Math.round(res.lowHz)} to {Math.round(res.highHz)} Hz</dd></div></dl>
        {last?.voice && !kept && <p class="gap2">{compare(res.share, last.voice, last.at)}</p>}
        <div class="row gap2"><button class="btn" disabled={kept} onClick={keep}>{kept ? 'Kept' : 'Keep it'}</button><button class="btn line" onClick={() => shareVoice(res).catch(problem)}>Share as a picture</button></div>
        <p class="note small gap2">A note that is missing was missing from this recording, nothing more. It changes with mood, time of day, words and room, and says nothing about health.</p>
      </section>}
      {before.length > 0 && <><h2 class="gap3">Earlier</h2><ul class="list gap">{before.slice(0, 12).map((e) => <li key={e.id}><button class="item" onClick={() => go(`entry/${e.id}`)}><span class="body"><b>Mostly {NOTE_NAMES[e.voice!.indexOf(Math.max(...e.voice!))]}</b></span><span class="end">{shortDay(e.at)}</span></button></li>)}</ul></>}
      <button class="link" onClick={() => go('guide/voice-notes')}>What your voice notes can and cannot tell</button>
    </>
  );
}
const summary = (r: VoiceResult) => `Strongest: ${r.strongest.map((i) => NOTE_NAMES[i]).join(', ')}. ${r.missing.length ? `Not heard this time: ${r.missing.map((i) => NOTE_NAMES[i]).join(', ')}.` : 'All twelve notes were heard.'}`;
function compare(a: number[], b: number[], at: string) {
  const d = a.map((x, i) => x - b[i]); const up = d.indexOf(Math.max(...d)), down = d.indexOf(Math.min(...d));
  return `Since ${shortDay(at)}: more ${NOTE_NAMES[up]} (${Math.round(d[up] * 100)} points up), less ${NOTE_NAMES[down]} (${Math.round(-d[down] * 100)} points down).`;
}
async function shareVoice(r: VoiceResult) {
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 }), g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 1350); sky.addColorStop(0, '#7fbbd2'); sky.addColorStop(1, '#eaf2f2'); g.fillStyle = sky; g.fillRect(0, 0, 1080, 1350);
  const kite = (p: [number, number][], f: string) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  kite([[900, 70], [980, 140], [884, 290], [810, 180]], '#c2255c'); kite([[900, 70], [980, 140], [896, 170]], '#f2b21b'); kite([[884, 290], [810, 180], [896, 170]], '#1f7a5a');
  g.fillStyle = '#14262f'; g.font = '700 92px "Anek Latin Variable", sans-serif'; g.fillText('The notes in', 80, 190); g.fillText('my voice', 80, 290);
  const top = Math.max(...r.share);
  r.share.forEach((s, i) => { const h = Math.max(6, (s / top) * 640), x = 80 + i * 77; g.fillStyle = s < 0.01 ? '#9db4b9' : '#b51f54'; g.fillRect(x, 1090 - h, 60, h); g.fillStyle = '#14262f'; g.font = '600 34px "Anek Latin Variable", sans-serif'; g.textAlign = 'center'; g.fillText(NOTE_NAMES[i], x + 30, 1140); g.textAlign = 'left'; });
  g.font = '500 36px "Anek Latin Variable", sans-serif'; g.fillText(`Mostly ${NOTE_NAMES[r.strongest[0]]}, around ${Math.round(r.medianHz)} Hz`, 80, 1230); g.fillText('Measured with Muktakash, free and open source', 80, 1285);
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  if (!b) throw new Error('The picture could not be made on this phone.');
  await giveFile('my-voice-notes.png', b, 'The notes in my voice');
}

/* ---- retune ---- */
function Retune() {
  const [dir, setDir] = useState<'432' | '440'>('432');
  const [name, setName] = useState('');
  const [step, setStep] = useState('');
  const [part, setPart] = useState(0);
  const [out, setOut] = useState<{ blob: Blob; url: string; ext: string; before: string } | null>(null);
  const [said, setSaid] = useState('');
  useEffect(() => () => { if (out) { URL.revokeObjectURL(out.url); URL.revokeObjectURL(out.before); } }, [out]);
  const MAX = 12;
  const pick = async (f?: File) => {
    if (!f) return;
    setSaid(''); setOut(null); setName(f.name.replace(/\.[^.]+$/, '')); setStep('Reading the file'); setPart(0);
    try {
      const c = new OfflineAudioContext(2, 1, 44100);
      let a: AudioBuffer;
      try { a = await c.decodeAudioData(await f.arrayBuffer()); } catch { throw new Error('This phone cannot read that file. Try an MP3, M4A, OGG, FLAC or WAV.'); }
      if (a.duration > MAX * 60) throw new Error(`That recording is ${Math.round(a.duration / 60)} minutes long. ${MAX} minutes is the most this phone can hold at once.`);
      setStep('Retuning');
      const from = dir === '432' ? 440 : 432, to = +dir;
      const ch = Array.from({ length: Math.min(2, a.numberOfChannels) }, (_, i) => a.getChannelData(i));
      const done = await retune(ch, a.sampleRate, from, to, setPart);
      setStep('Writing the new file');
      const { blob, ext } = await pack(done, a.sampleRate);
      setOut({ blob, ext, url: URL.createObjectURL(blob), before: URL.createObjectURL(f) });
    } catch (e) { setSaid((e as Error).message || 'That did not work. Try a shorter file.'); }
    setStep('');
  };
  return (
    <>
      <p class="lead" style={{ marginTop: 0 }}>Moves a recording between the two tunings. The speed and the length stay the same. Your file never leaves the phone.</p>
      <div class="gap2"><Chips label="Direction" all={[['432', 'From 440 to 432'], ['440', 'From 432 to 440']] as const} value={dir} onPick={setDir} /></div>
      <label class={`btn gap2${step ? ' calm' : ''}`} style={{ position: 'relative' }}>{step || 'Choose a recording'}<input type="file" accept="audio/*" disabled={!!step} style={{ position: 'absolute', inset: 0, opacity: 0 }} onChange={(e) => { pick(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} /></label>
      {step === 'Retuning' && <div class="meter gap" role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${part * 100}%` }} /></div>}
      {said && <p class="note warn gap2" role="alert">{said}</p>}
      {out && <section class="gap3"><h2>{name}</h2>
        <p class="field" style={{ marginTop: '14px' }}>Before</p><audio controls src={out.before} style={{ width: '100%' }} />
        <p class="field" style={{ marginTop: '14px' }}>After, A = {dir}</p><audio controls src={out.url} style={{ width: '100%' }} />
        <button class="btn gap2" onClick={() => giveFile(`${name} (A=${dir}).${out.ext}`, out.blob, name).catch(problem)}>Save or share</button></section>}
      <p class="note small gap2">The change is 32 hundredths of a semitone, so it is subtle. People like either tuning; nobody has shown that one of them heals. Use music you own or may change.</p>
    </>
  );
}
/** M4A where the phone can write it (about a tenth of the size), otherwise WAV. */
async function pack(ch: Float32Array[], rate: number): Promise<{ blob: Blob; ext: string }> {
  try {
    const m = await import('mediabunny');
    if (await m.canEncodeAudio('aac', { numberOfChannels: ch.length, sampleRate: rate, bitrate: 192_000 })) {
      const o = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new m.BufferTarget() });
      const src = new m.AudioBufferSource({ codec: 'aac', bitrate: 192_000 });
      o.addAudioTrack(src); await o.start();
      const chunk = rate * 10;
      for (let i = 0; i < ch[0].length; i += chunk) {
        const n = Math.min(chunk, ch[0].length - i), b = new AudioBuffer({ length: n, numberOfChannels: ch.length, sampleRate: rate });
        ch.forEach((x, k) => b.copyToChannel(new Float32Array(x.subarray(i, i + n)), k));
        await src.add(b);
      }
      await o.finalize();
      const buf = o.target.buffer;
      if (buf) return { blob: new Blob([buf], { type: 'audio/mp4' }), ext: 'm4a' };
    }
  } catch { /* the WAV below always works */ }
  return { blob: encodeWav(ch, rate), ext: 'wav' };
}

/* ---- radio ---- */
type Station = { stationuuid: string; name: string; url_resolved: string; country: string; bitrate: number };
const TAGS = [['ambient', 'Ambient'], ['meditation', 'Meditation'], ['432hz', '432 Hz'], ['nature', 'Nature'], ['classical', 'Classical'], ['sufi', 'Sufi'], ['talk', 'Talk']] as const;
function Radio() {
  const { now } = usePlayer();
  const [tag, setTag] = useState<(typeof TAGS)[number][0]>('ambient');
  const [list, setList] = useState<Station[] | null>(null);
  const [bad, setBad] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true; setList(null); setBad(false);
    (async () => {
      for (const host of ['de1', 'fi1', 'at1', 'nl1']) {
        try {
          const r = await fetch(`https://${host}.api.radio-browser.info/json/stations/search?tag=${tag}&hidebroken=true&is_https=true&order=votes&reverse=true&limit=30`, { signal: AbortSignal.timeout?.(9000) });
          if (!r.ok) continue;
          const all = (await r.json()) as Station[]; const names = new Set<string>();
          if (live) setList(all.filter((s) => s.url_resolved.startsWith('https:') && !/\.m3u8?($|\?)/.test(s.url_resolved) && s.name.trim() && !names.has(s.name.trim()) && names.add(s.name.trim())));
          return;
        } catch { /* the next server */ }
      }
      if (live) setBad(true);
    })();
    return () => { live = false; };
  }, [tag, again]);
  return (
    <>
      <p class="lead" style={{ marginTop: 0 }}>Stations from Radio Browser, a public directory kept by volunteers. This is the only part of Sound that uses the internet.</p>
      <div class="gap2"><Chips label="Kind of station" all={TAGS} value={tag} onPick={setTag} /></div>
      {bad ? <div class="note warn gap2" role="alert"><p>The directory does not answer. Check your internet connection.</p><button class="btn calm gap" onClick={() => setAgain(again + 1)}>Try again</button></div>
        : !list ? <p class="lead" role="status">Asking the directory</p>
          : !list.length ? <p class="lead">No station of this kind is on the air now. Try another kind.</p>
            : <ul class="list gap">{list.map((s) => { const live = now?.id === s.stationuuid; return <li key={s.stationuuid}><button class="item" aria-pressed={live} onClick={() => (live ? stop(0) : playRadio(s.stationuuid, s.name.trim(), s.url_resolved))}><span style={{ width: '26px', color: 'var(--kite)' }}>{live ? icon.stop : icon.play}</span><span class="body"><b class="cut">{s.name.trim()}</b><span class="small soft">{live && now?.state === 'starting' ? 'Connecting' : s.country}</span></span></button></li>; })}</ul>}
    </>
  );
}
export { Back, left };
