import { describe, expect, it } from 'vitest';
import {
  decodeSavedCareer,
  decodeSavedSettings,
  encodeSavedCareer,
  encodeSavedSettings,
  type SavedCareer,
} from './savedGame';

const ledger = {
  dayNumber: 4,
  grossPay: 120,
  spotlessBonus: 0,
  fines: 10,
  shortfallFine: 0,
  bunkUpkeep: 12,
  machineUpkeep: 6,
  net: 92,
  balanceBefore: 40,
  balanceAfter: 132,
};

const tally = {
  quotaCompleted: 18,
  tubersJudged: 19,
  citationsIssued: 1,
  earningsTotal: 120,
  penaltiesTotal: 10,
  shortfall: 0,
  shortfallFine: 0,
  elapsedSeconds: 0,
};

const eveningSave: SavedCareer = {
  seed: 2026,
  dayNumber: 4,
  career: { balance: 32, blueprints: ['soaking_tub', 'inspection_lamp'] },
  evening: {
    ledger,
    offer: ['inspection_lamp', 'honed_knife', 'peeler_drum'],
    requisitioned: 'inspection_lamp',
    tally,
  },
};

function tamper(change: (value: Record<string, unknown>) => void): string {
  const value = JSON.parse(encodeSavedCareer(eveningSave)) as Record<string, unknown>;
  change(value);
  return JSON.stringify(value);
}

describe('saved careers', () => {
  it('reads back what it wrote', () => {
    expect(decodeSavedCareer(encodeSavedCareer(eveningSave))).toEqual(eveningSave);
    const morning: SavedCareer = { ...eveningSave, dayNumber: 5, evening: null };
    expect(decodeSavedCareer(encodeSavedCareer(morning))).toEqual(morning);
  });

  it('starts fresh from nothing, garbage or another version', () => {
    expect(decodeSavedCareer(null)).toBeNull();
    expect(decodeSavedCareer('{not json')).toBeNull();
    expect(decodeSavedCareer('[]')).toBeNull();
    expect(decodeSavedCareer(tamper((value) => (value.version = 2)))).toBeNull();
  });

  it("never keeps Babushka's kitchen or an impossible day", () => {
    for (const dayNumber of [1, 0, -3, 2.5, 1000, '4']) {
      expect(decodeSavedCareer(tamper((value) => (value.dayNumber = dayNumber)))).toBeNull();
    }
  });

  it('turns away kit it does not know, kit twice and a recirculator without a drum', () => {
    const withKit = (blueprints: unknown): string =>
      tamper((value) => {
        value.career = { balance: 10, blueprints };
        value.evening = null;
      });
    expect(decodeSavedCareer(withKit(['gold_spoon']))).toBeNull();
    expect(decodeSavedCareer(withKit(['soaking_tub', 'soaking_tub']))).toBeNull();
    expect(decodeSavedCareer(withKit(['recirculator']))).toBeNull();
    expect(decodeSavedCareer(withKit(['peeler_drum', 'recirculator']))).not.toBeNull();
  });

  it("turns away an evening that doesn't add up", () => {
    const withEvening = (change: (evening: Record<string, unknown>) => void): string =>
      tamper((value) => {
        change(value.evening as Record<string, unknown>);
      });
    expect(decodeSavedCareer(withEvening((e) => (e.requisitioned = 'peeler_drum')))).toBeNull();
    expect(decodeSavedCareer(withEvening((e) => (e.requisitioned = 'honed_knife')))).toBeNull();
    expect(
      decodeSavedCareer(withEvening((e) => (e.ledger = { ...ledger, net: 'lots' }))),
    ).toBeNull();
    expect(
      decodeSavedCareer(withEvening((e) => (e.ledger = { ...ledger, dayNumber: 3 }))),
    ).toBeNull();
    expect(decodeSavedCareer(withEvening((e) => (e.tally = { quotaCompleted: 1 })))).toBeNull();
    expect(decodeSavedCareer(withEvening((e) => (e.requisitioned = null)))).not.toBeNull();
  });
});

describe('saved settings', () => {
  it('reads back what it wrote and turns away anything else', () => {
    const settings = { locale: 'ru', muted: true, volume: 0.4 } as const;
    expect(decodeSavedSettings(encodeSavedSettings(settings))).toEqual(settings);
    expect(decodeSavedSettings(null)).toBeNull();
    expect(decodeSavedSettings('{"locale":"de","muted":false,"volume":0.5}')).toBeNull();
    expect(decodeSavedSettings('{"locale":"en","muted":false,"volume":3}')).toBeNull();
  });
});
