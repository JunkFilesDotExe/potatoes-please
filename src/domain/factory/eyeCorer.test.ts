import { describe, expect, it } from 'vitest';
import { computeCoreHeightFloor, DEFECT_KIND } from '../potato/tuberBuffer';
import { generateTuber } from '../potato/tuberGenerator';
import { summarizeTuber } from '../potato/tuberMetrics';
import { coreTuber } from './eyeCorer';
import { drumPeelTuber } from './prepStations';

function drummed(variety: 'russet' | 'sprouted' | 'green_contraband', seed: number) {
  const tuber = generateTuber(variety, seed);
  drumPeelTuber(tuber);
  drumPeelTuber(tuber);
  drumPeelTuber(tuber);
  return tuber;
}

describe('eye corer', () => {
  it('punches out every eye and bruise it sees when it never misses', () => {
    for (const seed of [4, 18, 301]) {
      const tuber = drummed('sprouted', seed);
      expect(summarizeTuber(tuber).exposedEyeSpots).toBeGreaterThan(0);
      coreTuber(tuber, () => 0.99);
      const after = summarizeTuber(tuber);
      expect(after.exposedEyeSpots).toBe(0);
      expect(after.exposedBruiseSpots).toBe(0);
      expect(after.fleshWasteRatio).toBeLessThan(0.08);
    }
  });

  it('leaves the potato alone when every punch misses', () => {
    const tuber = drummed('russet', 9);
    const before = Uint8Array.from(tuber.sides.front.height);
    coreTuber(tuber, () => 0);
    expect(tuber.sides.front.height).toEqual(before);
  });

  it('never cuts below the core and leaves solanine for the filter', () => {
    const tuber = drummed('green_contraband', 12);
    const solanineBefore = tuber.sides.front.defectKind.filter(
      (kind) => kind === DEFECT_KIND.SolanineGreen,
    ).length;
    coreTuber(tuber, () => 0.99);
    const { height, initialHeight, defectKind } = tuber.sides.front;
    for (let i = 0; i < height.length; i += 1) {
      expect(height[i] ?? 0).toBeGreaterThanOrEqual(computeCoreHeightFloor(initialHeight[i] ?? 0));
    }
    expect(defectKind.filter((kind) => kind === DEFECT_KIND.SolanineGreen).length).toBe(
      solanineBefore,
    );
  });
});
