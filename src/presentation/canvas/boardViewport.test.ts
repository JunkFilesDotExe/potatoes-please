import { describe, expect, it } from 'vitest';
import {
  BOARD_BOTTOM_RESERVE_PX,
  BOARD_TOP_RESERVE_PX,
  computeTuberViewport,
} from './boardViewport';

describe('computeTuberViewport', () => {
  it('keeps the full width-limited potato on a tall phone board', () => {
    const viewport = computeTuberViewport(370, 600);
    expect(viewport.tuberSizePx).toBeCloseTo(viewport.boardW * 0.94, 5);
    expect(viewport.tuberY).toBeGreaterThanOrEqual(viewport.boardY);
    expect(viewport.tuberY + viewport.tuberSizePx).toBeLessThanOrEqual(
      viewport.boardY + viewport.boardH,
    );
  });

  it('keeps the potato body clear of the corner bands on a short, wide board', () => {
    for (const [width, height] of [
      [500, 486],
      [500, 420],
      [500, 360],
    ] as const) {
      const viewport = computeTuberViewport(width, height);
      const bodyTop = viewport.tuberY + viewport.tuberSizePx * 0.1;
      const bodyBottom = viewport.tuberY + viewport.tuberSizePx * 0.9;
      if (viewport.tuberSizePx > height * 0.6) {
        expect(bodyTop).toBeGreaterThanOrEqual(BOARD_TOP_RESERVE_PX - 0.5);
        expect(bodyBottom).toBeLessThanOrEqual(height - BOARD_BOTTOM_RESERVE_PX + 0.5);
      }
      expect(viewport.tuberY).toBeGreaterThanOrEqual(viewport.boardY);
      expect(viewport.tuberY + viewport.tuberSizePx).toBeLessThanOrEqual(
        viewport.boardY + viewport.boardH + 1e-6,
      );
    }
  });
});
