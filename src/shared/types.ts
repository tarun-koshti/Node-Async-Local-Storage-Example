/**
 * Everything we want available *everywhere* during one request,
 * without passing it through every function signature.
 */
export interface RequestContext {
  /** Correlates every log line of one request. */
  requestId: string;
  /** Which customer's data we are touching. */
  tenantId: string;
  /** Unknown until the auth middleware has run. */
  userId?: string;
  /** For a "took Xms" line in the access log. */
  startedAt: number;
}

export interface NewOrder {
  sku: string;
  quantity: number;
  amountInPaise: number;
}

export interface Order extends NewOrder {
  id: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
}
