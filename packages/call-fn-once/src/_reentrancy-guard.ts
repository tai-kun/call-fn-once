import type { CacheMapLike } from "./_type-utilities.js";
import { ReentrantCallError } from "./errors.js";

const inflight = /*#__PURE__*/ new WeakMap<CacheMapLike, Set<unknown>>();

function getOrCreateKeys(cacheMap: CacheMapLike): Set<unknown> {
  const existing = inflight.get(cacheMap);
  if (existing) {
    return existing;
  }

  const keys = new Set<unknown>();
  inflight.set(cacheMap, keys);

  return keys;
}

export function withReentrancyGuard<T>(cacheMap: CacheMapLike, key: unknown, fn: () => T): T {
  const keys = getOrCreateKeys(cacheMap);
  if (keys.has(key)) {
    throw new ReentrantCallError();
  }

  keys.add(key);

  try {
    return fn();
  } finally {
    keys.delete(key);
  }
}
