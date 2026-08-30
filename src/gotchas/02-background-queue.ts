/**
 * GOTCHA 2 — The most common production surprise: work enqueued during a
 * request is executed later by a worker loop that has no context.
 * This is where AsyncLocalStorage.snapshot() earns its keep.
 *
 *   npm run gotcha:queue
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { als, heading, log, sleep } from './demo.js';

type Job = () => void;
const queue: Job[] = [];

/** A worker that drains the queue on its own timer, outside any request. */
async function drainQueue(): Promise<void> {
  await sleep(20);
  while (queue.length) queue.shift()?.();
}

function brokenEnqueue(): void {
  // The closure captures variables, not the async context.
  queue.push(() => log('job ran (broken)'));
}

function fixedEnqueue(): void {
  // snapshot() returns a function that re-enters *this* context later.
  const runInThisContext = AsyncLocalStorage.snapshot();
  queue.push(() => runInThisContext(() => log('job ran (fixed)')));
}

heading('2a. Enqueue during a request, run it after  ->  BROKEN');
als.run({ requestId: 'req-A' }, () => {
  log('handling request');
  brokenEnqueue();
});
await drainQueue();

heading('2b. Same, but the context is snapshotted at enqueue time  ->  FIXED');
als.run({ requestId: 'req-B' }, () => {
  log('handling request');
  fixedEnqueue();
});
await drainQueue();

heading('2c. Two requests enqueue, one worker drains  ->  each job keeps its own id');
als.run({ requestId: 'req-C1' }, () => fixedEnqueue());
als.run({ requestId: 'req-C2' }, () => fixedEnqueue());
await drainQueue();

console.log('\nAnything that crosses a queue, a timer pool, or a connection pool');
console.log('needs an explicit snapshot. The context does not survive on its own.\n');
