import { describe, expect, it } from 'vitest';
import { BLUEPRINTS, type BlueprintId } from './blueprints';
import {
  BUNK_UPKEEP,
  canRequisition,
  closeDayBooks,
  draftBlueprints,
  NEW_CAREER,
  requisitionBlueprint,
  type DayResult,
} from './career';
import { BASE_LOADOUT, createLoadout } from './loadout';

const ministryDay: DayResult = {
  dayNumber: 3,
  inspector: 'ministry',
  grossPay: 150,
  fines: 16,
  citationsIssued: 2,
  payPerCleanTuber: 15,
  shortfallFine: 0,
};

describe('career books', () => {
  it('settles pay, fines and the bunk, and carries the balance', () => {
    const { ledger, career } = closeDayBooks(ministryDay, { balance: 40, blueprints: [] });
    expect(ledger).toEqual({
      dayNumber: 3,
      grossPay: 150,
      spotlessBonus: 0,
      fines: 16,
      shortfallFine: 0,
      bunkUpkeep: BUNK_UPKEEP,
      machineUpkeep: 0,
      net: 150 - 16 - BUNK_UPKEEP,
      balanceBefore: 40,
      balanceAfter: 40 + 150 - 16 - BUNK_UPKEEP,
    });
    expect(career.balance).toBe(ledger.balanceAfter);
  });

  it('pays a spotless bonus and charges no bunk in the kitchen', () => {
    const { ledger } = closeDayBooks(
      { ...ministryDay, dayNumber: 1, inspector: 'babushka', citationsIssued: 0, fines: 0 },
      NEW_CAREER,
    );
    expect(ledger.spotlessBonus).toBe(30);
    expect(ledger.bunkUpkeep).toBe(0);
  });

  it('fines a short quota and pays no spotless bonus for it', () => {
    const { ledger } = closeDayBooks(
      { ...ministryDay, citationsIssued: 0, fines: 0, shortfallFine: 40 },
      NEW_CAREER,
    );
    expect(ledger.spotlessBonus).toBe(0);
    expect(ledger.net).toBe(150 - 40 - BUNK_UPKEEP);
  });

  it('pays no spotless bonus for a day with nothing judged', () => {
    const { ledger } = closeDayBooks(
      { ...ministryDay, grossPay: 0, citationsIssued: 0 },
      NEW_CAREER,
    );
    expect(ledger.spotlessBonus).toBe(0);
  });

  it('lets upkeep push the balance below zero', () => {
    const { career } = closeDayBooks(
      { ...ministryDay, grossPay: 0, fines: 30 },
      { balance: 5, blueprints: [] },
    );
    expect(career.balance).toBe(5 - 30 - BUNK_UPKEEP);
  });
});

describe('requisition desk', () => {
  it('has no evening after the kitchen day and always offers the Y-peeler until taken', () => {
    expect(draftBlueprints(2026, 1, NEW_CAREER)).toEqual([]);
    for (const seed of [1, 7, 2026, 99_999]) {
      const offer = draftBlueprints(seed, 2, NEW_CAREER);
      expect(offer[0]).toBe('bourgeois_peeler');
      expect(offer.length).toBeLessThanOrEqual(3);
      expect(new Set(offer).size).toBe(offer.length);
      expect(offer.every((id) => BLUEPRINTS[id].firstEvening <= 2)).toBe(true);
    }
  });

  it('puts the Y-peeler first among four cards and shuffles the rest by seed', () => {
    const orders = new Set<string>();
    for (const seed of [1, 7, 2026, 99_999, 31_337]) {
      for (const day of [3, 4, 5]) {
        const offer = draftBlueprints(seed, day, NEW_CAREER);
        expect(offer).toHaveLength(3);
        expect(offer[0]).toBe('bourgeois_peeler');
        expect(draftBlueprints(seed, day, NEW_CAREER)).toEqual(offer);
        orders.add(offer.join());
      }
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('offers the kitchen helpers from their first evenings, and charges their upkeep', () => {
    const offered = (day: number): Set<string> => {
      const seen = new Set<string>();
      for (let seed = 0; seed < 40; seed += 1) {
        draftBlueprints(seed, day, NEW_CAREER).forEach((id) => seen.add(id));
      }
      return seen;
    };
    expect(offered(2).has('soaking_tub')).toBe(false);
    expect(offered(3).has('soaking_tub')).toBe(true);
    expect(offered(3).has('peeler_drum')).toBe(false);
    expect(offered(4).has('peeler_drum')).toBe(true);

    const { ledger } = closeDayBooks(ministryDay, {
      balance: 0,
      blueprints: ['soaking_tub', 'peeler_drum', 'honed_knife'],
    });
    expect(ledger.machineUpkeep).toBe(6 + 18);
  });

  it('offers line machines from their evenings, and a recirculator only to a drum owner', () => {
    const offered = (day: number, blueprints: readonly BlueprintId[] = []): Set<string> => {
      const seen = new Set<string>();
      for (let seed = 0; seed < 60; seed += 1) {
        draftBlueprints(seed, day, { balance: 0, blueprints }).forEach((id) => seen.add(id));
      }
      return seen;
    };
    expect(offered(4).has('eye_corer')).toBe(false);
    expect(offered(5).has('eye_corer')).toBe(true);
    expect(offered(5).has('optical_filter')).toBe(false);
    expect(offered(6).has('optical_filter')).toBe(true);
    expect(offered(9).has('recirculator')).toBe(false);
    expect(offered(6, ['peeler_drum']).has('recirculator')).toBe(false);
    expect(offered(7, ['peeler_drum']).has('recirculator')).toBe(true);
    expect(offered(15).has('drum_overhaul')).toBe(false);
    expect(offered(10, ['peeler_drum']).has('drum_overhaul')).toBe(false);
    expect(offered(11, ['peeler_drum']).has('drum_overhaul')).toBe(true);
  });

  it('never sells a recirculator to a player without a drum, even if it is on the table', () => {
    const offer: readonly BlueprintId[] = ['recirculator'];
    expect(canRequisition({ balance: 500, blueprints: [] }, offer, 'recirculator')).toBe(false);
    expect(
      canRequisition({ balance: 500, blueprints: ['peeler_drum'] }, offer, 'recirculator'),
    ).toBe(true);
  });

  it('never offers what the player owns', () => {
    const career = { balance: 500, blueprints: ['bourgeois_peeler' as const] };
    for (const day of [2, 3, 4]) {
      expect(draftBlueprints(11, day, career)).not.toContain('bourgeois_peeler');
    }
  });

  it('charges the price once, only for an offered card the player can afford', () => {
    const offer = ['inspection_lamp', 'honed_knife'] as const;
    const poor = { balance: 40, blueprints: [] };
    expect(canRequisition(poor, offer, 'inspection_lamp')).toBe(false);
    expect(requisitionBlueprint(poor, offer, 'inspection_lamp')).toBe(poor);

    const rich = { balance: 200, blueprints: [] };
    expect(requisitionBlueprint(rich, offer, 'shock_worker_badge')).toBe(rich);
    const bought = requisitionBlueprint(rich, offer, 'inspection_lamp');
    expect(bought).toEqual({ balance: 200 - 90, blueprints: ['inspection_lamp'] });
    expect(requisitionBlueprint(bought, offer, 'inspection_lamp')).toBe(bought);
  });

  it('turns owned blueprints into a shift loadout', () => {
    expect(createLoadout([])).toEqual(BASE_LOADOUT);
    expect(createLoadout(['bourgeois_peeler', 'inspection_lamp', 'shock_worker_badge'])).toEqual({
      extraTools: ['bourgeois_peeler'],
      honedKnife: false,
      inspectionLamp: true,
      payBonusPerCleanTuber: 3,
      stations: [],
      drumOverhauled: false,
    });
    expect(createLoadout(['peeler_drum', 'drum_overhaul'])).toMatchObject({
      stations: ['drum'],
      drumOverhauled: true,
    });
    expect(createLoadout(['peeler_drum', 'soaking_tub'])).toMatchObject({
      stations: ['washer', 'drum'],
    });
    expect(createLoadout(['optical_filter', 'recirculator', 'eye_corer'])).toMatchObject({
      stations: ['recirculator', 'corer', 'filter'],
    });
  });
});
