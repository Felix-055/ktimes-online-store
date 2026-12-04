const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { after, before, test } = require('node:test');

process.env.JWT_SECRET = 'test-only-jwt-secret-with-at-least-32-bytes';

const app = require('../server');

const originalSecret = process.env.PAYSTACK_SECRET_KEY;
const originalPublicKey = process.env.PAYSTACK_PUBLIC_KEY;
const originalCallback = process.env.PAYSTACK_CALLBACK_URL;
const originalWebhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
const originalNodeEnv = process.env.NODE_ENV;
let server;
let baseUrl;
let paystackHandler;
let paymentOrderRepository;

function createMemoryOrderRepository() {
  const orders = new Map();
  const references = new Map();
  let paidTransitions = 0;
  return {
    orders,
    references,
    get paidTransitions() {
      return paidTransitions;
    },
    async createPendingOrder(order) {
      if (orders.has(order.orderId)) throw new Error('Duplicate order ID.');
      orders.set(order.orderId, { ...order, status: 'initializing' });
    },
    async attachReference(orderId, reference) {
      const order = orders.get(orderId);
      if (!order) throw new Error('Pending order not found.');
      if (references.has(reference) && references.get(reference) !== orderId) {
        throw new Error('Duplicate Paystack reference.');
      }
      order.reference = reference;
      order.status = 'pending';
      references.set(reference, orderId);
      return { ...order };
    },
    async markInitializationFailed(orderId) {
      const order = orders.get(orderId);
      if (!order) return null;
      if (order.status === 'initializing') order.status = 'initialization_failed';
      return { ...order };
    },
    async getByReference(reference) {
      const orderId = references.get(reference);
      const order = orderId && orders.get(orderId);
      return order ? { ...order } : null;
    },
    async recordPaymentResult(reference, status, payment = {}) {
      const orderId = references.get(reference);
      const order = orderId && orders.get(orderId);
      if (!order) return null;
      if (!['paid', 'failed', 'abandoned', 'pending', 'review_required'].includes(status)) {
        throw new TypeError('Invalid payment state transition.');
      }
      if (order.status === 'paid') return { ...order, duplicate: true };
      if (status === 'pending' &&
        ['failed', 'abandoned', 'review_required'].includes(order.status)) {
        return { ...order, duplicate: true };
      }
      order.status = status;
      if (status === 'paid') {
        order.payment = { ...payment };
        paidTransitions += 1;
      }
      return { ...order, duplicate: false };
    }
  };
}

function fakePaystackResponse(body, ok = true) {
  return {
    ok,
    json: async () => body
  };
}

function webhookSignature(rawBody) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digest = crypto.createHmac('sha512', process.env.PAYSTACK_WEBHOOK_SECRET)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest('hex');
  return `t=${timestamp},v1=whk_test_key:${digest}`;
}

before(async () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_local_only';
  process.env.PAYSTACK_PUBLIC_KEY = 'pk_test_local_only';
  process.env.PAYSTACK_CALLBACK_URL = '';
  process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_local_test_secret';
  process.env.NODE_ENV = 'test';
  paymentOrderRepository = createMemoryOrderRepository();
  app.locals.paystackFetch = (...args) => paystackHandler(...args);
  app.locals.paymentOrderRepository = paymentOrderRepository;
  server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (originalSecret === undefined) delete process.env.PAYSTACK_SECRET_KEY;
  else process.env.PAYSTACK_SECRET_KEY = originalSecret;
  if (originalPublicKey === undefined) delete process.env.PAYSTACK_PUBLIC_KEY;
  else process.env.PAYSTACK_PUBLIC_KEY = originalPublicKey;
  if (originalCallback === undefined) delete process.env.PAYSTACK_CALLBACK_URL;
  else process.env.PAYSTACK_CALLBACK_URL = originalCallback;
  if (originalWebhookSecret === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
  else process.env.PAYSTACK_WEBHOOK_SECRET = originalWebhookSecret;
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  delete app.locals.paystackFetch;
  delete app.locals.paymentOrderRepository;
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

test('payment config reports Paystack only and never returns provider credentials', async () => {
  const response = await fetch(`${baseUrl}/api/payments/config`);
  const config = await response.json();

  assert.equal(config.providers.paystack.ready, true);
  assert.equal(config.mode, 'test');
  assert.deepEqual(Object.keys(config.providers), ['paystack']);
  assert.deepEqual(config.channels, ['mobile_money']);
  assert.equal(Object.prototype.hasOwnProperty.call(config, 'cardBrands'), false);
  assert.equal(JSON.stringify(config).includes('sk_test_local_only'), false);
  assert.equal(JSON.stringify(config).includes('sandbox-public-key'), false);
});

test('production checkout refuses Paystack test credentials', async () => {
  process.env.NODE_ENV = 'production';
  try {
    const response = await initialize({
      email: 'live-customer@example.com',
      channel: 'mobile_money',
      items: [{ id: 1, quantity: 1 }]
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).message, /Live Paystack keys/);
  } finally {
    process.env.NODE_ENV = 'test';
  }
});

test('non-Paystack checkout routes are unavailable', async () => {
  const response = await fetch(`${baseUrl}/api/payments/moolre/initialize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(response.status, 404);
});

test('checkout uses inclusive catalog prices and only allows Paystack Mobile Money', async () => {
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
  assert.equal(momo.amount, 367.16);
  assert.equal(initialized[0].amount, 36716);
  assert.equal(initialized[0].email, 'customer@example.com');
  assert.deepEqual(initialized[0].channels, ['mobile_money']);
  assert.equal(initialized[0].callback_url, 'http://localhost:5500/');
  assert.equal(initialized[0].metadata.items[0].name, 'Design Short Sleeves');
  assert.equal(initialized[0].metadata.items[0].unit_amount, 20398);
  assert.equal(initialized[0].metadata.subtotal, 40796);
  assert.equal(initialized[0].metadata.discount, 4080);
  assert.equal(initialized[0].metadata.delivery, 0);
  assert.equal(paymentOrderRepository.orders.size, 1);
  assert.equal(paymentOrderRepository.orders.get(momo.orderId).status, 'pending');
  assert.equal(Object.prototype.hasOwnProperty.call(initialized[0], 'transaction_charge'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(initialized[0], 'bearer'), false);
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
  assert.equal(freeDelivery.amount, 611.94);
  assert.deepEqual(initialized[1].channels, ['mobile_money']);
  assert.equal(initialized[1].amount, 61194);
  assert.equal(initialized[1].metadata.delivery, 0);
  assert.equal(paymentOrderRepository.orders.size, 2);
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

test('unverified order creation does not return a success-shaped response', async () => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ price: 200, quantity: 1 }],
      customer: { name: 'Test customer' }
    })
  });
  assert.equal(response.status, 404);
});

test('payment verification persists only matching successful transactions', async () => {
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
    status: 'abandoned',
    reference: 'KTVERIFY12345678',
    amount: initializePayload.amount,
    currency: 'GHS',
    channel: 'mobile_money',
    customer: { email: initializePayload.email },
    metadata: initializePayload.metadata
  };

  const invalidReferenceResponse = await fetch(`${baseUrl}/api/payments/verify/invalid%20reference`);
  assert.equal(invalidReferenceResponse.status, 400);

  const abandonedResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  const abandoned = await abandonedResponse.json();
  assert.equal(abandonedResponse.status, 200);
  assert.equal(abandoned.success, false);
  assert.equal(abandoned.status, 'abandoned');
  assert.equal(paymentOrderRepository.orders.get(initializePayload.metadata.order_id).status, 'abandoned');

  verifiedTransaction = { ...verifiedTransaction, status: 'success', currency: 'USD' };
  const wrongCurrencyResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  assert.equal(wrongCurrencyResponse.status, 409);

  verifiedTransaction = { ...verifiedTransaction, currency: 'GHS' };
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
  verifiedTransaction = { ...verifiedTransaction, amount: initializePayload.amount };

  const verifiedResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  const verified = await verifiedResponse.json();
  assert.equal(verifiedResponse.status, 200);
  assert.equal(verified.success, true);
  assert.equal(verified.orderId, initializePayload.metadata.order_id);
  assert.equal(verified.amount, 203.98);
  assert.equal(verified.items[0].name, 'Design Short Sleeves');
  assert.equal(paymentOrderRepository.orders.get(initializePayload.metadata.order_id).status, 'paid');
  assert.equal(paymentOrderRepository.paidTransitions, 1);

  const duplicateResponse = await fetch(`${baseUrl}/api/payments/verify/KTVERIFY12345678`);
  assert.equal(duplicateResponse.status, 200);
  assert.equal((await duplicateResponse.json()).success, true);
  assert.equal(paymentOrderRepository.paidTransitions, 1);
});

test('verification rejects references without a persisted pending order', async () => {
  let verifyCalls = 0;
  paystackHandler = async () => {
    verifyCalls += 1;
    return fakePaystackResponse({ status: true, data: {} });
  };
  const response = await fetch(`${baseUrl}/api/payments/verify/KTUNKNOWN123456`);
  assert.equal(response.status, 404);
  assert.equal(verifyCalls, 0);
});

test('Paystack webhook validates the signature and updates an order idempotently', async () => {
  let initializePayload;
  let verifiedTransaction;
  paystackHandler = async (url, options) => {
    if (url.endsWith('/transaction/initialize')) {
      initializePayload = JSON.parse(options.body);
      return fakePaystackResponse({
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.com/test-code',
          reference: 'KTWEBHOOK1234567'
        }
      });
    }
    return fakePaystackResponse({ status: true, data: verifiedTransaction });
  };

  const initialized = await initialize({
    email: 'webhook-customer@example.com',
    channel: 'mobile_money',
    items: [{ id: 1, quantity: 1 }]
  });
  assert.equal(initialized.status, 200);
  verifiedTransaction = {
    id: 1200,
    status: 'success',
    reference: 'KTWEBHOOK1234567',
    amount: initializePayload.amount,
    currency: 'GHS',
    channel: 'mobile_money',
    customer: { email: initializePayload.email },
    metadata: initializePayload.metadata
  };

  const rawBody = JSON.stringify({
    event: 'charge.success',
    data: { reference: 'KTWEBHOOK1234567' }
  });
  const invalidSignature = await fetch(`${baseUrl}/api/payments/paystack/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Paystack-Signature': `t=${Math.floor(Date.now() / 1000)},v1=whk_test_key:${'0'.repeat(128)}`
    },
    body: rawBody
  });
  assert.equal(invalidSignature.status, 401);

  const beforePaymentCount = paymentOrderRepository.paidTransitions;
  const headers = {
    'Content-Type': 'application/json',
    'Paystack-Signature': webhookSignature(rawBody)
  };
  const firstDelivery = await fetch(`${baseUrl}/api/payments/paystack/webhook`, {
    method: 'POST',
    headers,
    body: rawBody
  });
  assert.equal(firstDelivery.status, 200);
  assert.equal(
    paymentOrderRepository.orders.get(initializePayload.metadata.order_id).status,
    'paid'
  );
  assert.equal(paymentOrderRepository.paidTransitions, beforePaymentCount + 1);

  const duplicateDelivery = await fetch(`${baseUrl}/api/payments/paystack/webhook`, {
    method: 'POST',
    headers: { ...headers, 'Paystack-Signature': webhookSignature(rawBody) },
    body: rawBody
  });
  assert.equal(duplicateDelivery.status, 200);
  assert.equal(paymentOrderRepository.paidTransitions, beforePaymentCount + 1);

  verifiedTransaction = { ...verifiedTransaction, status: 'failed' };
  const failedEventBody = JSON.stringify({
    event: 'charge.failed',
    data: { reference: 'KTWEBHOOK1234567' }
  });
  const staleFailure = await fetch(`${baseUrl}/api/payments/paystack/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Paystack-Signature': webhookSignature(failedEventBody) },
    body: failedEventBody
  });
  assert.equal(staleFailure.status, 200);
  assert.equal(
    paymentOrderRepository.orders.get(initializePayload.metadata.order_id).status,
    'paid'
  );
  assert.equal(paymentOrderRepository.paidTransitions, beforePaymentCount + 1);
});
