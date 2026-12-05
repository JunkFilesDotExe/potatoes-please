import type { LocalizedText } from '../../application/i18n/messages';

interface DeskHeaderProps {
  readonly text: LocalizedText;
  readonly dayNumber: number;
  readonly quotaCompleted: number;
  readonly quotaTarget: number;
  readonly muted: boolean;
  readonly volume: number;
  readonly devMode: boolean;
  readonly devOpen: boolean;
  readonly onToggleMute: () => void;
  readonly onChangeVolume: (nextVolume: number) => void;
  readonly onToggleLocale: () => void;
  readonly onToggleDev: () => void;
}

/**
 * Compact mobile-first header with quota status, language toggle, and audio controls.
 */
export function DeskHeader({
  text,
  dayNumber,
  quotaCompleted,
  quotaTarget,
  muted,
  volume,
  devMode,
  devOpen,
  onToggleMute,
  onChangeVolume,
  onToggleLocale,
  onToggleDev,
}: DeskHeaderProps) {
  const volumePct = Math.round(volume * 100);

  return (
    <header class="desk-header">
      <div class="header-top-row">
        <div class="brand-block">
          <h1 class="brand-title" data-testid="app-title">
            {text.appTitle}
          </h1>
          <p class="brand-subtitle">{text.terminalSubtitle}</p>
        </div>

        <div class="header-controls">
          <span class="day-pill" data-testid="quota-pill">
            {text.dayLabel} {dayNumber} · {quotaCompleted}/{quotaTarget}
          </span>
          <button
            type="button"
            class="lang-toggle"
            data-testid="lang-toggle"
            aria-label={text.switchLanguageAria}
            onClick={onToggleLocale}
          >
            {text.toggleButtonText}
          </button>
        </div>
      </div>

      <div class="audio-controls-row">
        <button
          type="button"
          class={`mute-toggle${muted ? ' is-muted' : ''}`}
          data-testid="mute-toggle"
          aria-pressed={muted}
          aria-label={muted ? text.muteAriaOff : text.muteAriaOn}
          onClick={onToggleMute}
        >
          {muted ? text.soundOffLabel : text.soundOnLabel}
        </button>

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

        {devMode ? (
          <button
            type="button"
            class={`dev-toggle-btn${devOpen ? ' is-open' : ''}`}
            data-testid="dev-toggle"
            aria-expanded={devOpen}
            onClick={onToggleDev}
          >
            Dev
          </button>
        ) : null}
      </div>
    </header>
  );
}
