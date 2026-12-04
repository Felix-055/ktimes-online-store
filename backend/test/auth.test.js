const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

process.env.JWT_SECRET = 'test-only-jwt-secret-with-at-least-32-bytes';

const app = require('../server');

let server;
let baseUrl;
let users = [];
const sentCodes = new Map();

before(async () => {
  app.locals.readAuthUsers = () => users;
  app.locals.writeAuthUsers = nextUsers => {
    users = nextUsers;
  };
  app.locals.sendLoginCode = async (email, code) => {
    sentCodes.set(email, code);
  };

  server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
});

async function post(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

test('server refuses to start without a sufficiently strong JWT secret', () => {
  for (const secret of ['', 'short']) {
    const env = {
      PATH: process.env.PATH,
      NODE_ENV: 'development',
      JWT_SECRET: secret
    };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;

    const result = spawnSync(process.execPath, [
      '-e',
      "const dotenv = require('dotenv'); dotenv.config = () => ({ parsed: {} }); require('./server');"
    ], {
      cwd: path.join(__dirname, '..'),
      encoding: 'utf8',
      env
    });

    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /JWT_SECRET to a random value of at least 32 bytes/);
  }
});

test('email code request validates input and never returns the code', async () => {
  const invalid = await post('/api/auth/otp/request', { email: 'not-an-email' });
  assert.equal(invalid.status, 400);

  const email = 'new-customer@example.com';
  const response = await post('/api/auth/otp/request', { email });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(result.expiresInSeconds, 300);
  assert.match(sentCodes.get(email), /^\d{6}$/);
  assert.equal(Object.hasOwn(result, 'code'), false);
  assert.equal(Object.hasOwn(result, 'devCode'), false);
});

test('storefront origins are allowed to send credentialed auth requests', async () => {
  for (const origin of ['http://localhost:5500', 'http://localhost:5501']) {
    const response = await fetch(`${baseUrl}/api/auth/otp/request`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type'
      }
    });

    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  }
});

test('email code requests are rate limited', async () => {
  const email = 'rate-limited@example.com';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await post('/api/auth/otp/request', { email });
    assert.equal(response.status, 200);
  }

  const limited = await post('/api/auth/otp/request', { email });
  assert.equal(limited.status, 429);
  assert.equal(Number(limited.headers.get('retry-after')) > 0, true);
});

test('email code verifies, creates a customer, and sets an HttpOnly session cookie', async () => {
  const email = 'verified-customer@example.com';
  const name = 'Felix Agyire';
  const requested = await post('/api/auth/otp/request', { email });
  assert.equal(requested.status, 200);

  const incorrect = await post('/api/auth/otp/verify', { email, code: '000000' });
  assert.equal(incorrect.status, 400);

  const response = await post('/api/auth/otp/verify', { email, code: sentCodes.get(email), name });
  const result = await response.json();
  const cookie = response.headers.get('set-cookie');

  assert.equal(response.status, 200);
  assert.equal(result.user.email, email);
  assert.equal(result.user.name, name);
  assert.match(cookie, /HttpOnly/i);
  assert.equal(users.some(user => user.email === email), true);
  assert.equal(users.find(user => user.email === email).name, name);

  const session = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: cookie.split(';')[0] }
  });
  assert.deepEqual((await session.json()).user, result.user);

  const updatedName = 'Felix Agyire Updated';
  const updateName = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'POST',
    headers: {
      Cookie: cookie.split(';')[0],
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ name: updatedName })
  });
  const updatedUser = await updateName.json();
  assert.equal(updateName.status, 200);
  assert.equal(updatedUser.user.name, updatedName);
  assert.equal(users.find(user => user.email === email).name, updatedName);

  const logout = await post('/api/auth/logout', {});
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
});

test('customer names can only be updated by an authenticated session', async () => {
  const response = await post('/api/auth/profile', { name: 'Felix Agyire' });
  assert.equal(response.status, 401);
});

test('email delivery failures are reported without creating a login code', async () => {
  app.locals.sendLoginCode = async () => {
    throw new Error('SMTP unavailable');
  };
  const response = await post('/api/auth/otp/request', { email: 'mail-failure@example.com' });
  const result = await response.json();

  assert.equal(response.status, 502);
  assert.equal(result.success, false);
  assert.equal(Object.hasOwn(result, 'devCode'), false);

  const verify = await post('/api/auth/otp/verify', {
    email: 'mail-failure@example.com',
    code: '123456'
  });
  assert.equal(verify.status, 400);
});

test('missing email delivery configuration is reported as unavailable', async () => {
  app.locals.sendLoginCode = async () => {
    const error = new Error('SMTP is not configured');
    error.code = 'EMAIL_DELIVERY_NOT_CONFIGURED';
    throw error;
  };
  const response = await post('/api/auth/otp/request', { email: 'setup-required@example.com' });
  const result = await response.json();

  assert.equal(response.status, 503);
  assert.match(result.message, /email service needs to be configured/i);
});
