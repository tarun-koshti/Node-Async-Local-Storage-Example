/**
 * GOTCHA 3 — A shared / memoised promise belongs to whoever created it.
 * When two requests await the same in-flight promise, its body runs in the
 * FIRST request's context. This is the one that quietly corrupts logs and,
 * far worse, tenant scoping.
 *
 *   npm run gotcha:cache
 */
import { als, heading, log, sleep } from './demo.js';

const inFlight = new Map<string, Promise<string>>();

/** Classic single-flight cache: the second caller joins the first one's promise. */
function loadExchangeRate(currency: string): Promise<string> {
  const hit = inFlight.get(currency);
  if (hit) {
    log('joined an in-flight fetch');
    return hit;
  }

  log('starting the real fetch');
  const promise = (async () => {
    await sleep(40);
    // Created inside request A, so it runs in A's context - forever, for
    // everyone. Imagine this line was `db.query(tenantOf(getStore()))`.
    log('*** inside the shared promise body ***');
    return '83.20';
  })();

  inFlight.set(currency, promise);
  return promise;
}

heading('3a. Two concurrent requests, one shared promise  ->  BROKEN');
await Promise.all([
  als.run({ requestId: 'req-A' }, async () => {
    const rate = await loadExchangeRate('USD');
    log(`A continues (rate=${rate})`);
  }),
  // Starts a beat later, joins A's promise.
  (async () => {
    await sleep(5);
    await als.run({ requestId: 'req-B' }, async () => {
      const rate = await loadExchangeRate('USD');
      log(`B continues (rate=${rate})`);
    });
  })(),
]);

console.log('\n   The body logged req-A once. req-B never appears inside it,');
console.log('   even though B was served from it.');

heading('3b. The fix: shared code takes no context, callers own the logging');
inFlight.clear();

/** Note: no getStore(), no logging, no tenant lookup. Pure function of its args. */
function loadExchangeRateSafely(currency: string): Promise<string> {
  const hit = inFlight.get(currency);
  if (hit) return hit;
  const promise = sleep(40).then(() => '83.20');
  inFlight.set(currency, promise);
  return promise;
}

await Promise.all([
  als.run({ requestId: 'req-C' }, async () => {
    const rate = await loadExchangeRateSafely('USD');
    log(`C logs its own fetch (rate=${rate})`); // await captured C
  }),
  (async () => {
    await sleep(5);
    await als.run({ requestId: 'req-D' }, async () => {
      const rate = await loadExchangeRateSafely('USD');
      log(`D logs its own fetch (rate=${rate})`); // await captured D
    });
  })(),
]);

console.log('\nContext follows where the async work was STARTED, not who awaits it.');
console.log('Your own continuation after `await` is always correct - it is the');
console.log('shared body in the middle that lies.\n');
