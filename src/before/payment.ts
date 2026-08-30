import { auditTrail, logger } from './logger.js';
import type { RequestContext } from '../shared/types.js';
import { newId, sleep } from '../shared/util.js';

export async function charge(ctx: RequestContext, orderId: string, amountInPaise: number): Promise<string> {
  logger.info(ctx, 'payment', 'calling gateway', { orderId, amountInPaise });
  await sleep(40);

  // We would love to send the requestId to the gateway as an idempotency /
  // correlation header. We can, but only because `ctx` was threaded down here.
  const paymentId = newId('pay');

  // ...and this helper has no context, so its line is useless.
  auditTrail(`charged ${amountInPaise} for ${orderId}`);

  logger.info(ctx, 'payment', 'gateway approved', { paymentId });
  return paymentId;
}
