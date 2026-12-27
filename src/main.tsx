import { render } from 'preact';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-bangla/index.css';
import '@fontsource/tiro-bangla/400.css';
import './ui/style.css';
import { App } from './ui/app';
import { boot } from './ui/store';

boot().then(() => render(<App />, document.getElementById('app')!));
