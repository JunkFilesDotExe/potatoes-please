/**
 * Ministry blueprints: the upgrades a player can requisition between shifts. Each one carries
 * forward for the rest of the career.
 */
export type BlueprintId =
  | 'bourgeois_peeler'
  | 'honed_knife'
  | 'inspection_lamp'
  | 'shock_worker_badge'
  | 'soaking_tub'
  | 'peeler_drum'
  | 'eye_corer'
  | 'optical_filter'
  | 'recirculator'
  | 'drum_overhaul';

export interface BlueprintSpec {
  readonly id: BlueprintId;
  /** Requisition cost, paid from the player's balance. */
  readonly price: number;
  /** The first evening (by finished day number) on which the Ministry offers it. */
  readonly firstEvening: number;
  /** Deducted every Ministry day once owned (machines need power and parts). */
  readonly dailyUpkeep: number;
  /** A blueprint that has to be owned first, because this one only works alongside it. */
  readonly requires?: BlueprintId;
}

export const BLUEPRINTS: Readonly<Record<BlueprintId, BlueprintSpec>> = {
  bourgeois_peeler: { id: 'bourgeois_peeler', price: 60, firstEvening: 2, dailyUpkeep: 0 },
  honed_knife: { id: 'honed_knife', price: 50, firstEvening: 2, dailyUpkeep: 0 },
  inspection_lamp: { id: 'inspection_lamp', price: 90, firstEvening: 2, dailyUpkeep: 0 },
  shock_worker_badge: { id: 'shock_worker_badge', price: 120, firstEvening: 3, dailyUpkeep: 0 },
  soaking_tub: { id: 'soaking_tub', price: 100, firstEvening: 3, dailyUpkeep: 6 },
  peeler_drum: { id: 'peeler_drum', price: 340, firstEvening: 4, dailyUpkeep: 18 },
  eye_corer: { id: 'eye_corer', price: 240, firstEvening: 5, dailyUpkeep: 12 },
  optical_filter: { id: 'optical_filter', price: 300, firstEvening: 6, dailyUpkeep: 15 },
  recirculator: {
    id: 'recirculator',
    price: 180,
    firstEvening: 7,
    dailyUpkeep: 8,
    requires: 'peeler_drum',
  },
  drum_overhaul: {
    id: 'drum_overhaul',
    price: 600,
    firstEvening: 11,
    dailyUpkeep: 20,
    requires: 'peeler_drum',
  },
};

/** Catalog order: the order cards are listed in when nothing else decides. */
export const BLUEPRINT_IDS: readonly BlueprintId[] = [
  'bourgeois_peeler',
  'honed_knife',
  'inspection_lamp',
  'shock_worker_badge',
  'soaking_tub',
  'peeler_drum',
  'eye_corer',
  'optical_filter',
  'recirculator',
  'drum_overhaul',
];

/** Extra pay per clean tuber that the shock-worker badge brings. */
export const SHOCK_WORKER_PAY_BONUS = 3;
