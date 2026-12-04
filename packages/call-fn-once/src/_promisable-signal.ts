import { NotPromisableSignalError } from "./errors.js";

type AbortListener = (this: AbortSignal, ev: Event) => void;

const listenersBySignal = /*#__PURE__*/ new WeakMap<AbortSignal, Set<AbortListener>>();

function getPromisableListeners(signal: AbortSignal): Set<AbortListener> {
  const listeners = listenersBySignal.get(signal);
  if (!listeners) {
    throw new NotPromisableSignalError();
  }

  return listeners;
}

export function assertPromisableSignal(signal: AbortSignal): void {
  getPromisableListeners(signal);
}

export function registerPromisableSignal(signal: AbortSignal): void {
  if (!listenersBySignal.has(signal)) {
    listenersBySignal.set(signal, new Set());
  }
}

export function unregisterPromisableSignal(signal: AbortSignal): void {
  const listeners = listenersBySignal.get(signal);
  if (!listeners) {
    return;
  }

  listenersBySignal.delete(signal);
  for (const listener of listeners) {
    signal.removeEventListener("abort", listener);
  }
}

export function subscribeAbortEvent(signal: AbortSignal, abortListener: AbortListener): void {
  const listeners = getPromisableListeners(signal);

  const listener: AbortListener = function (...args) {
    signal.removeEventListener("abort", listener);
    abortListener.call(this, ...args);
  };

  signal.addEventListener("abort", listener, { once: true });
  listeners.add(listener);
}
