import { useEffect, useRef } from 'preact/hooks';
import {
  createDayMusicCue,
  mapDomainEventsToAudioCues,
  type AudioCueCommand,
} from '../../application/audio/audioCues';
import type { GameSession } from '../../application/session/gameSession';
import type { DomainEvent } from '../../domain/engine/shiftEngine';
import { createAudioEngine, type AudioEngine } from '../audio/audioEngine';

export interface DeskAudio {
  /** Resumes the audio context; call from inside a user gesture. */
  readonly unlock: () => void;
  /** Plays cues directly, e.g. a scripted scene's. */
  readonly play: (cues: readonly AudioCueCommand[]) => void;
  /** Plays the cues for what just happened in the shift. */
  readonly emit: (events: readonly DomainEvent[]) => void;
}

/**
 * Owns the desk's audio engine: starts the day's music on the first gesture (browsers keep audio
 * locked until then), follows the mute and volume settings, and shuts down with the desk.
 */
export function useDeskAudio(session: GameSession, muted: boolean, volume: number): DeskAudio {
  const engineRef = useRef<AudioEngine | null>(null);
  if (engineRef.current === null) {
    engineRef.current = createAudioEngine();
  }

  useEffect(() => {
    const engine = engineRef.current;
    const handleFirstGesture = (): void => {
      // Either listener may fire first; the other must not start the music a second time.
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      engine?.unlock();
      engine?.dispatchCues([createDayMusicCue(session.getSnapshot().shift.directive.inspector)]);
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [session]);

  useEffect(() => {
    engineRef.current?.setMuted(muted);
    engineRef.current?.setVolume(volume);
  }, [muted, volume]);

  const unlock = (): void => {
    engineRef.current?.unlock();
  };
  const play = (cues: readonly AudioCueCommand[]): void => {
    engineRef.current?.unlock();
    engineRef.current?.dispatchCues(cues);
  };
  return {
    unlock,
    play,
    emit: (events) => {
      play(mapDomainEventsToAudioCues(events));
    },
  };
}
