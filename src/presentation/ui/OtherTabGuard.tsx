import { useEffect, useRef, useState } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';

/**
 * Whether another tab has saved this career since this one loaded it. This tab's store has then
 * stopped writing, so the newer save is safe; the game should pause and ask for a reload.
 */
export function useOtherTab(watch?: (listener: () => void) => () => void): boolean {
  const [overtaken, setOvertaken] = useState(false);
  useEffect(
    () =>
      watch?.(() => {
        setOvertaken(true);
      }),
    [watch],
  );
  return overtaken;
}

/** Covers the paused game once another tab has taken the career over; reloading carries on. */
export function OtherTabGuard({ text }: { readonly text: LocalizedText }) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    buttonRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      class="other-tab-guard"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="other-tab-heading"
      aria-describedby="other-tab-body"
      data-testid="other-tab-guard"
    >
      <div class="summary-card">
        <h2 class="summary-title" id="other-tab-heading">
          <span class="memo-stamp">{text.otherTab.heading}</span>
        </h2>
        <p class="transfer-lead" id="other-tab-body">
          {text.otherTab.body}
        </p>
        <div class="summary-actions">
          <button
            type="button"
            class="action-btn action-pot summary-primary-btn"
            ref={buttonRef}
            onClick={() => {
              window.location.reload();
            }}
          >
            {text.otherTab.reload}
          </button>
        </div>
      </div>
    </section>
  );
}
