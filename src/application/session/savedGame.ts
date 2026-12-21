import { BLUEPRINTS, BLUEPRINT_IDS, type BlueprintId } from '../../domain/economy/blueprints';
import { draftBlueprints, type CareerState, type DayLedger } from '../../domain/economy/career';
import type { ClosedDayTally } from '../../domain/engine/closedDay';
import { getDayDirective, INSPECTOR_MOODS } from '../../domain/rules/directives';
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

/**
 * A finished day's evening, kept so a reload lands back on the books and the desk. The offer
 * isn't kept: it's drawn again from the seed, the day and the kit owned before tonight.
 */
export interface SavedEvening {
  readonly ledger: DayLedger;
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
  'lineJudged',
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
  if (blueprints === null || kitHolds !== true) {
    return null;
  }
  return value.ending === 'transfer' || value.ending === 'dismissal'
    ? { balance: value.balance, blueprints, ending: value.ending }
    : { balance: value.balance, blueprints };
}

function readTally(value: unknown): ClosedDayTally | null {
  const numbers = readNumbers(value, TALLY_FIELDS);
  if (numbers === null || !isFields(value)) {
    return null;
  }
  const mood = INSPECTOR_MOODS.find((candidate) => candidate === value.inspectorMood);
  return mood === undefined ? null : { ...numbers, inspectorMood: mood };
}

/** The kit the player owned before tonight's requisition, if there was one. */
export function kitBeforeTonight(
  career: CareerState,
  requisitioned: BlueprintId | null,
): CareerState {
  return { ...career, blueprints: career.blueprints.filter((id) => id !== requisitioned) };
}

/** Draws a kept evening's offer again, as it was laid out before tonight's purchase. */
export function offerForEvening(saved: SavedCareer, evening: SavedEvening): readonly BlueprintId[] {
  return draftBlueprints(
    saved.seed,
    saved.dayNumber,
    kitBeforeTonight(saved.career, evening.requisitioned),
  );
}

function readEvening(
  value: unknown,
  seed: number,
  dayNumber: number,
  career: CareerState,
): SavedEvening | null {
  if (!isFields(value)) {
    return null;
  }
  const ledger = readNumbers(value.ledger, LEDGER_FIELDS);
  const tally = readTally(value.tally);
  const { requisitioned } = value;
  if (ledger?.dayNumber !== dayNumber || tally === null) {
    return null;
  }
  if (requisitioned === null) {
    return { ledger, requisitioned, tally };
  }
  if (!isBlueprintId(requisitioned) || !career.blueprints.includes(requisitioned)) {
    return null;
  }
  const evening: SavedEvening = { ledger, requisitioned, tally };
  const offer = offerForEvening({ seed, dayNumber, career, evening }, evening);
  return offer.includes(requisitioned) ? evening : null;
}

/**
 * Keeps a career saved by a newer version of the game safe from this one: an older copy (an old
 * tab, or an offline visit still on the old version) can't read it, so it must not write over it
 * either. Saves elsewhere, like the settings, pass through.
 */
export function protectNewerSave(store: SaveStore): SaveStore {
  const kept = parseJson(store.read(CAREER_KEY));
  const newer = isFields(kept) && typeof kept.version === 'number' && kept.version > SAVE_VERSION;
  if (!newer) {
    return store;
  }
  return {
    read: store.read,
    write: (key, value) => {
      if (key !== CAREER_KEY) {
        store.write(key, value);
      }
    },
    remove: (key) => {
      if (key !== CAREER_KEY) {
        store.remove(key);
      }
    },
  };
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
  const evening = readEvening(value.evening, seed, dayNumber, career);
  // The books for that day are already in the career, so a lost evening costs only its desk. A
  // career that ended that evening stays on its last day, so the ending counts the days right.
  if (evening === null) {
    const resumeDay = career.ending === undefined ? dayNumber + 1 : dayNumber;
    return { seed, dayNumber: resumeDay, career, evening: null };
  }
  return { seed, dayNumber, career, evening };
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
