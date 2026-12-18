import { describe, expect, it } from 'vitest';
import { getDayDirective } from '../../domain/rules/directives';
import { summarizeTuber } from '../../domain/potato/tuberMetrics';
import { generateTuber } from '../../domain/potato/tuberGenerator';
import { createConscriptionCues, createDayMusicCue, mapDomainEventsToAudioCues } from './audioCues';

describe('mapDomainEventsToAudioCues', () => {
  it('maps day start, tactile peel strokes, gouges, and eye pops accurately', () => {
    const tuber = generateTuber('russet', 10, 32);
    const summary = summarizeTuber(tuber);
    const directive = getDayDirective(1);

    const cues = mapDomainEventsToAudioCues([
      { type: 'DayStarted', dayNumber: 1, directive, variety: 'russet' },
      {
        type: 'StrokeApplied',
        tool: 'paring_knife',
        side: 'front',
        result: {
          cellsTouched: 12,
          dirtRemoved: 10,
          skinRemoved: 20,
          fleshRemoved: 4,
          defectsClearedCells: 0,
        },
        summary,
      },
      {
        type: 'StrokeApplied',
        tool: 'paring_knife',
        side: 'front',
        result: {
          cellsTouched: 8,
          dirtRemoved: 0,
          skinRemoved: 0,
          fleshRemoved: 120,
          defectsClearedCells: 0,
        },
        summary,
      },
      {
        type: 'StrokeApplied',
        tool: 'paring_knife',
        side: 'front',
        result: {
          cellsTouched: 5,
          dirtRemoved: 0,
          skinRemoved: 0,
          fleshRemoved: 25,
          defectsClearedCells: 2,
        },
        summary,
      },
    ]);

    expect(cues).toEqual([
      { kind: 'music', track: 'track1_main_shift', action: 'ensure_playing' },
      { kind: 'sfx', sfx: 'peel_scrape', gain: 0.52 },
      { kind: 'sfx', sfx: 'knife_gouge', gain: 0.72 },
      { kind: 'sfx', sfx: 'eye_pop', gain: 0.85 },
    ]);
  });

  it('deduplicates citation stamps across multi-citation judgments and plays day complete fanfare', () => {
    const tuber = generateTuber('russet', 5, 32);
    const summary = summarizeTuber(tuber);

    const cues = mapDomainEventsToAudioCues([
      { type: 'TuberFlipped', activeSide: 'back' },
      {
        type: 'TuberJudged',
        source: 'desk',
        dayNumber: 2,
        judgment: {
          decision: 'pot',
          passed: false,
          citations: [
            { code: 'dirty_tuber', actual: 0.5, limit: 0.1, penalty: 4 },
            { code: 'unpeeled_skin', actual: 1, limit: 0.08, penalty: 4 },
          ],
          payDelta: -8,
          inspectorMood: 'furious',
          summary,
        },
        quotaCompleted: 0,
        quotaTarget: 10,
      },
      {
        type: 'CitationIssued',
        source: 'desk',
        citation: { code: 'dirty_tuber', actual: 0.5, limit: 0.1, penalty: 4 },
        totalCitations: 1,
      },
      {
        type: 'CitationIssued',
        source: 'desk',
        citation: { code: 'unpeeled_skin', actual: 1, limit: 0.08, penalty: 4 },
        totalCitations: 2,
      },
      {
        type: 'DayCompleted',
        dayNumber: 2,
        quotaCompleted: 10,
        citationsIssued: 2,
        netEarnings: 42,
        shortfall: 0,
      },
    ]);

    expect(cues).toEqual([
      { kind: 'sfx', sfx: 'tuber_flip', gain: 0.75 },
      { kind: 'sfx', sfx: 'pot_plop', gain: 0.82 },
      { kind: 'sfx', sfx: 'citation_stamp', gain: 0.9 },
      { kind: 'sfx', sfx: 'day_complete', gain: 0.9 },
      { kind: 'music', action: 'duck_brief' },
    ]);
  });

  it('keeps the line under the desk: quiet drops and stamps, a clank when a jam clears', () => {
    const summary = summarizeTuber(generateTuber('russet', 5, 32));
    const cues = mapDomainEventsToAudioCues([
      {
        type: 'TuberJudged',
        source: 'line',
        dayNumber: 7,
        judgment: {
          decision: 'pot',
          passed: false,
          citations: [{ code: 'unpeeled_skin', actual: 0.2, limit: 0.03, penalty: 8 }],
          payDelta: -8,
          inspectorMood: 'unimpressed',
          summary,
        },
        quotaCompleted: 3,
        quotaTarget: 27,
      },
      {
        type: 'CitationIssued',
        source: 'line',
        citation: { code: 'unpeeled_skin', actual: 0.2, limit: 0.03, penalty: 8 },
        totalCitations: 1,
      },
      { type: 'JamCleared', nodeId: 2 },
      { type: 'TuberArrived', variety: 'russet' },
    ]);
    expect(cues).toEqual([
      { kind: 'sfx', sfx: 'pot_plop', gain: 0.3 },
      { kind: 'sfx', sfx: 'citation_stamp', gain: 0.35 },
      { kind: 'sfx', sfx: 'chute_clank', gain: 0.7 },
    ]);
  });

  it('plays the kitchen theme on Babushka days and the Ministry loop on Ministry days', () => {
    const cues = mapDomainEventsToAudioCues([
      { type: 'DayStarted', dayNumber: 1, directive: getDayDirective(1), variety: 'young_yellow' },
      { type: 'DayStarted', dayNumber: 2, directive: getDayDirective(2), variety: 'russet' },
    ]);

    expect(cues).toEqual([
      { kind: 'music', action: 'ensure_playing', track: 'track1_main_shift' },
      { kind: 'music', action: 'ensure_playing', track: 'track2_ministry' },
    ]);
    expect(createDayMusicCue('ministry')).toEqual(cues[1]);
  });

  it('readies the conscription sound on the last kitchen potato and leaves the day end to the scene', () => {
    const summary = summarizeTuber(generateTuber('russet', 7, 32));
    const judged = (quotaCompleted: number) =>
      ({
        type: 'TuberJudged',
        source: 'desk',
        dayNumber: 1,
        judgment: {
          decision: 'pot',
          passed: true,
          citations: [],
          payDelta: 10,
          inspectorMood: 'approving',
          summary,
        },
        quotaCompleted,
        quotaTarget: 3,
      }) as const;

    expect(mapDomainEventsToAudioCues([judged(1)])).not.toContainEqual({
      kind: 'music',
      action: 'prepare_conscription',
    });
    expect(mapDomainEventsToAudioCues([judged(2)])).toContainEqual({
      kind: 'music',
      action: 'prepare_conscription',
    });
    // A chute judgment leaves the count one short, so the (cached) fetch is asked for again.
    const chuted = { ...judged(2), judgment: { ...judged(2).judgment, passed: false } };
    expect(mapDomainEventsToAudioCues([chuted])).toContainEqual({
      kind: 'music',
      action: 'prepare_conscription',
    });

    const dayEnd = mapDomainEventsToAudioCues([
      judged(3),
      {
        type: 'DayCompleted',
        dayNumber: 1,
        quotaCompleted: 3,
        citationsIssued: 0,
        netEarnings: 30,
        shortfall: 0,
      },
    ]);
    expect(dayEnd).not.toContainEqual({ kind: 'sfx', sfx: 'day_complete', gain: 0.9 });
    expect(dayEnd).not.toContainEqual({ kind: 'music', action: 'duck_brief' });
  });

  it('cuts the music on the knock and lands the notice with the drop', () => {
    expect(createConscriptionCues('arrive')).toEqual([
      { kind: 'music', action: 'prepare_conscription' },
    ]);
    expect(createConscriptionCues('knock')).toEqual([
      { kind: 'music', action: 'hard_cut' },
      { kind: 'sfx', sfx: 'door_knock', gain: 1 },
    ]);
    expect(createConscriptionCues('slam')).toEqual([
      { kind: 'music', action: 'drop_into_ministry' },
    ]);
  });
});
