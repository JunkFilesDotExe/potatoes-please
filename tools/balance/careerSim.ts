import type { BlueprintId } from '../../src/domain/economy/blueprints';
import {
  closeDayBooks,
  draftBlueprints,
  NEW_CAREER,
  requisitionBlueprint,
  type CareerState,
} from '../../src/domain/economy/career';
import { createLoadout } from '../../src/domain/economy/loadout';
import { canPetitionForTransfer, petitionForTransfer } from '../../src/domain/economy/transfer';
import { clearLineJam, tickShift } from '../../src/domain/engine/lineShift';
import {
  cleanCurrentTuberDefects,
  stripCurrentTuberSkin,
} from '../../src/domain/engine/shiftDevCommands';
import { judgeCurrentTuber, startDay, type ShiftState } from '../../src/domain/engine/shiftEngine';
import { summarizeTuber } from '../../src/domain/potato/tuberMetrics';

/**
 * A rough player for balance checks. Peeling a raw potato takes `secondsPerPotato`; one that
 * arrives with less skin or mud takes proportionally less, down to `MIN_EFFORT`. With chance
 * `sloppiness` the player pots a potato without finishing it. Otherwise the potato is finished
 * with the dev commands, which strip skin and defects without wasting flesh, so flesh-waste
 * limits never bite, and hand tools (Y-peeler, honed knife, lamp) and the eye corer save no time
 * here. Read the tables for the shape of quotas, the clock, machines and money, not for skill.
 */
export interface PlayerModel {
  readonly name: string;
  readonly secondsPerPotato: number;
  readonly sloppiness: number;
}

export interface SimDay {
  readonly dayNumber: number;
  readonly quota: number;
  readonly passed: number;
  readonly byHand: number;
  readonly byLine: number;
  readonly seconds: number;
  readonly jams: number;
  readonly citations: number;
  readonly shortfall: number;
  readonly net: number;
  readonly balance: number;
  readonly bought: BlueprintId | null;
  /** The player signed the transfer this evening, which ends the run. */
  readonly transferred: boolean;
  /** The books closed past the debt limit, which ends the run. */
  readonly dismissed: boolean;
}

/**
 * What the player buys first when it's on the desk and affordable: machines first, because the
 * hand tools' benefit isn't modelled, then the rest so their cost still shows in the books.
 */
const BUY_ORDER: readonly BlueprintId[] = [
  'soaking_tub',
  'peeler_drum',
  'optical_filter',
  'eye_corer',
  'recirculator',
  'drum_overhaul',
  'shock_worker_badge',
  'bourgeois_peeler',
  'inspection_lamp',
  'honed_knife',
];
const MIN_EFFORT = 0.35;
const CRANK_SECONDS = 4;
const IDLE_STEP_SECONDS = 0.5;
const MAX_STEPS = 5000;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function effortFor(state: ShiftState): number {
  const summary = summarizeTuber(state.currentTuber);
  const rough = Math.min(1, summary.skinRemainingRatio + summary.dirtRemainingRatio / 2);
  return MIN_EFFORT + (1 - MIN_EFFORT) * rough;
}

/** A finished potato goes in the pot if it passes there, otherwise down the chute. */
function judgeFinished(state: ShiftState): ShiftState {
  const pot = judgeCurrentTuber(state, 'pot').state;
  return pot.lastJudgment?.passed === true ? pot : judgeCurrentTuber(state, 'chute').state;
}

function playDay(
  dayNumber: number,
  seed: number,
  career: CareerState,
  player: PlayerModel,
  random: () => number,
): {
  readonly state: ShiftState;
  readonly seconds: number;
  readonly jams: number;
  readonly byHand: number;
} {
  let state = startDay(dayNumber, seed, createLoadout(career.blueprints)).state;
  const clocked = state.directive.shiftSeconds !== null;
  let seconds = 0;
  let jams = 0;
  let byHand = 0;
  for (let step = 0; step < MAX_STEPS && state.phase === 'active'; step += 1) {
    const jammed = state.line.stations.findIndex((station) => station.jammed);
    if (jammed >= 0) {
      state = clearLineJam(tickShift(state, CRANK_SECONDS).state, jammed).state;
      seconds += CRANK_SECONDS;
      jams += 1;
      continue;
    }
    if (state.deskEmpty) {
      state = tickShift(state, IDLE_STEP_SECONDS).state;
      seconds += IDLE_STEP_SECONDS;
      continue;
    }
    const work = player.secondsPerPotato * effortFor(state);
    seconds += work;
    if (clocked) {
      state = tickShift(state, work).state;
      if (state.phase !== 'active') {
        break;
      }
    }
    state =
      random() < player.sloppiness
        ? judgeCurrentTuber(state, 'pot').state
        : judgeFinished(cleanCurrentTuberDefects(stripCurrentTuberSkin(state).state).state);
    byHand += 1;
  }
  if (state.phase !== 'day_complete') {
    throw new Error(`Day ${String(dayNumber)} never ended.`);
  }
  // A clocked day can stop mid-potato, so its length is the clock's own.
  const length = clocked ? state.elapsedSeconds : seconds;
  return { state, seconds: Math.round(length), jams, byHand };
}

/**
 * Plays a career from day 1, buying by `BUY_ORDER` each evening and signing the transfer as soon
 * as it can, which ends the run. It yields between days so a long run doesn't starve the runner.
 */
export async function simulateCareer(
  player: PlayerModel,
  days: number,
  seed = 2026,
): Promise<readonly SimDay[]> {
  const random = seededRandom(seed ^ 0x5eed);
  let career = NEW_CAREER;
  const result: SimDay[] = [];
  for (let dayNumber = 1; dayNumber <= days; dayNumber += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    const { state, seconds, jams, byHand } = playDay(dayNumber, seed, career, player, random);
    const closed = closeDayBooks(
      {
        dayNumber,
        inspector: state.directive.inspector,
        grossPay: state.earningsTotal,
        fines: state.penaltiesTotal,
        citationsIssued: state.citationsIssued,
        payPerCleanTuber: state.directive.payPerCleanTuber,
        shortfallFine: state.shortfallFine,
      },
      career,
    );
    career = closed.career;
    const dismissed = career.ending === 'dismissal';
    const offer = dismissed ? [] : draftBlueprints(seed, dayNumber, career);
    const bought =
      BUY_ORDER.find((id) => requisitionBlueprint(career, offer, id) !== career) ?? null;
    if (bought !== null) {
      career = requisitionBlueprint(career, offer, bought);
    }
    const transferred = canPetitionForTransfer(career, dayNumber);
    if (transferred) {
      career = petitionForTransfer(career, dayNumber);
    }
    result.push({
      dayNumber,
      quota: state.directive.quotaTarget,
      passed: state.quotaCompleted,
      byHand,
      byLine: state.lineJudged,
      seconds,
      jams,
      citations: state.citationsIssued,
      shortfall: state.shortfall,
      net: closed.ledger.net,
      balance: career.balance,
      bought,
      transferred,
      dismissed,
    });
    if (transferred || dismissed) {
      break;
    }
  }
  return result;
}
