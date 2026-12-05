import { describe, expect, it } from 'vitest';
import { createGameSession, resolveLocale } from './gameSession';

describe('createGameSession', () => {
  it('toggles cleanly between EN and RU with proper pluralization', () => {
    const session = createGameSession('en', 7);

    const initial = session.getSnapshot();
    expect(initial.locale).toBe('en');
    expect(initial.text.appTitle).toBe('Potatoes, Please');
    expect(initial.text.formatTubers(6)).toBe('6 tubers');

    const russian = session.toggleLocale();
    expect(russian.locale).toBe('ru');
    expect(russian.text.appTitle).toBe('Картошку, пожалуйста');
    expect(russian.text.formatTubers(1)).toBe('1 картофелина');
    expect(russian.text.formatTubers(2)).toBe('2 картофелины');
    expect(russian.text.formatTubers(6)).toBe('6 картофелин');
  });

  it('applies strokes, flips tuber, and handles manual judgment events', () => {
    const session = createGameSession('en', 42);
    const strokeOutcome = session.applyStroke(0.3, 0.5, 0.7, 0.5, 0.4);
    expect(strokeOutcome.events[0]?.type).toBe('StrokeApplied');
    expect(strokeOutcome.snapshot.tuberSummary.front.skinRemainingRatio).toBeLessThan(1);

    const flipOutcome = session.flipTuber();
    expect(flipOutcome.snapshot.shift.currentTuber.activeSide).toBe('back');

    const rejectOutcome = session.judgeTuber('chute');
    expect(rejectOutcome.events.some((e) => e.type === 'CitationIssued')).toBe(true);
    expect(rejectOutcome.snapshot.shift.citationsIssued).toBe(1);
  });

  it('gates tool selection by day and advances days cleanly', () => {
    const session = createGameSession('en', 12);
    expect(session.selectTool('bourgeois_peeler').events).toEqual([]);

    while (session.getSnapshot().shift.phase === 'active') {
      const { front, back } = session.getSnapshot().shift.currentTuber.sides;
      front.dirtDepth.fill(0);
      front.skinDepth.fill(0);
      front.defectKind.fill(0);
      front.defectDepth.fill(0);
      back.dirtDepth.fill(0);
      back.skinDepth.fill(0);
      back.defectKind.fill(0);
      back.defectDepth.fill(0);
      session.judgeTuber('pot');
    }

    const day2 = session.startNextDay();
    expect(day2.snapshot.shift.dayNumber).toBe(2);
    const unlockOutcome = session.selectTool('bourgeois_peeler');
    expect(unlockOutcome.snapshot.shift.activeTool).toBe('bourgeois_peeler');
  });

  it('resolves language tags safely', () => {
    expect(resolveLocale('ru-RU')).toBe('ru');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
  });
});
