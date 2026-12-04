import { assertCacheMapOwner } from "./_cache-map-owner.js";
import { withReentrancyGuard } from "./_reentrancy-guard.js";

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
 */
namespace callFnOnce {
  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
   */
  // oxlint-disable-next-line typescript/no-explicit-any -- 既定の型引数として任意の値型を許容するためです。
  export interface CacheMap<K = unknown, V = any> {
    has(key: K): boolean;
    get(key: K): V | undefined;
    set(key: K, value: V): void;
  }

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
   */
  export type Return<T> = T;

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
   */
  export type Options<K, V> = {
    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
     */
    readonly cacheMap: CacheMap<K, V>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
     */
    readonly key: NoInfer<K>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#types)
     */
    readonly fn: () => NoInfer<V>;
  };
}

function normalizeArgs<K, V>(
  args:
    | [options: callFnOnce.Options<K, V>]
    | [cacheMap: callFnOnce.CacheMap<K, V>, key: K, fn: () => V],
): callFnOnce.Options<K, V> {
  if (args.length === 1) {
    return args[0];
  }

  const [cacheMap, key, fn] = args;

  return {
    fn,
    key,
    cacheMap,
  };
}

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#usage)
 */
function callFnOnce<K, V>(options: callFnOnce.Options<K, V>): callFnOnce.Return<V>;
/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-fn-once#usage)
 */
function callFnOnce<K, V>(
  cacheMap: callFnOnce.CacheMap<K, V>,
  key: NoInfer<K>,
  fn: () => NoInfer<V>,
): callFnOnce.Return<V>;
function callFnOnce<K, V>(
  ...args:
    | [options: callFnOnce.Options<K, V>]
    | [cacheMap: callFnOnce.CacheMap<K, V>, key: NoInfer<K>, fn: () => NoInfer<V>]
): callFnOnce.Return<V> {
  const { fn, key, cacheMap } = normalizeArgs(args);

  assertCacheMapOwner(cacheMap, "callFnOnce");

  if (cacheMap.has(key)) {
    // oxlint-disable-next-line typescript/no-non-null-assertion -- cacheMap.has(key) で存在を確認済みのため、値が undefined のケースも含めて取得値をそのまま返します。
    return cacheMap.get(key)!;
  }

  return withReentrancyGuard(cacheMap, key, () => {
    const ret = fn();
    cacheMap.set(key, ret);

    return ret;
  });
}

export default callFnOnce;
