import { render } from 'preact';
import { resolveLocale } from './application/session/bootSession';
import './presentation/styles/app.css';
import { App } from './presentation/ui/App';

const rootElement = document.getElementById('app');

if (rootElement === null) {
  throw new Error('Root mount element #app not found');
}

const initialLocale = resolveLocale(navigator.language);

render(<App initialLocale={initialLocale} />, rootElement);
