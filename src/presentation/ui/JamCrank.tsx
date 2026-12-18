import { useEffect, useRef, useState } from 'preact/hooks';
import type { AudioCueCommand } from '../../application/audio/audioCues';
import type { LocalizedText } from '../../application/i18n/messages';
import type { ShiftState } from '../../domain/engine/shiftEngine';
import { STATION_ORDER, type StationKind } from '../../domain/factory/productionLine';
import { BlueprintArt } from './BlueprintArt';
import { STATION_BLUEPRINT } from './LineStrip';

/** Quarter turns of the crank that free a jammed machine. */
export const CRANK_TURNS = 4;

const CRANK_CUE: readonly AudioCueCommand[] = [{ kind: 'sfx', sfx: 'tuber_flip', gain: 0.5 }];

/** The machine at this node, if the day is running and it is jammed right now. */
export function jammedStation(shift: ShiftState, nodeId: number | null): StationKind | null {
  if (nodeId === null || shift.phase !== 'active' || shift.line.stations[nodeId]?.jammed !== true) {
    return null;
  }
  const kind = shift.line.graph.nodes[nodeId]?.kind;
  return STATION_ORDER.find((station) => station === kind) ?? null;
}

interface JamCrankProps {
  readonly text: LocalizedText;
  readonly kind: StationKind;
  readonly onCues: (cues: readonly AudioCueCommand[]) => void;
  readonly onCleared: () => void;
  readonly onClose: () => void;
  /** Called on the way out when the control that opened the crank is gone, e.g. a cleared jam. */
  readonly onFocusLost: () => void;
}

/**
 * A close look at a jammed machine with a crank on its side. Each press turns it a quarter; the
 * last one frees the machine. The line's clock keeps running meanwhile.
 */
export function JamCrank({ text, kind, onCues, onCleared, onClose, onFocusLost }: JamCrankProps) {
  const [turned, setTurned] = useState(0);
  const crankRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeLatest = useRef(onClose);
  closeLatest.current = onClose;
  const focusLostLatest = useRef(onFocusLost);
  focusLostLatest.current = onFocusLost;
  const blueprint = STATION_BLUEPRINT[kind];

  // Focus moves to the crank, and back to whatever opened it when the crank goes away.
  useEffect(() => {
    const active = document.activeElement;
    // Safari doesn't focus a pressed button, which leaves the body; that counts as no opener.
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    crankRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent): void => {
      // Escape belongs to the crank only while focus is on it, not on a panel opened over it.
      const target = event.target;
      const mine =
        target === document.body ||
        (target instanceof Node && dialogRef.current?.contains(target) === true);
      if (event.key === 'Escape' && mine && !event.defaultPrevented) {
        closeLatest.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (
        opener?.isConnected === true &&
        !(opener instanceof HTMLButtonElement && opener.disabled)
      ) {
        opener.focus({ preventScroll: true });
      } else {
        focusLostLatest.current();
      }
    };
  }, []);

  return (
    <div
      ref={dialogRef}
      class="jam-crank-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jam-crank-title"
      onKeyDown={(event) => {
        // Two controls: Tab just swaps between them, so focus never leaves the dialog.
        if (event.key === 'Tab') {
          event.preventDefault();
          const next = document.activeElement === crankRef.current ? closeRef : crankRef;
          next.current?.focus();
        }
      }}
    >
      <div class="jam-crank-card">
        <div class="jam-crank-top">
          <h2 id="jam-crank-title" class="jam-crank-title">
            {text.line.crankTitle}: {text.blueprints[blueprint].name}
          </h2>
          <button
            ref={closeRef}
            type="button"
            class="citation-dismiss"
            aria-label={text.closeLabel}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div class="jam-crank-machine" aria-hidden="true">
          <BlueprintArt id={blueprint} />
        </div>
        <p class="jam-crank-hint">{text.line.crankHint}</p>
        <button
          ref={crankRef}
          type="button"
          class="jam-crank-handle"
          aria-label={text.line.crankButton(turned, CRANK_TURNS)}
          onClick={() => {
            const next = turned + 1;
            setTurned(next);
            onCues(CRANK_CUE);
            if (next >= CRANK_TURNS) {
              onCleared();
            }
          }}
        >
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            style={{ transform: `rotate(${String(turned * 90)}deg)` }}
          >
            <circle cx="32" cy="32" r="8" />
            <path d="M32 32 L32 8" />
            <circle cx="32" cy="8" r="5" />
          </svg>
          <span class="jam-crank-count" aria-hidden="true">
            {turned}/{CRANK_TURNS}
          </span>
        </button>
      </div>
    </div>
  );
}
