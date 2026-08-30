import { logger } from './logger.js';
import { charge } from './payment.js';
import { insertOrder, markPaid } from './repository.js';
import type { NewOrder, Order, RequestContext } from '../shared/types.js';

export async function createOrder(ctx: RequestContext, input: NewOrder): Promise<Order> {
  logger.info(ctx, 'service', 'creating order');

  const order = await insertOrder(ctx, input);
  const paymentId = await charge(ctx, order.id, order.amountInPaise);
  await markPaid(ctx, order.id);

  logger.info(ctx, 'service', 'order complete', { orderId: order.id, paymentId });
  return { ...order, status: 'PAID' };
}
