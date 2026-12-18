import { render } from 'preact';
import { resolveLocale } from './application/session/gameSession';
import { createBrowserStore } from './presentation/browserStore';
import './presentation/styles/app.css';
import { App } from './presentation/ui/App';

const rootElement = document.getElementById('app');

if (rootElement === null) {
  throw new Error('Root mount element #app not found');
}

const initialLocale = resolveLocale(navigator.language);
const devMode =
  import.meta.env.DEV || new URLSearchParams(window.location.search).get('dev') === '1';

// Playtest builds keep their own saves, so dev shortcuts never write over a real career.
const store = createBrowserStore(devMode ? 'dev:' : '');

render(<App initialLocale={initialLocale} devMode={devMode} store={store} />, rootElement);
