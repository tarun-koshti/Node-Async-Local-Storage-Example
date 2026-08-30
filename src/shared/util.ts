import { randomUUID } from 'node:crypto';

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const newId = (prefix: string): string =>
  `${prefix}_${randomUUID().slice(0, 8)}`;

/** Pads a level so the demo logs line up in a terminal. */
export const formatLine = (level: string, scope: string, message: string, extra?: Record<string, unknown>): string => {
  const tail = extra && Object.keys(extra).length ? ` ${JSON.stringify(extra)}` : '';
  return `${level.toUpperCase().padEnd(5)} ${scope.padEnd(12)} ${message}${tail}`;
};
