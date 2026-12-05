export type VarietyId =
  | 'young_yellow'
  | 'russet'
  | 'red_import'
  | 'sprouted'
  | 'green_contraband';

export interface PotatoVarietySpec {
  readonly id: VarietyId;
  readonly skinLayers: 1 | 2;
  readonly baseSkinDepth: number;
  readonly dirtCoverage: number;
  readonly lobeAmplitude: number;
  readonly aspectRatio: number;
  readonly eyeCountRange: readonly [number, number];
  readonly bruiseCountRange: readonly [number, number];
  readonly solaninePatchCount: number;
}

export const POTATO_VARIETIES: Readonly<Record<VarietyId, PotatoVarietySpec>> = {
  young_yellow: {
    id: 'young_yellow',
    skinLayers: 1,
    baseSkinDepth: 14,
    dirtCoverage: 0.12,
    lobeAmplitude: 0.05,
    aspectRatio: 0.84,
    eyeCountRange: [1, 2],
    bruiseCountRange: [0, 1],
    solaninePatchCount: 0,
  },
  russet: {
    id: 'russet',
    skinLayers: 1,
    baseSkinDepth: 20,
    dirtCoverage: 0.48,
    lobeAmplitude: 0.08,
    aspectRatio: 0.76,
    eyeCountRange: [2, 4],
    bruiseCountRange: [0, 2],
    solaninePatchCount: 0,
  },
  red_import: {
    id: 'red_import',
    skinLayers: 2,
    baseSkinDepth: 40,
    dirtCoverage: 0.28,
    lobeAmplitude: 0.07,
    aspectRatio: 0.8,
    eyeCountRange: [2, 4],
    bruiseCountRange: [1, 2],
    solaninePatchCount: 0,
  },
  sprouted: {
    id: 'sprouted',
    skinLayers: 1,
    baseSkinDepth: 22,
    dirtCoverage: 0.38,
    lobeAmplitude: 0.14,
    aspectRatio: 0.78,
    eyeCountRange: [4, 7],
    bruiseCountRange: [1, 3],
    solaninePatchCount: 0,
  },
  green_contraband: {
    id: 'green_contraband',
    skinLayers: 1,
    baseSkinDepth: 19,
    dirtCoverage: 0.3,
    lobeAmplitude: 0.09,
    aspectRatio: 0.77,
    eyeCountRange: [2, 4],
    bruiseCountRange: [0, 2],
    solaninePatchCount: 3,
  },
};

export const DAY_ONE_VARIETY_POOL: readonly VarietyId[] = ['young_yellow', 'russet', 'sprouted'];
