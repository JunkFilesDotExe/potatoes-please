import { describe, expect, it } from 'vitest';
import { draftBlueprints } from '../../domain/economy/career';
import {
  CAREER_KEY,
  decodeSavedCareer,
  decodeSavedSettings,
  encodeSavedCareer,
  encodeSavedSettings,
  protectNewerSave,
  SETTINGS_KEY,
  type SaveStore,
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
  lineJudged: 0,
  inspectorMood: 'suspicious',
} as const;

const tonightsOffer = draftBlueprints(2026, 4, { balance: 132, blueprints: ['soaking_tub'] });
const bought = tonightsOffer[0] ?? 'honed_knife';

const eveningSave: SavedCareer = {
  seed: 2026,
  dayNumber: 4,
  career: { balance: 32, blueprints: ['soaking_tub', bought] },
  evening: { ledger, requisitioned: bought, tally },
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
    const ended: SavedCareer = {
      ...eveningSave,
      career: { ...eveningSave.career, ending: 'transfer' },
    };
    expect(decodeSavedCareer(encodeSavedCareer(ended))).toEqual(ended);
    const odd = tamper((value) => {
      (value.career as Record<string, unknown>).ending = 'retired';
    });
    expect(decodeSavedCareer(odd)?.career.ending).toBeUndefined();
  });

  it('starts fresh from nothing, garbage or another version', () => {
    expect(decodeSavedCareer(null)).toBeNull();
    expect(decodeSavedCareer('{not json')).toBeNull();
    expect(decodeSavedCareer('[]')).toBeNull();
    expect(decodeSavedCareer(tamper((value) => (value.version = 2)))).toBeNull();
  });

  it("never keeps Babushka's kitchen or an impossible day", () => {
    for (const dayNumber of [1, 0, -3, 2.5, '4']) {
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

  it('keeps an ended career on its last day when its evening is lost', () => {
    const ended = tamper((value) => {
      (value.career as Record<string, unknown>).ending = 'transfer';
      (value.evening as Record<string, unknown>).requisitioned = 'gold_spoon';
    });
    expect(decodeSavedCareer(ended)).toMatchObject({
      dayNumber: eveningSave.dayNumber,
      evening: null,
      career: { ending: 'transfer' },
    });
    const dismissed = tamper((value) => {
      (value.career as Record<string, unknown>).ending = 'dismissal';
      (value.evening as Record<string, unknown>).requisitioned = 'gold_spoon';
    });
    expect(decodeSavedCareer(dismissed)).toMatchObject({
      dayNumber: eveningSave.dayNumber,
      career: { ending: 'dismissal' },
    });
  });

  it("drops an evening that doesn't add up and keeps the career for the next morning", () => {
    const nextMorning = (raw: string): void => {
      const decoded = decodeSavedCareer(raw);
      expect(decoded?.dayNumber).toBe(5);
      expect(decoded?.evening).toBeNull();
      expect(decoded?.career).toEqual((JSON.parse(raw) as { career: unknown }).career);
    };
    const withEvening = (change: (evening: Record<string, unknown>) => void): string =>
      tamper((value) => {
        change(value.evening as Record<string, unknown>);
      });
    nextMorning(withEvening((e) => (e.requisitioned = 'peeler_drum')));
    // Owned, but the Ministry wouldn't have offered an optical filter on day 4.
    nextMorning(
      tamper((value) => {
        value.career = { balance: 32, blueprints: ['soaking_tub', 'optical_filter'] };
        (value.evening as Record<string, unknown>).requisitioned = 'optical_filter';
      }),
    );
    nextMorning(withEvening((e) => (e.tally = { ...tally, inspectorMood: 'smug' })));
    nextMorning(withEvening((e) => (e.ledger = { ...ledger, net: 'lots' })));
    nextMorning(withEvening((e) => (e.ledger = { ...ledger, dayNumber: 3 })));
    nextMorning(withEvening((e) => (e.tally = { quotaCompleted: 1 })));
    expect(decodeSavedCareer(withEvening((e) => (e.requisitioned = null)))?.dayNumber).toBe(4);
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

  it('never writes over a career saved by a newer version of the game', () => {
    const kept = new Map<string, string>([[CAREER_KEY, JSON.stringify({ version: 99 })]]);
    const raw: SaveStore = {
      read: (key) => kept.get(key) ?? null,
      write: (key, value) => {
        kept.set(key, value);
      },
      remove: (key) => {
        kept.delete(key);
      },
    };
    const guarded = protectNewerSave(raw);
    guarded.write(CAREER_KEY, encodeSavedCareer(eveningSave));
    guarded.remove(CAREER_KEY);
    guarded.write(SETTINGS_KEY, 'settings');
    expect(kept.get(CAREER_KEY)).toBe(JSON.stringify({ version: 99 }));
    expect(kept.get(SETTINGS_KEY)).toBe('settings');
    kept.set(CAREER_KEY, encodeSavedCareer(eveningSave));
    expect(protectNewerSave(raw)).toBe(raw);
  });
});
