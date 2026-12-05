import { useEffect, useMemo, useState } from 'preact/hooks';
import { createBootSession, type BootSnapshot } from '../../application/session/bootSession';
import type { Locale } from '../../application/i18n/messages';
import { CuttingBoardCanvas } from '../canvas/CuttingBoardCanvas';

interface AppProps {
  readonly initialLocale: Locale;
}

export function App({ initialLocale }: AppProps) {
  const session = useMemo(() => createBootSession(initialLocale), [initialLocale]);
  const [snapshot, setSnapshot] = useState<BootSnapshot>(() => session.getSnapshot());

  useEffect(() => {
    document.documentElement.lang = snapshot.locale;
    document.title = snapshot.text.appTitle;
  }, [snapshot.locale, snapshot.text.appTitle]);

  const { text, shift, strokeCount } = snapshot;

  return (
    <main class="desk-shell">
      <header class="desk-header">
        <div class="brand-block">
          <h1 class="brand-title" data-testid="app-title">
            {text.appTitle}
          </h1>
          <p class="brand-subtitle">{text.terminalSubtitle}</p>
        </div>

        <div class="header-controls">
          <span class="day-pill">
            {text.dayLabel} {shift.dayNumber}
          </span>
          <button
            type="button"
            class="lang-toggle"
            data-testid="lang-toggle"
            aria-label={text.switchLanguageAria}
            onClick={() => {
              setSnapshot(session.toggleLocale());
            }}
          >
            {text.toggleButtonText}
          </button>
        </div>
      </header>

      <section class="directive-memo" aria-label={text.memoHeading}>
        <div class="memo-top">
          <span class="memo-stamp">
            {text.memoHeading} · {text.inspectorNames[shift.inspector]}
          </span>
          <span class="memo-quota">
            {text.quotaLabel}: {text.formatTubers(shift.quotaTarget)}
          </span>
        </div>
        <p class="memo-rule">{text.directiveDescriptions[shift.activeDirective]}</p>
        <p class="memo-quote">{text.inspectorQuotes[shift.inspector]}</p>
      </section>

      <CuttingBoardCanvas
        hintText={text.boardHint}
        onStroke={() => {
          setSnapshot(session.recordStroke());
        }}
      />

      <footer class="desk-footer">
        <span class="footer-chip">
          <span>{text.toolName}</span>
          <span>·</span>
          <span>{text.varietyNames[shift.openingVariety]}</span>
        </span>
        <span class="footer-chip" data-testid="stroke-count">
          {text.strokesLabel}: {strokeCount}
        </span>
      </footer>
    </main>
  );
}
