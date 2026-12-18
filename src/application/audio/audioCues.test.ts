import { describe, expect, it } from 'vitest';
import { getDayDirective } from '../../domain/rules/directives';
import { summarizeTuber } from '../../domain/potato/tuberMetrics';
import { generateTuber } from '../../domain/potato/tuberGenerator';
import { createDayMusicCue, mapDomainEventsToAudioCues } from './audioCues';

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
        quotaTarget: 6,
      },
      {
        type: 'CitationIssued',
        citation: { code: 'dirty_tuber', actual: 0.5, limit: 0.1, penalty: 4 },
        totalCitations: 1,
      },
      {
        type: 'CitationIssued',
        citation: { code: 'unpeeled_skin', actual: 1, limit: 0.08, penalty: 4 },
        totalCitations: 2,
      },
      {
        type: 'DayCompleted',
        dayNumber: 1,
        quotaCompleted: 6,
        citationsIssued: 2,
        netEarnings: 42,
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
});
