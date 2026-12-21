import { describe, expect, it } from 'vitest';
import { BASE_LOADOUT, type ShiftLoadout } from '../economy/loadout';
import type { StationKind } from '../factory/productionLine';
import { deskQueue } from '../factory/lineSim';
import { summarizeTuber } from '../potato/tuberMetrics';
import { LINE_SHIFT_FIRST_DAY, LINE_SHIFT_SECONDS } from '../rules/directives';
import { clearLineJam, LINE_PAY_SHARE, tickShift } from './lineShift';
import { judgeCurrentTuber, startDay, type DomainEvent, type ShiftState } from './shiftEngine';

function withStations(stations: readonly StationKind[]): ShiftLoadout {
  return { ...BASE_LOADOUT, stations };
}

const FULL_LINE: StationKind[] = ['washer', 'drum', 'recirculator', 'corer', 'filter'];

/**
 * Runs the clock in half-second ticks; a working player pots whatever reaches the desk and
 * clears jams.
 */
function runFor(
  state: ShiftState,
  seconds: number,
  working = false,
): { state: ShiftState; events: DomainEvent[] } {
  let current = state;
  const events: DomainEvent[] = [];
  for (let t = 0; t < seconds && current.phase === 'active'; t += 0.5) {
    const outcome = tickShift(current, 0.5);
    current = outcome.state;
    events.push(...outcome.events);
    // A working player clears one potato per half second. Chuting raw potatoes from the sack
    // would meet the quota on contraband alone and end the day, so everything goes in the pot.
    if (working && !current.deskEmpty && current.phase === 'active') {
      const judged = judgeCurrentTuber(current, 'pot');
      current = judged.state;
      events.push(...judged.events);
    }
    const jammed = current.line.stations.findIndex((station) => station.jammed);
    if (working && jammed > 0) {
      current = clearLineJam(current, jammed).state;
    }
  }
  return { state: current, events };
}

describe('line shifts', () => {
  it('keeps a potato on the desk at all times on a day without a clock', () => {
    let state = startDay(3, 12, withStations(['washer', 'drum'])).state;
    for (let i = 0; i < 4; i += 1) {
      expect(state.deskEmpty).toBe(false);
      expect(summarizeTuber(state.currentTuber).skinRemainingRatio).toBeLessThan(0.3);
      state = judgeCurrentTuber(state, 'chute').state;
    }
    expect(tickShift(state, 30).state).toBe(state);
  });

  it('keeps the optical filter off until line shifts begin, so the desk gets every potato', () => {
    for (const seed of [13, 46, 67]) {
      const state = startDay(2, seed, withStations(FULL_LINE)).state;
      expect(state.phase).toBe('active');
      expect(state.deskEmpty).toBe(false);
      expect(state.lineJudged).toBe(0);
      expect(state.line.graph.nodes.some((node) => node.kind === 'filter')).toBe(false);
    }
    const lineDay = startDay(LINE_SHIFT_FIRST_DAY, 13, withStations(FULL_LINE)).state;
    expect(lineDay.line.graph.nodes.some((node) => node.kind === 'filter')).toBe(true);
  });

  it('runs on the clock from the first line shift on', () => {
    const opened = startDay(LINE_SHIFT_FIRST_DAY, 12, withStations([])).state;
    expect(opened.directive.shiftSeconds).toBe(LINE_SHIFT_SECONDS);
    const ticked = tickShift(opened, 1);
    expect(ticked.state.elapsedSeconds).toBe(1);
  });

  it('hands the player a raw potato from the sack while the belt to the desk is empty', () => {
    const opened = startDay(LINE_SHIFT_FIRST_DAY, 12, withStations(['washer', 'drum'])).state;
    expect(opened.deskEmpty).toBe(false);
    expect(deskQueue(opened.line)).toHaveLength(0);
    expect(summarizeTuber(opened.currentTuber).skinRemainingRatio).toBeGreaterThan(0.9);
    const judged = judgeCurrentTuber(opened, 'chute');
    expect(judged.state.deskEmpty).toBe(false);
    expect(judged.events.some((event) => event.type === 'TuberArrived')).toBe(true);
  });

  it('takes the belt potato before reaching into the sack', () => {
    let state = startDay(LINE_SHIFT_FIRST_DAY, 12, withStations(['washer', 'drum'])).state;
    for (let i = 0; i < 40 && deskQueue(state.line).length === 0; i += 1) {
      state = tickShift(state, 0.5).state;
    }
    const waiting = deskQueue(state.line)[0];
    expect(waiting).toBeDefined();
    const next = judgeCurrentTuber(state, 'chute').state;
    expect(next.currentTuber).toBe(waiting?.tuber);
  });

  it('lets the filter fill the pot while the player keeps the desk clear', () => {
    const opened = startDay(LINE_SHIFT_FIRST_DAY, 12, withStations(FULL_LINE)).state;
    const idle = runFor(opened, 120);
    const { state, events } = runFor(opened, 120, true);
    const fromLine = events.filter(
      (event) => event.type === 'TuberJudged' && event.source === 'line',
    );
    expect(fromLine.length).toBeGreaterThan(10);
    expect(state.lineJudged).toBe(fromLine.length);
    const linePay = Math.round(opened.directive.payPerCleanTuber * LINE_PAY_SHARE);
    let linePasses = 0;
    for (const event of fromLine) {
      if (event.type === 'TuberJudged' && event.judgment.passed) {
        linePasses += 1;
        expect(event.judgment.payDelta).toBe(linePay);
      }
    }
    expect(linePasses).toBeGreaterThan(fromLine.length * 0.9);
    const deskPasses = events.filter(
      (event) => event.type === 'TuberJudged' && event.source === 'desk' && event.judgment.passed,
    ).length;
    expect(state.quotaCompleted).toBe(linePasses + deskPasses);
    expect(idle.state.lineJudged).toBeLessThan(state.lineJudged);
  });

  it('ends a line shift when the clock runs out and fines the missing potatoes', () => {
    const opened = startDay(LINE_SHIFT_FIRST_DAY, 12, withStations([])).state;
    const { state, events } = runFor(opened, LINE_SHIFT_SECONDS + 5);
    expect(state.phase).toBe('day_complete');
    expect(state.elapsedSeconds).toBe(LINE_SHIFT_SECONDS);
    expect(state.shortfall).toBe(state.directive.quotaTarget);
    expect(state.shortfallFine).toBe(
      state.directive.quotaTarget * state.directive.penaltyPerCitation,
    );
    const done = events.find((event) => event.type === 'DayCompleted');
    expect(done?.type === 'DayCompleted' ? done.shortfall : -1).toBe(state.directive.quotaTarget);
  });

  it('holds the line at a jam until the player clears it', () => {
    let state = startDay(LINE_SHIFT_FIRST_DAY, 5, withStations(['drum'])).state;
    let drum = -1;
    for (let i = 0; i < 400 && drum < 0 && state.phase === 'active'; i += 1) {
      state = tickShift(state, 0.5).state;
      if (!state.deskEmpty && state.phase === 'active') {
        state = judgeCurrentTuber(state, 'pot').state;
      }
      drum = state.line.stations.findIndex((station) => station.jammed);
    }
    expect(drum).toBeGreaterThan(0);
    const cleared = clearLineJam(state, drum);
    expect(cleared.events).toEqual([{ type: 'JamCleared', nodeId: drum }]);
    expect(cleared.state.line.stations[drum]?.jammed).toBe(false);
    expect(clearLineJam(cleared.state, drum).state).toBe(cleared.state);
  });
});
