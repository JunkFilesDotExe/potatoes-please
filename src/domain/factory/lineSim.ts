import { createSeededRng } from '../engine/prng';
import { summarizeTuber } from '../potato/tuberMetrics';
import { cloneTuber, type TuberState } from '../potato/tuberBuffer';
import type { DirectiveSet } from '../rules/directives';
import { coreTuber } from './eyeCorer';
import { drumPeelTuber, soakTuber } from './prepStations';
import {
  routeItem,
  SACK_INTERVAL_SECONDS,
  STATION_SECONDS,
  type LineGraph,
  type LineItem,
  type PortId,
  type StationKind,
} from './productionLine';

/** What one machine on the line is doing right now. */
export interface StationRuntime {
  readonly item: LineItem | null;
  /** Seconds of work left on the item. */
  readonly remaining: number;
  /** Done with the item and waiting for room on the belt ahead. */
  readonly finished: boolean;
  /** Stuck until the player clears it; the item stays inside. */
  readonly jammed: boolean;
}

export interface LineState {
  readonly graph: LineGraph;
  /** One entry per node, by node id. */
  readonly stations: readonly StationRuntime[];
  /** The potatoes on each belt, front first, by edge index. */
  readonly belts: readonly (readonly LineItem[])[];
  /** Index the next potato out of the sack gets. */
  readonly nextIndex: number;
  readonly sackCooldown: number;
}

export interface LineContext {
  readonly directive: DirectiveSet;
  readonly seed: number;
  /** Whether machines can jam today. */
  readonly jams: boolean;
  /** Draws the potato at this place in the day's sack. */
  readonly spawn: (index: number) => TuberState;
}

/** A potato that reached the pot or the chute without passing the desk. */
export interface LineDelivery {
  readonly bin: 'pot' | 'chute';
  readonly item: LineItem;
}

/** Chance a drum pass jams; a muddy potato doubles it. */
export const DRUM_JAM_CHANCE = 0.05;
const MUDDY_DIRT_RATIO = 0.1;
/** Longest slice of time simulated in one go, so a potato never skips a machine. */
const STEP_SECONDS = 0.1;

const IDLE: StationRuntime = { item: null, remaining: 0, finished: false, jammed: false };

export function createLineState(graph: LineGraph, firstIndex = 0): LineState {
  return {
    graph,
    stations: graph.nodes.map(() => IDLE),
    belts: graph.edges.map(() => []),
    nextIndex: firstIndex,
    sackCooldown: 0,
  };
}

function itemRng(ctx: LineContext, item: LineItem, salt: number): () => number {
  const mixed =
    ctx.seed ^
    Math.imul(item.index + 1, 0x9e3779b1) ^
    Math.imul(item.drumPasses + 1, 0x85ebca6b) ^
    salt;
  return createSeededRng(mixed >>> 0);
}

/** Works the potato on a copy, so a line state handed in is never changed behind its back. */
function finishWork(kind: StationKind, item: LineItem, ctx: LineContext): LineItem {
  switch (kind) {
    case 'washer': {
      const tuber = cloneTuber(item.tuber);
      soakTuber(tuber);
      return { ...item, tuber };
    }
    case 'drum': {
      const tuber = cloneTuber(item.tuber);
      drumPeelTuber(tuber);
      return { ...item, tuber, drumPasses: item.drumPasses + 1 };
    }
    case 'corer': {
      const tuber = cloneTuber(item.tuber);
      coreTuber(tuber, itemRng(ctx, item, 0xc0de));
      return { ...item, tuber };
    }
    case 'recirculator':
    case 'filter':
      return item;
  }
}

function jamsNow(item: LineItem, ctx: LineContext): boolean {
  if (!ctx.jams) {
    return false;
  }
  const muddy = summarizeTuber(item.tuber).dirtRemainingRatio > MUDDY_DIRT_RATIO;
  const chance = muddy ? DRUM_JAM_CHANCE * 2 : DRUM_JAM_CHANCE;
  return itemRng(ctx, item, 0x7a3)() < chance;
}

interface MutableLine {
  stations: StationRuntime[];
  belts: LineItem[][];
  nextIndex: number;
  sackCooldown: number;
}

function stepOnce(
  graph: LineGraph,
  line: MutableLine,
  dt: number,
  ctx: LineContext,
  deliveries: LineDelivery[],
): void {
  const { nodes, edges } = graph;
  // Bins take whatever reaches them.
  edges.forEach((edge, e) => {
    const kind = nodes[edge.to]?.kind;
    if (kind === 'pot' || kind === 'chute') {
      for (const item of line.belts[e] ?? []) {
        deliveries.push({ bin: kind, item });
      }
      line.belts[e] = [];
    }
  });

  // Downstream first, so a machine frees its belt before the one behind it pushes.
  for (let id = nodes.length - 1; id > 0; id -= 1) {
    const kind = nodes[id]?.kind;
    if (
      kind === undefined ||
      kind === 'desk' ||
      kind === 'pot' ||
      kind === 'chute' ||
      kind === 'sack'
    ) {
      continue;
    }
    let station = line.stations[id] ?? IDLE;

    if (station.item !== null && !station.finished && !station.jammed) {
      const remaining = station.remaining - dt;
      if (remaining > 0) {
        station = { ...station, remaining };
      } else if (kind === 'drum' && jamsNow(station.item, ctx)) {
        station = { ...station, remaining: 0, jammed: true };
      } else {
        station = {
          item: finishWork(kind, station.item, ctx),
          remaining: 0,
          finished: true,
          jammed: false,
        };
      }
    }

    if (station.item !== null && station.finished) {
      const wanted = routeItem(kind, station.item, ctx.directive);
      // A full loop back to the drum overflows down the line rather than lock the two up.
      const ports: PortId[] = wanted === 'loop' ? ['loop', 'out'] : [wanted];
      for (const port of ports) {
        const e = edges.findIndex((edge) => edge.from === id && edge.port === port);
        const belt = line.belts[e];
        const edge = edges[e];
        if (belt !== undefined && edge !== undefined && belt.length < edge.capacity) {
          belt.push(station.item);
          station = IDLE;
          break;
        }
      }
    }

    if (station.item === null) {
      const inputs = edges
        .map((edge, e) => ({ edge, e }))
        .filter(({ edge }) => edge.to === id)
        .sort((a, b) => (a.edge.port === 'loop' ? -1 : 0) - (b.edge.port === 'loop' ? -1 : 0));
      for (const { e } of inputs) {
        const next = line.belts[e]?.shift();
        if (next !== undefined) {
          station = {
            item: next,
            remaining: STATION_SECONDS[kind],
            finished: false,
            jammed: false,
          };
          break;
        }
      }
    }
    line.stations[id] = station;
  }

  line.sackCooldown -= dt;
  const sackEdge = edges.findIndex((edge) => edge.from === 0);
  const sackBelt = line.belts[sackEdge];
  const sackCapacity = edges[sackEdge]?.capacity ?? 0;
  if (line.sackCooldown <= 0 && sackBelt !== undefined && sackBelt.length < sackCapacity) {
    sackBelt.push({ index: line.nextIndex, tuber: ctx.spawn(line.nextIndex), drumPasses: 0 });
    line.nextIndex += 1;
    line.sackCooldown = SACK_INTERVAL_SECONDS;
  }
}

function thaw(line: LineState): MutableLine {
  return {
    stations: [...line.stations],
    belts: line.belts.map((belt) => [...belt]),
    nextIndex: line.nextIndex,
    sackCooldown: line.sackCooldown,
  };
}

function freeze(graph: LineGraph, line: MutableLine): LineState {
  return { graph, ...line };
}

function deskEdgeIndex(graph: LineGraph): number {
  return graph.edges.findIndex((edge) => graph.nodes[edge.to]?.kind === 'desk');
}

export interface LineRun {
  readonly line: LineState;
  readonly deliveries: readonly LineDelivery[];
}

/** Runs the line for the given seconds. */
export function runLine(line: LineState, seconds: number, ctx: LineContext): LineRun {
  const work = thaw(line);
  const deliveries: LineDelivery[] = [];
  let left = Math.max(0, seconds);
  while (left > 1e-9) {
    const dt = Math.min(STEP_SECONDS, left);
    stepOnce(line.graph, work, dt, ctx, deliveries);
    left -= dt;
  }
  return { line: freeze(line.graph, work), deliveries };
}

/**
 * Runs the line until a potato waits at the desk, or until the time limit if none comes (every
 * potato went to the bins, or a machine is jammed).
 */
export function runLineUntilDesk(line: LineState, ctx: LineContext, maxSeconds = 120): LineRun {
  const work = thaw(line);
  const deliveries: LineDelivery[] = [];
  const desk = deskEdgeIndex(line.graph);
  let elapsed = 0;
  while ((work.belts[desk]?.length ?? 0) === 0 && elapsed < maxSeconds) {
    stepOnce(line.graph, work, STEP_SECONDS, ctx, deliveries);
    elapsed += STEP_SECONDS;
  }
  return { line: freeze(line.graph, work), deliveries };
}

/** Potatoes waiting for the player at the desk. */
export function deskQueue(line: LineState): readonly LineItem[] {
  return line.belts[deskEdgeIndex(line.graph)] ?? [];
}

/** Takes the next potato waiting at the desk, if there is one. */
export function takeFromDesk(line: LineState): {
  readonly line: LineState;
  readonly item: LineItem | null;
} {
  const desk = deskEdgeIndex(line.graph);
  const [item, ...rest] = line.belts[desk] ?? [];
  if (item === undefined) {
    return { line, item: null };
  }
  const belts = line.belts.map((belt, e) => (e === desk ? rest : belt));
  return { line: { ...line, belts }, item };
}

/** Clears a jammed machine: it finishes the potato it was stuck on. */
export function clearJam(line: LineState, nodeId: number, ctx: LineContext): LineState {
  const station = line.stations[nodeId];
  const kind = line.graph.nodes[nodeId]?.kind;
  if (station === undefined || !station.jammed || station.item === null || kind !== 'drum') {
    return line;
  }
  const stations = [...line.stations];
  stations[nodeId] = {
    item: finishWork(kind, station.item, ctx),
    remaining: 0,
    finished: true,
    jammed: false,
  };
  return { ...line, stations };
}
