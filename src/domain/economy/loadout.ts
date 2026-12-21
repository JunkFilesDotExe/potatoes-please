import type { StationKind } from '../factory/productionLine';
import type { ToolId } from '../tools/peelTool';
import type { BlueprintId } from './blueprints';
import { SHOCK_WORKER_PAY_BONUS } from './blueprints';

/** What the player brings to a shift from the blueprints they own. */
export interface ShiftLoadout {
  /** Tools issued on top of the ones today's directive allows. */
  readonly extraTools: readonly ToolId[];
  readonly honedKnife: boolean;
  readonly inspectionLamp: boolean;
  readonly payBonusPerCleanTuber: number;
  /** Machines on the line that work each potato before it reaches the desk. */
  readonly stations: readonly StationKind[];
  /** A rebuilt drum: a quicker first pass that never jams. */
  readonly drumOverhauled: boolean;
}

export const BASE_LOADOUT: ShiftLoadout = {
  extraTools: [],
  honedKnife: false,
  inspectionLamp: false,
  payBonusPerCleanTuber: 0,
  stations: [],
  drumOverhauled: false,
};

/** The blueprints that put a machine on the line, and the machine each one stands for. */
const STATION_BLUEPRINTS: readonly (readonly [BlueprintId, StationKind])[] = [
  ['soaking_tub', 'washer'],
  ['peeler_drum', 'drum'],
  ['recirculator', 'recirculator'],
  ['eye_corer', 'corer'],
  ['optical_filter', 'filter'],
];

/**
 * Builds the shift loadout from the blueprints a player owns.
 */
export function createLoadout(blueprints: readonly BlueprintId[]): ShiftLoadout {
  const owns = (id: BlueprintId): boolean => blueprints.includes(id);
  return {
    extraTools: owns('bourgeois_peeler') ? ['bourgeois_peeler'] : [],
    honedKnife: owns('honed_knife'),
    inspectionLamp: owns('inspection_lamp'),
    payBonusPerCleanTuber: owns('shock_worker_badge') ? SHOCK_WORKER_PAY_BONUS : 0,
    stations: STATION_BLUEPRINTS.filter(([id]) => owns(id)).map(([, kind]) => kind),
    drumOverhauled: owns('drum_overhaul'),
  };
}
