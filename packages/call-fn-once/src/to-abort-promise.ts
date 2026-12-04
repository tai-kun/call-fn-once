import { getAbortReason, throwIfAborted } from "abort-signal-utils";

import { subscribeAbortEvent, assertPromisableSignal } from "./_promisable-signal.js";

/**
 * [API Reference](https://tai-kun.github.io/call-fn-once/reference/to-abort-promise#usage)
 */
export default function toAbortPromise(signal: AbortSignal): Promise<never> {
  try {
    assertPromisableSignal(signal);
    throwIfAborted(signal);
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise<never>((_, reject) => {
    subscribeAbortEvent(signal, function () {
      reject(getAbortReason(this));
    });
  });
}
