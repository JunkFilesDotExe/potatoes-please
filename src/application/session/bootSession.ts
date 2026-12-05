import {
  createShiftPreview,
  type ShiftPreviewSnapshot,
} from '../../domain/engine/shiftPreview';
import { MESSAGES, type Locale, type LocalizedText } from '../i18n/messages';

export interface BootSnapshot {
  readonly locale: Locale;
  readonly text: LocalizedText;
  readonly shift: ShiftPreviewSnapshot;
  readonly strokeCount: number;
}

export interface BootSession {
  getSnapshot: () => BootSnapshot;
  toggleLocale: () => BootSnapshot;
  recordStroke: () => BootSnapshot;
}

/**
 * Normalizes a browser or user language tag to a supported game locale.
 */
export function resolveLocale(languageTag: string | undefined): Locale {
  if (languageTag !== undefined && languageTag.toLowerCase().startsWith('ru')) {
    return 'ru';
  }
  return 'en';
}

/**
 * Holds interactive boot shell state without coupling to DOM or Preact.
 */
export function createBootSession(initialLocale: Locale, seed = 2026): BootSession {
  let locale: Locale = initialLocale;
  let strokeCount = 0;
  const shift = createShiftPreview(seed, 1);

  const getSnapshot = (): BootSnapshot => ({
    locale,
    text: MESSAGES[locale],
    shift,
    strokeCount,
  });

  return {
    getSnapshot,
    toggleLocale: () => {
      locale = locale === 'en' ? 'ru' : 'en';
      return getSnapshot();
    },
    recordStroke: () => {
      strokeCount += 1;
      return getSnapshot();
    },
  };
}
