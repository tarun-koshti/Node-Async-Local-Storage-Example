import express, { type NextFunction, type Request, type Response } from 'express';
import { auditTrail, logger } from './logger.js';
import { currentRequestId, authenticate, requestContext } from './request-context.js';
import { createOrder } from './service.js';

const PORT = 3002;

const app = express();
app.use(express.json());

// Two lines. Everything below this point has a request context for free.
app.use(requestContext);
app.use(authenticate);

app.post('/orders', async (req: Request, res: Response) => {
  logger.info('http', 'POST /orders');

  // No context parameter. Anywhere.
  const order = await createOrder(req.body);

  auditTrail('responding to client');
  res.status(201).json({ order, requestId: currentRequestId() });
});

app.get('/boom', async () => {
  logger.info('http', 'about to fail');
  throw new Error('something exploded deep in the stack');
});

// The error handler never received a context either — it just asks for one.
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('http', 'request failed', { message: err.message });
  res.status(500).json({ error: 'internal_error', requestId: currentRequestId() });
});

app.listen(PORT, () => {
  console.log(`[after] AsyncLocalStorage  ->  http://localhost:${PORT}`);
  console.log(`[after] try: npm run load:after`);
});
