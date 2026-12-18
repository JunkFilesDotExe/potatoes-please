import { describe, expect, it } from 'vitest';
import {
  audioForFormat,
  cacheAudioMessage,
  cachePrefixFor,
  readCacheAudioMessage,
  staleCaches,
} from './precachePlan';

describe('precache plan', () => {
  it('picks the clips in the one encoding the browser plays', () => {
    const paths = ['audio/knock.ogg', 'audio/knock.m4a', 'audio/slam.ogg', 'index.html'];
    expect(audioForFormat(paths, 'ogg')).toEqual(['audio/knock.ogg', 'audio/slam.ogg']);
    expect(audioForFormat(paths, 'm4a')).toEqual(['audio/knock.m4a']);
  });

  it("drops only this copy's old caches, never another copy's or another site's", () => {
    const mine = cachePrefixFor('https://user.example/game/');
    const fork = cachePrefixFor('https://user.example/game-fork/');
    const names = [`${mine}shell-a`, `${mine}shell-b`, `${mine}audio-1`, `${fork}shell-a`, 'other'];
    expect(staleCaches(names, mine, [`${mine}shell-b`, `${mine}audio-1`])).toEqual([
      `${mine}shell-a`,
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
