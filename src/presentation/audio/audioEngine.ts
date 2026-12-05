import type { AudioCueCommand, MusicTrackId, SfxId } from '../../application/audio/audioCues';

type AudioFormatExt = 'ogg' | 'm4a';

interface WebAudioWindow {
  readonly AudioContext?: typeof AudioContext;
  readonly webkitAudioContext?: typeof AudioContext;
}

const SFX_COOLDOWN_MS: Partial<Readonly<Record<SfxId, number>>> = {
  peel_scrape: 85,
  knife_gouge: 110,
};

const MUSIC_LOOP_DURATION_SEC: Readonly<Record<MusicTrackId, number>> = {
  track1_main_shift: 2228211 / 44100,
};

function detectPreferredFormat(): AudioFormatExt {
  if (typeof document === 'undefined') {
    return 'ogg';
  }
  const probe = document.createElement('audio');
  const canOgg =
    probe.canPlayType('audio/ogg; codecs="vorbis"') !== '' ||
    probe.canPlayType('audio/ogg; codecs="opus"') !== '';
  return canOgg ? 'ogg' : 'm4a';
}

function resolveAssetUrl(clipName: string, ext: AudioFormatExt): string {
  const base = import.meta.env.BASE_URL;
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/${clipName}.${ext}`;
}

export interface AudioEngine {
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  dispatchCues: (cues: readonly AudioCueCommand[]) => void;
  dispose: () => void;
}

/**
 * Web Audio playback engine with mobile gesture unlock, OGG/M4A selection, and SFX throttling.
 */
export function createAudioEngine(): AudioEngine {
  const format = detectPreferredFormat();
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let muted = false;
  let volume = 0.75;
  let disposed = false;
  let musicStarted = false;
  let musicSource: AudioBufferSourceNode | null = null;
  let activeMusicTrack: MusicTrackId | null = null;
  const bufferPromises = new Map<string, Promise<AudioBuffer | null>>();
  const lastSfxTimeMs = new Map<SfxId, number>();

  const ensureContext = (): AudioContext | null => {
    if (disposed || typeof window === 'undefined') {
      return null;
    }
    if (ctx === null) {
      const audioWindow = window as unknown as WebAudioWindow;
      const AudioCtor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
      if (AudioCtor === undefined) {
        return null;
      }
      ctx = new AudioCtor();
      masterGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();

      masterGain.gain.value = muted ? 0 : volume;
      musicGain.gain.value = 0.42;
      sfxGain.gain.value = 0.85;

      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
    }
    return ctx;
  };

  const loadBuffer = (clipName: string): Promise<AudioBuffer | null> => {
    const existing = bufferPromises.get(clipName);
    if (existing !== undefined) {
      return existing;
    }

    const audioCtx = ensureContext();
    if (audioCtx === null) {
      return Promise.resolve(null);
    }

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const response = await fetch(resolveAssetUrl(clipName, format));
        if (!response.ok) {
          return null;
        }
        const bytes = await response.arrayBuffer();
        return await audioCtx.decodeAudioData(bytes);
      } catch {
        return null;
      }
    })();

    bufferPromises.set(clipName, promise);
    return promise;
  };

  const startMusicLoop = (track: MusicTrackId): void => {
    if (disposed || (musicStarted && activeMusicTrack === track)) {
      return;
    }
    const audioCtx = ensureContext();
    if (audioCtx === null || musicGain === null) {
      return;
    }
    musicStarted = true;
    activeMusicTrack = track;

    void loadBuffer(track).then((buffer) => {
      if (disposed || buffer === null || ctx === null || musicGain === null) {
        return;
      }
      if (musicSource !== null) {
        try {
          musicSource.stop();
        } catch {
          // Ignore already stopped buffer source.
        }
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = Math.min(buffer.duration, MUSIC_LOOP_DURATION_SEC[track]);
      source.connect(musicGain);
      source.start(0);
      musicSource = source;
    });
  };

  const playSfx = (sfx: SfxId, gainValue: number): void => {
    if (disposed || muted) {
      return;
    }
    const nowMs = performance.now();
    const cooldown = SFX_COOLDOWN_MS[sfx] ?? 0;
    const prevMs = lastSfxTimeMs.get(sfx) ?? -Infinity;
    if (nowMs - prevMs < cooldown) {
      return;
    }
    lastSfxTimeMs.set(sfx, nowMs);

    const audioCtx = ensureContext();
    if (audioCtx === null || sfxGain === null) {
      return;
    }

    void loadBuffer(sfx).then((buffer) => {
      if (disposed || buffer === null || ctx === null || sfxGain === null || muted) {
        return;
      }
      const source = ctx.createBufferSource();
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = gainValue;
      source.buffer = buffer;
      source.connect(voiceGain);
      voiceGain.connect(sfxGain);
      source.start(0);
    });
  };

  const unlock = (): void => {
    const audioCtx = ensureContext();
    if (audioCtx === null) {
      return;
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    startMusicLoop('track1_main_shift');
  };

  const applyMasterGain = (): void => {
    if (ctx !== null && masterGain !== null) {
      masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
    }
  };

  return {
    unlock,
    setMuted: (nextMuted: boolean) => {
      muted = nextMuted;
      applyMasterGain();
    },
    setVolume: (nextVolume: number) => {
      volume = Math.max(0, Math.min(1, nextVolume));
      applyMasterGain();
    },
    dispatchCues: (cues: readonly AudioCueCommand[]) => {
      for (const cue of cues) {
        if (cue.kind === 'sfx') {
          playSfx(cue.sfx, cue.gain);
        } else if (cue.action === 'ensure_playing') {
          startMusicLoop(cue.track);
        } else if (ctx !== null && musicGain !== null) {
          musicGain.gain.setTargetAtTime(0.18, ctx.currentTime, 0.06);
          musicGain.gain.setTargetAtTime(0.42, ctx.currentTime + 1.1, 0.35);
        }
      }
    },
    dispose: () => {
      disposed = true;
      if (musicSource !== null) {
        try {
          musicSource.stop();
        } catch {
          // Ignore already stopped source during teardown.
        }
        musicSource = null;
      }
      if (ctx !== null) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}
