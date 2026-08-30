/**
 * GOTCHA 5 — How nesting and mutation actually behave.
 * Two facts people get wrong:
 *   1. A nested run() shadows the outer store, then the outer one comes back.
 *   2. getStore() returns the *same object reference*, so mutating it is how
 *      you enrich a context mid-request (that is what the auth middleware does).
 *
 *   npm run gotcha:nesting
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { als, heading, log, sleep } from './demo.js';

heading('5a. Nested run() shadows, then restores');
await als.run({ requestId: 'outer' }, async () => {
  log('outer scope');

  await als.run({ requestId: 'inner' }, async () => {
    await sleep(5);
    log('inner scope');
  });

  log('outer scope again');
});

heading('5b. Mutating the store is visible everywhere in the same scope');
interface EnrichableContext {
  requestId: string;
  userId?: string;
}
const enrichable = new AsyncLocalStorage<EnrichableContext>();

await enrichable.run({ requestId: 'req-A' }, async () => {
  console.log('   before auth ->', JSON.stringify(enrichable.getStore()));

  await sleep(5);
  const store = enrichable.getStore();
  if (store) store.userId = 'usr_42'; // same object, so every reader sees it

  await sleep(5);
  console.log('   after auth  ->', JSON.stringify(enrichable.getStore()));
});

heading('5c. Concurrent scopes never see each other');
await Promise.all(
  ['req-1', 'req-2', 'req-3'].map((requestId, index) =>
    als.run({ requestId }, async () => {
      await sleep((3 - index) * 10); // finish in reverse order on purpose
      log(`resumed after ${(3 - index) * 10}ms`);
    }),
  ),
);

console.log('\nThe store is per-async-chain, not per-tick and not global.\n');
