import { describe, expect, it } from 'vitest';
import {
  cleanCurrentTuberDefects,
  completeCurrentDay,
  spawnVarietyInShift,
  stripCurrentTuberSkin,
} from './shiftDevCommands';
import {
  applyBoardStroke,
  flipCurrentTuber,
  judgeCurrentTuber,
  selectTool,
  startDay,
  type ShiftState,
} from './shiftEngine';
import { SHOCK_WORKER_PAY_BONUS } from '../economy/blueprints';
import { BASE_LOADOUT, createLoadout } from '../economy/loadout';
import { summarizeTuber } from '../potato/tuberMetrics';

function peelTuberCompletely(state: ShiftState): ShiftState {
  const { front, back } = state.currentTuber.sides;
  front.dirtDepth.fill(0);
  front.skinDepth.fill(0);
  front.defectKind.fill(0);
  front.defectDepth.fill(0);
  back.dirtDepth.fill(0);
  back.skinDepth.fill(0);
  back.defectKind.fill(0);
  back.defectDepth.fill(0);
  return state;
}

describe('shiftEngine', () => {
  it('gates tool selection by directive and blueprints and emits deterministic events', () => {
    const day1Start = startDay(1, 100);
    expect(day1Start.events[0]?.type).toBe('DayStarted');
    expect(day1Start.state.activeTool).toBe('paring_knife');

    const lockedSelect = selectTool(day1Start.state, 'bourgeois_peeler');
    expect(lockedSelect.events).toEqual([]);
    expect(lockedSelect.state.activeTool).toBe('paring_knife');

    expect(selectTool(startDay(2, 100).state, 'bourgeois_peeler').events).toEqual([]);

    const day2Start = startDay(2, 100, createLoadout(['bourgeois_peeler']));
    expect(day2Start.state.availableTools).toEqual(['paring_knife', 'bourgeois_peeler']);
    const unlockedSelect = selectTool(day2Start.state, 'bourgeois_peeler');
    expect(unlockedSelect.events).toEqual([{ type: 'ToolSelected', tool: 'bourgeois_peeler' }]);
    expect(unlockedSelect.state.activeTool).toBe('bourgeois_peeler');
  });

  it('tracks strokes and flips across front and back faces', () => {
    const started = startDay(1, 42);
    const stroked = applyBoardStroke(started.state, {
      fromX: 0.3,
      fromY: 0.5,
      toX: 0.7,
      toY: 0.5,
      speedNormalized: 0.2,
    });

    const strokeEvent = stroked.events[0];
    expect(stroked.state).not.toBe(started.state);
    expect(strokeEvent?.type).toBe('StrokeApplied');
    if (strokeEvent?.type === 'StrokeApplied') {
      expect(strokeEvent.side).toBe('front');
      expect(strokeEvent.result.cellsTouched).toBeGreaterThan(0);
      expect(strokeEvent.summary.front.skinRemainingRatio).toBeLessThan(1);
      expect(strokeEvent.summary.back.skinRemainingRatio).toBe(1);
    }

    const flipped = flipCurrentTuber(stroked.state);
    expect(flipped.events).toEqual([{ type: 'TuberFlipped', activeSide: 'back' }]);
    expect(flipped.state.currentTuber.activeSide).toBe('back');
  });

  it('prevents quota cheesing via false rejects and completes Day 1 when quota is legitimately met', () => {
    let { state } = startDay(1, 50);

    const cheeseAttempt = judgeCurrentTuber(state, 'chute');
    state = cheeseAttempt.state;
    expect(state.quotaCompleted).toBe(0);
    expect(state.citationsIssued).toBe(1);
    expect(state.penaltiesTotal).toBeGreaterThan(0);
    expect(cheeseAttempt.events.some((e) => e.type === 'CitationIssued')).toBe(true);

    let lastEvents = cheeseAttempt.events;
    for (let i = 0; i < state.directive.quotaTarget; i += 1) {
      peelTuberCompletely(state);
      const result = judgeCurrentTuber(state, 'pot');
      state = result.state;
      lastEvents = result.events;
    }

    expect(state.phase).toBe('day_complete');
    expect(state.quotaCompleted).toBe(state.directive.quotaTarget);
    expect(lastEvents.some((e) => e.type === 'DayCompleted')).toBe(true);
  });

  it('pays the shock-worker bonus on Ministry days', () => {
    // Seed 51 opens Day 2 on a sprouted potato that passes once peeled (seed 50 is contraband).
    const plain = startDay(2, 51).state;
    const kitted = startDay(2, 51, createLoadout(['shock_worker_badge'])).state;

    const plainPay = judgeCurrentTuber(peelTuberCompletely(plain), 'pot').state.earningsTotal;
    const kittedPay = judgeCurrentTuber(peelTuberCompletely(kitted), 'pot').state.earningsTotal;
    expect(plainPay).toBeGreaterThan(0);
    expect(kittedPay - plainPay).toBe(SHOCK_WORKER_PAY_BONUS);
  });

  it('leaves requisitioned kit out of Babushka’s kitchen', () => {
    const kitchen = startDay(1, 50, createLoadout(['bourgeois_peeler', 'inspection_lamp'])).state;
    expect(kitchen.loadout).toEqual(BASE_LOADOUT);
    expect(kitchen.availableTools).toEqual(['paring_knife']);
  });

  it('sends every potato of a Ministry day through the kitchen helpers', () => {
    const helpers = createLoadout(['soaking_tub', 'peeler_drum']);
    let state = startDay(4, 31, helpers).state;
    for (let i = 0; i < 3; i += 1) {
      const summary = summarizeTuber(state.currentTuber);
      expect(summary.front.skinRemainingRatio).toBeLessThan(0.3);
      expect(summary.back.skinRemainingRatio).toBeLessThan(0.3);
      state = judgeCurrentTuber(peelTuberCompletely(state), 'pot').state;
    }
    const kitchen = startDay(1, 31, helpers).state;
    expect(summarizeTuber(kitchen.currentTuber).skinRemainingRatio).toBe(1);
  });

  it('wastes less flesh peeling a whole potato fast with the honed knife', () => {
    const rasterPeel = (start: ShiftState): number => {
      let state = start;
      for (let pass = 0; pass < 2; pass += 1) {
        for (let y = 0.15; y <= 0.85; y += 0.03) {
          state = applyBoardStroke(state, {
            fromX: 0.1,
            fromY: y,
            toX: 0.9,
            toY: y,
            speedNormalized: 0.85,
          }).state;
        }
        state = flipCurrentTuber(state).state;
      }
      return summarizeTuber(state.currentTuber).fleshWasteRatio;
    };
    for (const seed of [50, 51, 52]) {
      const plain = rasterPeel(startDay(2, seed).state);
      const honed = rasterPeel(startDay(2, seed, createLoadout(['honed_knife'])).state);
      expect(honed).toBeLessThan(plain * 0.85);
    }
  });

  it('supports deterministic dev helper commands without DOM', () => {
    const started = startDay(2, 100);
    const spawned = spawnVarietyInShift(started.state, 'green_contraband');
    expect(spawned.state.currentTuber.variety).toBe('green_contraband');

    const stripped = stripCurrentTuberSkin(spawned.state);
    expect(stripped.state.currentTuber.sides.front.skinDepth.every((v) => v === 0)).toBe(true);

    const cleaned = cleanCurrentTuberDefects(stripped.state);
    expect(cleaned.state.currentTuber.sides.front.defectDepth.every((v) => v === 0)).toBe(true);

    const finished = completeCurrentDay(cleaned.state);
    expect(finished.state.phase).toBe('day_complete');
    expect(finished.events[0]?.type).toBe('DayCompleted');
  });
});
