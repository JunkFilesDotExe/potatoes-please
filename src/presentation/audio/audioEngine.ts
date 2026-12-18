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

/**
 * Exact loop lengths as rendered by `tools/audio`. Encoders pad the tail (AAC to a whole frame),
 * so looping at the decoded buffer's end would play the padding and click at the seam.
 */
const MUSIC_SAMPLE_RATE = 44100;
const MUSIC_LOOP_END_SAMPLE: Readonly<Record<MusicTrackId, number>> = {
  track1_main_shift: 2228211,
  track2_ministry: 2116800,
};

/** One-shot stem that lands with the draft slam and hands off on the beat to the Ministry loop. */
const DRAFT_DROP_CLIP = 'track2_draft_drop';
const DRAFT_DROP_END_SAMPLE = 529200;

/** Clips the conscription transition needs at once, fetched after the first gesture. */
const TRANSITION_CLIPS: readonly string[] = [
  'door_knock',
  'draft_slam',
  DRAFT_DROP_CLIP,
  'track2_ministry',
];

const MUSIC_GAIN = 0.42;
const MUSIC_DUCKED_GAIN = 0.18;
const SFX_GAIN = 0.85;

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
 * Web Audio playback engine with mobile gesture unlock, OGG/M4A selection, SFX throttling,
 * sample-accurate music loops, and the hard cut and drop handoff used by the conscription scene.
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
  let musicSources: AudioBufferSourceNode[] = [];
  let activeMusicTrack: MusicTrackId | null = null;
  let musicGeneration = 0;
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
      musicGain.gain.value = MUSIC_GAIN;
      sfxGain.gain.value = SFX_GAIN;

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

  const stopMusic = (): void => {
    musicGeneration += 1;
    activeMusicTrack = null;
    for (const source of musicSources) {
      try {
        source.stop();
      } catch {
        // Ignore a source that already ended.
      }
    }
    musicSources = [];
  };

  const createMusicSource = (buffer: AudioBuffer, loopTrack: MusicTrackId | null): AudioBufferSourceNode | null => {
    if (ctx === null || musicGain === null) {
      return null;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (loopTrack !== null) {
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = Math.min(buffer.duration, MUSIC_LOOP_END_SAMPLE[loopTrack] / MUSIC_SAMPLE_RATE);
    }
    source.connect(musicGain);
    musicSources.push(source);
    return source;
  };

  const startMusicLoop = (track: MusicTrackId): void => {
    if (disposed || activeMusicTrack === track || ensureContext() === null) {
      return;
    }
    stopMusic();
    activeMusicTrack = track;
    const generation = musicGeneration;

    void loadBuffer(track).then((buffer) => {
      if (disposed || buffer === null || generation !== musicGeneration) {
        return;
      }
      createMusicSource(buffer, track)?.start(0);
    });
  };

  const dropIntoMinistry = (): void => {
    if (disposed || ensureContext() === null) {
      return;
    }
    stopMusic();
    activeMusicTrack = 'track2_ministry';
    const generation = musicGeneration;

    void Promise.all([loadBuffer(DRAFT_DROP_CLIP), loadBuffer('track2_ministry')]).then(([drop, loop]) => {
      if (disposed || ctx === null || drop === null || loop === null || generation !== musicGeneration) {
        return;
      }
      const dropStart = ctx.currentTime;
      createMusicSource(drop, null)?.start(dropStart);
      createMusicSource(loop, 'track2_ministry')?.start(dropStart + DRAFT_DROP_END_SAMPLE / MUSIC_SAMPLE_RATE);
    });
  };

  const duckMusicBriefly = (): void => {
    if (ctx === null || musicGain === null) {
      return;
    }
    musicGain.gain.setTargetAtTime(MUSIC_DUCKED_GAIN, ctx.currentTime, 0.06);
    musicGain.gain.setTargetAtTime(MUSIC_GAIN, ctx.currentTime + 1.1, 0.35);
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
    for (const clip of TRANSITION_CLIPS) {
      void loadBuffer(clip);
    }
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
          continue;
        }
        switch (cue.action) {
          case 'ensure_playing':
            startMusicLoop(cue.track);
            break;
          case 'duck_brief':
            duckMusicBriefly();
            break;
          case 'hard_cut':
            stopMusic();
            break;
          case 'drop_into_ministry':
            dropIntoMinistry();
            break;
        }
      }
    },
    dispose: () => {
      stopMusic();
      disposed = true;
      if (ctx !== null) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}
