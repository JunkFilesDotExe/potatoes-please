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
  /** Kitchen helpers that work each potato before it reaches the desk. */
  readonly soakingTub: boolean;
  readonly peelerDrum: boolean;
}

export const BASE_LOADOUT: ShiftLoadout = {
  extraTools: [],
  honedKnife: false,
  inspectionLamp: false,
  payBonusPerCleanTuber: 0,
  soakingTub: false,
  peelerDrum: false,
};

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
    soakingTub: owns('soaking_tub'),
    peelerDrum: owns('peeler_drum'),
  };
}
