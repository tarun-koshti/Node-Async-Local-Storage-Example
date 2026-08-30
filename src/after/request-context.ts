import type { NextFunction, Request, Response } from 'express';
import { runWithContext, setContextValue, getContext } from './context.js';
import { logger } from './logger.js';
import { findUserByToken } from './repository.js';
import type { RequestContext } from '../shared/types.js';
import { newId } from '../shared/util.js';

/**
 * The only place in the whole app that knows about AsyncLocalStorage.
 *
 * `next()` is called *inside* storage.run(), so every middleware, route
 * handler, service and callback scheduled downstream inherits the store.
 */
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const context: RequestContext = {
    requestId: req.header('x-request-id') ?? newId('req'),
    tenantId: req.header('x-tenant-id') ?? 'public',
    startedAt: Date.now(),
  };

  runWithContext(context, () => {
    // Listeners registered *inside* the scope keep the context, because the
    // async resource is created here. (Registering them outside would not —
    // see src/gotchas/01-emitter-context-loss.ts.)
    res.on('finish', () => {
      logger.info('http', 'request finished', {
        status: res.statusCode,
        durationMs: Date.now() - context.startedAt,
      });
    });

    next();
  });
}

/** Enriches the *existing* store instead of creating a new one. */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.header('authorization');
  if (token) {
    const userId = await findUserByToken(token);
    setContextValue('userId', userId);
  }
  next();
}

/** Handy for putting the id in the response body / an error envelope. */
export const currentRequestId = (): string => getContext()?.requestId ?? 'unknown';
