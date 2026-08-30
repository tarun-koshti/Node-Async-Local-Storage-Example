import { AsyncLocalStorage } from 'node:async_hooks';
import type { RequestContext } from '../shared/types.js';

/**
 * One store for the whole process. Not a global variable — a *per-async-chain*
 * variable. Two requests running concurrently each get their own view of it.
 */
const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Everything called inside `fn` — synchronously, after an await, inside a
 * .then(), inside a setTimeout scheduled from here — can read `context`.
 */
export function runWithContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

/** Returns undefined outside a request (startup code, cron jobs, tests). */
export function getContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Use when the code genuinely cannot work without a request context. */
export function requireContext(): RequestContext {
  const context = storage.getStore();
  if (!context) {
    throw new Error('No request context available. Did you forget runWithContext()?');
  }
  return context;
}

/**
 * The store is a plain object, so it stays mutable for the life of the request.
 * That is how the auth middleware can add `userId` after the context was
 * created — no need to re-run the store.
 */
export function setContextValue<K extends keyof RequestContext>(key: K, value: RequestContext[K]): void {
  const context = storage.getStore();
  if (context) context[key] = value;
}

/**
 * Captures the *current* context so it can be restored later, from code that
 * runs outside the request (background queues, global emitters, timers).
 * See src/gotchas/02-background-queue.ts.
 */
export const captureContext = (): (<R>(fn: () => R) => R) => AsyncLocalStorage.snapshot();
