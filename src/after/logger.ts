import { getContext } from './context.js';
import { formatLine } from '../shared/util.js';

/**
 * The whole point: the logger asks for the context itself.
 * Nothing above it in the call stack has to know the logger exists.
 */
function write(level: string, scope: string, message: string, extra?: Record<string, unknown>): void {
  const context = getContext();
  const prefix = context
    ? `[${context.requestId}] [tenant=${context.tenantId}] [user=${context.userId ?? 'anonymous'}]`
    : '[no-request-context]';
  console.log(`${prefix} ${formatLine(level, scope, message, extra)}`);
}

export const logger = {
  info: (scope: string, message: string, extra?: Record<string, unknown>) => write('info', scope, message, extra),
  error: (scope: string, message: string, extra?: Record<string, unknown>) => write('error', scope, message, extra),
};

/**
 * The same generic helper as in `before/` — it still takes no context
 * parameter, but now its output is correlated anyway.
 */
export function auditTrail(message: string): void {
  write('info', 'audit', message);
}
