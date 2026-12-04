import type { CacheMapLike } from "./_type-utilities.js";
import { MismatchedCacheMapError } from "./errors.js";

export type CacheMapOwner = "callFnOnce" | "callAsyncableFnOnce" | "callAbortableFnOnce";

const ownersByCacheMap = /*#__PURE__*/ new WeakMap<CacheMapLike, CacheMapOwner>();

export function assertCacheMapOwner(cacheMap: CacheMapLike, owner: CacheMapOwner): void {
  const existing = ownersByCacheMap.get(cacheMap);
  if (existing === undefined) {
    ownersByCacheMap.set(cacheMap, owner);
  } else if (existing !== owner) {
    throw new MismatchedCacheMapError();
  }
}
