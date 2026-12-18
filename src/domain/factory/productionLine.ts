import { summarizeTuber, type TuberSummary } from '../potato/tuberMetrics';
import type { TuberState } from '../potato/tuberBuffer';
import type { DirectiveSet } from '../rules/directives';

/** Machines that can stand on the line, in the order they stand when present. */
export type StationKind = 'washer' | 'drum' | 'recirculator' | 'corer' | 'filter';

export const STATION_ORDER: readonly StationKind[] = [
  'washer',
  'drum',
  'recirculator',
  'corer',
  'filter',
];

export type NodeKind = 'sack' | StationKind | 'desk' | 'pot' | 'chute';

/** Where a node sends a finished potato: on down the line, back round, or to one of the bins. */
export type PortId = 'out' | 'loop' | 'pass' | 'rework' | 'reject';

export interface LineNode {
  readonly id: number;
  readonly kind: NodeKind;
}

export interface ConveyorEdge {
  readonly from: number;
  readonly to: number;
  readonly port: PortId;
  /** Potatoes the belt holds while the node at its end is busy. */
  readonly capacity: number;
}

export interface LineGraph {
  readonly nodes: readonly LineNode[];
  readonly edges: readonly ConveyorEdge[];
}

/** Potatoes a belt between two machines holds. */
export const BELT_CAPACITY = 2;
/** Potatoes that can wait at the desk for the player. */
export const DESK_QUEUE_CAPACITY = 3;
/** The recirculator sends a potato back to the drum at most until it has had this many passes. */
export const MAX_DRUM_PASSES = 3;

/** Seconds each machine spends on one potato (the drum: on one pass). */
export const STATION_SECONDS: Readonly<Record<StationKind, number>> = {
  washer: 2,
  drum: 2.5,
  recirculator: 0.4,
  corer: 3,
  filter: 1,
};

/** Seconds between two potatoes leaving the sack. */
export const SACK_INTERVAL_SECONDS = 1.2;

/**
 * Lays out the line from the machines the player owns: sack, then each machine in its fixed
 * place, then the desk. A recirculator only stands behind a drum. With an optical filter the line
 * ends in three bins: clean potatoes to the pot, contraband to the chute, the rest to the desk.
 */
export function buildLineGraph(stations: readonly StationKind[]): LineGraph {
  const present = STATION_ORDER.filter(
    (kind) => stations.includes(kind) && (kind !== 'recirculator' || stations.includes('drum')),
  );
  const nodes: LineNode[] = [{ id: 0, kind: 'sack' }];
  for (const kind of present) {
    nodes.push({ id: nodes.length, kind });
  }
  const edges: ConveyorEdge[] = [];
  for (let i = 1; i < nodes.length; i += 1) {
    edges.push({ from: i - 1, to: i, port: 'out', capacity: BELT_CAPACITY });
  }
  const last = nodes.length - 1;
  const desk = nodes.length;
  nodes.push({ id: desk, kind: 'desk' });
  if (present.includes('filter')) {
    const pot = nodes.length;
    nodes.push({ id: pot, kind: 'pot' });
    const chute = nodes.length;
    nodes.push({ id: chute, kind: 'chute' });
    edges.push({ from: last, to: pot, port: 'pass', capacity: BELT_CAPACITY });
    edges.push({ from: last, to: desk, port: 'rework', capacity: DESK_QUEUE_CAPACITY });
    edges.push({ from: last, to: chute, port: 'reject', capacity: BELT_CAPACITY });
  } else {
    edges.push({ from: last, to: desk, port: 'out', capacity: DESK_QUEUE_CAPACITY });
  }
  const recirculator = nodes.find((node) => node.kind === 'recirculator');
  const drum = nodes.find((node) => node.kind === 'drum');
  if (recirculator !== undefined && drum !== undefined) {
    edges.push({ from: recirculator.id, to: drum.id, port: 'loop', capacity: BELT_CAPACITY });
  }
  return { nodes, edges };
}

/** One potato riding the line. Its buffers are worked in place by each machine. */
export interface LineItem {
  /** The potato's place in the day's sack, which also seeds it. */
  readonly index: number;
  readonly tuber: TuberState;
  readonly drumPasses: number;
}

/**
 * What the optical filter makes of a potato it can see: it reads only what shows, so a solanine
 * patch still under the skin gets past it.
 */
export function filterPort(summary: TuberSummary, directive: DirectiveSet): PortId {
  if (directive.enforceSolanineBan && summary.exposedSolanineCells > 0) {
    return 'reject';
  }
  const clean =
    summary.dirtRemainingRatio <= directive.maxDirtRemainingRatio &&
    summary.skinRemainingRatio <= directive.maxSkinRemainingRatio &&
    summary.exposedEyeSpots <= directive.maxExposedEyeSpots &&
    summary.exposedBruiseSpots <= directive.maxExposedBruiseSpots &&
    (directive.maxFleshWasteRatio === null ||
      summary.fleshWasteRatio <= directive.maxFleshWasteRatio);
  return clean ? 'pass' : 'rework';
}

/** Where a machine sends the potato it has just finished. */
export function routeItem(kind: NodeKind, item: LineItem, directive: DirectiveSet): PortId {
  if (kind === 'filter') {
    // A green tuber shows its tint through the flesh, so the filter catches it however clean.
    if (directive.enforceSolanineBan && item.tuber.variety === 'green_contraband') {
      return 'reject';
    }
    return filterPort(summarizeTuber(item.tuber), directive);
  }
  if (kind === 'recirculator') {
    const skin = summarizeTuber(item.tuber).skinRemainingRatio;
    return skin > directive.maxSkinRemainingRatio && item.drumPasses < MAX_DRUM_PASSES
      ? 'loop'
      : 'out';
  }
  return 'out';
}
