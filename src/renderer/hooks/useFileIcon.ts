import { useEffect, useState } from 'react';
import { isImageExtension } from '../../shared/format';

const iconMemoryCache = new Map<string, string>();
const thumbMemoryCache = new Map<string, string>();

const NATIVE_ICON_EXTS = new Set([
  '.exe',
  '.msi',
  '.ico',
  '.lnk',
  '.url',
  '.cur',
]);

export function shouldUseNativeIcon(
  isDirectory: boolean,
  ext: string,
): boolean {
  if (isDirectory) return false;
  return NATIVE_ICON_EXTS.has(ext.toLowerCase());
}

export function useNativeFileIcon(
  targetPath: string,
  isDirectory: boolean,
  ext: string,
  size: 'small' | 'normal' | 'large' = 'small',
): string | null {
  const enabled = Boolean(targetPath) && shouldUseNativeIcon(isDirectory, ext);
  const cacheKey = `native:${targetPath.toLowerCase()}:${size}`;

  const [url, setUrl] = useState<string | null>(() =>
    enabled ? (iconMemoryCache.get(cacheKey) ?? null) : null,
  );

  useEffect(() => {
    if (!enabled) {
      setUrl(null);
      return;
    }
    const cached = iconMemoryCache.get(cacheKey);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    window.api.getFileIcon(targetPath, size).then((res) => {
      if (!cancelled && res) {
        if (iconMemoryCache.size > 500) {
          const first = iconMemoryCache.keys().next().value;
          if (first) iconMemoryCache.delete(first);
        }
        iconMemoryCache.set(cacheKey, res);
        setUrl(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, enabled, targetPath, size]);

  return url;
}

export function useThumbnail(
  targetPath: string,
  ext: string,
  enabled: boolean,
  size = 128,
): string | null {
  const isImg = enabled && isImageExtension(ext);
  const cacheKey = `${targetPath.toLowerCase()}@${size}`;

  const [url, setUrl] = useState<string | null>(() =>
    isImg ? (thumbMemoryCache.get(cacheKey) ?? null) : null,
  );

  useEffect(() => {
    if (!isImg) {
      setUrl(null);
      return;
    }
    const cached = thumbMemoryCache.get(cacheKey);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    window.api.getThumbnail(targetPath, size).then((res) => {
      if (!cancelled && res) {
        if (thumbMemoryCache.size > 400) {
          const first = thumbMemoryCache.keys().next().value;
          if (first) thumbMemoryCache.delete(first);
        }
        thumbMemoryCache.set(cacheKey, res);
        setUrl(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, isImg, targetPath, size]);

  return url;
}
