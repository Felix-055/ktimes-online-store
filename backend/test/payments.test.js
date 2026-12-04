const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const app = require('../server');

const originalSecret = process.env.PAYSTACK_SECRET_KEY;
const originalCallback = process.env.PAYSTACK_CALLBACK_URL;
const moolreEnvNames = [
  'MOOLRE_API_BASE_URL',
  'MOOLRE_API_USER',
  'MOOLRE_API_PUBLIC_KEY',
  'MOOLRE_ACCOUNT_NUMBER',
  'MOOLRE_BUSINESS_EMAIL',
  'MOOLRE_WALLET_SECRET',
  'MOOLRE_CALLBACK_URL',
  'MOOLRE_REDIRECT_URL'
];
const originalMoolreEnv = new Map(moolreEnvNames.map(name => [name, process.env[name]]));
let server;
let baseUrl;
let paystackHandler;
let moolreHandler;

function fakePaystackResponse(body, ok = true) {
  return {
    ok,
    json: async () => body
  };
}

before(async () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_local_only';
  process.env.PAYSTACK_CALLBACK_URL = '';
  process.env.MOOLRE_API_BASE_URL = 'https://sandbox.moolre.com';
  process.env.MOOLRE_API_USER = 'sandbox-user';
  process.env.MOOLRE_API_PUBLIC_KEY = 'sandbox-public-key';
  process.env.MOOLRE_ACCOUNT_NUMBER = '1000000000001';
  process.env.MOOLRE_BUSINESS_EMAIL = 'merchant@example.com';
  process.env.MOOLRE_WALLET_SECRET = 'local-moolre-wallet-secret';
  delete process.env.MOOLRE_CALLBACK_URL;
  delete process.env.MOOLRE_REDIRECT_URL;
  app.locals.paystackFetch = (...args) => paystackHandler(...args);
  app.locals.moolreFetch = (...args) => moolreHandler(...args);
  server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (originalSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
  else process.env.PAYSTACK_SECRET_KEY = originalSecret;
  if (originalCallback === undefined) delete process.env.PAYSTACK_CALLBACK_URL;
  else process.env.PAYSTACK_CALLBACK_URL = originalCallback;
  moolreEnvNames.forEach(name => {
    if (originalMoolreEnv.get(name) === undefined) delete process.env[name];
    else process.env[name] = originalMoolreEnv.get(name);
  });
  delete app.locals.paystackFetch;
  delete app.locals.moolreFetch;
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

async function initialize(body) {
  return fetch(`${baseUrl}/api/payments/initialize`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5500',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
}

async function initializeMoolre(body) {
  return fetch(`${baseUrl}/api/payments/moolre/initialize`, {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:5500',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
}

test('payment config reports Paystack only and never returns provider credentials', async () => {
  const response = await fetch(`${baseUrl}/api/payments/config`);
  const config = await response.json();

  assert.equal(config.providers.paystack.ready, true);
  assert.deepEqual(Object.keys(config.providers), ['paystack']);
  assert.deepEqual(config.channels, ['mobile_money']);
  assert.equal(Object.prototype.hasOwnProperty.call(config, 'cardBrands'), false);
  assert.equal(JSON.stringify(config).includes('sk_test_local_only'), false);
  assert.equal(JSON.stringify(config).includes('sandbox-public-key'), false);
  assert.equal(JSON.stringify(config).includes('local-moolre-wallet-secret'), false);
});

test('checkout uses catalog prices and only allows Paystack Mobile Money', async () => {
  const initialized = [];
  paystackHandler = async (url, options) => {
    initialized.push(JSON.parse(options.body));
    return fakePaystackResponse({
      status: true,
      data: {
        authorization_url: 'https://checkout.paystack.com/test-code',
        reference: `KTTEST${initialized.length}123456`
      }
    });
  };

  const momoResponse = await initialize({
    email: 'Customer@Example.com',
    amount: 1,
    channel: 'mobile_money',
    coupon: 'KTIMES10',
    items: [{ id: 1, quantity: 2, price: 0.01, name: 'Forged product name' }]
  });
  const momo = await momoResponse.json();

  assert.equal(momoResponse.status, 200);
  assert.equal(momo.success, true);
  assert.equal(momo.amount, 360);
  assert.equal(initialized[0].amount, 36000);
  assert.equal(initialized[0].email, 'customer@example.com');
  assert.deepEqual(initialized[0].channels, ['mobile_money']);
  assert.equal(initialized[0].callback_url, 'http://localhost:5500/');
  assert.equal(initialized[0].metadata.items[0].name, 'Design Short Sleeves');
  assert.equal(initialized[0].metadata.items[0].unit_amount, 20000);
  assert.equal(initialized[0].metadata.subtotal, 40000);
  assert.equal(initialized[0].metadata.discount, 4000);
  assert.equal(initialized[0].metadata.delivery, 0);
  assert.match(initialized[0].metadata.checkout_signature, /^[a-f0-9]{64}$/);

  const cardResponse = await initialize({
    email: 'card-customer@example.com',
    channel: 'card',
    items: [{ id: 2, quantity: 1 }]
  });
  assert.equal(cardResponse.status, 400);
  assert.equal(initialized.length, 1);

  const freeDeliveryResponse = await initialize({
    email: 'bulk-customer@example.com',
    channel: 'mobile_money',
    items: [{ id: 1, quantity: 3 }]
  });
  const freeDelivery = await freeDeliveryResponse.json();
  assert.equal(freeDeliveryResponse.status, 200);
  assert.equal(freeDelivery.amount, 600);
  assert.deepEqual(initialized[1].channels, ['mobile_money']);
  assert.equal(initialized[1].amount, 60000);
  assert.equal(initialized[1].metadata.delivery, 0);
});

test('checkout rejects unsupported channels, missing products, and invalid coupons', async () => {
  let paystackCalls = 0;
  paystackHandler = async () => {
    paystackCalls += 1;
    return fakePaystackResponse({ status: true, data: {} });
  };

  const invalidCases = [
    { email: 'customer@example.com', channel: 'ghanapay', items: [{ id: 1, quantity: 1 }] },
    { email: 'customer@example.com', channel: 'card', items: [{ id: 1, quantity: 1 }] },
    { email: 'customer@example.com', channel: 'card', items: [{ id: 999, quantity: 1 }] },
    { email: 'customer@example.com', channel: 'card', coupon: 'NOTREAL', items: [{ id: 1, quantity: 1 }] },
    { email: 'customer@example.com', channel: 'card', items: [{ id: 1, quantity: 0 }] }
  ];

  for (const body of invalidCases) {
    const response = await initialize(body);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).success, false);
  }
  assert.equal(paystackCalls, 0);
});

test('Ghana courier delivery is collected separately and excluded from the order total', async () => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ price: 200, quantity: 1 }],
      customer: { name: 'Test customer' }
    })
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.data.subtotal, 'GH₵ 200.00');
  assert.equal(result.data.delivery, 'Arranged and paid directly between customer and courier');
  assert.equal(result.data.total, 'GH₵ 200.00');
});

test('payment verification confirms only the signed amount and order returned by Paystack', async () => {
  let initializePayload;
  let verifiedTransaction;
  paystackHandler = async (url, options) => {
    if (url.endsWith('/transaction/initialize')) {
      initializePayload = JSON.parse(options.body);
      return fakePaystackResponse({
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.com/test-code',
          reference: 'KTVERIFY12345678'
        }
      });
    }
    return fakePaystackResponse({ status: true, data: verifiedTransaction });
  };

  const initialized = await initialize({
    email: 'paid-customer@example.com',
    channel: 'mobile_money',
    items: [{ id: 1, quantity: 1 }]
  });
  assert.equal(initialized.status, 200);

  verifiedTransaction = {
    status: 'success',
    reference: 'KTVERIFY12345678',
    amount: initializePayload.amount,
    currency: 'GHS',
    channel: 'mobile_money',
    customer: { email: initializePayload.email },
    metadata: initializePayload.metadata
  };

  const verifiedResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  const verified = await verifiedResponse.json();
  assert.equal(verifiedResponse.status, 200);
  assert.equal(verified.success, true);
  assert.equal(verified.orderId, initializePayload.metadata.order_id);
  assert.equal(verified.amount, 200);
  assert.equal(verified.items[0].name, 'Design Short Sleeves');

  verifiedTransaction = { ...verifiedTransaction, channel: 'card' };
  const wrongChannelResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  assert.equal(wrongChannelResponse.status, 409);
  assert.equal((await wrongChannelResponse.json()).success, false);

  verifiedTransaction = { ...verifiedTransaction, channel: 'mobile_money' };
  verifiedTransaction = { ...verifiedTransaction, amount: verifiedTransaction.amount + 100 };
  const mismatchResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  const mismatch = await mismatchResponse.json();
  assert.equal(mismatchResponse.status, 409);
  assert.equal(mismatch.success, false);
});

test('Moolre hosted checkout receives a catalog-priced GHS amount and returns a signed reference', async () => {
  let requestUrl;
  let requestOptions;
  moolreHandler = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return {
      ok: true,
      json: async () => ({
        status: 1,
        data: {
          authorization_url: 'https://pos.moolre.com/test-checkout',
          reference: 'moolre-provider-reference'
        }
      })
    };
  };

  const response = await initializeMoolre({
    email: 'customer@example.com',
    coupon: 'KTIMES10',
    items: [{ id: 1, quantity: 2, price: 0.01 }]
  });
  const result = await response.json();
  const payload = JSON.parse(requestOptions.body);

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.amount, 360);
  assert.equal(requestUrl, 'https://sandbox.moolre.com/embed/link');
  assert.equal(payload.amount, '360.00');
  assert.equal(payload.currency, 'GHS');
  assert.equal(payload.email, 'merchant@example.com');
  assert.equal(payload.accountnumber, '1000000000001');
  assert.equal(payload.reusable, '0');
  assert.equal(requestOptions.headers['X-API-USER'], 'sandbox-user');
  assert.equal(requestOptions.headers['X-API-PUBKEY'], 'sandbox-public-key');
  assert.match(result.reference, /^[a-f0-9]{24}\.[0-9a-z]+\.[a-f0-9]{64}$/);
  assert.equal(payload.externalref, result.reference);
  assert.equal(
    new URL(payload.redirect).searchParams.get('moolre_reference'),
    result.reference
  );
  assert.equal(JSON.stringify(result).includes('sandbox-public-key'), false);
});

test('Moolre verification confirms only the signed reference, amount, and merchant account', async () => {
  let payload;
  let transactionStatus = 1;
  let transactionAmount = '200.00';
  moolreHandler = async (url, options) => {
    payload = JSON.parse(options.body);
    if (url.endsWith('/embed/link')) {
      return {
        ok: true,
        json: async () => ({
          status: 1,
          data: {
            authorization_url: 'https://pos.moolre.com/test-checkout',
            reference: 'moolre-provider-reference'
          }
        })
      };
    }
    return {
      ok: true,
      json: async () => ({
        status: 1,
        data: {
          txstatus: transactionStatus,
          externalref: payload.id,
          accountnumber: '1000000000001',
          amount: transactionAmount,
          transactionid: 'moolre-test-transaction'
        }
      })
    };
  };

  const initialized = await initializeMoolre({
    items: [{ id: 1, quantity: 1 }]
  });
  const checkout = await initialized.json();
  const verifiedResponse = await fetch(
    `${baseUrl}/api/payments/moolre/verify/${encodeURIComponent(checkout.reference)}`
  );
  const verified = await verifiedResponse.json();

  assert.equal(verifiedResponse.status, 200);
  assert.equal(verified.success, true);
  assert.equal(verified.amount, 200);
  assert.equal(verified.channel, 'moolre');
  assert.equal(payload.idtype, '1');
  assert.equal(payload.accountnumber, '1000000000001');

  transactionAmount = '201.00';
  const mismatchResponse = await fetch(
    `${baseUrl}/api/payments/moolre/verify/${encodeURIComponent(checkout.reference)}`
  );
  assert.equal(mismatchResponse.status, 409);

  transactionStatus = 0;
  transactionAmount = '0';
  const pendingResponse = await fetch(
    `${baseUrl}/api/payments/moolre/verify/${encodeURIComponent(checkout.reference)}`
  );
  const pending = await pendingResponse.json();
  assert.equal(pendingResponse.status, 200);
  assert.equal(pending.status, 'pending');

  const tamperedReference = `${checkout.reference.slice(0, -1)}0`;
  const rejected = await fetch(
    `${baseUrl}/api/payments/moolre/verify/${encodeURIComponent(tamperedReference)}`
  );
  assert.equal(rejected.status, 400);
});

test('Moolre callback requires a fresh signature over the exact request body', async () => {
  moolreHandler = async () => ({
    ok: true,
    json: async () => ({
      status: 1,
      data: {
        authorization_url: 'https://pos.moolre.com/test-checkout',
        reference: 'moolre-provider-reference'
      }
    })
  });
  const initialized = await initializeMoolre({ items: [{ id: 1, quantity: 1 }] });
  const checkout = await initialized.json();
  const body = JSON.stringify({
    status: 1,
    code: 'P01',
    data: {
      txstatus: 1,
      externalref: checkout.reference,
      amount: '200.00',
      accountnumber: '1000000000001'
    }
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = require('node:crypto')
    .createHmac('sha256', process.env.MOOLRE_WALLET_SECRET)
    .update(`${timestamp}.${body}`)
    .digest('hex');
  const callback = await fetch(`${baseUrl}/api/payments/moolre/callback`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Moolre-Signature': `t=${timestamp},v1=${signature}`
    },
    body
  });
  assert.equal(callback.status, 204);

  const rejected = await fetch(`${baseUrl}/api/payments/moolre/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Moolre-Signature': 'invalid' },
    body
  });
  assert.equal(rejected.status, 400);
});

test('Moolre checkout remains unavailable until its required credentials are configured', async () => {
  const saved = process.env.MOOLRE_API_PUBLIC_KEY;
  delete process.env.MOOLRE_API_PUBLIC_KEY;
  let providerCalls = 0;
  moolreHandler = async () => {
    providerCalls += 1;
    throw new Error('The Moolre provider must not be called without credentials.');
  };
  try {
    const response = await initializeMoolre({ items: [{ id: 1, quantity: 1 }] });
    const result = await response.json();
    assert.equal(response.status, 503);
    assert.equal(result.success, false);
    assert.equal(providerCalls, 0);
  } finally {
    process.env.MOOLRE_API_PUBLIC_KEY = saved;
  }
});
