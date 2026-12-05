import type { DirectiveCode, InspectorKind } from '../../domain/engine/shiftPreview';
import type { VarietyId } from '../../domain/potato/variety';

export type Locale = 'ru' | 'en';

export interface LocalizedText {
  readonly appTitle: string;
  readonly terminalSubtitle: string;
  readonly switchLanguageAria: string;
  readonly toggleButtonText: string;
  readonly dayLabel: string;
  readonly quotaLabel: string;
  readonly memoHeading: string;
  readonly toolName: string;
  readonly strokesLabel: string;
  readonly boardHint: string;
  readonly inspectorNames: Readonly<Record<InspectorKind, string>>;
  readonly inspectorQuotes: Readonly<Record<InspectorKind, string>>;
  readonly directiveDescriptions: Readonly<Record<DirectiveCode, string>>;
  readonly varietyNames: Readonly<Record<VarietyId, string>>;
  readonly formatTubers: (count: number) => string;
}

const ruPluralRules = new Intl.PluralRules('ru-RU');
const enPluralRules = new Intl.PluralRules('en-US');

function formatRuTubers(count: number): string {
  const category = ruPluralRules.select(count);
  if (category === 'one') {
    return `${String(count)} картофелина`;
  }
  if (category === 'few') {
    return `${String(count)} картофелины`;
  }
  return `${String(count)} картофелин`;
}

function formatEnTubers(count: number): string {
  const unit = enPluralRules.select(count) === 'one' ? 'tuber' : 'tubers';
  return `${String(count)} ${unit}`;
}

export const MESSAGES: Readonly<Record<Locale, LocalizedText>> = {
  en: {
    appTitle: 'Potatoes, Please',
    terminalSubtitle: 'Ministry of Root Vegetables · Shift Desk',
    switchLanguageAria: 'Switch language to Russian',
    toggleButtonText: 'EN → RU',
    dayLabel: 'Day',
    quotaLabel: 'Quota',
    memoHeading: 'Morning Directive',
    toolName: 'Paring Knife',
    strokesLabel: 'Strokes',
    boardHint: 'Drag across the tuber to test blade strokes',
    inspectorNames: {
      babushka: 'Babushka',
      ministry: 'State Inspector',
    },
    inspectorQuotes: {
      babushka: '"Don’t shave half the dinner into the peelings."',
      ministry: '"Every gram of wasted starch is documented."',
    },
    directiveDescriptions: {
      clean_skin: 'Strip every scrap of skin cleanly. Inspect both sides before the pot.',
      buried_eyes: 'Dig out all dark eyes and bruises. Send green tubers to the reject chute.',
      strict_audit: 'Zero eyes, zero green contraband, and keep wasted flesh under the cap.',
    },
    varietyNames: {
      young_yellow: 'Young Yellow',
      russet: 'Common Russet',
      red_import: 'Red Import',
      sprouted: 'Cellar Sprouter',
      green_contraband: 'Green Contraband',
    },
    formatTubers: formatEnTubers,
  },
  ru: {
    appTitle: 'Картошку, пожалуйста',
    terminalSubtitle: 'Министерство корнеплодов · Пост смены',
    switchLanguageAria: 'Переключить язык на английский',
    toggleButtonText: 'RU → EN',
    dayLabel: 'День',
    quotaLabel: 'План',
    memoHeading: 'Утренний приказ',
    toolName: 'Нож для чистки',
    strokesLabel: 'Движений',
    boardHint: 'Проведи по клубню, чтобы проверить ход ножа',
    inspectorNames: {
      babushka: 'Бабушка',
      ministry: 'Инспектор столовой',
    },
    inspectorQuotes: {
      babushka: '«Не срежь пол-ужина вместе с кожурой.»',
      ministry: '«Каждый лишний грамм крахмала пойдёт в протокол.»',
    },
    directiveDescriptions: {
      clean_skin: 'Счищай кожуру начисто. Переверни и проверь обе стороны перед кастрюлей.',
      buried_eyes: 'Вырезай все глазки и порчу. Позеленевшие клубни отправляй в брак.',
      strict_audit: 'Никаких глазков и зелёного брака — и не срезай лишнюю мякоть сверх нормы.',
    },
    varietyNames: {
      young_yellow: 'Молодая жёлтая',
      russet: 'Столовый клубень',
      red_import: 'Красный импорт',
      sprouted: 'Погребной проросший',
      green_contraband: 'Зелёный (соланин)',
    },
    formatTubers: formatRuTubers,
  },
};
