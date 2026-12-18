import { BLUEPRINTS, BLUEPRINT_IDS, type BlueprintId } from '../../domain/economy/blueprints';
import type { CareerState, DayLedger } from '../../domain/economy/career';
import type { ClosedDayTally } from '../../domain/engine/closedDay';
import { getDayDirective } from '../../domain/rules/directives';
import type { Locale } from '../i18n/messages';

/** Somewhere small to keep text between visits; reads return null when nothing is kept. */
export interface SaveStore {
  read: (key: string) => string | null;
  write: (key: string, value: string) => void;
  remove: (key: string) => void;
}

export const CAREER_KEY = 'potatoes-please/career';
export const SETTINGS_KEY = 'potatoes-please/settings';
const SAVE_VERSION = 1;
/** Far past any day the directives describe; a larger number means the save is broken. */
const LAST_SAVED_DAY = 999;

/** A finished day's evening, kept so a reload lands back on the books and the desk. */
export interface SavedEvening {
  readonly ledger: DayLedger;
  readonly offer: readonly BlueprintId[];
  readonly requisitioned: BlueprintId | null;
  readonly tally: ClosedDayTally;
}

/**
 * Where a career stands between visits. Without an evening, `dayNumber` is the day to start
 * fresh; with one, it's the day that just ended. Babushka's kitchen is never saved.
 */
export interface SavedCareer {
  readonly seed: number;
  readonly dayNumber: number;
  readonly career: CareerState;
  readonly evening: SavedEvening | null;
}

export interface SavedSettings {
  readonly locale: Locale;
  readonly muted: boolean;
  readonly volume: number;
}

type Fields = Readonly<Record<string, unknown>>;

const LEDGER_FIELDS = [
  'dayNumber',
  'grossPay',
  'spotlessBonus',
  'fines',
  'shortfallFine',
  'bunkUpkeep',
  'machineUpkeep',
  'net',
  'balanceBefore',
  'balanceAfter',
] as const satisfies readonly (keyof DayLedger)[];

const TALLY_FIELDS = [
  'quotaCompleted',
  'tubersJudged',
  'citationsIssued',
  'earningsTotal',
  'penaltiesTotal',
  'shortfall',
  'shortfallFine',
  'elapsedSeconds',
] as const satisfies readonly (keyof ClosedDayTally)[];

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseJson(raw: string | null): unknown {
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function readNumbers<K extends string>(
  value: unknown,
  keys: readonly K[],
): Record<K, number> | null {
  if (!isFields(value)) {
    return null;
  }
  const result = {} as Record<K, number>;
  for (const key of keys) {
    const field = value[key];
    if (!isFiniteNumber(field)) {
      return null;
    }
    result[key] = field;
  }
  return result;
}

function isBlueprintId(value: unknown): value is BlueprintId {
  return typeof value === 'string' && (BLUEPRINT_IDS as readonly string[]).includes(value);
}

function readBlueprints(value: unknown): readonly BlueprintId[] | null {
  if (!Array.isArray(value) || !value.every(isBlueprintId)) {
    return null;
  }
  return new Set(value).size === value.length ? value : null;
}

function readCareer(value: unknown): CareerState | null {
  if (!isFields(value) || !isFiniteNumber(value.balance)) {
    return null;
  }
  const blueprints = readBlueprints(value.blueprints);
  const kitHolds = blueprints?.every((id) => {
    const needed = BLUEPRINTS[id].requires;
    return needed === undefined || blueprints.includes(needed);
  });
  return blueprints !== null && kitHolds === true ? { balance: value.balance, blueprints } : null;
}

function readEvening(value: unknown, dayNumber: number, career: CareerState): SavedEvening | null {
  if (!isFields(value)) {
    return null;
  }
  const ledger = readNumbers(value.ledger, LEDGER_FIELDS);
  const tally = readNumbers(value.tally, TALLY_FIELDS);
  const offer = readBlueprints(value.offer);
  const { requisitioned } = value;
  const requisitionHolds =
    requisitioned === null ||
    (isBlueprintId(requisitioned) &&
      offer?.includes(requisitioned) === true &&
      career.blueprints.includes(requisitioned));
  if (ledger === null || tally === null || offer === null || !requisitionHolds) {
    return null;
  }
  return ledger.dayNumber === dayNumber ? { ledger, offer, requisitioned, tally } : null;
}

/** Reads a kept career, or null when there is none or it can't be trusted. */
export function decodeSavedCareer(raw: string | null): SavedCareer | null {
  const value = parseJson(raw);
  if (!isFields(value) || value.version !== SAVE_VERSION) {
    return null;
  }
  const { seed, dayNumber } = value;
  if (
    typeof seed !== 'number' ||
    typeof dayNumber !== 'number' ||
    !Number.isSafeInteger(seed) ||
    !Number.isSafeInteger(dayNumber) ||
    dayNumber < 1 ||
    dayNumber > LAST_SAVED_DAY ||
    getDayDirective(dayNumber).inspector !== 'ministry'
  ) {
    return null;
  }
  const career = readCareer(value.career);
  if (career === null) {
    return null;
  }
  if (value.evening === null) {
    return { seed, dayNumber, career, evening: null };
  }
  const evening = readEvening(value.evening, dayNumber, career);
  return evening === null ? null : { seed, dayNumber, career, evening };
}

export function encodeSavedCareer(saved: SavedCareer): string {
  return JSON.stringify({ version: SAVE_VERSION, ...saved });
}

/** Reads kept settings, or null when there are none or they can't be trusted. */
export function decodeSavedSettings(raw: string | null): SavedSettings | null {
  const value = parseJson(raw);
  if (!isFields(value)) {
    return null;
  }
  const { locale, muted, volume } = value;
  if (
    (locale !== 'en' && locale !== 'ru') ||
    typeof muted !== 'boolean' ||
    !isFiniteNumber(volume) ||
    volume < 0 ||
    volume > 1
  ) {
    return null;
  }
  return { locale, muted, volume };
}

export function encodeSavedSettings(settings: SavedSettings): string {
  return JSON.stringify(settings);
}
