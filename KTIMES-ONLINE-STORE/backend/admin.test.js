const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ktimes-admin-test-'));
const productsFile = path.join(temporaryDirectory, 'products.json');
const uploadsDirectory = path.join(temporaryDirectory, 'uploads');
const taxonomyFile = path.join(temporaryDirectory, 'categories.json');
const initialProducts = JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));

fs.writeFileSync(productsFile, JSON.stringify(initialProducts));
process.env.ADMIN_PASSWORD = 'KTimesAdminTestPassword-2026';
process.env.PUBLIC_API_URL = 'http://127.0.0.1:5000';
process.env.PRODUCTS_FILE = productsFile;
process.env.UPLOADS_DIR = uploadsDirectory;
process.env.TAXONOMY_FILE = taxonomyFile;

const app = require('./server');
const sampleImage = fs.readFileSync(path.join(__dirname, '..', 'images', 'product', 'design-short-sleeves.jpg'));
let server;
let apiUrl;
let adminToken;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  apiUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

async function request(endpoint, options) {
  const response = await fetch(`${apiUrl}${endpoint}`, options);
  const body = await response.json();
  return { response, body };
}

test('admin product reads require a configured admin session', async () => {
  const denied = await request('/api/admin/products');
  assert.equal(denied.response.status, 401);

  const invalidLogin = await request('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'wrong-password' })
  });
  assert.equal(invalidLogin.response.status, 401);

  const login = await request('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: process.env.ADMIN_PASSWORD })
  });
  assert.equal(login.response.status, 200);
  adminToken = login.body.token;
  assert.ok(adminToken);

  const catalog = await request('/api/admin/products', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(catalog.response.status, 200);
  assert.equal(catalog.body.count, initialProducts.length);
});

test('admin can upload, edit and delete a product without losing its image', async () => {
  const headers = {
    Authorization: `Bearer ${adminToken}`,
    'Content-Type': 'application/json'
  };
  const product = {
    name: 'Admin test product <script>alert(1)</script>',
    category: 'mens-shirts',
    sub: 'tops',
    type: 'clothing',
    price: '125',
    orig: '150',
    stock: '4',
    promo: 'Test promotion',
    badge: 'NEW',
    description: 'Created by the admin integration test.',
    sizes: ['S', 'M'],
    colors: [{ name: 'Jet Black', hex: '#111111' }],
    imageData: `data:image/jpeg;base64,${sampleImage.toString('base64')}`
  };

  const invalidImage = await request('/api/admin/products', {
    method: 'POST',
    headers,
    body: JSON.stringify(Object.assign({}, product, { imageData: 'data:image/png;base64,AAAA' }))
  });
  assert.equal(invalidImage.response.status, 400);

  const created = await request('/api/admin/products', {
    method: 'POST',
    headers,
    body: JSON.stringify(product)
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.data.name, product.name);

  const publicCatalog = await request('/api/products');
  assert.equal(publicCatalog.body.data.some(item => item.id === created.body.data.id), true);
  const publicCategories = await request('/api/categories');
  const shirts = publicCategories.body.data.find(category => category.slug === 'mens-shirts');
  assert.equal(shirts.count, initialProducts.filter(item => item.category === 'mens-shirts').length + 1);

  const imageName = path.basename(new URL(created.body.data.image).pathname);
  assert.ok(fs.existsSync(path.join(uploadsDirectory, imageName)));
  const imageResponse = await fetch(`${apiUrl}/uploads/${imageName}`);
  assert.equal(imageResponse.status, 200);

  const updated = await request(`/api/admin/products/${created.body.data.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(Object.assign({}, product, {
      name: 'Updated test product',
      price: '110',
      imageData: undefined
    }))
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.body.data.price, 110);
  assert.equal(updated.body.data.image, created.body.data.image);

  const deleted = await request(`/api/admin/products/${created.body.data.id}`, {
    method: 'DELETE',
    headers
  });
  assert.equal(deleted.response.status, 200);
  assert.equal(fs.existsSync(path.join(uploadsDirectory, imageName)), false);

  const catalog = await request('/api/products');
  assert.equal(catalog.body.count, initialProducts.length);
});

test('admin can manage taxonomy while preventing deletion of values used by products', async () => {
  const headers = {
    Authorization: `Bearer ${adminToken}`,
    'Content-Type': 'application/json'
  };

  const denied = await request('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: 'Untrusted' }) });
  assert.equal(denied.response.status, 401);

  const existingCategory = await request('/api/admin/categories/mens-shirts', { method: 'DELETE', headers });
  assert.equal(existingCategory.response.status, 409);

  const existingSubcategory = await request('/api/admin/categories/mens-shirts/subcategories/tops', {
    method: 'DELETE',
    headers
  });
  assert.equal(existingSubcategory.response.status, 409);

  const existingKind = await request('/api/admin/product-types/clothing', { method: 'DELETE', headers });
  assert.equal(existingKind.response.status, 409);

  const createdCategory = await request('/api/admin/categories', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Home Decor' })
  });
  assert.equal(createdCategory.response.status, 201);
  assert.equal(createdCategory.body.data.slug, 'home-decor');

  const createdSubcategory = await request('/api/admin/categories/home-decor/subcategories', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Wall Art' })
  });
  assert.equal(createdSubcategory.response.status, 201);

  const createdKind = await request('/api/admin/product-types', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Home Accessory' })
  });
  assert.equal(createdKind.response.status, 201);

  const deletedSubcategory = await request('/api/admin/categories/home-decor/subcategories/wall-art', {
    method: 'DELETE',
    headers
  });
  assert.equal(deletedSubcategory.response.status, 200);

  const deletedCategory = await request('/api/admin/categories/home-decor', { method: 'DELETE', headers });
  assert.equal(deletedCategory.response.status, 200);

  const deletedKind = await request('/api/admin/product-types/home-accessory', { method: 'DELETE', headers });
  assert.equal(deletedKind.response.status, 200);

  const taxonomy = await request('/api/admin/categories', { headers });
  assert.equal(taxonomy.response.status, 200);
  assert.equal(taxonomy.body.data.some(category => category.slug === 'home-decor'), false);
  assert.equal(taxonomy.body.types.some(type => type.slug === 'home-accessory'), false);
  assert.ok(fs.existsSync(taxonomyFile));
});
