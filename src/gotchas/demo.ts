import { AsyncLocalStorage } from 'node:async_hooks';

export interface DemoContext {
  requestId: string;
}

/** A tiny store shared by all the gotcha demos. */
export const als = new AsyncLocalStorage<DemoContext>();

export const log = (where: string): void => {
  const id = als.getStore()?.requestId ?? '>>> NO CONTEXT <<<';
  console.log(`   ${where.padEnd(38)} -> ${id}`);
};

export const heading = (title: string): void => {
  console.log(`\n${title}`);
  console.log('-'.repeat(title.length));
};

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
