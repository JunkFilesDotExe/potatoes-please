import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameSession, GameSnapshot } from '../../application/session/gameSession';
import { startOverStep } from './startOverPress';

/** How long "Start over" waits for its second press before it calms down again. */
const START_OVER_CONFIRM_MS = 4000;

interface SettingsGearProps {
  readonly session: GameSession;
  readonly snapshot: GameSnapshot;
  readonly devMode: boolean;
  /** Takes the snapshot after a language or sound change. */
  readonly onSettings: (snapshot: GameSnapshot) => void;
  readonly onUnlockAudio: () => void;
  readonly onOpenDev: () => void;
  readonly onStartOver: () => void;
}

/**
 * One small corner gear that holds everything that isn't the job: language, sound, starting the
 * career over and, in playtest builds, the dev tools.
 */
export function SettingsGear({
  session,
  snapshot,
  devMode,
  onSettings,
  onUnlockAudio,
  onOpenDev,
  onStartOver,
}: SettingsGearProps) {
  const { text, muted, volume } = snapshot;
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const gearRef = useRef<HTMLButtonElement | null>(null);
  const armedAtRef = useRef<number | null>(null);
  const volumePct = Math.round(volume * 100);
  // Babushka's kitchen has no career to lose yet.
  const canStartOver = snapshot.shift.directive.inspector === 'ministry';

  useEffect(() => {
    if (!open) {
      setConfirming(false);
    }
  }, [open]);

  useEffect(() => {
    if (!confirming) {
      armedAtRef.current = null;
      return undefined;
    }
    const calm = window.setTimeout(() => {
      setConfirming(false);
    }, START_OVER_CONFIRM_MS);
    return () => {
      window.clearTimeout(calm);
    };
  }, [confirming]);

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
              onClick={() => {
                onSettings(session.toggleLocale());
              }}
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
              onClick={() => {
                onUnlockAudio();
                onSettings(session.toggleMute());
              }}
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
                onUnlockAudio();
                onSettings(session.setVolume(Number(event.currentTarget.value) / 100));
              }}
              onChange={session.keepVolume}
            />
            <span class="volume-pct" data-testid="volume-pct">
              {volumePct}%
            </span>
          </div>

          {canStartOver ? (
            <button
              type="button"
              class={`settings-btn settings-start-over${confirming ? ' is-confirming' : ''}`}
              data-testid="start-over"
              // The visible prompt is spoken once, by the status line below.
              aria-label={text.startOverLabel}
              onKeyDown={(event) => {
                // A held Enter repeats clicks; only a fresh press counts.
                if (event.repeat) {
                  event.preventDefault();
                }
              }}
              onClick={(event) => {
                const step = startOverStep(armedAtRef.current, event.timeStamp);
                if (step === 'arm') {
                  armedAtRef.current = event.timeStamp;
                  setConfirming(true);
                } else if (step === 'start_over') {
                  setOpen(false);
                  onStartOver();
                }
              }}
            >
              {confirming ? text.startOverConfirm : text.startOverLabel}
            </button>
          ) : null}
          <span class="sr-only" role="status">
            {confirming ? text.startOverConfirm : ''}
          </span>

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
