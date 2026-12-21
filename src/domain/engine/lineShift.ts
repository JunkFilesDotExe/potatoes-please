import {
  clearJam,
  deskQueue,
  runLine,
  runLineUntilDesk,
  takeFromDesk,
  takeFromSack,
  type LineContext,
  type LineDelivery,
  type LineState,
} from '../factory/lineSim';
import type { StationKind } from '../factory/productionLine';
import { summarizeTuber } from '../potato/tuberMetrics';
import type { DirectiveSet } from '../rules/directives';
import { evaluateInspection } from '../rules/grading';
import type { DomainEvent, ShiftCommandResult, ShiftState } from './shiftEngine';
import { spawnNextTuber } from './tuberSpawner';

/** How the line is driven today: what it draws from the sack and whether machines can jam. */
export function lineContextFor(
  seed: number,
  dayNumber: number,
  directive: DirectiveSet,
  drumOverhauled: boolean,
): LineContext {
  return {
    directive,
    seed: (seed ^ Math.imul(dayNumber, 0x2545f491)) >>> 0,
    jams: directive.shiftSeconds !== null,
    drumOverhauled,
    spawn: (index) => spawnNextTuber(seed, dayNumber, index, directive),
  };
}

/**
 * The machines that stand on the line today. Before line shifts begin every potato comes to the
 * desk, so the optical filter stays off and can't fill the pot ahead of the player.
 */
export function stationsForDay(
  stations: readonly StationKind[],
  directive: DirectiveSet,
): readonly StationKind[] {
  return directive.shiftSeconds === null ? stations.filter((kind) => kind !== 'filter') : stations;
}

function contextOf(state: ShiftState): LineContext {
  return lineContextFor(state.seed, state.dayNumber, state.directive, state.loadout.drumOverhauled);
}

/**
 * The share of the piece rate paid for a potato the line sorted on its own. The Ministry pays for
 * hands on the knife; a machine's potato counts toward the quota all the same.
 */
export const LINE_PAY_SHARE = 0.6;

/**
 * Books the potatoes the line put straight into the pot or the chute. The machines' calls are
 * graded like the player's, but they don't sway the inspector's mood or the player's streak.
 */
export function recordLineDeliveries(
  state: ShiftState,
  deliveries: readonly LineDelivery[],
): ShiftCommandResult {
  let next = state;
  const events: DomainEvent[] = [];
  for (const delivery of deliveries) {
    const { tuber } = delivery.item;
    const graded = evaluateInspection(
      tuber.variety,
      summarizeTuber(tuber),
      delivery.bin,
      next.directive,
      { payBonusPerCleanTuber: next.loadout.payBonusPerCleanTuber },
    );
    const judgment = graded.passed
      ? { ...graded, payDelta: Math.round(graded.payDelta * LINE_PAY_SHARE) }
      : graded;
    const quotaCompleted = next.quotaCompleted + (judgment.passed ? 1 : 0);
    next = {
      ...next,
      quotaCompleted,
      tubersJudged: next.tubersJudged + 1,
      lineJudged: next.lineJudged + 1,
      citationsIssued: next.citationsIssued + judgment.citations.length,
      earningsTotal: next.earningsTotal + Math.max(0, judgment.payDelta),
      penaltiesTotal: next.penaltiesTotal + Math.max(0, -judgment.payDelta),
      lastLineJudgment: judgment.passed ? next.lastLineJudgment : judgment,
    };
    events.push({
      type: 'TuberJudged',
      source: 'line',
      dayNumber: next.dayNumber,
      judgment,
      quotaCompleted,
      quotaTarget: next.directive.quotaTarget,
    });
    let running = next.citationsIssued - judgment.citations.length;
    for (const citation of judgment.citations) {
      running += 1;
      events.push({ type: 'CitationIssued', source: 'line', citation, totalCitations: running });
    }
  }
  return { state: next, events };
}

/**
 * Puts the next waiting potato on the empty desk. On a day without a clock the line is run ahead
 * until one arrives. On a line shift the belt's potato comes first; with nothing on the belt the
 * player takes a raw one straight from the sack, so the desk is never idle while the clock runs.
 */
export function refillDesk(state: ShiftState): ShiftCommandResult {
  if (!state.deskEmpty) {
    return { state, events: [] };
  }
  let line: LineState = state.line;
  let booked: ShiftCommandResult = { state, events: [] };
  if (deskQueue(line).length === 0 && state.directive.shiftSeconds === null) {
    const run = runLineUntilDesk(line, contextOf(state));
    line = run.line;
    booked = recordLineDeliveries(state, run.deliveries);
  }
  const fromBelt = takeFromDesk(line);
  const taken =
    fromBelt.item === null && state.directive.shiftSeconds !== null
      ? takeFromSack(line, contextOf(state))
      : fromBelt;
  if (taken.item === null) {
    return { state: { ...booked.state, line }, events: booked.events };
  }
  return {
    state: { ...booked.state, line: taken.line, currentTuber: taken.item.tuber, deskEmpty: false },
    events: [...booked.events, { type: 'TuberArrived', variety: taken.item.tuber.variety }],
  };
}

/**
 * Ends the day once the quota is met, or when a line shift's clock runs out; a short quota is
 * fined per missing potato.
 */
export function finishIfDone(
  state: ShiftState,
  events: readonly DomainEvent[],
): ShiftCommandResult {
  if (state.phase !== 'active') {
    return { state, events };
  }
  const quotaMet = state.quotaCompleted >= state.directive.quotaTarget;
  const limit = state.directive.shiftSeconds;
  const clockOut = limit !== null && state.elapsedSeconds >= limit;
  if (!quotaMet && !clockOut) {
    return { state, events };
  }
  const shortfall = quotaMet ? 0 : state.directive.quotaTarget - state.quotaCompleted;
  const shortfallFine = shortfall * state.directive.penaltyPerCitation;
  return {
    state: { ...state, phase: 'day_complete', shortfall, shortfallFine },
    events: [
      ...events,
      {
        type: 'DayCompleted',
        dayNumber: state.dayNumber,
        quotaCompleted: state.quotaCompleted,
        citationsIssued: state.citationsIssued,
        netEarnings: state.earningsTotal - state.penaltiesTotal - shortfallFine,
        shortfall,
      },
    ],
  };
}

/**
 * Lets time pass on a line shift: the clock runs, the line works, and the desk gets the next
 * potato if it was empty. Days without a clock don't run on time, so this does nothing there.
 */
export function tickShift(state: ShiftState, seconds: number): ShiftCommandResult {
  const limit = state.directive.shiftSeconds;
  if (state.phase !== 'active' || limit === null || seconds <= 0) {
    return { state, events: [] };
  }
  const step = Math.min(seconds, limit - state.elapsedSeconds);
  const run = runLine(state.line, step, contextOf(state));
  const booked = recordLineDeliveries(
    { ...state, line: run.line, elapsedSeconds: state.elapsedSeconds + step },
    run.deliveries,
  );
  const refilled = refillDesk(booked.state);
  return finishIfDone(refilled.state, [...booked.events, ...refilled.events]);
}

/** The player clears a jammed machine on the line. */
export function clearLineJam(state: ShiftState, nodeId: number): ShiftCommandResult {
  if (state.phase !== 'active') {
    return { state, events: [] };
  }
  const line = clearJam(state.line, nodeId, contextOf(state));
  if (line === state.line) {
    return { state, events: [] };
  }
  return { state: { ...state, line }, events: [{ type: 'JamCleared', nodeId }] };
}
