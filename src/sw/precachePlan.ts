/** The two encodings every clip ships in; a browser plays one of them. */
export type AudioFormat = 'ogg' | 'm4a';

/** What the page sends the worker once it knows which encoding this browser plays. */
export interface CacheAudioMessage {
  readonly type: 'cache-audio';
  readonly format: AudioFormat;
}

export function cacheAudioMessage(format: AudioFormat): CacheAudioMessage {
  return { type: 'cache-audio', format };
}

/** Reads a message from the page, or null when it isn't a request to cache the audio. */
export function readCacheAudioMessage(data: unknown): AudioFormat | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const { type, format } = data as Readonly<Record<string, unknown>>;
  return type === 'cache-audio' && (format === 'ogg' || format === 'm4a') ? format : null;
}

/**
 * The start of every cache name for one copy of the game. It carries the worker's scope, so two
 * copies on the same site (another folder, a fork) never drop each other's caches.
 */
export function cachePrefixFor(scope: string): string {
  return `potatoes:${scope}:`;
}

export function isAudioPath(path: string): boolean {
  return path.startsWith('audio/');
}

/** The clips this browser will actually ask for: one encoding, never both. */
export function audioForFormat(paths: readonly string[], format: AudioFormat): readonly string[] {
  return paths.filter((path) => isAudioPath(path) && path.endsWith(`.${format}`));
}

/** This copy's caches from older versions, to drop once a new version takes over. */
export function staleCaches(
  names: readonly string[],
  prefix: string,
  keep: readonly string[],
): readonly string[] {
  return names.filter((name) => name.startsWith(prefix) && !keep.includes(name));
}
