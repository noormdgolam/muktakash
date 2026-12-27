import { useEffect } from 'preact/hooks';
import { App as Phone } from '@capacitor/app';
import { altAz } from '../core/astro';
import { Toast, go, icon, useRoute } from './bits';
import { here, useStore } from './store';
import { skyTone } from './sky';
import { SkyNow, Today, Welcome, useNow } from './today';
import { CardPage, Cards, Deck } from './cards';
import { EntryPage, Journal, Patterns, Write } from './journal';
import { Sound } from './sound';
import { Birth, Chart, SettingsPage, Year, You } from './you';
import { GuidePage, Library } from './library';
import { left, stop, usePlayer } from './player';
import { frame, onPhone } from './native';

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
  const place = here();
  const sun = altAz('Sun', now, place.lat, place.lon).altitude;
  const night = settings.theme === 'night' || (settings.theme === 'sky' && sun < -2);
  const sky = !settings.started || route === 'today' ? skyTone(sun) : null;
  const top = sky ? sky.top : night ? '#10212b' : '#eaf2f2', darkSigns = sky ? sky.ink === '#10212b' : !night;
  useEffect(() => {
    document.documentElement.dataset.sky = night ? 'night' : 'day';
  }, [night]);
  useEffect(() => frame(top, darkSigns), [top, darkSigns]);
  useEffect(() => {
    if (!onPhone) return;
    const h = Phone.addListener('backButton', () => { const r = location.hash.replace(/^#\/?/, ''); if (!r || r === 'today') Phone.minimizeApp(); else if (NAV.some(([k]) => k === r.split('/')[0])) go('today'); else history.back(); });
    return () => { h.then((x) => x.remove()); };
  }, []);
  if (!settings.started) return <><Welcome /><Toast /></>;
  const page = route.split('/')[0], at = HOME[page] ?? (NAV.some(([k]) => k === page) ? page : 'today');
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
