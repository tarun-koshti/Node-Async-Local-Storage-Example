/**
 * GOTCHA 4 — enterWith() looks like a convenient run() without the callback.
 * It is not scoped: it mutates the *current* async resource, so it leaks
 * upward into the caller and sideways into whatever runs after it.
 *
 *   npm run gotcha:enterwith
 */
import { als, heading, log, sleep } from './demo.js';

function startRequestTheRiskyWay(id: string): void {
  als.enterWith({ requestId: id }); // no callback, no boundary
  log(`inside ${id}`);
}

function startRequestTheSafeWay(id: string, work: () => void): void {
  als.run({ requestId: id }, work); // context ends when `work` ends
}

heading('4a. enterWith leaks into the caller');
function callerUsingEnterWith(): void {
  log('caller, before');
  startRequestTheRiskyWay('req-A');
  log('caller, after  <-- should have been empty');
}
callerUsingEnterWith();
log('top level, later <-- still polluted');

// Escape hatch: als.exit() runs a function with no store at all.
als.exit(() => log('inside als.exit()'));

heading('4b. run() cannot leak');
function callerUsingRun(): void {
  log('caller, before');
  startRequestTheSafeWay('req-B', () => log('inside req-B'));
  log('caller, after  <-- back to outer, unaffected');
}
await als.run({ requestId: 'outer' }, async () => {
  await sleep(1);
  callerUsingRun();
});

console.log('\nUse run(). Reach for enterWith() only at the very top of an async');
console.log('chain you own completely - e.g. inside a worker_thread bootstrap.\n');
