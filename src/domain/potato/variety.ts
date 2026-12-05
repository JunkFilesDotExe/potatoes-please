export type VarietyId = 'russet' | 'red_import' | 'sprouted';

export interface PotatoVarietySpec {
  readonly id: VarietyId;
  readonly skinLayers: 1 | 2;
  readonly defaultEyeCount: number;
}

export const POTATO_VARIETIES: Readonly<Record<VarietyId, PotatoVarietySpec>> = {
  russet: {
    id: 'russet',
    skinLayers: 1,
    defaultEyeCount: 2,
  },
  red_import: {
    id: 'red_import',
    skinLayers: 2,
    defaultEyeCount: 3,
  },
  sprouted: {
    id: 'sprouted',
    skinLayers: 1,
    defaultEyeCount: 5,
  },
};

export const DAY_ONE_VARIETY_POOL: readonly VarietyId[] = ['russet', 'sprouted'];
