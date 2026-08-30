# AsyncLocalStorage in Node.js — the same API, written twice

A runnable companion to the article **"Stop passing `requestId` through every function."**

The same small Express API is implemented twice:

| | `src/before/` | `src/after/` |
|---|---|---|
| How context travels | threaded manually through every signature | `AsyncLocalStorage` |
| `logger.info(...)` signature | `(ctx, scope, message, extra)` | `(scope, message, extra)` |
| Service layer | `createOrder(ctx, input)` | `createOrder(input)` |
| Helpers that don't take a ctx | log orphaned lines | correlated anyway |
| Express `Request` type | augmented with `req.ctx` | untouched |

Then `src/gotchas/` contains six standalone scripts for the parts that bite you in
production — the ones most tutorials skip.

---

## Quick start

```bash
npm install
```

Run the two servers in separate terminals and hit each with three concurrent requests:

```bash
npm run start:before
```

```bash
npm run load:before
```

```bash
npm run start:after
```

```bash
npm run load:after
```

Run every gotcha demo back to back:

```bash
npm run gotchas
```

`before` listens on port 3001, `after` on 3002.

---

## The problem, in one diff

**`src/before/repository.ts`**

```ts
export async function insertOrder(ctx: RequestContext, input: NewOrder): Promise<Order> {
  logger.info(ctx, 'repository', 'inserting order', { sku: input.sku });
  ...
}
```

`ctx` is not used by `insertOrder`. It is used four levels down, by the logger.
Every function in between has to accept it, name it and forward it — and the moment
one of them forgets, you get a log line with no request id.

**`src/after/repository.ts`**

```ts
export async function insertOrder(input: NewOrder): Promise<Order> {
  logger.info('repository', 'inserting order', { sku: input.sku });
  ...
}
```

The logger asks for the context itself:

```ts
// src/after/logger.ts
function write(level: string, scope: string, message: string, extra?: Record<string, unknown>) {
  const context = getContext();                    // <- reads AsyncLocalStorage
  const prefix = context
    ? `[${context.requestId}] [tenant=${context.tenantId}] [user=${context.userId ?? 'anonymous'}]`
    : '[no-request-context]';
  console.log(`${prefix} ${formatLine(level, scope, message, extra)}`);
}
```

The only place in the whole app that knows AsyncLocalStorage exists is one middleware:

```ts
// src/after/request-context.ts
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const context: RequestContext = {
    requestId: req.header('x-request-id') ?? newId('req'),
    tenantId: req.header('x-tenant-id') ?? 'public',
    startedAt: Date.now(),
  };

  runWithContext(context, () => {
    res.on('finish', () => { /* still has the context */ });
    next();                          // <- everything downstream inherits the store
  });
}
```

---

## What it looks like running

Three overlapping requests against `src/after`. The lines interleave — every one is
still tagged correctly, including the ones from helpers that were never given a context:

```
[req_91b7e405] [tenant=acme]    [user=anonymous] INFO  repository   resolving token
[req_f2477c7e] [tenant=globex]  [user=anonymous] INFO  repository   resolving token
[req_91b7e405] [tenant=acme]    [user=usr_1001]  INFO  http         POST /orders
[req_f2477c7e] [tenant=globex]  [user=usr_2002]  INFO  service      creating order
[req_91b7e405] [tenant=acme]    [user=usr_1001]  INFO  repository   inserting order {"sku":"WIDGET-A"}
[req_651b2cf4] [tenant=initech] [user=usr_3003]  INFO  payment      calling gateway {"amountInPaise":512300}
[req_91b7e405] [tenant=acme]    [user=usr_1001]  INFO  audit        charged 249900 for ord_057ec105
[req_f2477c7e] [tenant=globex]  [user=usr_2002]  INFO  http         request finished {"status":201,"durationMs":156}
```

Two things worth noticing:

- `user=anonymous` on the first line, `user=usr_1001` afterwards — the auth middleware
  **mutated the same store object** mid-request. The store is a plain object and
  `getStore()` hands back the same reference, so enriching it later is legal, and is
  exactly how you attach the user once auth resolves.
- `audit` takes no context parameter in either version. In `before/` its line is
  unusable; here it is correlated for free.

---

## The gotchas

Each script prints the broken behaviour and the fix side by side.

### 1. `npm run gotcha:emitter` — listeners inherit the *emitter's* context

A listener does **not** capture the context it was registered in. It runs in the
context of whoever calls `.emit()`.

```
1b. Listener registered INSIDE, emit LATER from outside  ->  BROKEN
   registered listener                    -> req-B
   listener body                          -> >>> NO CONTEXT <<<

1c. Same thing, but the listener is bound  ->  FIXED
   bound listener body                    -> req-C
```

Fix: `emitter.on('event', AsyncResource.bind(handler))`.

### 2. `npm run gotcha:queue` — work that outlives the request

Anything pushed onto a queue, a timer pool or a connection pool and drained later by
a worker loop loses the context. Capture it at enqueue time:

```ts
const runInThisContext = AsyncLocalStorage.snapshot();
queue.push(() => runInThisContext(() => doTheWork()));
```

### 3. `npm run gotcha:cache` — a shared promise belongs to whoever created it

The subtle one. Two concurrent requests, one single-flight cache:

```
   starting the real fetch                -> req-A
   joined an in-flight fetch              -> req-B
   *** inside the shared promise body *** -> req-A     <- runs in A's context, for everyone
   A continues (rate=83.20)               -> req-A
   B continues (rate=83.20)               -> req-B     <- your own continuation is fine
```

Context follows where async work was **started**, not who awaits it. If that promise
body did `db.query(tenantOf(getStore()))`, request B would silently read request A's
tenant. Keep memoised and shared code context-free; do the logging and the scoping at
the call site.

### 4. `npm run gotcha:enterwith` — `enterWith()` leaks

`enterWith()` looks like `run()` without the callback. It has no boundary: it mutates
the current async resource, so it leaks back into the caller.

```
4a. enterWith leaks into the caller
   caller, before                            -> >>> NO CONTEXT <<<
   inside req-A                              -> req-A
   caller, after  <-- should have been empty -> req-A
   top level, later <-- still polluted       -> req-A
```

Use `run()`. `als.exit(fn)` is the escape hatch when you want to drop the context
deliberately.

### 5. `npm run gotcha:nesting` — shadowing, mutation, isolation

Nested `run()` shadows and then restores. Mutation is visible to the whole scope.
Concurrent scopes never see each other, even when they finish out of order.

### 6. `npm run gotcha:overhead` — measure before you argue

Node v22.14, 50,000 iterations × 5, best-of, per 5-await chain:

```
  5 awaits, no ALS anywhere yet             1069 ns/op
  5 awaits inside als.run()                 3960 ns/op
  5 awaits, plain again (hooks now on)      3471 ns/op
  5 awaits + getStore() each hop            3908 ns/op

  process-wide tax once ALS is active    2402 ns/op on untracked code
  cost of the run() wrapper itself        488 ns/op
  cost of 5 x getStore()                    ~0 (within noise)
```

The headline is **not** `run()` or `getStore()` — both are close to free. It is that
activating AsyncLocalStorage enables promise hooks for the *entire process*, so every
promise gets slower, including code that never touches the store. Here that is roughly
480ns per `await`.

For an HTTP request already spending milliseconds in I/O, that is noise. In a hot loop
it is not — read the store once at the top of a function and pass the value down from
there.

Numbers are from one laptop and one Node version. Re-run it on yours before quoting it.

---

## When to reach for it

Good fits:

- request id / trace id / correlation id in logs
- tenant, locale, feature flags, auth principal
- a per-request DB transaction handle
- anything an APM or tracer would attach for you

Bad fits:

- passing ordinary function arguments — it is not a DI container
- hot loops, tight parsers, per-item work in a large map
- anywhere an implicit dependency would make the code harder to test; the trade you
  are making is explicitness for ergonomics, and it is a real trade

---

## Production notes

- **Structured logging.** Wire the store into a `pino` child logger via a `mixin`
  instead of building prefixes by hand. Same idea, one line of config.
- **Tracing.** OpenTelemetry's Node SDK already runs on `AsyncLocalStorage`. If you
  have a tracer, `trace.getActiveSpan()` gives you a context for free — check before
  building a second one.
- **Express 4.** Everything here works, but async errors are not forwarded
  automatically; wrap your handlers or use `express-async-errors`.
- **Worker threads.** The store does not cross the thread boundary. Pass what you need
  in the `workerData` payload.
- **`node:async_hooks` is stable** for `AsyncLocalStorage` and `AsyncResource`. The
  wider `async_hooks` API (`createHook`) is still experimental — you almost certainly
  do not need it.

---

## Layout

```
src/
  shared/       types + tiny helpers used by both versions
  before/       manual context passing            (port 3001)
  after/        AsyncLocalStorage                 (port 3002)
    context.ts            <- the only ALS-aware file: run / get / require / snapshot
    request-context.ts    <- the middleware
  gotchas/      six standalone runnable demos
scripts/
  load.ts       fires three concurrent requests so the logs interleave
```

Requires Node 18.17+ (`AsyncLocalStorage.snapshot()` needs 18.16+). Developed on Node 22.
