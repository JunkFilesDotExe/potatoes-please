import { createHash } from 'node:crypto';

export interface BuiltFile {
  /** Path from the root of the build output, with forward slashes. */
  readonly path: string;
  readonly bytes: Uint8Array;
}

export interface PrecacheManifest {
  /** Everything the game needs to open; navigations are answered with the cached page. */
  readonly shell: readonly string[];
  readonly audio: readonly string[];
  /** Changes whenever any shell file changes, so a new build gets a fresh cache. */
  readonly shellVersion: string;
  /** Changes only when a clip changes, so an update doesn't fetch the music again for nothing. */
  readonly audioVersion: string;
}

/** Files that ship with the build but aren't part of the game itself. */
const NOT_CACHED = new Set(['sw.js', '_headers']);

function versionOf(files: readonly BuiltFile[]): string {
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(file.path);
    hash.update('\0');
    hash.update(file.bytes);
  }
  return hash.digest('hex').slice(0, 12);
}

/** Splits a build's files into the shell to cache on install and the audio to cache later. */
export function planPrecache(files: readonly BuiltFile[]): PrecacheManifest {
  const kept = [...files]
    .filter((file) => !NOT_CACHED.has(file.path) && !file.path.endsWith('.map'))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const audio = kept.filter((file) => file.path.startsWith('audio/'));
  const shell = kept.filter((file) => !file.path.startsWith('audio/'));
  return {
    shell: shell.map((file) => file.path),
    audio: audio.map((file) => file.path),
    shellVersion: versionOf(shell),
    audioVersion: versionOf(audio),
  };
}
