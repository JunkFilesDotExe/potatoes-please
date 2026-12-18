import type { VarietyId } from './variety';

export const DEFAULT_TUBER_GRID_SIZE = 128;
export const MIN_CORE_HEIGHT = 12;
export const CORE_HEIGHT_RATIO = 0.35;

/**
 * Computes the minimum remaining core height inside the tuber silhouette so heavy carving
 * flattens the tuber instead of severing it into floating islands.
 */
export function computeCoreHeightFloor(startHeight: number): number {
  if (startHeight <= 0) {
    return 0;
  }
  return Math.min(startHeight, Math.max(MIN_CORE_HEIGHT, Math.round(startHeight * CORE_HEIGHT_RATIO)));
}

export const DEFECT_KIND = {
  None: 0,
  Eye: 1,
  Bruise: 2,
  SolanineGreen: 3,
} as const;

export type DefectKind = (typeof DEFECT_KIND)[keyof typeof DEFECT_KIND];

export type TuberSide = 'front' | 'back';

export interface TuberSideBuffer {
  readonly size: number;
  readonly initialHeight: Uint8Array;
  readonly height: Uint8Array;
  readonly dirtDepth: Uint8Array;
  readonly skinDepth: Uint8Array;
  readonly defectKind: Uint8Array;
  readonly defectDepth: Uint8Array;
  readonly surfaceNoise: Uint8Array;
  readonly initialDirtCells: number;
  readonly initialSkinCells: number;
  readonly initialFleshMass: number;
  readonly initialSolanineCells: number;
}

export interface TuberState {
  readonly seed: number;
  readonly variety: VarietyId;
  readonly activeSide: TuberSide;
  readonly sides: {
    readonly front: TuberSideBuffer;
    readonly back: TuberSideBuffer;
  };
}

/**
 * Allocates zeroed typed arrays for one side of a potato heightfield.
 */
export function allocateSideArrays(size: number): {
  initialHeight: Uint8Array;
  height: Uint8Array;
  dirtDepth: Uint8Array;
  skinDepth: Uint8Array;
  defectKind: Uint8Array;
  defectDepth: Uint8Array;
  surfaceNoise: Uint8Array;
} {
  const cellCount = size * size;
  return {
    initialHeight: new Uint8Array(cellCount),
    height: new Uint8Array(cellCount),
    dirtDepth: new Uint8Array(cellCount),
    skinDepth: new Uint8Array(cellCount),
    defectKind: new Uint8Array(cellCount),
    defectDepth: new Uint8Array(cellCount),
    surfaceNoise: new Uint8Array(cellCount),
  };
}

/**
 * Returns the opposite face of a tuber.
 */
export function getOppositeSide(side: TuberSide): TuberSide {
  return side === 'front' ? 'back' : 'front';
}

/**
 * Returns a state view flipped to the opposite side without copying pixel buffers.
 */
export function flipTuber(tuber: TuberState): TuberState {
  return {
    ...tuber,
    activeSide: getOppositeSide(tuber.activeSide),
  };
}

function cloneSide(side: TuberSideBuffer): TuberSideBuffer {
  return {
    ...side,
    height: side.height.slice(),
    dirtDepth: side.dirtDepth.slice(),
    skinDepth: side.skinDepth.slice(),
    defectKind: side.defectKind.slice(),
    defectDepth: side.defectDepth.slice(),
  };
}

/**
 * Copies a potato so it can be worked without touching the original. The buffers that tools never
 * change (the starting relief and the surface noise) are shared.
 */
export function cloneTuber(tuber: TuberState): TuberState {
  return {
    ...tuber,
    sides: { front: cloneSide(tuber.sides.front), back: cloneSide(tuber.sides.back) },
  };
}
