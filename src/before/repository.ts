import { logger } from './logger.js';
import type { NewOrder, Order, RequestContext } from '../shared/types.js';
import { newId, sleep } from '../shared/util.js';

// ctx is the first parameter of every single function. This is the tax.
export async function insertOrder(ctx: RequestContext, input: NewOrder): Promise<Order> {
  logger.info(ctx, 'repository', 'inserting order', { sku: input.sku });
  await sleep(25);
  const order: Order = { ...input, id: newId('ord'), status: 'PENDING' };
  logger.info(ctx, 'repository', 'order inserted', { orderId: order.id });
  return order;
}

export async function markPaid(ctx: RequestContext, orderId: string): Promise<void> {
  logger.info(ctx, 'repository', 'updating status to PAID', { orderId });
  await sleep(15);
}

export async function findUserByToken(ctx: RequestContext, token: string): Promise<string> {
  logger.info(ctx, 'repository', 'resolving token');
  await sleep(10);
  return `usr_${token.slice(-4)}`;
}
