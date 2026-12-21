---
name: call-fn-once
description: "Use when deduplicating and caching per-key synchronous or asynchronous calls with call-fn-once. Covers callFnOnce, callAsyncableFnOnce, callAbortableFnOnce, toAbortPromise, error classes, and cache-map isolation best practices."
---

# call-fn-once

## Overview

`call-fn-once` runs a callback function once per key and shares the cached result across callers. It is ESM-only (`"type": "module"`), sets `"sideEffects": false`, and works in Node.js `>=22.0.0` and browsers.

It provides `callFnOnce` for synchronous calls, `callAsyncableFnOnce` for synchronous and asynchronous calls, `callAbortableFnOnce` for cooperative cancellation with `AbortSignal`, and `toAbortPromise` for abort-aware callbacks.

## Installation

```sh
npm i call-fn-once
```

`abort-signal-utils`, `i18n-error-base`, and `maypromise` are installed automatically as regular dependencies.

## Imports

The package root exposes only named exports. Default imports cannot be used.

```ts
import {
  callAbortableFnOnce,
  callAsyncableFnOnce,
  callFnOnce,
  CallFnOnceError,
  InconsistentCacheError,
  MismatchedCacheMapError,
  NotPromisableSignalError,
  ReentrantCallError,
  setErrorMessage,
  toAbortPromise,
} from "call-fn-once";
import type { ErrorOptions } from "call-fn-once";
```

## Basic Usage

All three functions accept either positional arguments or a single options object.

### Synchronous Calls (`callFnOnce`)

```ts
import { callFnOnce } from "call-fn-once";

const cache = new Map<string, number>();

const first = callFnOnce(cache, "answer", () => 42);
const second = callFnOnce({ cacheMap: cache, key: "answer", fn: () => 99 });
// first === 42, second === 42 (fn is not executed on the second call)
```

### Sync and Async Deduplication (`callAsyncableFnOnce`)

```ts
import { callAsyncableFnOnce } from "call-fn-once";

const cache = new Map<string, callAsyncableFnOnce.Return<Promise<string>>>();

const [a, b] = await Promise.all([
  callAsyncableFnOnce(cache, "user:1", () => fetchUser("user:1")),
  callAsyncableFnOnce(cache, "user:1", () => fetchUser("user:1")),
]);
// fetchUser runs only once because the in-flight Promise is shared
```

### Abortable Async Calls (`callAbortableFnOnce` and `toAbortPromise`)

```ts
import { callAbortableFnOnce, toAbortPromise } from "call-fn-once";

const cache = new Map<string, callAbortableFnOnce.Cache<Promise<string>>>();

const result = await callAbortableFnOnce({
  cacheMap: cache,
  key: "user:1",
  signal: AbortSignal.timeout(5000),
  fn: async (signal) => {
    const res = await Promise.race([
      fetch("https://example.com/users/1", { signal }),
      toAbortPromise(signal),
    ]);
    return res.text();
  },
});
```

## API Specification

### `callFnOnce`

- Uses `cacheMap.has(key)` to check cache presence, so `undefined` return values are also cached.
- Does not store an entry when `fn` throws, allowing the next call to run `fn` again.
- Throws `ReentrantCallError` if invoked reentrantly with the same `cacheMap` and `key` while `fn` is still running.

### `callAsyncableFnOnce`

- When `fn` returns a Thenable, stores the in-flight `Promise` in `cacheMap` so concurrent callers for the same key share it.
- Replaces the cached entry with the resolved value upon fulfillment, so subsequent calls return the value synchronously.
- Deletes the key from `cacheMap` upon rejection, allowing subsequent calls to retry.

### `callAbortableFnOnce`

- Stores entries in `cacheMap` as `{ busy: true, value: Promise<Awaited<V>> }` or `{ busy: false, value: Awaited<V> }`.
- Passes a library-managed `AbortSignal` to `fn(signal)`.
- When multiple callers wait on the same key and one caller's `signal` aborts, only that caller rejects with its abort reason while `fn` continues as long as other waiters remain.
- Aborts the internal `signal` passed to `fn` and removes the key from `cacheMap` only after all waiters have aborted. Any caller that omits `signal` acts as a non-abortable waiter.
- If `signal` is already aborted upon entry, throws the abort reason synchronously before accessing the cache.

### `toAbortPromise`

- Converts the `signal` passed to `callAbortableFnOnce`'s `fn(signal)` callback into a `Promise<never>` that rejects with the abort reason when aborted. Its event listener is automatically cleaned up when the `callAbortableFnOnce` execution settles.
- Returns a `Promise` rejected with `NotPromisableSignalError` if given an `AbortSignal` that did not originate from `callAbortableFnOnce`.

### Error Classes

All error classes extend `CallFnOnceError` (a subclass of `I18nErrorBase`) and include built-in English and Japanese messages. Additional languages can be registered with `setErrorMessage`.

- `MismatchedCacheMapError`: Thrown when the same `cacheMap` is reused across different functions (for example, `callFnOnce` and `callAsyncableFnOnce`).
- `ReentrantCallError`: Thrown on a synchronous reentrant call with the same `cacheMap` and `key`.
- `InconsistentCacheError`: Thrown by `callAbortableFnOnce` when `cacheMap` contains a `busy: true` entry without matching internal state (such as after manual mutation).
- `NotPromisableSignalError`: Rejection reason returned by `toAbortPromise` when given an `AbortSignal` not created by `callAbortableFnOnce`.

## Best Practices

### 1. Use a dedicated `Map` per function

Each `cacheMap` is bound to the first function that uses it. Sharing one `Map` across `callFnOnce`, `callAsyncableFnOnce`, and `callAbortableFnOnce` throws `MismatchedCacheMapError`, so keep a separate `Map` for each function.

### 2. Do not manually write `busy: true` entries into a `callAbortableFnOnce` cache map

`callAbortableFnOnce` coordinates `cacheMap` entries with internal `AbortController` state. Deleting settled keys (`cacheMap.delete(key)`) or calling `cacheMap.clear()` is safe, but manually inserting `{ busy: true, ... }` causes `InconsistentCacheError`.

### 3. Pass only the callback's `signal` argument to `toAbortPromise`

`toAbortPromise` accepts only signals registered by `callAbortableFnOnce` so it can release listeners automatically upon settlement. Passing a standalone `AbortController.signal` rejects with `NotPromisableSignalError`.

### 4. Choose the simplest function that meets your needs

Use `callFnOnce` for synchronous-only work, `callAsyncableFnOnce` when you only need async deduplication, and `callAbortableFnOnce` when callers need per-caller cancellation. This keeps types and cache shapes minimal.

### 5. Account for synchronous return values from `callAsyncableFnOnce` and `callAbortableFnOnce`

After a call settles, cache hits return the resolved value synchronously rather than a `Promise`. Use `await` if you always want async handling, or branch with `isThenable()` from `maypromise` when preserving synchronous paths.
