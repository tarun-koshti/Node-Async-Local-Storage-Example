/**
 * GOTCHA 1 — EventEmitter listeners do not inherit the context they were
 * registered in. They inherit the context of whoever calls `.emit()`.
 *
 *   npm run gotcha:emitter
 */
import { AsyncResource } from 'node:async_hooks';
import { EventEmitter } from 'node:events';
import { als, heading, log, sleep } from './demo.js';

const bus = new EventEmitter();

async function caseOneEmitInsideScope(): Promise<void> {
  heading('1a. Listener registered OUTSIDE, emit INSIDE the scope  ->  WORKS');

  bus.on('ping', () => log('listener body'));

  await als.run({ requestId: 'req-A' }, async () => {
    log('before emit');
    bus.emit('ping'); // synchronous call from inside the scope, so context flows
  });

  bus.removeAllListeners('ping');
}

async function caseTwoEmitOutsideScope(): Promise<void> {
  heading('1b. Listener registered INSIDE, emit LATER from outside  ->  BROKEN');

  als.run({ requestId: 'req-B' }, () => {
    // Feels like it should capture req-B. It does not.
    bus.on('shipped', () => log('listener body'));
    log('registered listener');
  });

  await sleep(10);
  bus.emit('shipped'); // emitted from the top level: no context to inherit
  bus.removeAllListeners('shipped');
}

async function caseThreeFixed(): Promise<void> {
  heading('1c. Same thing, but the listener is bound  ->  FIXED');

  als.run({ requestId: 'req-C' }, () => {
    // AsyncResource.bind captures the context at *registration* time.
    bus.on('shipped', AsyncResource.bind(() => log('bound listener body')));
    log('registered bound listener');
  });

  await sleep(10);
  bus.emit('shipped');
  bus.removeAllListeners('shipped');
}

await caseOneEmitInsideScope();
await caseTwoEmitOutsideScope();
await caseThreeFixed();

console.log('\nRule of thumb: a listener sees the emitter\'s context, not its own.');
console.log('If the emit can happen outside the request, bind the listener.\n');
