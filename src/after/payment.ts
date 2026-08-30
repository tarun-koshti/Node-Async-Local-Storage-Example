import { requireContext } from './context.js';
import { auditTrail, logger } from './logger.js';
import { newId, sleep } from '../shared/util.js';

export async function charge(orderId: string, amountInPaise: number): Promise<string> {
  logger.info('payment', 'calling gateway', { orderId, amountInPaise });

  // Reading the context directly, four layers below the HTTP handler that
  // created it, with nothing threaded through in between.
  const { requestId } = requireContext();
  const headers = { 'x-correlation-id': requestId };

  await sleep(40);
  const paymentId = newId('pay');

  auditTrail(`charged ${amountInPaise} for ${orderId}`); // correlated now

  logger.info('payment', 'gateway approved', { paymentId, sentHeaders: headers });
  return paymentId;
}
