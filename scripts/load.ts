/**
 * Fires three overlapping requests so the server's log lines interleave.
 * The point of the demo: even though the lines are shuffled, every line still
 * carries the requestId / tenantId of the request it belongs to.
 *
 *   npm run load:before   (port 3001)
 *   npm run load:after    (port 3002)
 */
const port = process.argv[2] ?? '3002';

const requests = [
  { tenant: 'acme',    token: 'token-1001', sku: 'WIDGET-A', quantity: 2, amountInPaise: 249900 },
  { tenant: 'globex',  token: 'token-2002', sku: 'WIDGET-B', quantity: 1, amountInPaise:  99900 },
  { tenant: 'initech', token: 'token-3003', sku: 'WIDGET-C', quantity: 7, amountInPaise: 512300 },
];

const results = await Promise.all(
  requests.map((r) =>
    fetch(`http://localhost:${port}/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-tenant-id': r.tenant,
        authorization: r.token,
      },
      body: JSON.stringify({ sku: r.sku, quantity: r.quantity, amountInPaise: r.amountInPaise }),
    }).then((res) => res.json()),
  ),
);

console.log('\nclient received:');
for (const result of results) console.log(' ', JSON.stringify(result));
console.log('\nNow look at the server terminal: the lines are interleaved,');
console.log('but each one is still tagged with the right request.\n');
