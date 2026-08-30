import { logger } from './logger.js';
import { charge } from './payment.js';
import { insertOrder, markPaid } from './repository.js';
import type { NewOrder, Order } from '../shared/types.js';

export async function createOrder(input: NewOrder): Promise<Order> {
  logger.info('service', 'creating order');

  const order = await insertOrder(input);
  const paymentId = await charge(order.id, order.amountInPaise);
  await markPaid(order.id);

  logger.info('service', 'order complete', { orderId: order.id, paymentId });
  return { ...order, status: 'PAID' };
}
