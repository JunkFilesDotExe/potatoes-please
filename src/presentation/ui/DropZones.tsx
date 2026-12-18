import type { LocalizedText } from '../../application/i18n/messages';
import type { DropZoneId } from '../canvas/CuttingBoardCanvas';

interface DropZonesProps {
  readonly text: LocalizedText;
  readonly disabled: boolean;
  /** The zone a carried potato is hovering over. */
  readonly hovered: DropZoneId | null;
  /** Shown on the pot for a moment after a potato is accepted, e.g. "+12". */
  readonly acceptedLabel: string | null;
  readonly acceptedKey: number;
  readonly onSend: (zone: DropZoneId) => void;
}

function RejectChuteArt() {
  return (
    <svg class="zone-art" viewBox="0 0 96 64" aria-hidden="true">
      <defs>
        <linearGradient id="chute-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#8d969a" />
          <stop offset="1" stop-color="#4c5458" />
        </linearGradient>
        <pattern
          id="chute-hazard"
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="5" height="10" fill="#b23a2e" />
          <rect x="5" width="5" height="10" fill="#e9dcc2" />
        </pattern>
      </defs>
      <path d="M8 10 H88 L74 56 H22 Z" fill="url(#chute-steel)" stroke="#2b3134" stroke-width="2" />
      <rect
        x="8"
        y="6"
        width="80"
        height="8"
        rx="2"
        fill="url(#chute-hazard)"
        stroke="#2b3134"
        stroke-width="1.5"
      />
      <path d="M28 24 H68 L62 48 H34 Z" fill="#15191b" />
      <path d="M34 48 L62 48" stroke="#5f686c" stroke-width="2" />
    </svg>
  );
}

function PotArt() {
  return (
    <svg class="zone-art" viewBox="0 0 96 64" aria-hidden="true">
      <defs>
        <linearGradient id="pot-iron" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#2a2522" />
          <stop offset="0.45" stop-color="#57504a" />
          <stop offset="1" stop-color="#211d1b" />
        </linearGradient>
      </defs>
      <g
        class="pot-steam"
        fill="none"
        stroke="rgba(255,248,235,0.55)"
        stroke-width="2"
        stroke-linecap="round"
      >
        <path d="M38 14 q-4 -5 0 -10" />
        <path d="M50 15 q4 -6 0 -12" />
        <path d="M60 14 q-3 -5 0 -9" />
      </g>
      <rect x="10" y="22" width="12" height="6" rx="3" fill="#3a3330" />
      <rect x="74" y="22" width="12" height="6" rx="3" fill="#3a3330" />
      <path
        d="M18 18 H78 V44 Q78 58 62 58 H34 Q18 58 18 44 Z"
        fill="url(#pot-iron)"
        stroke="#141110"
        stroke-width="2"
      />
      <ellipse cx="48" cy="19" rx="31" ry="5" fill="#1b1715" stroke="#6d655e" stroke-width="2" />
      <ellipse cx="48" cy="20" rx="26" ry="3" fill="#c9a24e" opacity="0.85" />
    </svg>
  );
}

/**
 * The two places a finished potato can go, built as objects on the desk. Drop a carried potato on
 * one, or tap it to send the potato on the board there.
 */
export function DropZones({
  text,
  disabled,
  hovered,
  acceptedLabel,
  acceptedKey,
  onSend,
}: DropZonesProps) {
  return (
    <div class="drop-zones">
      <button
        type="button"
        class={`drop-zone zone-chute${hovered === 'chute' ? ' is-target' : ''}`}
        data-drop-zone="chute"
        data-testid="chute-btn"
        disabled={disabled}
        onClick={() => {
          onSend('chute');
        }}
      >
        <RejectChuteArt />
        <span class="zone-label">{text.chuteButton}</span>
      </button>

      <button
        type="button"
        class={`drop-zone zone-pot${hovered === 'pot' ? ' is-target' : ''}`}
        data-drop-zone="pot"
        data-testid="pot-btn"
        disabled={disabled}
        onClick={() => {
          onSend('pot');
        }}
      >
        <PotArt />
        <span class="zone-label">{text.potButton}</span>
        {acceptedLabel !== null ? (
          <span
            key={acceptedKey}
            class="accepted-stamp"
            data-testid="judgment-status"
            aria-hidden="true"
          >
            {acceptedLabel}
          </span>
        ) : null}
      </button>
    </div>
  );
}
