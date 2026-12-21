import { describe, expect, it } from 'vitest';
import { LINE_SHIFT_FIRST_DAY } from '../../src/domain/rules/directives';
import { simulateCareer, type PlayerModel, type SimDay } from './careerSim';

const SKILLED: PlayerModel = { name: 'skilled', secondsPerPotato: 10, sloppiness: 0.05 };
const AVERAGE: PlayerModel = { name: 'average', secondsPerPotato: 16, sloppiness: 0.12 };
const STRUGGLING: PlayerModel = { name: 'struggling', secondsPerPotato: 24, sloppiness: 0.25 };
/** Pots half its potatoes unfinished: the Ministry should let this one go. */
const CARELESS: PlayerModel = { name: 'careless', secondsPerPotato: 20, sloppiness: 0.5 };
const DAYS = 25;
/** A desk day (no clock) should fit a short sitting for an average player. */
const LONGEST_DESK_DAY_SECONDS = 7 * 60;

const cell = (label: string, value: number | string, width = 2): string =>
  `${label} ${String(value).padStart(width)}`;

function table(player: PlayerModel, days: readonly SimDay[]): string {
  const rows = days.map((d) =>
    [
      cell('day', d.dayNumber),
      cell('quota', d.quota),
      cell('passed', d.passed),
      cell('hand', d.byHand),
      cell('line', d.byLine),
      cell('seconds', d.seconds, 3),
      cell('jams', d.jams),
      cell('citations', d.citations),
      cell('short', d.shortfall),
      cell('net', d.net, 4),
      cell('balance', d.balance, 5),
      cell('bought', d.dismissed ? 'dismissed' : d.transferred ? 'transfer' : (d.bought ?? '-'), 0),
    ].join('  '),
  );
  const head = `${player.name}: ${String(player.secondsPerPotato)} s a raw potato, ${String(
    player.sloppiness * 100,
  )}% sloppy`;
  return [head, ...rows].join('\n');
}

describe('career balance', () => {
  for (const player of [SKILLED, AVERAGE, STRUGGLING, CARELESS]) {
    const judged = player === SKILLED || player === AVERAGE || player === CARELESS;
    it(
      judged ? `plays ${player.name}` : `prints ${player.name}`,
      async () => {
        const days = await simulateCareer(player, DAYS);
        console.log(table(player, days));
        if (player === CARELESS) {
          expect(days.some((d) => d.dismissed)).toBe(true);
        } else if (player !== STRUGGLING) {
          expect(days.every((d) => d.shortfall === 0)).toBe(true);
          expect(days.every((d) => d.balance >= 0)).toBe(true);
          expect(days.some((d) => d.transferred)).toBe(true);
        }
        if (player === AVERAGE) {
          const deskDays = days.filter((d) => d.dayNumber < LINE_SHIFT_FIRST_DAY);
          expect(Math.max(...deskDays.map((d) => d.seconds))).toBeLessThan(
            LONGEST_DESK_DAY_SECONDS,
          );
        }
      },
      60_000,
    );
  }
});
