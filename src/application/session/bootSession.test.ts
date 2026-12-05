import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../i18n/messages';
import { createBootSession, resolveLocale } from './bootSession';

describe('createBootSession', () => {
  it('toggles cleanly between EN and RU with proper pluralization', () => {
    const session = createBootSession('en', 7);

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

  it('tracks tactile blade strokes', () => {
    const session = createBootSession('en');
    expect(session.getSnapshot().strokeCount).toBe(0);

    const updated = session.recordStroke();
    expect(updated.strokeCount).toBe(1);
  });

  it('resolves language tags safely', () => {
    expect(resolveLocale('ru-RU')).toBe('ru');
    expect(resolveLocale('RU')).toBe('ru');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
    expect(MESSAGES.ru.toolName.length).toBeGreaterThan(0);
  });
});
