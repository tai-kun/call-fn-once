import { getAbortReason, throwIfAborted } from "abort-signal-utils";
import type { MaybePromiseLike } from "maypromise";
import { isThenable } from "maypromise";

import { assertCacheMapOwner } from "./_cache-map-owner.js";
import { registerPromisableSignal, unregisterPromisableSignal } from "./_promisable-signal.js";
import { withReentrancyGuard } from "./_reentrancy-guard.js";
import type { $InferMapValue } from "./_type-utilities.js";
import { InconsistentCacheError } from "./errors.js";

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
 */
namespace callAbortableFnOnce {
  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
   */
  // oxlint-disable-next-line typescript/no-explicit-any -- 既定の型引数として任意の値型を許容するためです。
  export type Cache<V = any> =
    | {
        /**
         * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
         */
        readonly busy: true;

        /**
         * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
         */
        readonly value: Promise<Awaited<V>>;
      }
    | {
        /**
         * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
         */
        readonly busy: false;

        /**
         * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
         */
        readonly value: Awaited<V>;
      };

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
   */
  // oxlint-disable-next-line typescript/no-explicit-any -- 既定の型引数として任意の値型を許容するためです。
  export interface CacheMap<K = unknown, V = any> {
    has(key: K): boolean;
    get(key: K): Cache<V> | undefined;
    set(key: K, value: Cache<V>): void;
    delete(key: K): void;
  }

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
   */
  export type Return<T> = $InferMapValue<CacheMap<unknown, T>>["value"];

  /**
   * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
   */
  export type Options<K, V> = {
    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
     */
    readonly cacheMap: CacheMap<K, V>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
     */
    readonly key: NoInfer<K>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
     */
    readonly fn: (signal: AbortSignal) => MaybePromiseLike<NoInfer<V>>;

    /**
     * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#types)
     */
    readonly signal?: AbortSignal | undefined;
  };
}

type State = {
  readonly ctrl: AbortController;
  readonly sigs: Set<AbortSignal>;
};

const statesByCacheMap = /*#__PURE__*/ new WeakMap<
  callAbortableFnOnce.CacheMap,
  Map<unknown, State>
>();

const dummySignal = /*#__PURE__*/ new AbortController().signal;

function getOrCreateStateMap<K, V>(
  cacheMap: callAbortableFnOnce.CacheMap<K, V>,
): Map<unknown, State> {
  const existing = statesByCacheMap.get(cacheMap);
  if (existing) {
    return existing;
  }

  const created = new Map<unknown, State>();
  statesByCacheMap.set(cacheMap, created);

  return created;
}

function createState(): State {
  const ctrl = new AbortController();
  registerPromisableSignal(ctrl.signal);

  return {
    ctrl,
    sigs: new Set<AbortSignal>(),
  };
}

function addWaiter(state: State, signal: AbortSignal | undefined): void {
  state.sigs.add(signal ?? dummySignal);
}

type RemoveWaiterOptions<K, V> = {
  readonly key: NoInfer<K>;
  readonly state: State;
  readonly reason: unknown;
  readonly signal: AbortSignal;
  readonly promise: Promise<Awaited<NoInfer<V>>>;
  readonly cacheMap: callAbortableFnOnce.CacheMap<K, V>;
  readonly stateMap: Map<unknown, State>;
};

function removeWaiterAndAbortIfLast<K, V>(options: RemoveWaiterOptions<K, V>): void {
  const { key, state, reason, signal, promise, cacheMap, stateMap } = options;
  state.sigs.delete(signal);

  if (state.sigs.size !== 0) {
    return;
  }
  if (stateMap.get(key) !== state) {
    return;
  }

  state.ctrl.abort(reason);
  unregisterPromisableSignal(state.ctrl.signal);

  if (cacheMap.get(key)?.value === promise) {
    cacheMap.delete(key);
  }

  stateMap.delete(key);
}

function suppressUnhandledRejection(promise: Promise<unknown>): void {
  void promise.then(undefined, () => {});
}

type AttachAbortOptions<K, V> = {
  readonly key: NoInfer<K>;
  readonly state: State;
  readonly signal: AbortSignal | undefined;
  readonly promise: Promise<Awaited<NoInfer<V>>>;
  readonly cacheMap: callAbortableFnOnce.CacheMap<K, V>;
  readonly stateMap: Map<unknown, State>;
};

function attachAbort<K, V>(options: AttachAbortOptions<K, V>): Promise<Awaited<V>> {
  const { key, state, signal, promise, cacheMap, stateMap } = options;

  if (!signal) {
    return promise;
  }

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      const reason = getAbortReason(signal);
      removeWaiterAndAbortIfLast({
        key,
        state,
        reason,
        signal,
        promise,
        cacheMap,
        stateMap,
      });
      suppressUnhandledRejection(promise);
      reject(reason);

      return;
    }

    const handleAbort = (): void => {
      const reason = getAbortReason(signal);
      removeWaiterAndAbortIfLast({
        key,
        state,
        reason,
        signal,
        promise,
        cacheMap,
        stateMap,
      });
      reject(reason);
    };

    signal.addEventListener("abort", handleAbort, { once: true });

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => {
        signal.removeEventListener("abort", handleAbort);
      });
  });
}

type SettleOptions<K, V> = {
  readonly key: NoInfer<K>;
  readonly state: State;
  readonly promise: Promise<Awaited<V>>;
  readonly cacheMap: callAbortableFnOnce.CacheMap<K, V>;
  readonly stateMap: Map<unknown, State>;
};

function isStaleGeneration<K, V>(options: SettleOptions<K, V>): boolean {
  const { key, state, promise, cacheMap, stateMap } = options;

  return stateMap.get(key) !== state || cacheMap.get(key)?.value !== promise;
}

type TrackPendingOptions<K, V> = {
  readonly key: NoInfer<K>;
  readonly state: State;
  readonly value: PromiseLike<NoInfer<V>>;
  readonly cacheMap: callAbortableFnOnce.CacheMap<K, V>;
  readonly stateMap: Map<unknown, State>;
};

function trackPending<K, V>(options: TrackPendingOptions<K, V>): Promise<Awaited<V>> {
  const { key, state, value, cacheMap, stateMap } = options;
  const promise = Promise.resolve(value).then(
    (val) => {
      unregisterPromisableSignal(state.ctrl.signal);

      if (
        isStaleGeneration({
          key,
          state,
          promise,
          cacheMap,
          stateMap,
        })
      ) {
        return val;
      }

      cacheMap.set(key, {
        busy: false,
        value: val,
      });
      stateMap.delete(key);

      return val;
    },
    (error: unknown) => {
      unregisterPromisableSignal(state.ctrl.signal);

      if (
        isStaleGeneration({
          key,
          state,
          promise,
          cacheMap,
          stateMap,
        })
      ) {
        throw error;
      }

      cacheMap.delete(key);
      stateMap.delete(key);

      throw error;
    },
  );
  cacheMap.set(key, {
    busy: true,
    value: promise,
  });

  return promise;
}

type InvokeFnOptions<K, T> = {
  readonly fn: (signal: AbortSignal) => T;
  readonly key: NoInfer<K>;
  readonly state: State;
  readonly stateMap: Map<unknown, State>;
};

function invokeFn<K, T>(options: InvokeFnOptions<K, T>): T {
  const { fn, key, state, stateMap } = options;

  try {
    return fn(state.ctrl.signal);
  } catch (error) {
    unregisterPromisableSignal(state.ctrl.signal);
    stateMap.delete(key);

    throw error;
  }
}

function normalizeArgs<K, V>(
  args:
    | [options: callAbortableFnOnce.Options<K, V>]
    | [
        cacheMap: callAbortableFnOnce.Options<K, V>["cacheMap"],
        key: callAbortableFnOnce.Options<K, V>["key"],
        fn: callAbortableFnOnce.Options<K, V>["fn"],
        signal?: callAbortableFnOnce.Options<K, V>["signal"],
      ],
): callAbortableFnOnce.Options<K, V> {
  if (args.length === 1) {
    return args[0];
  }

  const [cacheMap, key, fn, signal] = args;

  return {
    fn,
    key,
    signal,
    cacheMap,
  };
}

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#usage)
 */
function callAbortableFnOnce<K, V>(
  options: callAbortableFnOnce.Options<K, V>,
): callAbortableFnOnce.Return<V>;
/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/call-abortable-fn-once#usage)
 */
function callAbortableFnOnce<K, V>(
  cacheMap: callAbortableFnOnce.Options<K, V>["cacheMap"],
  key: callAbortableFnOnce.Options<K, V>["key"],
  fn: callAbortableFnOnce.Options<K, V>["fn"],
  signal?: callAbortableFnOnce.Options<K, V>["signal"],
): callAbortableFnOnce.Return<V>;
function callAbortableFnOnce<K, V>(
  ...args:
    | [options: callAbortableFnOnce.Options<K, V>]
    | [
        cacheMap: callAbortableFnOnce.Options<K, V>["cacheMap"],
        key: callAbortableFnOnce.Options<K, V>["key"],
        fn: callAbortableFnOnce.Options<K, V>["fn"],
        signal?: callAbortableFnOnce.Options<K, V>["signal"],
      ]
): callAbortableFnOnce.Return<V> {
  const { fn, key, signal, cacheMap } = normalizeArgs(args);

  assertCacheMapOwner(cacheMap, "callAbortableFnOnce");
  throwIfAborted(signal);

  const stateMap = getOrCreateStateMap(cacheMap);

  if (cacheMap.has(key)) {
    // oxlint-disable-next-line typescript/no-non-null-assertion -- cacheMap.has(key) で存在を確認済みのため取得値を非 null として扱います。
    const cache = cacheMap.get(key)!;
    if (!cache.busy) {
      stateMap.delete(key);

      return cache.value;
    }

    const state = stateMap.get(key);
    if (!state) {
      throw new InconsistentCacheError();
    }

    addWaiter(state, signal);

    return attachAbort({
      key,
      state,
      signal,
      promise: cache.value,
      cacheMap,
      stateMap,
    });
  }

  return withReentrancyGuard(cacheMap, key, () => {
    const state = createState();
    stateMap.set(key, state);
    addWaiter(state, signal);

    const value = invokeFn({
      fn,
      key,
      state,
      stateMap,
    });

    if (isThenable(value)) {
      const promise = trackPending({
        key,
        state,
        value,
        cacheMap,
        stateMap,
      });

      return attachAbort({
        key,
        state,
        signal,
        promise,
        cacheMap,
        stateMap,
      });
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- isThenable(value) で除外済みの非 Thenable 値を Awaited<V> として扱います。
    const awaited = value as Awaited<V>;

    if (signal?.aborted) {
      const reason = getAbortReason(signal);
      state.ctrl.abort(reason);
      unregisterPromisableSignal(state.ctrl.signal);
      stateMap.delete(key);

      throw reason;
    }

    unregisterPromisableSignal(state.ctrl.signal);

    cacheMap.set(key, {
      busy: false,
      value: awaited,
    });
    stateMap.delete(key);

    return awaited;
  });
}

export default callAbortableFnOnce;
