import { useEffect, useRef, useState } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';

interface SettingsGearProps {
  readonly text: LocalizedText;
  readonly muted: boolean;
  readonly volume: number;
  readonly devMode: boolean;
  readonly onToggleMute: () => void;
  readonly onChangeVolume: (nextVolume: number) => void;
  readonly onToggleLocale: () => void;
  readonly onOpenDev: () => void;
}

/**
 * One small corner gear that holds everything that isn't the job: language, sound and, in
 * playtest builds, the dev tools.
 */
export function SettingsGear({
  text,
  muted,
  volume,
  devMode,
  onToggleMute,
  onChangeVolume,
  onToggleLocale,
  onOpenDev,
}: SettingsGearProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const gearRef = useRef<HTMLButtonElement | null>(null);
  const volumePct = Math.round(volume * 100);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const closeOnOutsidePress = (event: PointerEvent): void => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        // Keep keyboard focus on the desk instead of dropping it to the page when the panel goes.
        if (rootRef.current?.contains(document.activeElement) === true) {
          gearRef.current?.focus();
        }
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', closeOnOutsidePress);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOnOutsidePress);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div class="settings" ref={rootRef}>
      <button
        type="button"
        ref={gearRef}
        class={`settings-gear${open ? ' is-open' : ''}`}
        data-testid="settings-gear"
        aria-label={text.settingsAria}
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            d="M10.3 2h3.4l.5 2.6c.6.2 1.2.5 1.7.9l2.5-.9 1.7 2.9-2 1.7c.1.6.1 1.2 0 1.8l2 1.7-1.7 2.9-2.5-.9c-.5.4-1.1.7-1.7.9l-.5 2.6h-3.4l-.5-2.6c-.6-.2-1.2-.5-1.7-.9l-2.5.9-1.7-2.9 2-1.7a6 6 0 0 1 0-1.8l-2-1.7 1.7-2.9 2.5.9c.5-.4 1.1-.7 1.7-.9zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"
            transform="translate(0 1.2)"
          />
        </svg>
      </button>

      {open ? (
        <div
          class="settings-panel"
          data-testid="settings-panel"
          role="group"
          aria-label={text.settingsAria}
        >
          <div class="settings-row">
            <span class="settings-label">{text.languageLabel}</span>
            <button
              type="button"
              class="settings-btn"
              data-testid="lang-toggle"
              aria-label={text.switchLanguageAria}
              onClick={onToggleLocale}
            >
              {text.toggleButtonText}
            </button>
          </div>

          <div class="settings-row">
            <span class="settings-label">{text.soundLabel}</span>
            <button
              type="button"
              class={`settings-btn${muted ? ' is-off' : ''}`}
              data-testid="mute-toggle"
              aria-pressed={muted}
              aria-label={muted ? text.muteAriaOff : text.muteAriaOn}
              onClick={onToggleMute}
            >
              {muted ? text.soundOffLabel : text.soundOnLabel}
            </button>
          </div>

          <div class="settings-row">
            <input
              type="range"
              min="0"
              max="100"
              value={volumePct}
              class="volume-slider"
              data-testid="volume-slider"
              aria-label={text.volumeLabel}
              onInput={(event) => {
                onChangeVolume(Number(event.currentTarget.value) / 100);
              }}
            />
            <span class="volume-pct" data-testid="volume-pct">
              {volumePct}%
            </span>
          </div>

          {devMode ? (
            <button
              type="button"
              class="settings-btn settings-dev"
              data-testid="dev-toggle"
              onClick={() => {
                setOpen(false);
                onOpenDev();
              }}
            >
              Dev
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
