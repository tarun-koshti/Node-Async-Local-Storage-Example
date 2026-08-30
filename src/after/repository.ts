import { logger } from './logger.js';
import type { NewOrder, Order } from '../shared/types.js';
import { newId, sleep } from '../shared/util.js';

// Compare with before/repository.ts: same code, one less parameter everywhere.
export async function insertOrder(input: NewOrder): Promise<Order> {
  logger.info('repository', 'inserting order', { sku: input.sku });
  await sleep(25);
  const order: Order = { ...input, id: newId('ord'), status: 'PENDING' };
  logger.info('repository', 'order inserted', { orderId: order.id });
  return order;
}

export async function markPaid(orderId: string): Promise<void> {
  logger.info('repository', 'updating status to PAID', { orderId });
  await sleep(15);
}

export async function findUserByToken(token: string): Promise<string> {
  logger.info('repository', 'resolving token');
  await sleep(10);
  return `usr_${token.slice(-4)}`;
}
