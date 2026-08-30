import express, { type NextFunction, type Request, type Response } from 'express';
import { auditTrail, logger } from './logger.js';
import { findUserByToken } from './repository.js';
import { createOrder } from './service.js';
import type { RequestContext } from '../shared/types.js';
import { newId } from '../shared/util.js';

const PORT = 3001;

// Cost #1: to carry the context we have to bolt a field onto Express's Request
// type and teach TypeScript about it.
declare global {
  namespace Express {
    interface Request {
      ctx: RequestContext;
    }
  }
}

const app = express();
app.use(express.json());

app.use((req: Request, _res: Response, next: NextFunction) => {
  req.ctx = {
    requestId: (req.header('x-request-id') as string) ?? newId('req'),
    tenantId: req.header('x-tenant-id') ?? 'public',
    startedAt: Date.now(),
  };
  next();
});

app.use(async (req: Request, _res: Response, next: NextFunction) => {
  const token = req.header('authorization');
  if (token) {
    // Cost #2: enriching the context means mutating the request object, and
    // anything that already captured `req.ctx` by value has gone stale.
    req.ctx.userId = await findUserByToken(req.ctx, token);
  }
  next();
});

app.post('/orders', async (req: Request, res: Response) => {
  logger.info(req.ctx, 'http', 'POST /orders');

  // Cost #3: req.ctx has to be handed to the service, which hands it to the
  // repository, which hands it to the logger. Four layers, one string.
  const order = await createOrder(req.ctx, req.body);

  auditTrail('responding to client'); // still orphaned
  res.status(201).json({ order, requestId: req.ctx.requestId });
});

app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  logger.error(req.ctx, 'http', 'request failed', { message: err.message });
  res.status(500).json({ error: 'internal_error', requestId: req.ctx?.requestId });
});

app.listen(PORT, () => {
  console.log(`[before] manual context passing  ->  http://localhost:${PORT}`);
  console.log(`[before] try: npm run load:before`);
});
