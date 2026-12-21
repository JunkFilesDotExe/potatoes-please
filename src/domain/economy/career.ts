import { createSeededRng, nextSeededInt } from '../engine/prng';
import { isConscriptionAfter, type InspectorKind } from '../rules/directives';
import { BLUEPRINTS, BLUEPRINT_IDS, type BlueprintId } from './blueprints';
import { dismissedAt } from './dismissal';

/** Money and kit that carry from one shift to the next. */
export interface CareerState {
  /** Can go below zero when upkeep outruns pay; requisitions need enough to cover the price. */
  readonly balance: number;
  readonly blueprints: readonly BlueprintId[];
  /** How the career ended, once it has: a transfer bought off the line, or a dismissal. */
  readonly ending?: CareerEnding;
}

export type CareerEnding = 'transfer' | 'dismissal';

export const NEW_CAREER: CareerState = { balance: 0, blueprints: [] };

/** The Ministry's deduction for a bunk and canteen meals, every Ministry day. */
export const BUNK_UPKEEP = 12;
/** A shift without a single citation earns this many clean-tuber payments on top. */
const SPOTLESS_BONUS_TUBERS = 2;
/** How many blueprints the requisition desk lays out each evening. */
const OFFER_SIZE = 3;

export interface DayResult {
  readonly dayNumber: number;
  readonly inspector: InspectorKind;
  readonly grossPay: number;
  readonly fines: number;
  readonly citationsIssued: number;
  readonly payPerCleanTuber: number;
  /** Fine for potatoes short of the quota when a line shift's clock ran out. */
  readonly shortfallFine: number;
}

export interface DayLedger {
  readonly dayNumber: number;
  readonly grossPay: number;
  readonly spotlessBonus: number;
  readonly fines: number;
  readonly shortfallFine: number;
  readonly bunkUpkeep: number;
  readonly machineUpkeep: number;
  readonly net: number;
  readonly balanceBefore: number;
  readonly balanceAfter: number;
}

/**
 * Settles a finished day: pay and bonus in, fines and upkeep out, balance carried forward. A
 * Ministry day that closes too deep in debt dismisses the worker and ends the career.
 */
export function closeDayBooks(
  result: DayResult,
  career: CareerState,
): { readonly ledger: DayLedger; readonly career: CareerState } {
  const ministryDay = result.inspector === 'ministry';
  const spotlessBonus =
    result.citationsIssued === 0 && result.shortfallFine === 0 && result.grossPay > 0
      ? result.payPerCleanTuber * SPOTLESS_BONUS_TUBERS
      : 0;
  const bunkUpkeep = ministryDay ? BUNK_UPKEEP : 0;
  const machineUpkeep = ministryDay
    ? career.blueprints.reduce((sum, id) => sum + BLUEPRINTS[id].dailyUpkeep, 0)
    : 0;
  const net =
    result.grossPay +
    spotlessBonus -
    result.fines -
    result.shortfallFine -
    bunkUpkeep -
    machineUpkeep;
  const balanceAfter = career.balance + net;

  return {
    ledger: {
      dayNumber: result.dayNumber,
      grossPay: result.grossPay,
      spotlessBonus,
      fines: result.fines,
      shortfallFine: result.shortfallFine,
      bunkUpkeep,
      machineUpkeep,
      net,
      balanceBefore: career.balance,
      balanceAfter,
    },
    career:
      ministryDay && career.ending === undefined && dismissedAt(balanceAfter)
        ? { ...career, balance: balanceAfter, ending: 'dismissal' }
        : { ...career, balance: balanceAfter },
  };
}

/**
 * Picks the blueprints offered on the evening after `dayNumber`, deterministically per seed. The
 * Y-peeler is always on the table until the player takes it; the kitchen day has no evening.
 */
export function draftBlueprints(
  seed: number,
  dayNumber: number,
  career: CareerState,
): readonly BlueprintId[] {
  if (isConscriptionAfter(dayNumber)) {
    return [];
  }
  const owns = (id: BlueprintId | undefined): boolean =>
    id === undefined || career.blueprints.includes(id);
  const eligible = BLUEPRINT_IDS.filter(
    (id) =>
      !career.blueprints.includes(id) &&
      BLUEPRINTS[id].firstEvening <= dayNumber &&
      owns(BLUEPRINTS[id].requires),
  );
  const rng = createSeededRng(seed + dayNumber * 7919);
  const shuffled = [...eligible];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = nextSeededInt(rng, 0, i + 1);
    const held = shuffled[i];
    const swapped = shuffled[j];
    if (held !== undefined && swapped !== undefined) {
      shuffled[i] = swapped;
      shuffled[j] = held;
    }
  }
  const peelerFirst = [
    ...shuffled.filter((id) => id === 'bourgeois_peeler'),
    ...shuffled.filter((id) => id !== 'bourgeois_peeler'),
  ];
  return peelerFirst.slice(0, OFFER_SIZE);
}

/** Whether the player can requisition this blueprint from tonight's offer. */
export function canRequisition(
  career: CareerState,
  offer: readonly BlueprintId[],
  id: BlueprintId,
): boolean {
  const { price, requires } = BLUEPRINTS[id];
  return (
    offer.includes(id) &&
    !career.blueprints.includes(id) &&
    (requires === undefined || career.blueprints.includes(requires)) &&
    career.balance >= price
  );
}

/**
 * Pays for a blueprint and adds it to the player's kit, or returns the career unchanged if the
 * offer, the kit or the balance doesn't allow it.
 */
export function requisitionBlueprint(
  career: CareerState,
  offer: readonly BlueprintId[],
  id: BlueprintId,
): CareerState {
  if (career.ending !== undefined || !canRequisition(career, offer, id)) {
    return career;
  }
  return {
    ...career,
    balance: career.balance - BLUEPRINTS[id].price,
    blueprints: [...career.blueprints, id],
  };
}
