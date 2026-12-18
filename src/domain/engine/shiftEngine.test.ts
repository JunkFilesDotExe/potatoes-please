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
import { createLoadout } from '../economy/loadout';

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

  it('pays the shock-worker bonus and cuts with the honed knife', () => {
    const plain = startDay(1, 50).state;
    const kitted = startDay(1, 50, createLoadout(['shock_worker_badge', 'honed_knife'])).state;

    const plainPay = judgeCurrentTuber(peelTuberCompletely(plain), 'pot').state.earningsTotal;
    const kittedPay = judgeCurrentTuber(peelTuberCompletely(kitted), 'pot').state.earningsTotal;
    expect(kittedPay - plainPay).toBe(3);

    const stroke = { fromX: 0.35, fromY: 0.5, toX: 0.65, toY: 0.5, speedNormalized: 0.9 };
    const plainCut = applyBoardStroke(startDay(1, 50).state, stroke).events[0];
    const honedCut = applyBoardStroke(startDay(1, 50, createLoadout(['honed_knife'])).state, stroke)
      .events[0];
    if (plainCut?.type !== 'StrokeApplied' || honedCut?.type !== 'StrokeApplied') {
      throw new Error('expected stroke events');
    }
    // A wider edge covers more of the potato per stroke and bites less flesh where it passes.
    const fleshPerCell = (result: { fleshRemoved: number; cellsTouched: number }): number =>
      result.fleshRemoved / result.cellsTouched;
    expect(honedCut.result.cellsTouched).toBeGreaterThan(plainCut.result.cellsTouched);
    expect(fleshPerCell(honedCut.result)).toBeLessThan(fleshPerCell(plainCut.result));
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
