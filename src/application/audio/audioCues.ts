import type { DomainEvent } from '../../domain/engine/shiftEngine';
import { isConscriptionAfter, type InspectorKind } from '../../domain/rules/directives';

export type SfxId =
  | 'peel_scrape'
  | 'knife_gouge'
  | 'eye_pop'
  | 'tuber_flip'
  | 'pot_plop'
  | 'chute_clank'
  | 'citation_stamp'
  | 'shift_pass'
  | 'day_complete'
  | 'door_knock';

export type MusicTrackId = 'track1_main_shift' | 'track2_ministry';

export type AudioCueCommand =
  | {
      readonly kind: 'sfx';
      readonly sfx: SfxId;
      readonly gain: number;
    }
  | {
      readonly kind: 'music';
      readonly action: 'ensure_playing';
      readonly track: MusicTrackId;
    }
  | {
      readonly kind: 'music';
      /**
       * `prepare_conscription` fetches the scene's clips ahead of time; `hard_cut` silences the music
       * at once; `drop_into_ministry` lands the draft notice: the slam and the Track #2 drop stem start
       * on the same sample, and the stem hands off on the beat to the Ministry loop.
       */
      readonly action: 'duck_brief' | 'prepare_conscription' | 'hard_cut' | 'drop_into_ministry';
    };

/** The beats of the conscription scene that carry sound. */
export type ConscriptionBeat = 'arrive' | 'knock' | 'slam';

const MUSIC_BY_INSPECTOR: Readonly<Record<InspectorKind, MusicTrackId>> = {
  babushka: 'track1_main_shift',
  ministry: 'track2_ministry',
};

/**
 * Builds the cue that keeps the day's music playing: Babushka's kitchen theme or the Ministry loop.
 */
export function createDayMusicCue(inspector: InspectorKind): AudioCueCommand {
  return { kind: 'music', action: 'ensure_playing', track: MUSIC_BY_INSPECTOR[inspector] };
}

/**
 * Cues for a conscription beat: the scene makes sure its clips are fetched (normally done on the
 * last kitchen potato), the music cuts dead on the first of three knocks, and the notice lands
 * with the slam and the Ministry drop together.
 */
export function createConscriptionCues(beat: ConscriptionBeat): readonly AudioCueCommand[] {
  if (beat === 'arrive') {
    return [{ kind: 'music', action: 'prepare_conscription' }];
  }
  if (beat === 'knock') {
    return [
      { kind: 'music', action: 'hard_cut' },
      { kind: 'sfx', sfx: 'door_knock', gain: 1 },
    ];
  }
  return [{ kind: 'music', action: 'drop_into_ministry' }];
}

/**
 * Maps deterministic domain events into abstract audio cues without touching Web Audio or DOM.
 */
export function mapDomainEventsToAudioCues(
  events: readonly DomainEvent[],
): readonly AudioCueCommand[] {
  const cues: AudioCueCommand[] = [];
  let citationStamped = false;

  for (const event of events) {
    switch (event.type) {
      case 'DayStarted': {
        cues.push(createDayMusicCue(event.directive.inspector));
        break;
      }
      case 'StrokeApplied': {
        const { result, tool } = event;
        if (result.defectsClearedCells > 0) {
          cues.push({ kind: 'sfx', sfx: 'eye_pop', gain: 0.85 });
        } else if (tool === 'paring_knife' && result.fleshRemoved > 90) {
          cues.push({ kind: 'sfx', sfx: 'knife_gouge', gain: 0.72 });
        } else if (result.dirtRemoved > 0 || result.skinRemoved > 0 || result.fleshRemoved > 0) {
          cues.push({ kind: 'sfx', sfx: 'peel_scrape', gain: 0.52 });
        }
        break;
      }
      case 'TuberFlipped': {
        cues.push({ kind: 'sfx', sfx: 'tuber_flip', gain: 0.75 });
        break;
      }
      case 'TuberJudged': {
        const { judgment } = event;
        if (event.source === 'line') {
          // The line drops potatoes in all shift long: keep it under the desk's own sounds.
          cues.push({
            kind: 'sfx',
            sfx: judgment.decision === 'pot' ? 'pot_plop' : 'chute_clank',
            gain: 0.3,
          });
          break;
        }
        cues.push({
          kind: 'sfx',
          sfx: judgment.decision === 'pot' ? 'pot_plop' : 'chute_clank',
          gain: 0.82,
        });
        if (judgment.passed) {
          cues.push({ kind: 'sfx', sfx: 'shift_pass', gain: 0.78 });
        }
        if (
          isConscriptionAfter(event.dayNumber) &&
          event.quotaCompleted === event.quotaTarget - 1
        ) {
          // The last potato before the knock is on the board: have the scene's sound ready.
          cues.push({ kind: 'music', action: 'prepare_conscription' });
        }
        break;
      }
      case 'CitationIssued': {
        if (!citationStamped) {
          citationStamped = true;
          // The line's own mistakes stamp quietly, under the sounds of the desk.
          const gain = event.source === 'line' ? 0.35 : 0.9;
          cues.push({ kind: 'sfx', sfx: 'citation_stamp', gain });
        }
        break;
      }
      case 'DayCompleted': {
        // The day before the draft ends on the knock at the door, which the scene plays itself.
        if (!isConscriptionAfter(event.dayNumber)) {
          cues.push({ kind: 'sfx', sfx: 'day_complete', gain: 0.9 });
          cues.push({ kind: 'music', action: 'duck_brief' });
        }
        break;
      }
      case 'JamCleared': {
        cues.push({ kind: 'sfx', sfx: 'chute_clank', gain: 0.7 });
        break;
      }
      case 'ToolSelected':
      case 'TuberArrived': {
        break;
      }
    }
  }

  return cues;
}
