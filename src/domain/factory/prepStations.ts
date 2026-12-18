import type { ShiftLoadout } from '../economy/loadout';
import { createSeededRng } from '../engine/prng';
import { wearDefectCell } from '../potato/defectWear';
import { createMudField } from '../potato/mudNoise';
import {
  computeCoreHeightFloor,
  type TuberSideBuffer,
  type TuberState,
} from '../potato/tuberBuffer';

/** Mud up to this depth dissolves in the soaking tub; thicker caked cores come out unchanged. */
export const SOAK_DISSOLVE_DEPTH = 17;

/** Share of each face's skin the peeler drum grinds off, leaving patches on the face. */
export const DRUM_SKIN_STRIP_RATIO = 0.8;

/** Flesh the drum's abrasive lining takes from every cell it grinds bare. */
export const DRUM_FLESH_NICK = 2;

/** Gives the drum's tumble its own seed, apart from the potato's other seeded draws. */
const DRUM_PATCH_SALT = 0x5eed;

/**
 * How much a cell's closeness to the rim, against the tumble's noise, decides whether the drum
 * reaches it. The rim is the potato's equator and takes the drum's walls first.
 */
const DRUM_RIM_BIAS = 0.35;

/** Spacing, in cells, of the coarse grid the drum's smooth tumble noise is sampled on. */
const TUMBLE_STEP = 2;

/**
 * Samples a smooth noise field on a coarse grid and reads it back per cell by bilinear
 * interpolation, so the drum costs a fraction of evaluating the field at every cell.
 */
function sampleTumble(
  field: (nx: number, ny: number) => number,
  size: number,
): (x: number, y: number) => number {
  const span = Math.ceil(size / TUMBLE_STEP) + 1;
  const grid = new Float32Array(span * span);
  for (let gy = 0; gy < span; gy += 1) {
    for (let gx = 0; gx < span; gx += 1) {
      grid[gy * span + gx] = field(
        (gx * TUMBLE_STEP + 0.5) / size - 0.5,
        (gy * TUMBLE_STEP + 0.5) / size - 0.5,
      );
    }
  }
  return (x, y) => {
    const gx = Math.min(span - 2, Math.floor(x / TUMBLE_STEP));
    const gy = Math.min(span - 2, Math.floor(y / TUMBLE_STEP));
    const tx = x / TUMBLE_STEP - gx;
    const ty = y / TUMBLE_STEP - gy;
    const top = (grid[gy * span + gx] ?? 0) * (1 - tx) + (grid[gy * span + gx + 1] ?? 0) * tx;
    const bottom =
      (grid[(gy + 1) * span + gx] ?? 0) * (1 - tx) + (grid[(gy + 1) * span + gx + 1] ?? 0) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

function soakSide(side: TuberSideBuffer): void {
  const { dirtDepth } = side;
  for (let i = 0; i < dirtDepth.length; i += 1) {
    if ((dirtDepth[i] ?? 0) <= SOAK_DISSOLVE_DEPTH) {
      dirtDepth[i] = 0;
    }
  }
}

/**
 * Soaking tub: the potato sits in water before it reaches the desk, so most of its mud is gone
 * and what's left is the dark caked kind that is easy to see and scrape.
 */
export function soakTuber(tuber: TuberState): void {
  soakSide(tuber.sides.front);
  soakSide(tuber.sides.back);
}

function drumSide(side: TuberSideBuffer, patchSeed: number): void {
  const { size, skinDepth, dirtDepth, height, initialHeight } = side;
  let peak = 0;
  let skinnedCells = 0;
  for (let i = 0; i < skinDepth.length; i += 1) {
    if ((skinDepth[i] ?? 0) > 0) {
      skinnedCells += 1;
      peak = Math.max(peak, initialHeight[i] ?? 0);
    }
  }
  if (skinnedCells === 0) {
    return;
  }

  const tumbleAt = sampleTumble(createMudField(createSeededRng(patchSeed)), size);
  const skinned: number[] = [];
  const wear: number[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = y * size + x;
      if ((skinDepth[idx] ?? 0) > 0) {
        skinned.push(idx);
        const rim = 1 - (initialHeight[idx] ?? 0) / Math.max(1, peak);
        const tumble = tumbleAt(x, y);
        wear.push(DRUM_RIM_BIAS * rim + (1 - DRUM_RIM_BIAS) * tumble);
      }
    }
  }

  // Grind the most exposed DRUM_SKIN_STRIP_RATIO of the skin: the rim first, broken up by the
  // tumble so what's left on the face sits in organic islands rather than a speckle.
  const sorted = [...wear].sort((a, b) => b - a);
  const cutoff =
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * DRUM_SKIN_STRIP_RATIO))];
  for (let k = 0; k < skinned.length; k += 1) {
    const value = wear[k] ?? 0;
    const idx = skinned[k];
    if (idx === undefined || cutoff === undefined || value <= cutoff) {
      continue;
    }
    skinDepth[idx] = 0;
    dirtDepth[idx] = 0;
    const floor = computeCoreHeightFloor(initialHeight[idx] ?? 0);
    const before = height[idx] ?? 0;
    const after = Math.min(before, Math.max(floor, before - DRUM_FLESH_NICK));
    height[idx] = after;
    wearDefectCell(side, idx, before - after);
  }
}

/**
 * Peeler drum: an abrasive drum grinds most of the skin off before the potato reaches the desk.
 * It takes a little flesh where it grinds and can't dig, so eyes and bruises come out exposed,
 * worn down only by the flesh it took over them.
 */
export function drumPeelTuber(tuber: TuberState): void {
  drumSide(tuber.sides.front, tuber.seed + DRUM_PATCH_SALT);
  drumSide(tuber.sides.back, tuber.seed + DRUM_PATCH_SALT * 2);
}

/**
 * Runs a freshly spawned potato through the kitchen helpers the player owns.
 */
export function prepareTuber(tuber: TuberState, loadout: ShiftLoadout): TuberState {
  if (loadout.soakingTub) {
    soakTuber(tuber);
  }
  if (loadout.peelerDrum) {
    drumPeelTuber(tuber);
  }
  return tuber;
}
