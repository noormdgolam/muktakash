import { useEffect } from 'preact/hooks';
import { App as Phone } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { altAz } from '../core/astro';
import { Toast, go, icon, useRoute } from './bits';
import { useStore } from './store';
import { SkyNow, Today, Welcome, useNow } from './today';
import { CardPage, Cards, Deck } from './cards';
import { EntryPage, Journal, Patterns, Write } from './journal';
import { Sound } from './sound';
import { Birth, Chart, SettingsPage, Year, You } from './you';
import { GuidePage, Library } from './library';
import { left, stop, usePlayer } from './player';
import { onPhone } from './native';

const NAV = [['today', 'Today'], ['cards', 'Cards'], ['journal', 'Journal'], ['sound', 'Sound'], ['you', 'You']] as const;
const HOME: Record<string, string> = { sky: 'today', library: 'today', guide: 'today', deck: 'cards', card: 'cards', write: 'journal', edit: 'journal', entry: 'journal', patterns: 'journal', birth: 'you', chart: 'you', year: 'you', settings: 'you' };

function Page({ route }: { route: string }) {
  const [p, a] = route.split('/').map(decodeURIComponent);
  switch (p) {
    case 'cards': return <Cards />;
    case 'deck': return <Deck />;
    case 'card': return <CardPage key={a} id={+a} />;
    case 'journal': return <Journal />;
    case 'write': return <Write key={a} kind={a} />;
    case 'edit': return <Write key={a} id={a} />;
    case 'entry': return <EntryPage key={a} id={a} />;
    case 'patterns': return <Patterns />;
    case 'sound': return <Sound part={a} />;
    case 'you': return <You />;
    case 'birth': return <Birth />;
    case 'chart': return <Chart />;
    case 'year': return <Year />;
    case 'settings': return <SettingsPage />;
    case 'sky': return <SkyNow />;
    case 'library': return <Library tab={a} />;
    case 'guide': return <GuidePage id={a} />;
    default: return <Today />;
  }
}

export function App() {
  const { settings } = useStore();
  const route = useRoute();
  const now = useNow();
  const { now: playing } = usePlayer();
  const lat = settings.place?.lat ?? 23, lon = settings.place?.lon ?? -now.getTimezoneOffset() / 4;
  const night = settings.theme === 'night' || (settings.theme === 'sky' && altAz('Sun', now, lat, lon).altitude < -2);
  useEffect(() => {
    document.documentElement.dataset.sky = night ? 'night' : 'day';
    if (onPhone) StatusBar.setStyle({ style: night ? Style.Dark : Style.Light }).catch(() => {});
  }, [night]);
  useEffect(() => {
    if (!onPhone) return;
    const h = Phone.addListener('backButton', () => { const r = location.hash.replace(/^#\/?/, ''); if (!r || r === 'today') Phone.minimizeApp(); else if (NAV.some(([k]) => k === r.split('/')[0])) go('today'); else history.back(); });
    return () => { h.then((x) => x.remove()); };
  }, []);
  if (!settings.started) return <><Welcome /><Toast /></>;
  const top = route.split('/')[0], at = HOME[top] ?? (NAV.some(([k]) => k === top) ? top : 'today');
  return (
    <div class={playing ? 'has-player' : ''}>
      <Page route={route} />
      <Toast />
      <div class="bar">
        {playing && <div class="playing"><b>{playing.title}{playing.state === 'starting' ? ', connecting' : ''}</b>{playing.until && <span class="soft">{left(playing.until)}</span>}
          <button class="btn calm" style={{ minHeight: '44px', padding: '6px 14px' }} onClick={() => stop()}>{icon.stop}Stop</button></div>}
        <nav aria-label="Main">{NAV.map(([k, t]) => <button key={k} aria-current={at === k ? 'page' : undefined} onClick={() => go(k)}>{icon[k]}{t}</button>)}</nav>
      </div>
    </div>
  );
}
