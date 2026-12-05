export type Locale = 'ru' | 'en';

const ruPluralRules = new Intl.PluralRules('ru-RU');
const enPluralRules = new Intl.PluralRules('en-US');

interface PluralForms {
  readonly one: string;
  readonly few: string;
  readonly many: string;
}

function formatRuWord(count: number, forms: PluralForms): string {
  const absCount = Math.abs(Math.trunc(count));
  const category = ruPluralRules.select(absCount);
  if (category === 'one') {
    return `${String(count)} ${forms.one}`;
  }
  if (category === 'few') {
    return `${String(count)} ${forms.few}`;
  }
  return `${String(count)} ${forms.many}`;
}

function formatEnWord(count: number, singular: string, plural: string): string {
  const absCount = Math.abs(Math.trunc(count));
  const unit = enPluralRules.select(absCount) === 'one' ? singular : plural;
  return `${String(count)} ${unit}`;
}

/**
 * Formats tuber counts with native English or Russian plural agreement.
 */
export function formatTuberCount(locale: Locale, count: number): string {
  if (locale === 'ru') {
    return formatRuWord(count, {
      one: 'картофелина',
      few: 'картофелины',
      many: 'картофелин',
    });
  }
  return formatEnWord(count, 'tuber', 'tubers');
}

/**
 * Formats citation counts with native English or Russian plural agreement.
 */
export function formatCitationCount(locale: Locale, count: number): string {
  if (locale === 'ru') {
    return formatRuWord(count, {
      one: 'замечание',
      few: 'замечания',
      many: 'замечаний',
    });
  }
  return formatEnWord(count, 'citation', 'citations');
}

/**
 * Formats eye defect counts with native English or Russian plural agreement.
 */
export function formatEyeCount(locale: Locale, count: number): string {
  if (locale === 'ru') {
    return formatRuWord(count, {
      one: 'глазок',
      few: 'глазка',
      many: 'глазков',
    });
  }
  return formatEnWord(count, 'eye', 'eyes');
}

/**
 * Formats bruise spot counts with native English or Russian plural agreement.
 */
export function formatBruiseCount(locale: Locale, count: number): string {
  if (locale === 'ru') {
    return formatRuWord(count, {
      one: 'пятно',
      few: 'пятна',
      many: 'пятен',
    });
  }
  return formatEnWord(count, 'bruise', 'bruises');
}

/**
 * Formats pay/fine amounts in canteen credits.
 */
export function formatCredits(locale: Locale, amount: number): string {
  if (locale === 'ru') {
    return formatRuWord(amount, {
      one: 'кредит',
      few: 'кредита',
      many: 'кредитов',
    });
  }
  return formatEnWord(amount, 'credit', 'credits');
}
