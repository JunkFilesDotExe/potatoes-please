import { MESSAGES, type Locale } from '../../application/i18n/messages';
import type { BrowserStore } from '../browserStore';
import { App } from './App';
import { OtherTabGuard, useOtherTab } from './OtherTabGuard';

interface GameShellProps {
  readonly initialLocale: Locale;
  readonly devMode: boolean;
  readonly store: BrowserStore;
}

/**
 * The game and the one thing that can stop it from outside: another tab taking the career over.
 * Then the game is held still and made inert behind a notice that asks for a reload.
 */
export function GameShell({ initialLocale, devMode, store }: GameShellProps) {
  const overtaken = useOtherTab(store.watchOtherTabs);
  // The game keeps the page's language in step with its own setting.
  const locale: Locale = document.documentElement.lang === 'ru' ? 'ru' : 'en';
  return (
    <>
      <div class="app-frame" inert={overtaken}>
        <App initialLocale={initialLocale} devMode={devMode} store={store} suspended={overtaken} />
      </div>
      {overtaken ? <OtherTabGuard text={MESSAGES[locale]} /> : null}
    </>
  );
}
