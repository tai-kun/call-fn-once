import type { MaybePromise, MaybePromiseLike } from "maypromise";
import { isThenable } from "maypromise";

import { assertCacheMapOwner } from "./_cache-map-owner.js";
import { withReentrancyGuard } from "./_reentrancy-guard.js";
import type { $InferMapValue } from "./_type-utilities.js";

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
 */
namespace callAsyncableFnOnce {
  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
   */
  // oxlint-disable-next-line typescript/no-explicit-any -- 既定の型引数として任意の値型を許容するためです。
  export interface CacheMap<K = unknown, V = any> {
    has(key: K): boolean;
    get(key: K): MaybePromise<Awaited<V>> | undefined;
    set(key: K, value: MaybePromise<Awaited<V>>): void;
    delete(key: K): void;
  }

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
   */
  export type Return<T> = $InferMapValue<CacheMap<unknown, T>>;

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
   */
  export type Options<K, V> = {
    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
     */
    readonly cacheMap: CacheMap<K, V>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
     */
    readonly key: NoInfer<K>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#types)
     */
    readonly fn: () => MaybePromiseLike<NoInfer<V>>;
  };
}

function normalizeArgs<K, V>(
  args:
    | [options: callAsyncableFnOnce.Options<K, V>]
    | [
        cacheMap: callAsyncableFnOnce.Options<K, V>["cacheMap"],
        key: callAsyncableFnOnce.Options<K, V>["key"],
        fn: callAsyncableFnOnce.Options<K, V>["fn"],
      ],
): callAsyncableFnOnce.Options<K, V> {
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

function sharePending<K, V>(
  cacheMap: callAsyncableFnOnce.CacheMap<K, V>,
  key: NoInfer<K>,
  value: PromiseLike<NoInfer<V>>,
): Promise<Awaited<V>> {
  const promise = Promise.resolve(value).then(
    (val) => {
      cacheMap.set(key, val);

      return val;
    },
    (error: unknown) => {
      cacheMap.delete(key);

      throw error;
    },
  );
  cacheMap.set(key, promise);

  return promise;
}

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#usage)
 */
function callAsyncableFnOnce<K, V>(
  options: callAsyncableFnOnce.Options<K, V>,
): callAsyncableFnOnce.Return<V>;
/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-asyncable-fn-once#usage)
 */
function callAsyncableFnOnce<K, V>(
  cacheMap: callAsyncableFnOnce.Options<K, V>["cacheMap"],
  key: callAsyncableFnOnce.Options<K, V>["key"],
  fn: callAsyncableFnOnce.Options<K, V>["fn"],
): callAsyncableFnOnce.Return<V>;
function callAsyncableFnOnce<K, V>(
  ...args:
    | [options: callAsyncableFnOnce.Options<K, V>]
    | [
        cacheMap: callAsyncableFnOnce.Options<K, V>["cacheMap"],
        key: callAsyncableFnOnce.Options<K, V>["key"],
        fn: callAsyncableFnOnce.Options<K, V>["fn"],
      ]
): callAsyncableFnOnce.Return<V> {
  const { fn, key, cacheMap } = normalizeArgs(args);

  assertCacheMapOwner(cacheMap, "callAsyncableFnOnce");

  if (cacheMap.has(key)) {
    // oxlint-disable-next-line typescript/no-non-null-assertion -- cacheMap.has(key) で存在を確認済みのため、値が undefined のケースも含めて取得値をそのまま返します。
    return cacheMap.get(key)!;
  }

  return withReentrancyGuard(cacheMap, key, () => {
    const value = fn();

    if (isThenable(value)) {
      return sharePending(cacheMap, key, value);
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- isThenable(value) で除外済みの非 Thenable 値を Awaited<V> として扱います。
    const awaited = value as Awaited<V>;

    cacheMap.set(key, awaited);

    return awaited;
  });
}

export default callAsyncableFnOnce;
