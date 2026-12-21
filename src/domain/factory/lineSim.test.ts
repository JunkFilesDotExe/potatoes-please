import { describe, expect, it } from 'vitest';
import { generateTuber } from '../potato/tuberGenerator';
import { summarizeTuber } from '../potato/tuberMetrics';
import type { VarietyId } from '../potato/variety';
import { getDayDirective } from '../rules/directives';
import { evaluateInspection } from '../rules/grading';
import {
  clearJam,
  createLineState,
  deskQueue,
  DRUM_LOOP_SECONDS,
  runLine,
  runLineUntilDesk,
  takeFromDesk,
  type LineContext,
  type LineState,
} from './lineSim';
import {
  buildLineGraph,
  DESK_QUEUE_CAPACITY,
  filterPort,
  MAX_DRUM_PASSES,
  routeItem,
  type StationKind,
} from './productionLine';

const STRICT = getDayDirective(3);
const POOL: readonly VarietyId[] = ['russet', 'red_import', 'sprouted', 'green_contraband'];

function context(jams = false, drumOverhauled = false): LineContext {
  return {
    directive: STRICT,
    seed: 77,
    jams,
    drumOverhauled,
    spawn: (index) => generateTuber(POOL[index % POOL.length] ?? 'russet', 500 + index * 13),
  };
}

function line(stations: readonly StationKind[]): LineState {
  return createLineState(buildLineGraph(stations));
}

describe('line layout', () => {
  it('runs straight from the sack to the desk with no machines', () => {
    const graph = buildLineGraph([]);
    expect(graph.nodes.map((node) => node.kind)).toEqual(['sack', 'desk']);
    expect(graph.edges).toHaveLength(1);
  });

  it('puts machines in their fixed places and drops a recirculator with no drum', () => {
    const graph = buildLineGraph(['filter', 'recirculator', 'washer']);
    expect(graph.nodes.map((node) => node.kind)).toEqual([
      'sack',
      'washer',
      'filter',
      'desk',
      'pot',
      'chute',
    ]);
  });

  it('loops the recirculator back into the drum and splits the filter three ways', () => {
    const graph = buildLineGraph(['washer', 'drum', 'recirculator', 'corer', 'filter']);
    expect(graph.edges.map((edge) => edge.port).sort()).toEqual(
      ['loop', 'out', 'out', 'out', 'out', 'out', 'pass', 'rework', 'reject'].sort(),
    );
    const loop = graph.edges.find((edge) => edge.port === 'loop');
    expect(graph.nodes[loop?.from ?? -1]?.kind).toBe('recirculator');
    expect(graph.nodes[loop?.to ?? -1]?.kind).toBe('drum');
  });
});

describe('optical filter', () => {
  it('rejects what shows solanine and sends work it can see to the desk', () => {
    const raw = summarizeTuber(generateTuber('russet', 3));
    expect(filterPort(raw, STRICT)).toBe('rework');
    const contraband = generateTuber('green_contraband', 3);
    contraband.sides.front.skinDepth.fill(0);
    expect(filterPort(summarizeTuber(contraband), STRICT)).toBe('reject');
  });

  it('catches a green tuber by its tint even when nothing shows on it', () => {
    const tuber = generateTuber('green_contraband', 3);
    for (const side of [tuber.sides.front, tuber.sides.back]) {
      side.dirtDepth.fill(0);
      side.skinDepth.fill(0);
      side.defectKind.fill(0);
      side.defectDepth.fill(0);
    }
    expect(filterPort(summarizeTuber(tuber), STRICT)).not.toBe('reject');
    expect(routeItem('filter', { index: 0, tuber, drumPasses: 0 }, STRICT)).toBe('reject');
  });
});

describe('line run', () => {
  it('hands the desk untouched potatoes when no machine stands on the line', () => {
    const run = runLineUntilDesk(line([]), context());
    const [first] = deskQueue(run.line);
    expect(first?.index).toBe(0);
    expect(first === undefined ? 0 : summarizeTuber(first.tuber).skinRemainingRatio).toBe(1);
  });

  it('stops the sack once the desk queue and belts are full', () => {
    const run = runLine(line([]), 60, context());
    expect(deskQueue(run.line)).toHaveLength(DESK_QUEUE_CAPACITY);
    const later = runLine(run.line, 60, context());
    expect(later.line.nextIndex).toBe(run.line.nextIndex);
    const taken = takeFromDesk(later.line);
    expect(taken.item?.index).toBe(0);
    expect(deskQueue(taken.line)).toHaveLength(DESK_QUEUE_CAPACITY - 1);
  });

  it('sends a potato back through the drum until the skin is gone or it has had its passes', () => {
    const run = runLine(line(['drum', 'recirculator']), 90, context());
    const queue = deskQueue(run.line);
    expect(queue.length).toBeGreaterThan(0);
    for (const item of queue) {
      const skin = summarizeTuber(item.tuber).skinRemainingRatio;
      expect(item.drumPasses).toBeGreaterThanOrEqual(1);
      expect(skin <= STRICT.maxSkinRemainingRatio || item.drumPasses === MAX_DRUM_PASSES).toBe(
        true,
      );
    }
  });

  it('jams only on a first drum pass, and runs a looped pass short', () => {
    const ctx = context(true);
    let state = line(['drum', 'recirculator']);
    const drum = state.graph.nodes.findIndex((node) => node.kind === 'drum');
    let jams = 0;
    let loopedStarts = 0;
    for (let i = 0; i < 3000; i += 1) {
      state = runLine(state, 0.1, ctx).line;
      while (deskQueue(state).length > 0) {
        state = takeFromDesk(state).line;
      }
      const station = state.stations[drum];
      if (station?.jammed === true) {
        expect(station.item?.drumPasses).toBe(0);
        jams += 1;
        state = clearJam(state, drum, ctx);
      } else if (station?.item != null && !station.finished && station.item.drumPasses > 0) {
        expect(station.remaining).toBeLessThanOrEqual(DRUM_LOOP_SECONDS);
        loopedStarts += 1;
      }
    }
    expect(jams).toBeGreaterThan(0);
    expect(loopedStarts).toBeGreaterThan(0);
  });

  it('never locks the drum and the recirculator up while the desk keeps up', () => {
    let state = line(['drum', 'recirculator']);
    let lastIndex = 0;
    for (let minute = 0; minute < 5; minute += 1) {
      for (let s = 0; s < 60; s += 1) {
        state = runLine(state, 1, context()).line;
        while (deskQueue(state).length > 0) {
          state = takeFromDesk(state).line;
        }
      }
      expect(state.nextIndex).toBeGreaterThan(lastIndex);
      lastIndex = state.nextIndex;
    }
  });

  it('lets the filter pot clean potatoes, chute visible contraband and pass the rest on', () => {
    const full = line(['washer', 'drum', 'recirculator', 'corer', 'filter']);
    const ctx = context();
    let state = full;
    const potted: boolean[] = [];
    const chuted: VarietyId[] = [];
    for (let i = 0; i < 12; i += 1) {
      const run = runLine(state, 30, ctx);
      for (const delivery of run.deliveries) {
        const summary = summarizeTuber(delivery.item.tuber);
        if (delivery.bin === 'pot') {
          potted.push(
            evaluateInspection(delivery.item.tuber.variety, summary, 'pot', STRICT).passed,
          );
        } else {
          chuted.push(delivery.item.tuber.variety);
        }
      }
      state = run.line;
      while (deskQueue(state).length > 0) {
        state = takeFromDesk(state).line;
      }
    }
    expect(potted.length).toBeGreaterThan(5);
    expect(potted.filter((passed) => passed).length).toBeGreaterThan(potted.length * 0.8);
    expect(chuted.every((variety) => variety === 'green_contraband')).toBe(true);
  });

  it('runs the same however its time is sliced', () => {
    const stations: StationKind[] = ['washer', 'drum', 'recirculator', 'corer', 'filter'];
    const fingerprint = (slice: number): string => {
      let state = line(stations);
      const delivered: string[] = [];
      for (let t = 0; t < 25 - 1e-9; t += slice) {
        const run = runLine(state, Math.min(slice, 25 - t), context(true));
        state = run.line;
        delivered.push(...run.deliveries.map((d) => `${d.bin}${String(d.item.index)}`));
      }
      const stationsNow = state.stations.map(
        (s) => `${String(s.item?.index ?? '-')}:${s.remaining.toFixed(3)}:${String(s.jammed)}`,
      );
      const belts = state.belts.map((belt) => belt.map((item) => item.index).join(','));
      return [state.nextIndex, delivered.join(' '), stationsNow.join(' '), belts.join('|')].join('/');
    };
    const whole = fingerprint(25);
    expect(fingerprint(1)).toBe(whole);
    expect(fingerprint(1 / 60)).toBe(whole);
    expect(fingerprint(7 / 60)).toBe(whole);
  });

  it('books every potato that reaches a bin before the run ends', () => {
    const stations: StationKind[] = ['washer', 'drum', 'recirculator', 'corer', 'filter'];
    let state = line(stations);
    let delivered = 0;
    for (let i = 0; i < 300; i += 1) {
      const run = runLine(state, 0.1, context());
      state = run.line;
      delivered += run.deliveries.length;
      state.graph.edges.forEach((edge, e) => {
        const kind = state.graph.nodes[edge.to]?.kind;
        if (kind === 'pot' || kind === 'chute') {
          expect(state.belts[e]).toHaveLength(0);
        }
      });
    }
    expect(delivered).toBeGreaterThan(0);
  });

  it('leaves the line state it was given as it was', () => {
    const stations: StationKind[] = ['washer', 'drum', 'recirculator', 'corer'];
    const start = runLine(line(stations), 6, context()).line;
    const skins = (state: LineState): number[] =>
      state.belts.flat().map((item) => summarizeTuber(item.tuber).skinRemainingRatio);
    const before = skins(start);
    const first = runLine(start, 10, context());
    expect(skins(start)).toEqual(before);
    const again = runLine(start, 10, context());
    expect(deskQueue(again.line).map((item) => item.index)).toEqual(
      deskQueue(first.line).map((item) => item.index),
    );
  });

  it('jams the drum now and then and starts again once cleared', () => {
    const ctx = context(true);
    let state = line(['drum']);
    let jammedAt = -1;
    for (let i = 0; i < 600 && jammedAt < 0; i += 1) {
      state = runLine(state, 1, ctx).line;
      while (deskQueue(state).length > 0) {
        state = takeFromDesk(state).line;
      }
      jammedAt = state.stations.findIndex((station) => station.jammed);
    }
    expect(jammedAt).toBeGreaterThan(0);
    const stuck = runLine(state, 30, ctx).line;
    expect(stuck.stations[jammedAt]?.jammed).toBe(true);
    const cleared = clearJam(stuck, jammedAt, ctx);
    expect(cleared.stations[jammedAt]?.jammed).toBe(false);
    expect(cleared.stations[jammedAt]?.item?.drumPasses).toBe(1);
  });

  it('runs an overhauled drum faster and never jams it', () => {
    const plain = context(true);
    const overhauled = context(true, true);
    const deliveredIn = (ctx: LineContext): { delivered: number; jams: number } => {
      let state = line(['drum']);
      let delivered = 0;
      let jams = 0;
      for (let i = 0; i < 300; i += 1) {
        state = runLine(state, 1, ctx).line;
        while (deskQueue(state).length > 0) {
          state = takeFromDesk(state).line;
          delivered += 1;
        }
        const jammed = state.stations.findIndex((station) => station.jammed);
        if (jammed > 0) {
          jams += 1;
          state = clearJam(state, jammed, ctx);
        }
      }
      return { delivered, jams };
    };
    const before = deliveredIn(plain);
    const after = deliveredIn(overhauled);
    expect(before.jams).toBeGreaterThan(0);
    expect(after.jams).toBe(0);
    expect(after.delivered).toBeGreaterThan(before.delivered * 1.15);
  });
});
