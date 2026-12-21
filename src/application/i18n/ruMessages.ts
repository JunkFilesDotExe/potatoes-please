import { SHOCK_WORKER_PAY_BONUS } from '../../domain/economy/blueprints';
import type { InspectorKind } from '../../domain/rules/directives';
import type { CitationCode, CitationDetail } from '../../domain/rules/grading';
import {
  formatBruiseCount,
  formatCitationCount,
  formatCredits,
  formatEyeCount,
  formatTuberCount,
} from './formatters';
import type { LocalizedText } from './messages';

const CITATION_FLAVOR_RU: Readonly<Record<InspectorKind, Readonly<Record<CitationCode, string>>>> = {
  babushka: {
    dirty_tuber: 'Ты мне прямо с огорода землю в щи кидаешь!',
    unpeeled_skin: 'Полмундира на месте осталось. Дочищай как следует!',
    missed_eyes: 'Глазки оставил — картошка из кастрюли подмигивает.',
    missed_bruise: 'Гниль надо вырезать дочиста, а не оставлять на авось.',
    solanine_contraband: 'Зелёную картошку в суп? Животы всем скрутит!',
    excessive_flesh_waste: 'Обкромсал картофелину до размера ореха!',
    false_reject: 'Хороший клубень в ведро? Побойся зимы.',
  },
  ministry: {
    dirty_tuber: 'АКТ 14-Б: В котёл допущен немытый корнеплод.',
    unpeeled_skin: 'АКТ 03-А: Остаток кожуры превышает госнорму.',
    missed_eyes: 'АКТ 07-В: Неудалённые глазки приравнены к халатности.',
    missed_bruise: 'АКТ 09-Г: Подкожная порча пропущена в варочный цех.',
    solanine_contraband: 'ТЯЖКОЕ НАРУШЕНИЕ: Зелёный соланин отправлен в котёл.',
    excessive_flesh_waste: 'РЕВИЗИЯ: Сверхнормативный перерасход крахмала.',
    false_reject: 'РАСТРАТА: Годный госпродукт сброшен в брак.',
  },
};

function formatMetricRu(detail: CitationDetail): string {
  if (
    detail.code === 'dirty_tuber' ||
    detail.code === 'unpeeled_skin' ||
    detail.code === 'excessive_flesh_waste'
  ) {
    return `${String(Math.round(detail.actual * 100))}% (допуск ${String(Math.round(detail.limit * 100))}%)`;
  }
  if (detail.code === 'missed_eyes') {
    return `${formatEyeCount('ru', detail.actual)} (допуск ${String(detail.limit)})`;
  }
  if (detail.code === 'missed_bruise') {
    return `${formatBruiseCount('ru', detail.actual)} (допуск ${String(detail.limit)})`;
  }
  if (detail.code === 'solanine_contraband') {
    return 'Брак в котле';
  }
  return 'Годный сброшен';
}

export const RU_MESSAGES: LocalizedText = {
  appTitle: 'Картошку, пожалуйста',
  switchLanguageAria: 'Переключить язык на английский',
  toggleButtonText: 'RU → EN',
  muteAriaOn: 'Выключить звук',
  muteAriaOff: 'Включить звук',
  soundOnLabel: 'Вкл',
  soundOffLabel: 'Выкл',
  volumeLabel: 'Громкость',
  dayLabel: 'День',
  quotaLabel: 'План',
  memoHeading: 'Приказ',
  rulebookAria: 'Открыть правила на сегодня',
  settingsAria: 'Настройки',
  languageLabel: 'Язык',
  soundLabel: 'Звук',
  closeLabel: 'Закрыть',
  skinLabel: 'Кожура',
  wasteLabel: 'Срез',
  spotsLabel: 'Пятна',
  boardHint: 'Води по картошке, чтобы почистить. Переверни и почисти другую сторону.',
  carryHint: 'Готово? Зажми картошку и перенеси в кастрюлю. Брак в жёлоб.',
  conscription: {
    knockQuip: 'Кто там? В такой-то час…',
    farewellQuip: 'Ох… Иди уж. Только ножом не балуй.',
    doorwayAria: 'У двери',
    officerLine: 'Министерство корнеплодов. Вам повестка.',
    noticeTitle: 'ПОВЕСТКА',
    noticeBody:
      'Гражданин! Распоряжением Министерства корнеплодов вы направлены чистильщиком в столовую № 4. Явиться немедленно, нож иметь при себе.',
    noticeIssuer: 'Министерство корнеплодов · Отдел учёта клубней',
    stampBoxLabel: 'Отметка о получении',
    stampAria: 'Поставить отметку о получении повестки',
    stampedMark: 'ПОЛУЧЕНО',
  },
  evening: {
    bonusLabel: 'Премия за чистую смену',
    bunkLabel: 'Койка и столовая',
    machinesLabel: 'Обслуживание оборудования',
    shortfallLabel: 'Недовыполнение нормы',
    carriedLabel: 'Остаток с прошлого дня',
    balanceLabel: 'На счету',
    toDesk: 'К окну снабжения',
    deskHeading: 'Окно снабжения',
    deskLead: 'Одна заявка за вечер, за ваш счёт.',
    requisition: 'Выписать',
    notEnough: 'Не хватает средств',
    onePerEvening: 'Одна заявка за вечер',
    issuedMark: 'ВЫДАНО',
    upkeep: (amount) => `Обслуживание ${formatCredits('ru', amount)} в день`,
    skip: (nextDay) => `Ничего не брать, начать день ${String(nextDay)}`,
    kitHeading: 'Ваше снаряжение',
  },
  transfer: {
    heading: 'Прошение о переводе',
    lead: (price) =>
      `Стол в Отделе картофельной статистики за ${formatCredits('ru', price)}. Подпишешь, и уйдёшь с линии насовсем.`,
    sign: 'Подписать прошение',
    signConfirm: 'Нажмите ещё раз, чтобы подписать',
    short: (missing) => `Не хватает ${formatCredits('ru', missing)}`,
    endingHeading: 'Перевод одобрен',
    endingBody:
      'Министерство одобрило прошение. С завтрашнего дня ты будешь считать картошку на бумаге, за столом и на стуле.',
    endingStats: (days, savings) =>
      `Дней на линии: ${String(days)}. Осталось на счету: ${formatCredits('ru', savings)}.`,
    newCareer: 'Начать новую карьеру',
  },
  dismissal: {
    warning: (limit) =>
      `Министерство увольняет всех, кто должен больше ${formatCredits('ru', limit)}.`,
    heading: 'Увольнение',
    body: 'Министерству не нужен работник с такими долгами. Твою койку отдадут кому-нибудь с ближайшего поезда.',
    stats: (days, debt) =>
      `Дней на линии: ${String(days)}. Долг Министерству: ${formatCredits('ru', debt)}.`,
    lastBooks: (net) => `Последний день закрылся с итогом ${formatCredits('ru', net)}.`,
  },
  otherTab: {
    heading: 'Игра открыта в другой вкладке',
    body: 'Карьеру только что сохранили из другой вкладки, поэтому здесь прогресс больше не сохраняется. Перезагрузи страницу, чтобы продолжить с последнего сохранения.',
    reload: 'Перезагрузить здесь',
  },
  blueprints: {
    bourgeois_peeler: {
      name: 'Буржуйская овощечистка',
      effect: 'Снимает кожуру, не задевая мякоть. Глазки не выковыривает.',
      flavor: 'Изъята на даче. Обращаться с идеологической осторожностью.',
    },
    honed_knife: {
      name: 'Наточенный нож',
      effect: 'Острее: снимает меньше мякоти, а торопливый взмах врезается вдвое мельче.',
      flavor: 'Точил бывший слесарь на ступеньках столовой.',
    },
    inspection_lamp: {
      name: 'Смотровая лампа',
      effect: 'Скрытые глазки, пятна и зелень слегка проступают сквозь кожуру.',
      flavor: 'Сорок ватт государственной бдительности.',
    },
    shock_worker_badge: {
      name: 'Значок ударника',
      effect: `+${formatCredits('ru', SHOCK_WORKER_PAY_BONUS)} за каждую чистую картофелину.`,
      flavor: 'Вручён на двухминутной церемонии. Не потеряйте.',
    },
    soaking_tub: {
      name: 'Корыто для замачивания',
      effect: 'Картошка поступает отмокшей: грязь почти сошла, засохшие комья придётся соскрести.',
      flavor: 'Цинковое корыто из бани. Воду меняют по четвергам.',
    },
    peeler_drum: {
      name: 'Барабанная картофелечистка',
      effect: 'Сдирает почти всю кожуру и немного мякоти. Глазки и пятна достаются ножу.',
      flavor: 'Переделана из бетономешалки. Чьей, лучше не спрашивать.',
    },
    eye_corer: {
      name: 'Глазковыбиватель',
      effect: 'Выбивает все глазки и пятна, какие видит. Изредка один пропускает.',
      flavor: 'Дырокол из архива, заточенный вопреки инструкции.',
    },
    optical_filter: {
      name: 'Оптический сортировщик',
      effect: 'Чистую картошку отправляет в кастрюлю, зелёную в брак, но платят за неё меньше. Остальное достаётся тебе.',
      flavor: 'Фотоэлемент и заслонка. По его собственному отчёту, он ни разу не ошибся.',
    },
    recirculator: {
      name: 'Возвратный желоб',
      effect: 'Гонит картофелину обратно в барабан, пока не сойдёт кожура, но не больше трёх раз.',
      flavor: 'Жёлоб, ремень от вентилятора и табличка «РУКИ НЕ СОВАТЬ».',
    },
    drum_overhaul: {
      name: 'Капремонт барабана',
      effect: 'Барабан перебран: первый проход короче, а заедать он больше не будет.',
      flavor: 'Новые подшипники из ящика с трафаретом «НА ЭКСПОРТ».',
    },
  },
  line: {
    stripLabel: 'Производственная линия',
    clockLabel: (endsAt) => `Часы в столовой. Смена кончается в ${endsAt}.`,
    sack: 'Мешок',
    desk: 'Стол',
    idle: 'простаивает',
    working: 'работает',
    blocked: 'ждёт места на ленте',
    jammed: 'Заело',
    tapToClear: 'Нажми, чтобы прочистить',
    deskQueue: (count) => `ждут: ${String(count)}`,
    lineFine: (amount) => `Штраф линии ${formatCredits('ru', amount)}`,
    crankTitle: 'Прочистить затор',
    crankHint: 'Крути рукоятку, пока барабан не пойдёт. Часы не ждут.',
    crankButton: (turned, total) => `Крутить рукоятку (${String(turned)} из ${String(total)})`,
  },
  flipButton: 'Перевернуть',
  potButton: 'В кастрюлю',
  chuteButton: 'В брак',
  swapToolAria: (toolName) => `Взять: ${toolName}`,
  dayCompleteHeading: 'Ведомость смены',
  processedLabel: 'Проверено',
  earningsLabel: 'Начислено',
  finesLabel: 'Штрафы',
  netPayLabel: 'На руки',
  startOverLabel: 'Начать заново',
  startOverConfirm: 'Нажмите ещё раз, чтобы начать заново',
  rulebookLimitsHeading: 'Допуски на текущую смену',
  ruleSkinLimit: (maxPct: number) => `Остаток кожуры: до ${String(maxPct)}%`,
  ruleDirtLimit: (maxPct: number) => `Остаток грязи: до ${String(maxPct)}%`,
  ruleEyeLimit: (maxSpots: number) => `Открытые глазки: до ${formatEyeCount('ru', maxSpots)}`,
  ruleBruiseLimit: (maxSpots: number) => `Открытая гниль: до ${formatBruiseCount('ru', maxSpots)}`,
  ruleSolanineActive: 'Зелёный соланин: строго В БРАК (в котёл нельзя)',
  ruleSolanineInactive: 'Зелёный соланин: в сегодняшней поставке нет',
  ruleWasteLimit: (maxPct: number | null) =>
    maxPct === null
      ? 'Контроль обрезков: сегодня не проверяется'
      : `Потеря мякоти: до ${String(maxPct)}%`,
  ruleToolHint: (peelerUnlocked: boolean) =>
    peelerUnlocked
      ? 'Овощечистка бережёт мякоть, но глубокие глазки вырезает только нож.'
      : 'Только нож: резкие взмахи срезают лишнюю мякоть.',
  startNextDay: (nextDay: number) => `Начать день ${String(nextDay)}`,
  passBanner: (payDelta: number) => `Принято (+${String(payDelta)})`,
  citationHeader: (inspector) =>
    inspector === 'babushka' ? 'ВЫГОВОР ОТ БАБУШКИ' : 'ПРОТОКОЛ МИНИСТЕРСТВА',
  citationFlavor: (inspector, code) => CITATION_FLAVOR_RU[inspector][code],
  formatCitationMetric: formatMetricRu,
  shiftVerdict: (inspector, count) => {
    if (count === 0) {
      return inspector === 'babushka'
        ? 'Ни крошки мимо! Вот теперь садись ужинать.'
        : 'Нарушений не выявлено. Образцовая чистка.';
    }
    return inspector === 'babushka'
      ? `Небрежно (${formatCitationCount('ru', count)}). Завтра смотри в оба.`
      : `В смене ${formatCitationCount('ru', count)}. Штрафы удержаны из оплаты.`;
  },
  inspectorQuips: {
    babushka: {
      approving: '«Вот это любо-дорого — чистый клубень.»',
      unimpressed: '«Не отвлекайся, ужин сам себя не почистит.»',
      suspicious: '«Ты там ножом или топором машешь?»',
      furious: '«Безобразие! Сейчас сам пойдёшь щи хлебать без картошки!»',
    },
    ministry: {
      approving: '«План выполняется по стандарту. Продолжайте.»',
      unimpressed: '«Ожидаю следующий клубень на приёмку.»',
      suspicious: '«Фиксирую сомнительное обращение с сырьём.»',
      furious: '«Вопиющая халатность. Выписываю протокол.»',
    },
  },
  sideNames: { front: 'Лицевая', back: 'Обратная' },
  toolNames: { paring_knife: 'Нож', bourgeois_peeler: 'Овощечистка' },
  inspectorNames: { babushka: 'Бабушка', ministry: 'Инспектор' },
  directiveDescriptions: {
    clean_skin: 'Счищай кожуру начисто. Переверни и проверь обе стороны перед кастрюлей.',
    buried_eyes: 'Вырезай все глазки и порчу. Позеленевшие клубни отправляй в брак.',
    strict_audit: 'Никаких глазков и зелёного брака — и не срезай лишнюю мякоть сверх нормы.',
    export_grade: 'Экспортный сорт: ни глазков, ни зелени, почти без кожуры и с ещё меньшими отходами.',
    five_year_plan: 'Пятилетний план: экспортный сорт, но грязи и отходов меньше, чем когда-либо.',
  },
  varietyNames: {
    young_yellow: 'Молодая жёлтая',
    russet: 'Столовый клубень',
    red_import: 'Красный импорт',
    sprouted: 'Погребной проросший',
    green_contraband: 'Зелёный (соланин)',
  },
  formatTubers: (count) => formatTuberCount('ru', count),
  formatCitations: (count) => formatCitationCount('ru', count),
  formatCredits: (amount) => formatCredits('ru', amount),
};
