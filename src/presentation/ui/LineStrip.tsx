import { useRef } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';
import type { BlueprintId } from '../../domain/economy/blueprints';
import type { ShiftState } from '../../domain/engine/shiftEngine';
import { deskQueue, workSeconds, type StationRuntime } from '../../domain/factory/lineSim';
import type { StationKind } from '../../domain/factory/productionLine';
import type { TuberJudgment } from '../../domain/rules/grading';
import { BlueprintArt } from './BlueprintArt';

/** The blueprint each machine on the line was built from, for its name and its drawing. */
export const STATION_BLUEPRINT: Readonly<Record<StationKind, BlueprintId>> = {
  washer: 'soaking_tub',
  drum: 'peeler_drum',
  recirculator: 'recirculator',
  corer: 'eye_corer',
  filter: 'optical_filter',
};

/** The canteen clock runs from eight in the morning to four in the afternoon. */
const SHIFT_START_MINUTES = 8 * 60;
const SHIFT_LENGTH_MINUTES = 8 * 60;
/** The last stretch of real time, in seconds, when the clock turns red. */
const LAST_CALL_SECONDS = 45;

function canteenTime(minutes: number): string {
  const whole = Math.floor(minutes);
  const hours = String(Math.floor(whole / 60)).padStart(2, '0');
  return `${hours}:${String(whole % 60).padStart(2, '0')}`;
}

function stationState(runtime: StationRuntime): 'idle' | 'working' | 'blocked' | 'jammed' {
  if (runtime.jammed) {
    return 'jammed';
  }
  if (runtime.item === null) {
    return 'idle';
  }
  return runtime.finished ? 'blocked' : 'working';
}

interface LineStripProps {
  readonly text: LocalizedText;
  readonly shift: ShiftState;
  readonly disabled: boolean;
  readonly onOpenJam: (nodeId: number) => void;
}

/**
 * The line shift across the top of the desk: the canteen clock, then each machine in order with
 * the potatoes riding the belt between them, and the queue waiting for the desk. A jammed machine
 * is a button that opens its crank.
 */
export function LineStrip({ text, shift, disabled, onOpenJam }: LineStripProps) {
  // Each new wrong call by the machines replays the fine notice; an old one stays put.
  const fine = useRef<{ judgment: TuberJudgment | null; key: number }>({ judgment: null, key: 0 });
  if (fine.current.judgment !== shift.lastLineJudgment) {
    fine.current = { judgment: shift.lastLineJudgment, key: fine.current.key + 1 };
  }
  const limit = shift.directive.shiftSeconds;
  if (limit === null) {
    return null;
  }
  const { line } = shift;
  const share = Math.min(1, shift.elapsedSeconds / limit);
  const now = canteenTime(SHIFT_START_MINUTES + share * SHIFT_LENGTH_MINUTES);
  const endsAt = canteenTime(SHIFT_START_MINUTES + SHIFT_LENGTH_MINUTES);
  const lastCall = limit - shift.elapsedSeconds <= LAST_CALL_SECONDS;
  const beltLoad = (nodeId: number): number =>
    line.graph.edges.reduce(
      (sum, edge, index) =>
        edge.to === nodeId && edge.port !== 'loop' ? sum + (line.belts[index]?.length ?? 0) : sum,
      0,
    );
  const queued = deskQueue(line).length;

  return (
    <section class="line-strip" aria-label={text.line.stripLabel}>
      <div
        class={`line-clock${lastCall ? ' is-last-call' : ''}`}
        role="timer"
        aria-label={text.line.clockLabel(endsAt)}
      >
        <span class="line-clock-time">{now}</span>
        <span class="line-clock-bar" style={{ '--share': String(share) }} aria-hidden="true" />
      </div>
      <ol class="line-slots">
        {line.graph.nodes.map((node) => {
          if (node.kind === 'sack' || node.kind === 'pot' || node.kind === 'chute') {
            return null;
          }
          const load = beltLoad(node.id);
          const belt = (
            <span class="line-belt" aria-hidden="true">
              {Array.from({ length: Math.min(load, 3) }, (_, i) => (
                <span key={i} class="line-belt-item" />
              ))}
            </span>
          );
          if (node.kind === 'desk') {
            return (
              <li key={node.id} class={`line-slot line-desk${queued > 0 ? ' has-queue' : ''}`}>
                {belt}
                <span class="line-desk-text">
                  <span class="line-desk-label">{text.line.desk}</span>
                  <span class="line-desk-queue">{text.line.deskQueue(queued)}</span>
                </span>
              </li>
            );
          }
          const runtime = line.stations[node.id];
          if (runtime === undefined) {
            return null;
          }
          const state = stationState(runtime);
          const overhauled = node.kind === 'drum' && shift.loadout.drumOverhauled;
          const blueprint = STATION_BLUEPRINT[node.kind];
          const name = text.blueprints[blueprint].name;
          const progress =
            state === 'working' && runtime.item !== null
              ? 1 - runtime.remaining / workSeconds(node.kind, runtime.item, overhauled)
              : 0;
          const body = (
            <>
              <BlueprintArt id={overhauled ? 'drum_overhaul' : blueprint} />
              <span class="line-machine-progress" style={{ '--progress': String(progress) }} />
            </>
          );
          return (
            <li key={node.id} class={`line-slot line-${node.kind} is-${state}`}>
              {belt}
              {state === 'jammed' ? (
                <button
                  type="button"
                  class="line-machine"
                  disabled={disabled}
                  aria-label={`${name}: ${text.line.jammed.toLowerCase()}. ${text.line.tapToClear}`}
                  onClick={() => {
                    onOpenJam(node.id);
                  }}
                >
                  {body}
                  <span class="line-jam-tag" aria-hidden="true">
                    {text.line.jammed}
                  </span>
                </button>
              ) : (
                <span class="line-machine" role="img" aria-label={`${name}: ${text.line[state]}`}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {fine.current.judgment !== null ? (
        <p key={fine.current.key} class="line-fine" role="status">
          {text.line.lineFine(Math.max(0, -fine.current.judgment.payDelta))}
        </p>
      ) : null}
    </section>
  );
}
