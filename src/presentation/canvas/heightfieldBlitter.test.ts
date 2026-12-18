import { afterEach, describe, expect, it } from 'vitest';
import { DEFECT_KIND } from '../../domain/potato/tuberBuffer';
import { generateTuber } from '../../domain/potato/tuberGenerator';
import { createHeightfieldBlitter } from './heightfieldBlitter';

/** Stands in for the offscreen canvas and keeps the last pixels put on it. */
function installFakeCanvas(): { readonly pixels: () => Uint8ClampedArray } {
  let last = new Uint8ClampedArray(0);
  const context = {
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
      width,
      height,
    }),
    putImageData: (image: { readonly data: Uint8ClampedArray }) => {
      last = image.data.slice();
    },
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
  };
  return { pixels: () => last };
}

describe('heightfield blitter', () => {
  const realDocument = (globalThis as { document?: unknown }).document;
  afterEach(() => {
    (globalThis as { document?: unknown }).document = realDocument;
  });

  it('lets the inspection lamp show defects through the skin and nothing else', () => {
    const canvas = installFakeCanvas();
    const blitter = createHeightfieldBlitter();
    const side = generateTuber('russet', 7).sides.front;

    blitter.blitToCanvas(side, 'russet', false);
    const unlit = canvas.pixels();
    blitter.blitToCanvas(side, 'russet', true);
    const lit = canvas.pixels();

    let changed = 0;
    for (let idx = 0; idx < side.size * side.size; idx += 1) {
      const same = [0, 1, 2, 3].every((c) => unlit[idx * 4 + c] === lit[idx * 4 + c]);
      if (!same) {
        changed += 1;
        expect(side.defectKind[idx]).not.toBe(DEFECT_KIND.None);
        expect(side.skinDepth[idx]).toBeGreaterThan(0);
      }
    }
    expect(changed).toBeGreaterThan(0);
  });
});
