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
}

/**
 * A close look at a jammed machine with a crank on its side. Each press turns it a quarter; the
 * last one frees the machine. The line's clock keeps running meanwhile.
 */
export function JamCrank({ text, kind, onCues, onCleared, onClose }: JamCrankProps) {
  const [turned, setTurned] = useState(0);
  const crankRef = useRef<HTMLButtonElement | null>(null);
  const blueprint = STATION_BLUEPRINT[kind];

  useEffect(() => {
    crankRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      class="jam-crank-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jam-crank-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onClose();
        }
      }}
    >
      <div class="jam-crank-card">
        <div class="jam-crank-top">
          <h2 id="jam-crank-title" class="jam-crank-title">
            {text.line.crankTitle}: {text.blueprints[blueprint].name}
          </h2>
          <button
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
