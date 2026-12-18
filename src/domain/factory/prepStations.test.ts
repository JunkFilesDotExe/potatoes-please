import { describe, expect, it } from 'vitest';
import { BASE_LOADOUT, createLoadout } from '../economy/loadout';
import { computeCoreHeightFloor, DEFECT_KIND, type TuberSideBuffer } from '../potato/tuberBuffer';
import { DEFECT_CLEAR_SNAP_DEPTH } from '../potato/defectWear';
import { generateTuber } from '../potato/tuberGenerator';
import { summarizeTuber } from '../potato/tuberMetrics';
import type { VarietyId } from '../potato/variety';
import {
  DRUM_SKIN_STRIP_RATIO,
  drumPeelTuber,
  prepareTuber,
  SOAK_DISSOLVE_DEPTH,
  soakTuber,
} from './prepStations';

const VARIETIES: readonly VarietyId[] = [
  'young_yellow',
  'russet',
  'red_import',
  'sprouted',
  'green_contraband',
];

/** Average size of the 4-connected islands of skin left on a face. */
function meanSkinIsland(side: TuberSideBuffer): number {
  const { size, skinDepth } = side;
  const seen = new Uint8Array(size * size);
  let islands = 0;
  let cells = 0;
  for (let start = 0; start < size * size; start += 1) {
    if (seen[start] === 1 || (skinDepth[start] ?? 0) === 0) {
      continue;
    }
    islands += 1;
    const stack = [start];
    seen[start] = 1;
    while (stack.length > 0) {
      const idx = stack.pop() ?? 0;
      cells += 1;
      const x = idx % size;
      const neighbours = [
        x > 0 ? idx - 1 : -1,
        x < size - 1 ? idx + 1 : -1,
        idx - size,
        idx + size,
      ];
      for (const next of neighbours) {
        if (next >= 0 && next < size * size && seen[next] !== 1 && (skinDepth[next] ?? 0) > 0) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
  }
  return islands === 0 ? 0 : cells / islands;
}

describe('kitchen prep stations', () => {
  it('soaks off thin mud and leaves the caked cores as they were', () => {
    for (const variety of VARIETIES) {
      const tuber = generateTuber(variety, 11);
      const before = Uint8Array.from(tuber.sides.front.dirtDepth);
      soakTuber(tuber);
      const after = tuber.sides.front.dirtDepth;
      for (let i = 0; i < before.length; i += 1) {
        const depth = before[i] ?? 0;
        expect(after[i]).toBe(depth <= SOAK_DISSOLVE_DEPTH ? 0 : depth);
      }
      const dirt = summarizeTuber(tuber).front;
      if (tuber.sides.front.initialDirtCells > 0) {
        expect(dirt.dirtRemainingRatio).toBeLessThan(0.35);
      }
    }
  });

  it('soaks only the mud, on both faces', () => {
    const untouched = generateTuber('russet', 8);
    const soaked = generateTuber('russet', 8);
    soakTuber(soaked);
    for (const face of ['front', 'back'] as const) {
      const before = untouched.sides[face];
      const after = soaked.sides[face];
      expect(after.skinDepth).toEqual(before.skinDepth);
      expect(after.height).toEqual(before.height);
      expect(after.defectDepth).toEqual(before.defectDepth);
      expect(after.dirtDepth.every((depth, i) => depth <= (before.dirtDepth[i] ?? 0))).toBe(true);
    }
  });

  it('drums most of the skin off in islands and takes little flesh', () => {
    for (const variety of VARIETIES) {
      for (const seed of [3, 21, 2026]) {
        const tuber = generateTuber(variety, seed);
        const defectsBefore = Uint8Array.from(tuber.sides.front.defectDepth);
        const heightBefore = Uint8Array.from(tuber.sides.front.height);
        drumPeelTuber(tuber);
        const summary = summarizeTuber(tuber);

        expect(summary.front.skinRemainingRatio).toBeCloseTo(1 - DRUM_SKIN_STRIP_RATIO, 1);
        expect(summary.back.skinRemainingRatio).toBeCloseTo(1 - DRUM_SKIN_STRIP_RATIO, 1);
        expect(summary.fleshWasteRatio).toBeGreaterThan(0);
        expect(summary.fleshWasteRatio).toBeLessThan(0.08);
        expect(meanSkinIsland(tuber.sides.front)).toBeGreaterThan(20);

        const { defectDepth, height } = tuber.sides.front;
        for (let i = 0; i < defectDepth.length; i += 1) {
          const cut = (heightBefore[i] ?? 0) - (height[i] ?? 0);
          const expected = Math.max(0, (defectsBefore[i] ?? 0) - cut);
          expect(defectDepth[i]).toBe(
            expected <= DEFECT_CLEAR_SNAP_DEPTH && cut > 0 ? 0 : expected,
          );
        }
      }
    }
  });

  it('grinds the rim harder than the face', () => {
    for (const variety of VARIETIES) {
      const tuber = generateTuber(variety, 21);
      const { skinDepth, initialHeight } = tuber.sides.front;
      const skinnedBefore = Uint8Array.from(skinDepth);
      const peak = Math.max(...initialHeight);
      drumPeelTuber(tuber);
      const kept = { rim: 0, rimTotal: 0, face: 0, faceTotal: 0 };
      for (let i = 0; i < skinDepth.length; i += 1) {
        if ((skinnedBefore[i] ?? 0) === 0) {
          continue;
        }
        const left = (skinDepth[i] ?? 0) > 0 ? 1 : 0;
        if ((initialHeight[i] ?? 0) < peak * 0.35) {
          kept.rim += left;
          kept.rimTotal += 1;
        } else {
          kept.face += left;
          kept.faceTotal += 1;
        }
      }
      expect(kept.rim / kept.rimTotal).toBeLessThan(kept.face / kept.faceTotal);
    }
  });

  it('never grinds below the core floor', () => {
    const tuber = generateTuber('young_yellow', 9);
    const side = tuber.sides.front;
    side.height.fill(13);
    side.initialHeight.fill(13);
    drumPeelTuber(tuber);
    const floor = computeCoreHeightFloor(13);
    expect(side.height.every((h) => h >= floor)).toBe(true);
  });

  it('brings eyes out bare for the knife to finish', () => {
    let exposed = 0;
    for (const seed of [3, 21, 2026, 77]) {
      const tuber = generateTuber('sprouted', seed);
      drumPeelTuber(tuber);
      exposed += summarizeTuber(tuber).exposedEyeCells;
      expect(tuber.sides.front.defectKind.some((kind) => kind === DEFECT_KIND.Eye)).toBe(true);
    }
    expect(exposed).toBeGreaterThan(0);
  });

  it('runs only the helpers the player owns, the same way every time', () => {
    const untouched = generateTuber('russet', 5);
    const plain = prepareTuber(generateTuber('russet', 5), BASE_LOADOUT);
    expect(plain.sides.front.skinDepth).toEqual(untouched.sides.front.skinDepth);
    expect(plain.sides.front.dirtDepth).toEqual(untouched.sides.front.dirtDepth);

    const both = createLoadout(['soaking_tub', 'peeler_drum']);
    const first = prepareTuber(generateTuber('russet', 5), both);
    const second = prepareTuber(generateTuber('russet', 5), both);
    expect(first.sides.back.height).toEqual(second.sides.back.height);
    expect(first.sides.back.skinDepth).toEqual(second.sides.back.skinDepth);
  });
});
