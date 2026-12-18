import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../i18n/messages';
import { LINE_SHIFT_FIRST_DAY, LINE_SHIFT_SECONDS } from '../../domain/rules/directives';
import type { CitationCode } from '../../domain/rules/grading';
import { createGameSession, resolveLocale } from './gameSession';

function clearCurrentTuber(session: ReturnType<typeof createGameSession>): void {
  const { front, back } = session.getSnapshot().shift.currentTuber.sides;
  front.dirtDepth.fill(0);
  front.skinDepth.fill(0);
  front.defectKind.fill(0);
  front.defectDepth.fill(0);
  back.dirtDepth.fill(0);
  back.skinDepth.fill(0);
  back.defectKind.fill(0);
  back.defectDepth.fill(0);
}

function completeCurrentDay(session: ReturnType<typeof createGameSession>): void {
  while (session.getSnapshot().shift.phase === 'active') {
    const snap = session.getSnapshot();
    const isContraband =
      snap.shift.directive.enforceSolanineBan &&
      snap.shift.currentTuber.variety === 'green_contraband';
    if (isContraband) {
      session.judgeTuber('chute');
    } else {
      clearCurrentTuber(session);
      session.judgeTuber('pot');
    }
  }
}

describe('createGameSession', () => {
  it('toggles cleanly between EN and RU with proper pluralization', () => {
    const session = createGameSession('en', 7);

    const initial = session.getSnapshot();
    expect(initial.locale).toBe('en');
    expect(initial.text.appTitle).toBe('Potatoes, Please');
    expect(initial.text.formatTubers(6)).toBe('6 tubers');
    expect(initial.text.formatCitations(1)).toBe('1 citation');

    const russian = session.toggleLocale();
    expect(russian.locale).toBe('ru');
    expect(russian.text.appTitle).toBe('Картошку, пожалуйста');
    expect(russian.text.formatTubers(1)).toBe('1 картофелина');
    expect(russian.text.formatTubers(2)).toBe('2 картофелины');
    expect(russian.text.formatTubers(6)).toBe('6 картофелин');
    expect(russian.text.formatCitations(1)).toBe('1 замечание');
    expect(russian.text.formatCitations(2)).toBe('2 замечания');
    expect(russian.text.formatCitations(5)).toBe('5 замечаний');
    expect(russian.text.formatCredits(1)).toBe('1 кредит');
    expect(russian.text.formatCredits(3)).toBe('3 кредита');
    expect(russian.text.formatCredits(10)).toBe('10 кредитов');
  });

  it('provides native RU and EN citation copy for both inspectors and all violation codes', () => {
    const codes: readonly CitationCode[] = [
      'dirty_tuber',
      'unpeeled_skin',
      'missed_eyes',
      'missed_bruise',
      'solanine_contraband',
      'excessive_flesh_waste',
      'false_reject',
    ];

    for (const locale of ['en', 'ru'] as const) {
      const text = MESSAGES[locale];
      for (const inspector of ['babushka', 'ministry'] as const) {
        expect(text.citationHeader(inspector).length).toBeGreaterThan(0);
        for (const code of codes) {
          expect(text.citationFlavor(inspector, code).length).toBeGreaterThan(0);
        }
      }
    }

    expect(
      MESSAGES.ru.formatCitationMetric({ code: 'missed_eyes', actual: 1, limit: 0, penalty: 6 }),
    ).toBe('1 глазок (допуск 0)');
    expect(
      MESSAGES.ru.formatCitationMetric({ code: 'missed_eyes', actual: 2, limit: 1, penalty: 4 }),
    ).toBe('2 глазка (допуск 1)');
    expect(
      MESSAGES.ru.formatCitationMetric({ code: 'missed_bruise', actual: 1, limit: 0, penalty: 8 }),
    ).toBe('1 пятно (допуск 0)');
    expect(
      MESSAGES.ru.formatCitationMetric({ code: 'missed_bruise', actual: 2, limit: 1, penalty: 6 }),
    ).toBe('2 пятна (допуск 1)');
    expect(
      MESSAGES.en.formatCitationMetric({ code: 'missed_bruise', actual: 2, limit: 1, penalty: 6 }),
    ).toBe('2 bruises (max 1)');
  });

  it('advances smoothly through Day 1 -> Day 2 -> Day 3 and restarts cleanly', () => {
    const session = createGameSession('en', 12);
    expect(session.getSnapshot().shift.dayNumber).toBe(1);
    expect(session.selectTool('bourgeois_peeler').events).toEqual([]);

    completeCurrentDay(session);
    expect(session.getSnapshot().shift.phase).toBe('day_complete');

    // The kitchen day's books close quietly: Babushka's 3 × 10 plus a spotless bonus of 2 × 10.
    expect(session.getSnapshot().evening?.ledger.balanceAfter).toBe(50);
    expect(session.getSnapshot().evening?.offer).toEqual([]);

    const day2 = session.startNextDay();
    expect(day2.snapshot.shift.dayNumber).toBe(2);
    expect(day2.snapshot.shift.directive.inspector).toBe('ministry');
    expect(day2.snapshot.evening).toBeNull();
    expect(session.selectTool('bourgeois_peeler').events).toEqual([]);

    completeCurrentDay(session);
    const evening = session.getSnapshot().evening;
    // 10 × 12 pay, 2 × 12 spotless bonus, 12 for the bunk.
    expect(evening?.ledger).toMatchObject({ net: 132, balanceBefore: 50, balanceAfter: 182 });
    expect(evening?.offer[0]).toBe('bourgeois_peeler');

    const bought = session.requisition('bourgeois_peeler').snapshot;
    expect(bought.career).toEqual({ balance: 122, blueprints: ['bourgeois_peeler'] });
    expect(bought.evening?.requisitioned).toBe('bourgeois_peeler');
    const second = evening?.offer[1];
    expect(second).toBeDefined();
    expect(session.requisition(second ?? 'honed_knife').snapshot.career).toEqual(bought.career);

    // A dev shortcut can't put a potato back on the board and close the same day twice.
    expect(session.spawnVariety('russet').snapshot.evening).toEqual(bought.evening);
    expect(session.finishDay().snapshot.career).toEqual(bought.career);

    const day3 = session.startNextDay();
    expect(day3.snapshot.shift.dayNumber).toBe(3);
    expect(day3.snapshot.shift.directive.maxFleshWasteRatio).not.toBeNull();
    expect(session.selectTool('bourgeois_peeler').snapshot.shift.activeTool).toBe(
      'bourgeois_peeler',
    );

    const restarted = session.restartShiftOne();
    expect(restarted.snapshot.shift.dayNumber).toBe(1);
    expect(restarted.snapshot.shift.activeTool).toBe('paring_knife');
    expect(restarted.snapshot.shift.quotaCompleted).toBe(0);
    expect(restarted.snapshot.career).toEqual({ balance: 0, blueprints: [] });
    expect(restarted.snapshot.shift.availableTools).toEqual(['paring_knife']);
  });

  it('runs a line shift on the clock and books the shortfall when time runs out', () => {
    const session = createGameSession('en', 12);
    session.jumpToDay(LINE_SHIFT_FIRST_DAY);
    expect(session.tick(1).snapshot.shift.elapsedSeconds).toBe(1);
    let ended = session.getSnapshot();
    for (let t = 0; t < LINE_SHIFT_SECONDS && ended.shift.phase === 'active'; t += 5) {
      ended = session.tick(5).snapshot;
    }
    expect(ended.shift.phase).toBe('day_complete');
    const fine = ended.shift.shortfall * ended.shift.directive.penaltyPerCitation;
    expect(ended.shift.shortfall).toBeGreaterThan(0);
    expect(ended.evening?.ledger.shortfallFine).toBe(fine);
    expect(session.tick(5).snapshot.evening).toEqual(ended.evening);
  });

  it('applies strokes, flips tuber, and issues citations on false reject', () => {
    const session = createGameSession('en', 42);
    const strokeOutcome = session.applyStroke(0.3, 0.5, 0.7, 0.5, 0.4);
    expect(strokeOutcome.events[0]?.type).toBe('StrokeApplied');
    expect(strokeOutcome.snapshot.tuberSummary.front.skinRemainingRatio).toBeLessThan(1);

    const flipOutcome = session.flipTuber();
    expect(flipOutcome.snapshot.shift.currentTuber.activeSide).toBe('back');

    const rejectOutcome = session.judgeTuber('chute');
    expect(rejectOutcome.events.some((e) => e.type === 'CitationIssued')).toBe(true);
    expect(rejectOutcome.snapshot.shift.citationsIssued).toBe(1);

    expect(session.getSnapshot().muted).toBe(false);
    expect(session.toggleMute().muted).toBe(true);
    expect(session.toggleMute().muted).toBe(false);

    expect(session.getSnapshot().volume).toBe(0.75);
    expect(session.setVolume(0.35).volume).toBe(0.35);
    expect(session.setVolume(2).volume).toBe(1);
    expect(session.setVolume(-0.4).volume).toBe(0);

    const jumped = session.jumpToDay(2);
    expect(jumped.snapshot.shift.dayNumber).toBe(2);
    expect(jumped.snapshot.shift.directive.inspector).toBe('ministry');

    const spawned = session.spawnVariety('red_import');
    expect(spawned.snapshot.shift.currentTuber.variety).toBe('red_import');

    const stripped = session.stripSkin();
    expect(stripped.snapshot.tuberSummary.skinRemainingRatio).toBe(0);

    const cleaned = session.cleanSpots();
    expect(cleaned.snapshot.tuberSummary.exposedDefectSpots).toBe(0);

    const finished = session.finishDay();
    expect(finished.snapshot.shift.phase).toBe('day_complete');
  });

  it('resolves language tags safely', () => {
    expect(resolveLocale('ru-RU')).toBe('ru');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
  });
});
