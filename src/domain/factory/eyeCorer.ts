import { DEFECT_CLEAR_SNAP_DEPTH, wearDefectCell } from '../potato/defectWear';
import {
  computeCoreHeightFloor,
  DEFECT_KIND,
  type TuberSideBuffer,
  type TuberState,
} from '../potato/tuberBuffer';

/** Chance the corer's punch misses a spot it should have taken. */
export const CORER_MISS_CHANCE = 0.05;

/** Cells around a spot the punch takes as well, so it leaves a clean round pit. */
const PUNCH_MARGIN = 1;

function isCorable(side: TuberSideBuffer, idx: number): boolean {
  const kind = side.defectKind[idx] ?? DEFECT_KIND.None;
  return (
    (kind === DEFECT_KIND.Eye || kind === DEFECT_KIND.Bruise) &&
    (side.initialHeight[idx] ?? 0) > 0 &&
    (side.skinDepth[idx] ?? 0) === 0 &&
    (side.defectDepth[idx] ?? 0) > 0
  );
}

/** Collects the 4-connected exposed eye and bruise spots on a face. */
function findSpots(side: TuberSideBuffer): number[][] {
  const { size } = side;
  const seen = new Uint8Array(size * size);
  const spots: number[][] = [];
  for (let start = 0; start < size * size; start += 1) {
    if (seen[start] === 1 || !isCorable(side, start)) {
      continue;
    }
    const spot: number[] = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const idx = stack.pop() ?? 0;
      spot.push(idx);
      const x = idx % size;
      const neighbours = [
        x > 0 ? idx - 1 : -1,
        x < size - 1 ? idx + 1 : -1,
        idx - size,
        idx + size,
      ];
      for (const next of neighbours) {
        if (next >= 0 && next < size * size && seen[next] !== 1 && isCorable(side, next)) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    spots.push(spot);
  }
  return spots;
}

function punchSpot(side: TuberSideBuffer, spot: readonly number[]): void {
  const { size, height, initialHeight, defectDepth } = side;
  const deepest = spot.reduce((max, idx) => Math.max(max, defectDepth[idx] ?? 0), 0);
  const cut = Math.max(1, deepest - DEFECT_CLEAR_SNAP_DEPTH);
  const region = new Set<number>();
  for (const idx of spot) {
    const x = idx % size;
    const y = Math.floor(idx / size);
    for (let dy = -PUNCH_MARGIN; dy <= PUNCH_MARGIN; dy += 1) {
      for (let dx = -PUNCH_MARGIN; dx <= PUNCH_MARGIN; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
          region.add(ny * size + nx);
        }
      }
    }
  }
  for (const idx of region) {
    if ((initialHeight[idx] ?? 0) === 0 || (side.skinDepth[idx] ?? 0) > 0) {
      continue;
    }
    const before = height[idx] ?? 0;
    const floor = computeCoreHeightFloor(initialHeight[idx] ?? 0);
    const after = Math.min(before, Math.max(floor, before - cut));
    height[idx] = after;
    wearDefectCell(side, idx, before - after);
  }
}

/**
 * Eye corer: punches out every eye and bruise it can see on both faces, a margin of flesh with
 * them. Now and then the punch misses a spot, and a root deeper than the core is left behind.
 */
export function coreTuber(tuber: TuberState, rng: () => number): void {
  for (const side of [tuber.sides.front, tuber.sides.back]) {
    for (const spot of findSpots(side)) {
      if (rng() >= CORER_MISS_CHANCE) {
        punchSpot(side, spot);
      }
    }
  }
}
