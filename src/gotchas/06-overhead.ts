/**
 * GOTCHA 6 — "Isn't async_hooks slow?"
 *
 * The interesting part is not the cost of run() or getStore(). It is that
 * activating AsyncLocalStorage turns on promise hooks for the WHOLE process,
 * so every promise gets slower - including code that never touches the store.
 * That is why we measure the plain baseline twice: before and after.
 *
 *   npm run gotcha:overhead
 */
import { AsyncLocalStorage } from 'node:async_hooks';

const ITERATIONS = 50_000;
const REPEATS = 5;

const storage = new AsyncLocalStorage<{ requestId: string }>();
const context = { requestId: 'req-A' };

/** One identical unit of work for every variant: five sequential awaits. */
async function work(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

async function workReadingStore(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
    storage.getStore();
  }
}

/** Best-of-N to cut GC and scheduler noise. */
async function measure(label: string, run: () => Promise<unknown>): Promise<number> {
  let best = Infinity;
  for (let repeat = 0; repeat < REPEATS; repeat++) {
    const started = process.hrtime.bigint();
    for (let i = 0; i < ITERATIONS; i++) await run();
    best = Math.min(best, Number(process.hrtime.bigint() - started) / ITERATIONS);
  }
  console.log(`  ${label.padEnd(40)} ${best.toFixed(0).padStart(5)} ns/op`);
  return best;
}

console.log(`\nAsyncLocalStorage overhead  (${ITERATIONS.toLocaleString('en-US')} x ${REPEATS}, best-of, node ${process.version})`);
console.log('-'.repeat(60));

// Warm up the JIT with the untracked path before we enable any hooks.
for (let i = 0; i < ITERATIONS; i++) await work();

const cold = await measure('5 awaits, no ALS anywhere yet', work);
const inside = await measure('5 awaits inside als.run()', () => storage.run(context, work));
const warm = await measure('5 awaits, plain again (hooks now on)', work);
const reading = await measure('5 awaits + getStore() each hop', () => storage.run(context, workReadingStore));

console.log('-'.repeat(60));
console.log(`  process-wide tax once ALS is active   ${(warm - cold).toFixed(0).padStart(5)} ns/op on untracked code`);
console.log(`  cost of the run() wrapper itself      ${(inside - warm).toFixed(0).padStart(5)} ns/op`);
const getStoreCost = reading - inside;
console.log(`  cost of 5 x getStore()                ${Math.abs(getStoreCost) < 150 ? '  ~0 (within noise)' : `${getStoreCost.toFixed(0).padStart(5)} ns/op`}`);

console.log('\nNumbers are per 5-await chain, so divide by 5 for a per-await figure.');
console.log('For an HTTP request that already spends milliseconds in I/O this is');
console.log('noise. In a hot loop it is not: read the store once at the top of the');
console.log('function and pass the value down.\n');
