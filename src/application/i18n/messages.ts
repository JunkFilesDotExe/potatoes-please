import type { BlueprintId } from '../../domain/economy/blueprints';
import type { DirectiveCode, InspectorKind, InspectorMood } from '../../domain/rules/directives';
import type { CitationCode, CitationDetail } from '../../domain/rules/grading';
import type { TuberSide } from '../../domain/potato/tuberBuffer';
import type { VarietyId } from '../../domain/potato/variety';
import type { ToolId } from '../../domain/tools/peelTool';
import type { Locale } from './formatters';
import { EN_MESSAGES } from './enMessages';
import { RU_MESSAGES } from './ruMessages';

export type { Locale };

export interface LocalizedText {
  readonly appTitle: string;
  readonly switchLanguageAria: string;
  readonly toggleButtonText: string;
  readonly muteAriaOn: string;
  readonly muteAriaOff: string;
  readonly soundOnLabel: string;
  readonly soundOffLabel: string;
  readonly volumeLabel: string;
  readonly dayLabel: string;
  readonly quotaLabel: string;
  readonly memoHeading: string;
  readonly rulebookAria: string;
  readonly settingsAria: string;
  readonly languageLabel: string;
  readonly soundLabel: string;
  readonly closeLabel: string;
  readonly skinLabel: string;
  readonly wasteLabel: string;
  readonly spotsLabel: string;
  readonly boardHint: string;
  /** Day-one hint once peeling has started: how to send the potato on. */
  readonly carryHint: string;
  /** Words for the knock at the door, the officer and the draft notice that end the kitchen day. */
  readonly conscription: {
    readonly knockQuip: string;
    readonly farewellQuip: string;
    readonly doorwayAria: string;
    readonly officerLine: string;
    readonly noticeTitle: string;
    readonly noticeBody: string;
    readonly noticeIssuer: string;
    readonly stampBoxLabel: string;
    readonly stampAria: string;
    readonly stampedMark: string;
  };
  /** The evening books and the requisition desk between Ministry days. */
  readonly evening: {
    readonly bonusLabel: string;
    readonly bunkLabel: string;
    readonly machinesLabel: string;
    readonly shortfallLabel: string;
    readonly carriedLabel: string;
    readonly balanceLabel: string;
    readonly toDesk: string;
    readonly deskHeading: string;
    readonly deskLead: string;
    readonly requisition: string;
    readonly notEnough: string;
    readonly onePerEvening: string;
    readonly issuedMark: string;
    /** A machine's daily running cost, printed under its price. */
    readonly upkeep: (amount: number) => string;
    readonly skip: (nextDay: number) => string;
    readonly kitHeading: string;
  };
  /** The way off the line, offered on late evenings, and the ending it leads to. */
  readonly transfer: {
    readonly heading: string;
    readonly lead: (price: number) => string;
    readonly sign: string;
    readonly signConfirm: string;
    readonly short: (missing: number) => string;
    readonly endingHeading: string;
    readonly endingBody: string;
    readonly endingStats: (daysOnLine: number, savings: number) => string;
    readonly newCareer: string;
  };
  /** The Ministry's limit on debt, and the ending past it. */
  readonly dismissal: {
    readonly warning: (limit: number) => string;
    readonly heading: string;
    readonly body: string;
    readonly stats: (daysOnLine: number, debt: number) => string;
    /** The day that went past the limit, so the ending shows what did it. */
    readonly lastBooks: (net: number) => string;
  };
  /** Shown when another tab has saved the same career and this one stops keeping it. */
  readonly otherTab: {
    readonly heading: string;
    readonly body: string;
    readonly reload: string;
  };
  readonly blueprints: Readonly<
    Record<BlueprintId, { readonly name: string; readonly effect: string; readonly flavor: string }>
  >;
  /** The production line on a line shift: the clock, the machines and the jam crank. */
  readonly line: {
    readonly stripLabel: string;
    /** Spoken with the canteen clock, given the time the shift ends. */
    readonly clockLabel: (endsAt: string) => string;
    readonly sack: string;
    readonly desk: string;
    readonly idle: string;
    readonly working: string;
    readonly blocked: string;
    readonly jammed: string;
    readonly tapToClear: string;
    readonly deskQueue: (count: number) => string;
    /** A machine's wrong call, given what it cost the player. */
    readonly lineFine: (amount: number) => string;
    readonly crankTitle: string;
    readonly crankHint: string;
    readonly crankButton: (turned: number, total: number) => string;
  };
  readonly flipButton: string;
  readonly potButton: string;
  readonly chuteButton: string;
  readonly swapToolAria: (toolName: string) => string;
  readonly dayCompleteHeading: string;
  readonly processedLabel: string;
  readonly earningsLabel: string;
  readonly finesLabel: string;
  readonly netPayLabel: string;
  /** Settings button that drops the career and goes back to Babushka's kitchen. */
  readonly startOverLabel: string;
  /** The same button, asking for a second press before anything is lost. */
  readonly startOverConfirm: string;
  readonly rulebookLimitsHeading: string;
  readonly ruleSkinLimit: (maxPct: number) => string;
  readonly ruleDirtLimit: (maxPct: number) => string;
  readonly ruleEyeLimit: (maxSpots: number) => string;
  readonly ruleBruiseLimit: (maxSpots: number) => string;
  readonly ruleSolanineActive: string;
  readonly ruleSolanineInactive: string;
  readonly ruleWasteLimit: (maxPct: number | null) => string;
  readonly ruleToolHint: (peelerUnlocked: boolean) => string;
  readonly startNextDay: (nextDay: number) => string;
  readonly passBanner: (payDelta: number) => string;
  readonly citationHeader: (inspector: InspectorKind) => string;
  readonly citationFlavor: (inspector: InspectorKind, code: CitationCode) => string;
  readonly formatCitationMetric: (detail: CitationDetail) => string;
  readonly shiftVerdict: (inspector: InspectorKind, citationsCount: number) => string;
  readonly inspectorQuips: Readonly<Record<InspectorKind, Readonly<Record<InspectorMood, string>>>>;
  readonly sideNames: Readonly<Record<TuberSide, string>>;
  readonly toolNames: Readonly<Record<ToolId, string>>;
  readonly inspectorNames: Readonly<Record<InspectorKind, string>>;
  readonly directiveDescriptions: Readonly<Record<DirectiveCode, string>>;
  readonly varietyNames: Readonly<Record<VarietyId, string>>;
  readonly formatTubers: (count: number) => string;
  readonly formatCitations: (count: number) => string;
  readonly formatCredits: (amount: number) => string;
}

export const MESSAGES: Readonly<Record<Locale, LocalizedText>> = {
  en: EN_MESSAGES,
  ru: RU_MESSAGES,
};
