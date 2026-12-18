import type { LocalizedText } from '../../application/i18n/messages';
import type { TuberSide } from '../../domain/potato/tuberBuffer';
import type { ToolId } from '../../domain/tools/peelTool';

interface BoardControlsProps {
  readonly text: LocalizedText;
  readonly disabled: boolean;
  /** A potato is being carried: the knobs stay as they are but do nothing until it is put down. */
  readonly inHand: boolean;
  readonly side: TuberSide;
  readonly activeTool: ToolId;
  /** The tool swap only appears once there is a second tool to swap to. */
  readonly peelerUnlocked: boolean;
  readonly onFlip: () => void;
  readonly onToggleTool: () => void;
}

function KnifeIcon() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <path d="M5 26 L17 14 L19 16 L8 27 Q6 28 5 26 Z" fill="#6b4a2c" />
      <path d="M17 14 L27 4 Q29 6 27 9 L19 16 Z" fill="#d9dde0" stroke="#5e666a" stroke-width="1" />
    </svg>
  );
}

function PeelerIcon() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <path d="M15 18 L15 29" stroke="#2f6a57" stroke-width="4" stroke-linecap="round" />
      <path
        d="M8 4 L15 18 L22 4"
        fill="none"
        stroke="#9aa3a7"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      <path d="M10 6 L20 6" stroke="#d9dde0" stroke-width="2" />
    </svg>
  );
}

function FlipIcon() {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <path
        d="M8 13 A9 9 0 0 1 24 10 M24 19 A9 9 0 0 1 8 22"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <path
        d="M24 4 V11 H17"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M8 28 V21 H15"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

/**
 * Round physical buttons at the board's lower corners: the tool in hand and the flip.
 */
export function BoardControls({
  text,
  disabled,
  inHand,
  side,
  activeTool,
  peelerUnlocked,
  onFlip,
  onToggleTool,
}: BoardControlsProps) {
  const nextTool: ToolId = activeTool === 'paring_knife' ? 'bourgeois_peeler' : 'paring_knife';
  return (
    <>
      {peelerUnlocked ? (
        <button
          type="button"
          class={`board-knob knob-tool${activeTool === 'bourgeois_peeler' ? ' is-peeler' : ''}`}
          data-testid="tool-btn"
          disabled={disabled}
          aria-label={`${text.toolNames[activeTool]}. ${text.swapToolAria(text.toolNames[nextTool])}`}
          title={text.toolNames[activeTool]}
          onClick={() => {
            if (!inHand) {
              onToggleTool();
            }
          }}
        >
          {activeTool === 'paring_knife' ? <KnifeIcon /> : <PeelerIcon />}
          <span class="knob-caption">{text.toolNames[activeTool]}</span>
        </button>
      ) : null}

      <button
        type="button"
        class="board-knob knob-flip"
        data-testid="flip-btn"
        data-side={side}
        disabled={disabled}
        aria-label={`${text.flipButton} (${text.sideNames[side]})`}
        onClick={() => {
          if (!inHand) {
            onFlip();
          }
        }}
      >
        <FlipIcon />
        <span class="knob-caption" data-testid="side-badge">
          {text.sideNames[side]}
        </span>
      </button>
    </>
  );
}
