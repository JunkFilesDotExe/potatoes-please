import { describe, expect, it } from 'vitest';
import {
  audioForFormat,
  cacheAudioMessage,
  readCacheAudioMessage,
  staleCaches,
} from './precachePlan';

describe('precache plan', () => {
  it('picks the clips in the one encoding the browser plays', () => {
    const paths = ['audio/knock.ogg', 'audio/knock.m4a', 'audio/slam.ogg', 'index.html'];
    expect(audioForFormat(paths, 'ogg')).toEqual(['audio/knock.ogg', 'audio/slam.ogg']);
    expect(audioForFormat(paths, 'm4a')).toEqual(['audio/knock.m4a']);
  });

  it("drops only this game's old caches", () => {
    const names = ['potatoes-shell-a', 'potatoes-shell-b', 'potatoes-audio-1', 'other-app-cache'];
    expect(staleCaches(names, ['potatoes-shell-b', 'potatoes-audio-1'])).toEqual([
      'potatoes-shell-a',
    ]);
  });

  it('understands only a well-formed request to cache the audio', () => {
    expect(readCacheAudioMessage(cacheAudioMessage('m4a'))).toBe('m4a');
    expect(readCacheAudioMessage({ type: 'cache-audio', format: 'mp3' })).toBeNull();
    expect(readCacheAudioMessage({ type: 'something-else', format: 'ogg' })).toBeNull();
    expect(readCacheAudioMessage('cache-audio')).toBeNull();
    expect(readCacheAudioMessage(null)).toBeNull();
  });
});
