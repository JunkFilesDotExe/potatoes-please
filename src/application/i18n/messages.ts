import type { DirectiveCode, InspectorKind } from '../../domain/rules/directives';
import type { CitationCode } from '../../domain/rules/grading';
import type { TuberSide } from '../../domain/potato/tuberBuffer';
import type { VarietyId } from '../../domain/potato/variety';
import type { ToolId } from '../../domain/tools/peelTool';

export type Locale = 'ru' | 'en';

export interface LocalizedText {
  readonly appTitle: string;
  readonly terminalSubtitle: string;
  readonly switchLanguageAria: string;
  readonly toggleButtonText: string;
  readonly dayLabel: string;
  readonly quotaLabel: string;
  readonly memoHeading: string;
  readonly skinLabel: string;
  readonly wasteLabel: string;
  readonly boardHint: string;
  readonly flipButton: string;
  readonly potButton: string;
  readonly chuteButton: string;
  readonly lockedDayTwo: string;
  readonly dayCompleteHeading: string;
  readonly citationsLabel: string;
  readonly netPayLabel: string;
  readonly startNextDay: (nextDay: number) => string;
  readonly passBanner: (payDelta: number) => string;
  readonly sideNames: Readonly<Record<TuberSide, string>>;
  readonly toolNames: Readonly<Record<ToolId, string>>;
  readonly inspectorNames: Readonly<Record<InspectorKind, string>>;
  readonly directiveDescriptions: Readonly<Record<DirectiveCode, string>>;
  readonly varietyNames: Readonly<Record<VarietyId, string>>;
  readonly citationLabels: Readonly<Record<CitationCode, string>>;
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
    memoHeading: 'Directive',
    skinLabel: 'Skin',
    wasteLabel: 'Waste',
    boardHint: 'Peel both sides, then send to Pot or Reject',
    flipButton: 'Flip',
    potButton: 'To Pot',
    chuteButton: 'Reject',
    lockedDayTwo: 'Day 2',
    dayCompleteHeading: 'Shift Complete',
    citationsLabel: 'Citations',
    netPayLabel: 'Pay',
    startNextDay: (nextDay: number) => `Start Day ${String(nextDay)}`,
    passBanner: (payDelta: number) => `Accepted (+${String(payDelta)})`,
    sideNames: {
      front: 'Front',
      back: 'Back',
    },
    toolNames: {
      paring_knife: 'Knife',
      bourgeois_peeler: 'Y-Peeler',
    },
    inspectorNames: {
      babushka: 'Babushka',
      ministry: 'State Inspector',
    },
    directiveDescriptions: {
      clean_skin: 'Strip every scrap of skin cleanly. Check both sides before the pot.',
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
    citationLabels: {
      dirty_tuber: 'Citation: Unwashed dirt',
      unpeeled_skin: 'Citation: Leftover skin',
      missed_eyes: 'Citation: Missed eyes',
      missed_bruise: 'Citation: Leftover bruise',
      solanine_contraband: 'Citation: Green solanine contraband',
      excessive_flesh_waste: 'Citation: Excessive flesh waste',
      false_reject: 'Citation: Valid tuber rejected',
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
    memoHeading: 'Приказ',
    skinLabel: 'Кожура',
    wasteLabel: 'Срез',
    boardHint: 'Почисти обе стороны и отправь в кастрюлю или в брак',
    flipButton: 'Перевернуть',
    potButton: 'В кастрюлю',
    chuteButton: 'В брак',
    lockedDayTwo: 'День 2',
    dayCompleteHeading: 'Смена сдана',
    citationsLabel: 'Нарушения',
    netPayLabel: 'Итог',
    startNextDay: (nextDay: number) => `Начать день ${String(nextDay)}`,
    passBanner: (payDelta: number) => `Принято (+${String(payDelta)})`,
    sideNames: {
      front: 'Лицевая',
      back: 'Обратная',
    },
    toolNames: {
      paring_knife: 'Нож',
      bourgeois_peeler: 'Овощечистка',
    },
    inspectorNames: {
      babushka: 'Бабушка',
      ministry: 'Инспектор',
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
    citationLabels: {
      dirty_tuber: 'Штраф: осталась грязь',
      unpeeled_skin: 'Штраф: осталась кожура',
      missed_eyes: 'Штраф: не вырезаны глазки',
      missed_bruise: 'Штраф: оставлена гниль',
      solanine_contraband: 'Штраф: зелёный соланин в кастрюле',
      excessive_flesh_waste: 'Штраф: слишком много обрезков',
      false_reject: 'Штраф: хороший клубень выброшен',
    },
    formatTubers: formatRuTubers,
  },
};
