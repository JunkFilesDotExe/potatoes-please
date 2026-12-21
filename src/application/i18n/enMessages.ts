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

const CITATION_FLAVOR_EN: Readonly<Record<InspectorKind, Readonly<Record<CitationCode, string>>>> = {
  babushka: {
    dirty_tuber: 'You tossed garden mud straight into my soup pot!',
    unpeeled_skin: 'Still wearing half its jacket. Scrape it properly!',
    missed_eyes: 'Those dark eyes are staring right back at me.',
    missed_bruise: 'Cut out the soft brown rot, dear, not around it.',
    solanine_contraband: 'Green potato in the borscht? Do you want stomachaches?',
    excessive_flesh_waste: 'You carved a boulder down to a hazelnut!',
    false_reject: 'Throwing away good winter food? Shame on you.',
  },
  ministry: {
    dirty_tuber: 'PROTOCOL 14-B: Unwashed soil detected in cauldron batch.',
    unpeeled_skin: 'PROTOCOL 03-A: Skin residue exceeds state tolerance.',
    missed_eyes: 'PROTOCOL 07-C: Unexcised tuber eyes constitute sabotage.',
    missed_bruise: 'PROTOCOL 09-D: Sub-epidermal rot passed inspection.',
    solanine_contraband: 'SEVERE: Toxic green solanine contraband approved.',
    excessive_flesh_waste: 'AUDIT VIOLATION: Excessive starch shaved into scrap.',
    false_reject: 'WASTE REPORT: Compliant state tuber discarded to chute.',
  },
};

function formatMetricEn(detail: CitationDetail): string {
  if (
    detail.code === 'dirty_tuber' ||
    detail.code === 'unpeeled_skin' ||
    detail.code === 'excessive_flesh_waste'
  ) {
    return `${String(Math.round(detail.actual * 100))}% (max ${String(Math.round(detail.limit * 100))}%)`;
  }
  if (detail.code === 'missed_eyes') {
    return `${formatEyeCount('en', detail.actual)} (max ${String(detail.limit)})`;
  }
  if (detail.code === 'missed_bruise') {
    return `${formatBruiseCount('en', detail.actual)} (max ${String(detail.limit)})`;
  }
  if (detail.code === 'solanine_contraband') {
    return 'Contraband in pot';
  }
  return 'Valid tuber lost';
}

export const EN_MESSAGES: LocalizedText = {
  appTitle: 'Potatoes, Please',
  switchLanguageAria: 'Switch language to Russian',
  toggleButtonText: 'EN → RU',
  muteAriaOn: 'Mute audio',
  muteAriaOff: 'Unmute audio',
  soundOnLabel: 'On',
  soundOffLabel: 'Off',
  volumeLabel: 'Master volume',
  dayLabel: 'Day',
  quotaLabel: 'Quota',
  memoHeading: 'Directive',
  rulebookAria: 'Open today’s rules',
  settingsAria: 'Settings',
  languageLabel: 'Language',
  soundLabel: 'Sound',
  closeLabel: 'Close',
  skinLabel: 'Skin',
  wasteLabel: 'Waste',
  spotsLabel: 'Spots',
  boardHint: 'Drag across the potato to peel it. Flip it and peel the other side.',
  carryHint: 'Done? Hold the potato to lift it into the pot. Bad ones go down the chute.',
  conscription: {
    knockQuip: "Who's that, at this hour?",
    farewellQuip: 'Oh dear… Go on, then. And mind that knife.',
    doorwayAria: 'At the door',
    officerLine: "Ministry of Root Vegetables. You've been called up.",
    noticeTitle: 'DRAFT NOTICE',
    noticeBody:
      'Citizen! By order of the Ministry of Root Vegetables you are assigned to Canteen No. 4 as a peeler. Report at once. Bring your own knife.',
    noticeIssuer: 'Ministry of Root Vegetables · Tuber Records Office',
    stampBoxLabel: 'Acknowledgement',
    stampAria: 'Stamp the notice to acknowledge it',
    stampedMark: 'ACKNOWLEDGED',
  },
  evening: {
    bonusLabel: 'Spotless Bonus',
    bunkLabel: 'Bunk & Canteen',
    machinesLabel: 'Equipment Upkeep',
    shortfallLabel: 'Quota Shortfall',
    carriedLabel: 'Carried Over',
    balanceLabel: 'On the Books',
    toDesk: 'To the requisition desk',
    deskHeading: 'Requisition Desk',
    deskLead: 'One requisition per evening, charged to your account.',
    requisition: 'Requisition',
    notEnough: 'Not enough on the books',
    onePerEvening: 'One per evening',
    issuedMark: 'ISSUED',
    upkeep: (amount) => `Upkeep ${formatCredits('en', amount)} a day`,
    skip: (nextDay) => `Take nothing, start Day ${String(nextDay)}`,
    kitHeading: 'Your Kit',
  },
  transfer: {
    heading: 'Transfer Petition',
    lead: (price) =>
      `A desk at the Department of Potato Statistics, for ${formatCredits('en', price)}. Signing ends your time on the line.`,
    sign: 'Sign the petition',
    signConfirm: 'Press again to sign',
    short: (missing) => `${formatCredits('en', missing)} short`,
    endingHeading: 'Transfer Approved',
    endingBody:
      'The Ministry approves your petition. From tomorrow you count potatoes on paper, at a desk with a chair.',
    endingStats: (days, savings) =>
      `Days on the line: ${String(days)}. Left on the books: ${formatCredits('en', savings)}.`,
    newCareer: 'Start a new career',
  },
  dismissal: {
    warning: (limit) =>
      `The Ministry dismisses anyone more than ${formatCredits('en', limit)} in debt.`,
    heading: 'Dismissed',
    body: 'The Ministry has no use for a worker this deep in debt. Your bunk goes to someone off the next train.',
    stats: (days, debt) =>
      `Days on the line: ${String(days)}. Owed to the Ministry: ${formatCredits('en', debt)}.`,
    lastBooks: (net) => `The last day's books closed at ${formatCredits('en', net)}.`,
  },
  otherTab: {
    heading: 'Open in another tab',
    body: 'This career was just saved from another tab, so this one has stopped keeping your progress. Reload to carry on from the newest save.',
    reload: 'Reload here',
  },
  blueprints: {
    bourgeois_peeler: {
      name: 'Bourgeois Y-Peeler',
      effect: 'Strips skin without touching the flesh. Can’t dig out eyes.',
      flavor: 'Confiscated from a dacha. Handle with ideological caution.',
    },
    honed_knife: {
      name: 'Honed Paring Knife',
      effect: 'A keener edge shaves less flesh. Hurried strokes nick half as deep.',
      flavor: 'Sharpened on the canteen steps by a retired machinist.',
    },
    inspection_lamp: {
      name: 'Inspection Lamp',
      effect: 'Hidden eyes, bruises and green patches show faintly through the skin.',
      flavor: 'Forty watts of state vigilance.',
    },
    shock_worker_badge: {
      name: 'Shock Worker Badge',
      effect: `+${formatCredits('en', SHOCK_WORKER_PAY_BONUS)} for every clean potato.`,
      flavor: 'Pinned on in a two-minute ceremony. Do not lose it.',
    },
    soaking_tub: {
      name: 'Soaking Tub',
      effect: 'Potatoes arrive soaked: most of the mud is gone, caked spots still need a scrape.',
      flavor: 'A zinc tub from the bathhouse. The water is changed on Thursdays.',
    },
    peeler_drum: {
      name: 'Peeler Drum',
      effect: 'Grinds most of the skin off, and a little flesh. Eyes and bruises are left for the knife.',
      flavor: 'Converted from a cement mixer. Best not to ask whose.',
    },
    eye_corer: {
      name: 'Eye Corer',
      effect: 'Punches out every eye and bruise it can see. Now and then it misses one.',
      flavor: 'A hole punch from the Records Office, sharpened against regulations.',
    },
    optical_filter: {
      name: 'Optical Filter',
      effect: 'Sends clean potatoes to the pot and green ones to the chute, at a lower piece rate. The rest come to you.',
      flavor: 'A photocell and a flap. It has never been wrong, according to its own report.',
    },
    recirculator: {
      name: 'Recirculator',
      effect: 'Sends a potato back through the drum until the skin is gone, three times at most.',
      flavor: 'A gutter, a fan belt and a sign that says DO NOT REACH IN.',
    },
    drum_overhaul: {
      name: 'Drum Overhaul',
      effect: 'Rebuilds the peeler drum: a quicker first pass, and it never jams.',
      flavor: 'New bearings, from a crate stencilled FOR EXPORT.',
    },
  },
  line: {
    stripLabel: 'Production line',
    clockLabel: (endsAt) => `Canteen clock. The shift ends at ${endsAt}.`,
    sack: 'Sack',
    desk: 'Desk',
    idle: 'idle',
    working: 'working',
    blocked: 'waiting for room on the belt',
    jammed: 'Jammed',
    tapToClear: 'Tap to clear',
    deskQueue: (count) => `${String(count)} waiting`,
    lineFine: (amount) => `Line fined ${formatCredits('en', amount)}`,
    crankTitle: 'Clear the jam',
    crankHint: 'Turn the crank until the drum runs free. The clock keeps running.',
    crankButton: (turned, total) => `Turn the crank (${String(turned)} of ${String(total)})`,
  },
  flipButton: 'Flip',
  potButton: 'To Pot',
  chuteButton: 'Reject',
  swapToolAria: (toolName) => `Switch to the ${toolName}`,
  dayCompleteHeading: 'Shift Ledger',
  processedLabel: 'Judged',
  earningsLabel: 'Gross Pay',
  finesLabel: 'Fines',
  netPayLabel: 'Net Pay',
  startOverLabel: 'Start over',
  startOverConfirm: 'Press again to start over',
  rulebookLimitsHeading: 'Active Ministry Tolerances',
  ruleSkinLimit: (maxPct: number) => `Remaining skin cap: ${String(maxPct)}%`,
  ruleDirtLimit: (maxPct: number) => `Remaining dirt cap: ${String(maxPct)}%`,
  ruleEyeLimit: (maxSpots: number) => `Exposed eyes cap: ${formatEyeCount('en', maxSpots)}`,
  ruleBruiseLimit: (maxSpots: number) => `Exposed bruises cap: ${formatBruiseCount('en', maxSpots)}`,
  ruleSolanineActive: 'Green Solanine: REJECT to chute (do not pot)',
  ruleSolanineInactive: 'Green Solanine: Not in today’s crates',
  ruleWasteLimit: (maxPct: number | null) =>
    maxPct === null
      ? 'Flesh waste audit: Inactive today'
      : `Flesh waste cap: ${String(maxPct)}% max`,
  ruleToolHint: (peelerUnlocked: boolean) =>
    peelerUnlocked
      ? 'Y-Peeler spares flesh; switch to Knife to dig deep eyes.'
      : 'Paring Knife only. Fast strokes shave deeper flesh.',
  startNextDay: (nextDay: number) => `Start Day ${String(nextDay)}`,
  passBanner: (payDelta: number) => `Accepted (+${String(payDelta)})`,
  citationHeader: (inspector) =>
    inspector === 'babushka' ? 'BABUSHKA’S SCOLDING' : 'MINISTRY CITATION',
  citationFlavor: (inspector, code) => CITATION_FLAVOR_EN[inspector][code],
  formatCitationMetric: formatMetricEn,
  shiftVerdict: (inspector, count) => {
    if (count === 0) {
      return inspector === 'babushka'
        ? 'Not a single wasted crumb. You actually earned supper.'
        : 'Zero infractions. Exemplary root-peeling discipline.';
    }
    return inspector === 'babushka'
      ? `Sloppy work (${formatCitationCount('en', count)}). Keep your eyes open tomorrow.`
      : `Shift logged with ${formatCitationCount('en', count)}. Fines deducted from pay.`;
  },
  inspectorQuips: {
    babushka: {
      approving: '“Now that is a clean potato.”',
      unimpressed: '“Keep scraping. Dinner won’t peel itself.”',
      suspicious: '“Are you peeling with your elbows?”',
      furious: '“Outrageous! Give me back my paring knife!”',
    },
    ministry: {
      approving: '“Quota compliance verified. Carry on.”',
      unimpressed: '“Awaiting next tuber for inspection.”',
      suspicious: '“Irregularities noted in your ledger.”',
      furious: '“Unacceptable negligence. Issuing citation.”',
    },
  },
  sideNames: { front: 'Front', back: 'Back' },
  toolNames: { paring_knife: 'Knife', bourgeois_peeler: 'Y-Peeler' },
  inspectorNames: { babushka: 'Babushka', ministry: 'State Inspector' },
  directiveDescriptions: {
    clean_skin: 'Strip every scrap of skin cleanly. Check both sides before the pot.',
    buried_eyes: 'Dig out all dark eyes and bruises. Send green tubers to the reject chute.',
    strict_audit: 'Zero eyes, zero green contraband, and keep wasted flesh under the cap.',
    export_grade: 'Export grade: no eyes, no green, barely any skin, and even less flesh wasted.',
    five_year_plan: 'The Five-Year Plan: export grade with less mud and less waste than ever.',
  },
  varietyNames: {
    young_yellow: 'Young Yellow',
    russet: 'Common Russet',
    red_import: 'Red Import',
    sprouted: 'Cellar Sprouter',
    green_contraband: 'Green Contraband',
  },
  formatTubers: (count) => formatTuberCount('en', count),
  formatCitations: (count) => formatCitationCount('en', count),
  formatCredits: (amount) => formatCredits('en', amount),
};
