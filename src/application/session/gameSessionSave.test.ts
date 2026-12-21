import { describe, expect, it } from 'vitest';
import { createGameSession, type GameSession } from './gameSession';
import { DISMISSAL_DEBT } from '../../domain/economy/dismissal';
import { TRANSFER_FIRST_EVENING, TRANSFER_PRICE } from '../../domain/economy/transfer';
import { CAREER_KEY, encodeSavedCareer, SETTINGS_KEY, type SaveStore } from './savedGame';

function memoryStore(): SaveStore & { readonly kept: Map<string, string> } {
  const kept = new Map<string, string>();
  return {
    kept,
    read: (key) => kept.get(key) ?? null,
    write: (key, value) => {
      kept.set(key, value);
    },
    remove: (key) => {
      kept.delete(key);
    },
  };
}

/** Sends one potato down the chute, then has the dev tools close the day. */
function endDay(session: GameSession): void {
  session.judgeTuber('chute');
  session.finishDay();
}

/** Plays Babushka's day and walks through the knock to the first Ministry morning. */
function reachMinistry(session: GameSession): void {
  endDay(session);
  session.startNextDay();
}

describe('a kept career', () => {
  it("keeps nothing in Babushka's kitchen", () => {
    const store = memoryStore();
    const session = createGameSession('en', 5, store);
    endDay(session);

    expect(store.kept.has(CAREER_KEY)).toBe(false);
    expect(createGameSession('en', 5, store).getSnapshot().shift.dayNumber).toBe(1);
  });

  it('starts a day over from its morning after a reload mid-shift', () => {
    const store = memoryStore();
    const session = createGameSession('en', 5, store);
    reachMinistry(session);
    const morning = session.getSnapshot().career;
    session.judgeTuber('chute');

    const reloaded = createGameSession('en', 99, store).getSnapshot();

    expect(reloaded.shift.dayNumber).toBe(2);
    expect(reloaded.shift.phase).toBe('active');
    expect(reloaded.shift.tubersJudged).toBe(0);
    expect(reloaded.shift.seed).toBe(5);
    expect(reloaded.career).toEqual(morning);
  });

  it("brings back a finished day's evening, purchase and all, and carries on from it", () => {
    const store = memoryStore();
    const session = createGameSession('en', 5, store);
    reachMinistry(session);
    endDay(session);
    const finished = session.getSnapshot();

    const reloaded = createGameSession('en', 5, store);
    const evening = reloaded.getSnapshot();
    expect(evening.shift.phase).toBe('day_complete');
    expect(evening.shift.dayNumber).toBe(2);
    expect(evening.shift.tubersJudged).toBe(finished.shift.tubersJudged);
    expect(evening.shift.citationsIssued).toBe(finished.shift.citationsIssued);
    expect(evening.evening).toEqual(finished.evening);
    expect(evening.shift.inspectorMood).toBe(finished.shift.inspectorMood);
    expect(evening.career).toEqual(finished.career);

    expect(reloaded.startNextDay().snapshot.shift.dayNumber).toBe(3);
    expect(createGameSession('en', 5, store).getSnapshot().shift.phase).toBe('active');
  });

  it('remembers tonight’s requisition so it cannot be bought twice', () => {
    const store = memoryStore();
    const session = createGameSession('en', 5, store);
    reachMinistry(session);
    session.jumpToDay(4);
    endDay(session);
    const offer = session.getSnapshot().evening?.offer ?? [];
    expect(offer.length).toBeGreaterThanOrEqual(2);
    // Give the books enough to buy anything on offer.
    const kept = JSON.parse(store.kept.get(CAREER_KEY) ?? '{}') as {
      career: { balance: number };
    };
    kept.career.balance = 1000;
    store.kept.set(CAREER_KEY, JSON.stringify(kept));

    const rich = createGameSession('en', 5, store);
    const first = offer[0];
    if (first === undefined) {
      throw new Error('no offer');
    }
    const bought = rich.requisition(first).snapshot;
    expect(bought.evening?.requisitioned).toBe(first);

    const reloaded = createGameSession('en', 5, store);
    const evening = reloaded.getSnapshot();
    expect(evening.evening?.requisitioned).toBe(first);
    expect(evening.evening?.offer).toEqual(offer);
    expect(evening.career).toEqual(bought.career);
    // The day that ended was worked without tonight's purchase.
    expect(evening.shift.loadout).toEqual(session.getSnapshot().shift.loadout);
    const [, second = first] = offer;
    expect(reloaded.requisition(second).snapshot.career).toEqual(bought.career);
  });

  it('forgets the career when the player starts over', () => {
    const store = memoryStore();
    const session = createGameSession('en', 5, store);
    reachMinistry(session);
    expect(store.kept.has(CAREER_KEY)).toBe(true);

    session.restartShiftOne();

    expect(store.kept.has(CAREER_KEY)).toBe(false);
    expect(createGameSession('en', 5, store).getSnapshot().shift.dayNumber).toBe(1);
  });

  it('ignores a broken save and keeps the settings apart from it', () => {
    const store = memoryStore();
    store.kept.set(CAREER_KEY, '{"version":1,"seed":5,"dayNumber":"three"}');
    const session = createGameSession('en', 5, store);
    expect(session.getSnapshot().shift.dayNumber).toBe(1);

    session.toggleLocale();
    session.toggleMute();
    store.kept.delete(SETTINGS_KEY);
    session.setVolume(0.3);
    expect(store.kept.has(SETTINGS_KEY)).toBe(false);
    session.keepVolume();
    expect(store.kept.has(SETTINGS_KEY)).toBe(true);

    const reloaded = createGameSession('en', 5, store).getSnapshot();
    expect(reloaded.locale).toBe('ru');
    expect(reloaded.muted).toBe(true);
    expect(reloaded.volume).toBe(0.3);
  });

  it('ends the career with a signed transfer and keeps the ending between visits', () => {
    const store = memoryStore();
    const saved = { balance: TRANSFER_PRICE + 500, blueprints: [] };
    store.write(
      CAREER_KEY,
      encodeSavedCareer({
        seed: 5,
        dayNumber: TRANSFER_FIRST_EVENING,
        career: saved,
        evening: null,
      }),
    );
    const session = createGameSession('en', 5, store);
    session.petitionTransfer();
    expect(session.getSnapshot().career.ending).toBeUndefined();

    session.finishDay();
    const signed = session.petitionTransfer().snapshot;
    expect(signed.career.ending).toBe('transfer');
    expect(signed.career.balance).toBe(
      (signed.evening?.ledger.balanceAfter ?? Number.NaN) - TRANSFER_PRICE,
    );
    const stayed = session.startNextDay().snapshot.shift;
    expect(stayed.dayNumber).toBe(TRANSFER_FIRST_EVENING);
    expect(stayed.phase).toBe('day_complete');

    const reloaded = createGameSession('en', 99, store).getSnapshot();
    expect(reloaded.career).toEqual(signed.career);
    expect(reloaded.shift.phase).toBe('day_complete');

    session.restartShiftOne();
    expect(session.getSnapshot().career.ending).toBeUndefined();
    expect(store.kept.has(CAREER_KEY)).toBe(false);
  });

  it('ends the career in dismissal when a day closes too deep in debt', () => {
    const store = memoryStore();
    const broke = { balance: -DISMISSAL_DEBT + 5, blueprints: [] };
    store.write(
      CAREER_KEY,
      encodeSavedCareer({ seed: 5, dayNumber: 3, career: broke, evening: null }),
    );
    const session = createGameSession('en', 5, store);
    session.finishDay();

    const closed = session.getSnapshot();
    expect(closed.career.ending).toBe('dismissal');
    expect(session.startNextDay().snapshot.shift.phase).toBe('day_complete');
    expect(session.petitionTransfer().snapshot.career.ending).toBe('dismissal');
    expect(createGameSession('en', 99, store).getSnapshot().career).toEqual(closed.career);
    expect(session.requisition('honed_knife').snapshot.career).toEqual(closed.career);
  });
});
