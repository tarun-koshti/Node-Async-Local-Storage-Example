import type { RequestContext } from '../shared/types.js';
import { formatLine } from '../shared/util.js';

/**
 * The "before" logger cannot know anything on its own.
 * Every caller has to hand it the context — so every caller has to *have* the
 * context — so every function in the call chain has to accept it.
 */
function write(level: string, ctx: RequestContext, scope: string, message: string, extra?: Record<string, unknown>): void {
  const who = ctx.userId ?? 'anonymous';
  const prefix = `[${ctx.requestId}] [tenant=${ctx.tenantId}] [user=${who}]`;
  console.log(`${prefix} ${formatLine(level, scope, message, extra)}`);
}

export const logger = {
  info: (ctx: RequestContext, scope: string, message: string, extra?: Record<string, unknown>) =>
    write('info', ctx, scope, message, extra),
  error: (ctx: RequestContext, scope: string, message: string, extra?: Record<string, unknown>) =>
    write('error', ctx, scope, message, extra),
};

/**
 * A generic helper that lives in some shared package and does NOT take a
 * context — because why would a string formatter need one?
 * Its log line is orphaned: no requestId, unusable in production.
 */
export function auditTrail(message: string): void {
  console.log(`[??????] ${formatLine('info', 'audit', message)}`);
}
