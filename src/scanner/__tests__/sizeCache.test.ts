import { describe, expect, it } from 'vitest';
import { SizeCache } from '../sizeCache';

describe('SizeCache', () => {
  it('propagates size deltas up to cached ancestor folders', () => {
    const cache = new SizeCache();
    cache.set({
      path: 'C:\\Root',
      bytes: 1000,
      files: 10,
      dirs: 2,
      accessDeniedCount: 0,
      scannedAt: 100,
    });
    cache.set({
      path: 'C:\\Root\\Sub',
      bytes: 400,
      files: 4,
      dirs: 1,
      accessDeniedCount: 0,
      scannedAt: 100,
    });

    const updated = cache.updateAndPropagate({
      path: 'C:\\Root\\Sub',
      bytes: 650,
      files: 5,
      dirs: 1,
      accessDeniedCount: 0,
      scannedAt: 200,
    });

    expect(updated).toHaveLength(1);
    expect(updated[0].path).toBe('C:\\Root');
    expect(updated[0].bytes).toBe(1250);
    expect(updated[0].files).toBe(11);
    expect(cache.get('c:\\root')?.bytes).toBe(1250);
  });

  it('serializes and reloads entries', () => {
    const cache = new SizeCache();
    cache.set({
      path: 'D:\\Projects',
      bytes: 42000,
      files: 30,
      dirs: 5,
      accessDeniedCount: 1,
      scannedAt: 500,
    });
    const dump = cache.serialize();
    const restored = new SizeCache();
    restored.load(dump);
    expect(restored.get('D:\\Projects')).toEqual(cache.get('D:\\Projects'));
  });
});
