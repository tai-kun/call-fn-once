import type callAbortableFnOnce from "../src/call-abortable-fn-once.js";

function noop(): void {}

export type Deferred<T> = {
  reject: (reason?: unknown) => void;
  promise: Promise<T>;
  resolve: (value: T) => void;
};

export function createDeferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = noop;
  let reject: (reason?: unknown) => void = noop;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    reject,
    promise,
    resolve,
  };
}

// oxlint-disable-next-line quality/no-unknown-returns -- テストヘルパーとして任意の投げられた値を捕捉するためです。
export function captureThrow(fn: () => void): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }

  return undefined;
}

export type Counter = {
  getCount: () => number;
  increment: () => void;
};

export function createCounter(): Counter {
  let count = 0;

  return {
    getCount: () => count,
    increment: () => {
      count += 1;
    },
  };
}

export function delay(ms = 20): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function getBusyPromise<K, V>(
  cacheMap: {
    get(key: K): callAbortableFnOnce.Cache<V> | undefined;
  },
  key: K,
): Promise<V> {
  const cache = cacheMap.get(key);
  if (cache?.busy !== true) {
    throw new Error("Expected a busy cache for the given key.");
  }

  return cache.value;
}
