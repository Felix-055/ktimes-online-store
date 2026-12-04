/**
 * ============================================================
 * KTIMES COLLECTIONS - BACKEND REST API SERVER
 * Express.js · RESTful Endpoints · CORS Enabled
 * ============================================================
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 5000;
const productsFile = path.resolve(process.env.PRODUCTS_FILE || path.join(__dirname, 'products.json'));
const uploadsDirectory = path.resolve(process.env.UPLOADS_DIR || path.join(__dirname, 'uploads'));
const taxonomyFile = path.resolve(process.env.TAXONOMY_FILE || path.join(__dirname, 'categories.json'));

// Middleware
const allowedOrigins = (process.env.FRONTEND_ORIGINS ||
  'http://localhost:5500,http://127.0.0.1:5500,http://localhost:5501,http://127.0.0.1:5501')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === 'null') return callback(null, true);
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('This storefront origin is not allowed by the API.'));
  },
  credentials: true
}));
app.use(express.json({
  limit: '7mb',
  verify(req, res, buffer) {
    if (req.originalUrl.startsWith('/api/payments/moolre/callback')) {
      req.rawBody = Buffer.from(buffer);
    }
  }
}));
app.use(express.urlencoded({ extended: true }));

// Serve frontend static files
const frontendDir = path.resolve(__dirname, '..');
app.use(express.static(frontendDir));
app.use('/uploads', express.static(uploadsDirectory));

// Request logging middleware
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.originalUrl}`);
  next();
});

// Helper: Load products from products.json safely
function loadProducts() {
  try {
    if (fs.existsSync(productsFile)) {
      const raw = fs.readFileSync(productsFile, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('❌ Error reading products.json:', err.message);
  }
  return [];
}

function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
    throw error;
  }
}

function saveProducts(products) {
  writeJsonFile(productsFile, products);
}

function slugifyName(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

function nameFromSlug(slug) {
  return String(slug || '').split('-').map((part, index) => {
    if (part === 'mens') return "Men's";
    if (part === 'womens') return "Women's";
    return index === 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part;
  }).join(' ');
}

function deriveTaxonomy(products) {
  const categories = new Map();
  const types = new Map();
  products.forEach(product => {
    const categorySlug = slugifyName(product.category);
    if (categorySlug) {
      if (!categories.has(categorySlug)) {
        categories.set(categorySlug, { slug: categorySlug, name: nameFromSlug(categorySlug), subcategories: [] });
      }
      const subSlug = slugifyName(product.sub);
      const category = categories.get(categorySlug);
      if (subSlug && !category.subcategories.some(subcategory => subcategory.slug === subSlug)) {
        category.subcategories.push({ slug: subSlug, name: nameFromSlug(subSlug) });
      }
    }
    const typeSlug = slugifyName(product.type);
    if (typeSlug && !types.has(typeSlug)) types.set(typeSlug, { slug: typeSlug, name: nameFromSlug(typeSlug) });
  });
  return { categories: Array.from(categories.values()), types: Array.from(types.values()) };
}

function loadTaxonomy() {
  if (!fs.existsSync(taxonomyFile)) return deriveTaxonomy(loadProducts());
  const taxonomy = JSON.parse(fs.readFileSync(taxonomyFile, 'utf8'));
  if (!taxonomy || !Array.isArray(taxonomy.categories) || !Array.isArray(taxonomy.types)) {
    throw new Error('The saved category data is invalid.');
  }
  return taxonomy;
}

function saveTaxonomy(taxonomy) {
  writeJsonFile(taxonomyFile, taxonomy);
}

function saveProductImage(imageData, req) {
  if (typeof imageData !== 'string') throw inputError('Choose a product image before saving.');
  const match = /^data:(image\/(?:jpeg|png|webp|avif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(imageData);
  if (!match) throw inputError('Choose a valid JPG, PNG, WebP or AVIF image.');

  const mimeType = match[1];
  const image = Buffer.from(match[2], 'base64');
  if (!image.length || image.length > 5 * 1024 * 1024) {
    throw inputError('Choose an image that is 5 MB or smaller.');
  }

  const signatures = {
    'image/jpeg': image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff,
    'image/png': image.length >= 8 && image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/webp': image.length >= 12 && image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP',
    'image/avif': image.length >= 12 && image.toString('ascii', 4, 12).includes('ftyp') &&
      /avif|avis/.test(image.toString('ascii', 8, Math.min(image.length, 32)))
  };
  if (!signatures[mimeType]) throw inputError('The selected file is not a valid image of the declared type.');

  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' }[mimeType];
  fs.mkdirSync(uploadsDirectory, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${extension}`;
  fs.writeFileSync(path.join(uploadsDirectory, filename), image, { flag: 'wx' });
  const publicBase = String(process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  return `${publicBase}/uploads/${filename}`;
}

function removeUploadedImageIfUnused(imageUrl, remainingProducts) {
  if (remainingProducts.some(product => product.image === imageUrl)) return;
  let pathname;
  try {
    pathname = new URL(imageUrl, 'http://localhost').pathname;
  } catch (error) {
    return;
  }
  if (!pathname.startsWith('/uploads/')) return;
  const filename = path.basename(pathname);
  const filePath = path.join(uploadsDirectory, filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

function validateProduct(body, taxonomy) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = slugifyName(body.category);
  const sub = slugifyName(body.sub);
  const type = slugifyName(body.type);
  const price = Number(body.price);
  const orig = body.orig === '' || body.orig == null ? null : Number(body.orig);
  const stock = Number(body.stock);
  const sizes = Array.isArray(body.sizes) ? body.sizes.map(size => String(size).trim()).filter(Boolean) : [];
  const colors = Array.isArray(body.colors) ? body.colors : [];
  if (!name || name.length > 120) throw inputError('Product name must be between 1 and 120 characters.');
  if (!Number.isFinite(price) || price <= 0) throw inputError('Enter a product price greater than zero.');
  if (orig !== null && (!Number.isFinite(orig) || orig < price)) throw inputError('Was price must be greater than or equal to the current price.');
  if (!Number.isSafeInteger(stock) || stock < 0) throw inputError('Stock must be a whole number of zero or more.');
  const categoryEntry = taxonomy.categories.find(entry => entry.slug === category);
  if (!categoryEntry) throw inputError('Select a category that exists in category management.');
  if (!categoryEntry.subcategories.some(entry => entry.slug === sub)) throw inputError('Select a subcategory belonging to the selected category.');
  if (!taxonomy.types.some(entry => entry.slug === type)) throw inputError('Select a product kind that exists in category management.');
  if (!sizes.length || sizes.length > 40 || sizes.some(size => size.length > 40)) throw inputError('Add between 1 and 40 valid sizes.');
  if (!colors.length || colors.length > 30 || colors.some(color =>
    !color || typeof color.name !== 'string' || !color.name.trim() ||
    typeof color.hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(color.hex.trim())
  )) throw inputError('Add between 1 and 30 colors using a name and a six-digit hex value.');

  return {
    name,
    category,
    sub,
    type,
    price,
    ...(orig === null ? {} : { orig }),
    stock,
    promo: typeof body.promo === 'string' ? body.promo.trim().slice(0, 160) : '',
    badge: typeof body.badge === 'string' ? body.badge.trim().slice(0, 50) : '',
    description: typeof body.description === 'string' ? body.description.trim().slice(0, 1500) : '',
    sizes,
    colors: colors.map(color => ({ name: color.name.trim().slice(0, 60), hex: color.hex.trim().toLowerCase() }))
  };
}

const PAYMENT_COUPONS = Object.freeze({
  KTIMES10: { type: 'percent', value: 10 },
  KTIMES20: { type: 'percent', value: 20 },
  FLASH50: { type: 'fixed', value: 50 }
});

function normalizePaymentItems(items) {
  return items.map(item => ({
    id: Number(item.id),
    name: String(item.name || ''),
    quantity: Number(item.quantity),
    unit_amount: Number(item.unit_amount),
    size: String(item.size || ''),
    color: String(item.color || '')
  }));
}

function createPaymentSignature(secret, { orderId, email, amount, currency, subtotal, discount, delivery, coupon, items }) {
  const signedPayload = JSON.stringify({
    orderId,
    email: String(email).trim().toLowerCase(),
    amount: Number(amount),
    currency,
    subtotal: Number(subtotal),
    discount: Number(discount),
    delivery: Number(delivery),
    coupon: coupon || null,
    items: normalizePaymentItems(items)
  });
  return crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
}

function paymentSignatureMatches(secret, metadata, amount, currency) {
  if (!metadata || !Array.isArray(metadata.items) || !metadata.items.length ||
    typeof metadata.checkout_signature !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(metadata.checkout_signature)) {
    return false;
  }
  const expected = createPaymentSignature(secret, {
    orderId: metadata.order_id,
    email: metadata.checkout_email,
    amount,
    currency,
    subtotal: metadata.subtotal,
    discount: metadata.discount,
    delivery: metadata.delivery,
    coupon: metadata.coupon,
    items: metadata.items
  });
  const expectedBuffer = Buffer.from(expected, 'hex');
  const actualBuffer = Buffer.from(metadata.checkout_signature, 'hex');
  return actualBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function createMoolreReference(secret, amount) {
  const orderId = crypto.randomBytes(12).toString('hex');
  const amountBase36 = amount.toString(36);
  const signature = crypto.createHmac('sha256', secret)
    .update(`${orderId}.${amount}`)
    .digest('hex');
  return `${orderId}.${amountBase36}.${signature}`;
}

function parseMoolreReference(reference, secret) {
  if (typeof reference !== 'string') return null;
  const match = reference.match(/^([a-f0-9]{24})\.([0-9a-z]+)\.([a-f0-9]{64})$/i);
  if (!match) return null;
  const amount = Number.parseInt(match[2], 36);
  if (!Number.isSafeInteger(amount) || amount < 100) return null;
  const expected = crypto.createHmac('sha256', secret)
    .update(`${match[1]}.${amount}`)
    .digest();
  const actual = Buffer.from(match[3], 'hex');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  return { orderId: match[1], amount };
}

function ghsAmountToMinorUnits(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const amount = String(value).trim();
  const match = amount.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const minor = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0') || 0);
  return Number.isSafeInteger(minor) ? minor : null;
}

function verifyMoolreCallbackSignature(rawBody, signatureHeader, secret) {
  if (!Buffer.isBuffer(rawBody) || typeof signatureHeader !== 'string') return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map(part => part.trim().split('=', 2))
  );
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!/^\d+$/.test(timestamp || '') || !/^[a-f0-9]{64}$/i.test(signature || '')) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  const actual = Buffer.from(signature, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function quoteCheckout(items, couponInput) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    return { error: 'Your cart must contain between 1 and 50 items.' };
  }

  const catalog = loadProducts();
  const quantitiesByProduct = new Map();
  const normalizedItems = [];
  let subtotal = 0;

  for (const item of items) {
    const id = Number(item && item.id);
    const quantity = Number(item && item.quantity);
    if (!Number.isSafeInteger(id) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50) {
      return { error: 'One or more cart items are invalid. Please refresh your cart and try again.' };
    }

    const product = catalog.find(entry => Number(entry.id) === id);
    if (!product || !Number.isFinite(Number(product.price)) || Number(product.price) <= 0) {
      return { error: 'A product in your cart is no longer available. Please refresh your cart.' };
    }

    const totalQuantity = (quantitiesByProduct.get(id) || 0) + quantity;
    if (Number.isFinite(Number(product.stock)) && totalQuantity > Number(product.stock)) {
      return { error: `${product.name} does not have enough stock for this quantity.` };
    }
    quantitiesByProduct.set(id, totalQuantity);

    const unitAmount = Math.round(Number(product.price) * 100);
    subtotal += unitAmount * quantity;
    normalizedItems.push({
      id: Number(product.id),
      name: String(product.name),
      quantity,
      unit_amount: unitAmount,
      size: typeof item.size === 'string' ? item.size.trim().slice(0, 40) : '',
      color: typeof item.color === 'string' ? item.color.trim().slice(0, 40) : ''
    });
  }

  if (!Number.isSafeInteger(subtotal)) {
    return { error: 'The cart total is invalid. Please contact the store.' };
  }

  const coupon = typeof couponInput === 'string' ? couponInput.trim().toUpperCase() : '';
  if (couponInput && !coupon) return { error: 'The discount code is invalid.' };
  if (coupon && !PAYMENT_COUPONS[coupon]) return { error: 'This discount code is not valid for online checkout.' };

  let discount = 0;
  if (coupon) {
    const rule = PAYMENT_COUPONS[coupon];
    discount = rule.type === 'percent'
      ? Math.round(subtotal * rule.value / 100)
      : Math.min(subtotal, rule.value * 100);
  }

  const delivery = 0;
  const amount = subtotal - discount;
  if (!Number.isSafeInteger(amount) || amount < 100) {
    return { error: 'The payable amount must be at least GH₵ 1.00.' };
  }

  return {
    amount,
    subtotal,
    discount,
    delivery,
    coupon: coupon || null,
    items: normalizedItems
  };
}

// -------------------------------------------------------------
// 1. HEALTH CHECK & ROOT ROUTE
// -------------------------------------------------------------
app.get('/', (req, res) => {
  if (req.accepts('html')) {
    return res.sendFile(path.join(frontendDir, 'index.html'));
  }
  res.json({
    status: 'online',
    store: 'KTIMES COLLECTIONS API',
    version: '1.0.0',
    description: 'High-fashion streetwear e-commerce backend for Accra & international drops',
    endpoints: {
      products: 'GET /api/products',
      singleProduct: 'GET /api/products/:id',
      categories: 'GET /api/categories',
      newsletter: 'POST /api/newsletter',
      orders: 'POST /api/orders'
    }
  });
});

// -------------------------------------------------------------
// 2. GET /api/products (With search, filter, and sort support)
// -------------------------------------------------------------
app.get('/api/products', (req, res) => {
  try {
    let products = loadProducts();
    const { category, sub, search, q, sort, limit } = req.query;

    // Filter by Category
    if (category && category !== 'all') {
      products = products.filter(p => p.category.toLowerCase() === category.toLowerCase());
    }

    // Filter by Sub-department (tops, pants, dresses, shoes, accessories)
    if (sub && sub !== 'all') {
      products = products.filter(p => p.sub && p.sub.toLowerCase() === sub.toLowerCase());
    }

    // Keyword Search (searches name, description, and category)
    const searchQuery = (search || q || '').trim().toLowerCase();
    if (searchQuery) {
      products = products.filter(p => 
        p.name.toLowerCase().includes(searchQuery) ||
        (p.description && p.description.toLowerCase().includes(searchQuery)) ||
        p.category.toLowerCase().includes(searchQuery)
      );
    }

    // Sorting
    if (sort === 'price-low' || sort === 'price-asc') {
      products.sort((a, b) => a.price - b.price);
    } else if (sort === 'price-high' || sort === 'price-desc') {
      products.sort((a, b) => b.price - a.price);
    } else if (sort === 'newest') {
      products.sort((a, b) => b.id - a.id);
    }

    // Pagination / Limit
    if (limit && !isNaN(parseInt(limit, 10))) {
      products = products.slice(0, parseInt(limit, 10));
    }

    res.json({
      success: true,
      count: products.length,
      data: products
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ success: false, message: 'Server error retrieving products' });
  }
});

// -------------------------------------------------------------
// 3. GET /api/products/:id (Single product by ID)
// -------------------------------------------------------------
app.get('/api/products/:id', (req, res) => {
  try {
    const products = loadProducts();
    const id = parseInt(req.params.id, 10);
    const product = products.find(p => p.id === id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Product with ID ${req.params.id} not found`
      });
    }

    res.json({
      success: true,
      data: product
    });
  } catch (error) {
    console.error(`Error fetching product ${req.params.id}:`, error);
    res.status(500).json({ success: false, message: 'Server error retrieving product' });
  }
});

// -------------------------------------------------------------
// 4. GET /api/categories (List all categories with product counts)
// -------------------------------------------------------------
app.get('/api/categories', (req, res) => {
  try {
    const products = loadProducts();
    const taxonomy = loadTaxonomy();
    const categories = taxonomy.categories.map(category => {
      const categoryProducts = products.filter(product => slugifyName(product.category) === category.slug);
      return {
        ...category,
        count: categoryProducts.length,
        subcategories: category.subcategories.map(subcategory => ({
          ...subcategory,
          count: categoryProducts.filter(product => slugifyName(product.sub) === subcategory.slug).length
        }))
      };
    });

    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error retrieving categories' });
  }
});

// -------------------------------------------------------------
// 5. POST /api/newsletter (Subscribe to updates & 20% voucher)
// -------------------------------------------------------------
app.post('/api/newsletter', (req, res) => {
  const { contact } = req.body;
  if (!contact || !contact.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Phone number or email is required'
    });
  }

  // Generate welcome coupon
  res.status(201).json({
    success: true,
    message: 'Welcome to KTIMES VIP! Your 20% discount code is active.',
    coupon: 'KTIMES20',
    contact: contact.trim()
  });
});

// -------------------------------------------------------------
// 6. POST /api/orders (Submit checkout order / reserve items)
// -------------------------------------------------------------
app.post('/api/orders', (req, res) => {
  try {
    const { items, customer, paymentMethod, coupon } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Order must contain at least one item'
      });
    }

    const orderId = 'KT-' + Math.floor(100000 + Math.random() * 900000);
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const delivery = 'Arranged and paid directly between customer and courier';
    const total = subtotal;

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      data: {
        orderId,
        itemsCount: items.length,
        subtotal: `GH₵ ${subtotal.toFixed(2)}`,
        delivery,
        total: `GH₵ ${total.toFixed(2)}`,
        status: 'Pending Dispatch / Payment Confirmation',
        whatsappSupport: 'https://wa.me/233557584205'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to process order' });
  }
});

// -------------------------------------------------------------
// 7. AUTH — passwordless email codes
// -------------------------------------------------------------
const JWT_SECRET = process.env.JWT_SECRET ||
  (process.env.NODE_ENV === 'production' ? '' : 'ktimes-local-dev-secret');
if (!JWT_SECRET) throw new Error('Set JWT_SECRET before starting the API in production.');
const OTP_HASH_SECRET = process.env.OTP_HASH_SECRET || JWT_SECRET;
const OTP_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60;
const SESSION_COOKIE = 'ktimes_session';
const otpStore = new Map();
const emailRateLimits = new Map();
const ipRateLimits = new Map();
const adminRateLimits = new Map();
const usersFile = path.join(__dirname, 'users.json');
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpPassword = process.env.SMTP_HOST === 'smtp.gmail.com'
  ? (process.env.SMTP_PASS || '').replace(/\s/g, '')
  : process.env.SMTP_PASS;
const emailTransport = process.env.SMTP_HOST && process.env.SMTP_USER &&
  process.env.SMTP_PASS && process.env.SMTP_FROM
  ? nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: smtpPort,
    secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user: process.env.SMTP_USER, pass: smtpPassword }
  })
  : null;

function readUsers() {
  try {
    if (fs.existsSync(usersFile)) return JSON.parse(fs.readFileSync(usersFile, 'utf8'));
  } catch (err) {
    console.error('Could not read users.json:', err.message);
  }
  return [];
}

function writeUsers(users) {
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2));
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function hashOtp(email, code) {
  return crypto.createHmac('sha256', OTP_HASH_SECRET).update(`${email}:${code}`).digest();
}

function takeRateLimit(map, key, limit, windowMs) {
  const now = Date.now();
  let record = map.get(key);
  if (!record || record.resetAt <= now) {
    record = { count: 0, resetAt: now + windowMs };
    map.set(key, record);
  }
  if (record.count >= limit) {
    return Math.max(1, Math.ceil((record.resetAt - now) / 1000));
  }
  record.count += 1;
  return 0;
}

function clearExpiredRateLimits(map) {
  if (map.size < 1000) return;
  const now = Date.now();
  for (const [key, record] of map) {
    if (record.resetAt <= now) map.delete(key);
  }
}

async function sendLoginCode(email, code) {
  if (!emailTransport) {
    const error = new Error('Email delivery is not configured. Set the SMTP variables in backend/.env.');
    error.code = 'EMAIL_DELIVERY_NOT_CONFIGURED';
    throw error;
  }
  await emailTransport.sendMail({
    from: `"KTIMES COLLECTION" <${process.env.SMTP_FROM}>`,
    to: email,
    subject: 'Your KTIMES COLLECTION sign-in code',
    text: `Your KTIMES COLLECTION sign-in code is ${code}. It expires in 5 minutes. If you did not request this code, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:28px;color:#111">
      <h1 style="font-size:22px;letter-spacing:1px">KTIMES COLLECTION</h1>
      <p>Use this secure code to sign in:</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p>
      <p>This code expires in 5 minutes. If you did not request it, you can ignore this email.</p>
    </div>`
  });
}

app.locals.sendLoginCode = sendLoginCode;
app.locals.readAuthUsers = readUsers;
app.locals.writeAuthUsers = writeUsers;

function sendSessionCookie(res, token) {
  const flags = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (process.env.NODE_ENV === 'production') flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
}

function clearSessionCookie(res) {
  const flags = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (process.env.NODE_ENV === 'production') flags.push('Secure');
  res.setHeader('Set-Cookie', flags.join('; '));
}

function getSessionUser(req) {
  const cookie = String(req.headers.cookie || '').split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return null;
  try {
    const token = decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1));
    const payload = jwt.verify(token, JWT_SECRET);
    const user = app.locals.readAuthUsers().find(customer => customer.id === payload.sub);
    return user ? {
      id: user.id,
      email: user.email || user.contact,
      name: user.name || ''
    } : null;
  } catch (error) {
    if (error.name !== 'JsonWebTokenError' && error.name !== 'TokenExpiredError' &&
      error.name !== 'NotBeforeError' && error.name !== 'URIError') {
      throw error;
    }
    return null;
  }
}

function inputError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function requireAdmin(req, res, next) {
  const authorization = String(req.headers.authorization || '');
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return res.status(401).json({ success: false, message: 'Admin sign-in is required.' });
  try {
    const payload = jwt.verify(match[1], JWT_SECRET);
    if (payload.role !== 'admin' || payload.sub !== 'ktimes-admin') {
      return res.status(401).json({ success: false, message: 'Admin sign-in is required.' });
    }
    req.admin = { id: payload.sub };
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') {
      return res.status(401).json({ success: false, message: 'Your admin session is invalid or expired.' });
    }
    return next(error);
  }
}

function getManagedName(value, label) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 60) throw inputError(`${label} must be between 1 and 60 characters.`);
  const slug = slugifyName(name);
  if (!slug) throw inputError(`Enter a valid ${label.toLowerCase()}.`);
  return { slug, name };
}

app.post('/api/admin/login', (req, res) => {
  clearExpiredRateLimits(adminRateLimits);
  const retryAfter = takeRateLimit(adminRateLimits, req.ip, 8, 15 * 60 * 1000);
  if (retryAfter) {
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({ success: false, message: 'Too many sign-in attempts. Try again later.' });
  }

  const configuredPassword = String(process.env.ADMIN_PASSWORD || '');
  if (configuredPassword.length < 12) {
    return res.status(503).json({
      success: false,
      message: 'Admin access is not configured. Set a 12+ character ADMIN_PASSWORD in backend/.env.'
    });
  }
  const suppliedPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const expected = Buffer.from(configuredPassword);
  const supplied = Buffer.from(suppliedPassword);
  const matches = expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
  if (!matches) return res.status(401).json({ success: false, message: 'The admin password is incorrect.' });

  adminRateLimits.delete(req.ip);
  const token = jwt.sign({ sub: 'ktimes-admin', role: 'admin' }, JWT_SECRET, { expiresIn: '4h' });
  return res.json({ success: true, token, expiresIn: 4 * 60 * 60 });
});

app.get('/api/admin/session', requireAdmin, (req, res) => {
  res.json({ success: true, user: { id: req.admin.id, role: 'admin' } });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  res.json({ success: true });
});

app.get('/api/admin/categories', requireAdmin, (req, res) => {
  try {
    const taxonomy = loadTaxonomy();
    res.json({ success: true, data: taxonomy.categories, types: taxonomy.types });
  } catch (error) {
    console.error('Could not load category management data:', error);
    res.status(500).json({ success: false, message: 'Could not load category management data.' });
  }
});

app.post('/api/admin/categories', requireAdmin, (req, res) => {
  try {
    const category = getManagedName(req.body && req.body.name, 'Category name');
    const taxonomy = loadTaxonomy();
    if (taxonomy.categories.some(entry => entry.slug === category.slug)) {
      return res.status(409).json({ success: false, message: 'That category already exists.' });
    }
    const created = { ...category, subcategories: [] };
    taxonomy.categories.push(created);
    saveTaxonomy(taxonomy);
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    console.error('Could not create category:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not save the category.'
    });
  }
});

app.delete('/api/admin/categories/:categorySlug', requireAdmin, (req, res) => {
  try {
    const taxonomy = loadTaxonomy();
    const categoryIndex = taxonomy.categories.findIndex(entry => entry.slug === req.params.categorySlug);
    if (categoryIndex < 0) return res.status(404).json({ success: false, message: 'Category not found.' });
    const products = loadProducts();
    const usedCount = products.filter(product => slugifyName(product.category) === req.params.categorySlug).length;
    if (usedCount) {
      return res.status(409).json({
        success: false,
        message: `This category is used by ${usedCount} product${usedCount === 1 ? '' : 's'}. Move or delete those products first.`
      });
    }
    const [deleted] = taxonomy.categories.splice(categoryIndex, 1);
    saveTaxonomy(taxonomy);
    return res.json({ success: true, data: deleted });
  } catch (error) {
    console.error('Could not delete category:', error);
    return res.status(500).json({ success: false, message: 'Could not delete the category.' });
  }
});

app.post('/api/admin/categories/:categorySlug/subcategories', requireAdmin, (req, res) => {
  try {
    const subcategory = getManagedName(req.body && req.body.name, 'Subcategory name');
    const taxonomy = loadTaxonomy();
    const category = taxonomy.categories.find(entry => entry.slug === req.params.categorySlug);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
    if (category.subcategories.some(entry => entry.slug === subcategory.slug)) {
      return res.status(409).json({ success: false, message: 'That subcategory already exists in this category.' });
    }
    category.subcategories.push(subcategory);
    saveTaxonomy(taxonomy);
    return res.status(201).json({ success: true, data: subcategory });
  } catch (error) {
    console.error('Could not create subcategory:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not save the subcategory.'
    });
  }
});

app.delete('/api/admin/categories/:categorySlug/subcategories/:subcategorySlug', requireAdmin, (req, res) => {
  try {
    const taxonomy = loadTaxonomy();
    const category = taxonomy.categories.find(entry => entry.slug === req.params.categorySlug);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
    const subcategoryIndex = category.subcategories.findIndex(entry => entry.slug === req.params.subcategorySlug);
    if (subcategoryIndex < 0) return res.status(404).json({ success: false, message: 'Subcategory not found.' });
    const usedCount = loadProducts().filter(product =>
      slugifyName(product.category) === req.params.categorySlug &&
      slugifyName(product.sub) === req.params.subcategorySlug
    ).length;
    if (usedCount) {
      return res.status(409).json({
        success: false,
        message: `This subcategory is used by ${usedCount} product${usedCount === 1 ? '' : 's'}. Move or delete those products first.`
      });
    }
    const [deleted] = category.subcategories.splice(subcategoryIndex, 1);
    saveTaxonomy(taxonomy);
    return res.json({ success: true, data: deleted });
  } catch (error) {
    console.error('Could not delete subcategory:', error);
    return res.status(500).json({ success: false, message: 'Could not delete the subcategory.' });
  }
});

app.post('/api/admin/product-types', requireAdmin, (req, res) => {
  try {
    const type = getManagedName(req.body && req.body.name, 'Product kind');
    const taxonomy = loadTaxonomy();
    if (taxonomy.types.some(entry => entry.slug === type.slug)) {
      return res.status(409).json({ success: false, message: 'That product kind already exists.' });
    }
    taxonomy.types.push(type);
    saveTaxonomy(taxonomy);
    return res.status(201).json({ success: true, data: type });
  } catch (error) {
    console.error('Could not create product kind:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not save the product kind.'
    });
  }
});

app.delete('/api/admin/product-types/:typeSlug', requireAdmin, (req, res) => {
  try {
    const taxonomy = loadTaxonomy();
    const typeIndex = taxonomy.types.findIndex(entry => entry.slug === req.params.typeSlug);
    if (typeIndex < 0) return res.status(404).json({ success: false, message: 'Product kind not found.' });
    const usedCount = loadProducts().filter(product => slugifyName(product.type) === req.params.typeSlug).length;
    if (usedCount) {
      return res.status(409).json({
        success: false,
        message: `This product kind is used by ${usedCount} product${usedCount === 1 ? '' : 's'}. Move or delete those products first.`
      });
    }
    const [deleted] = taxonomy.types.splice(typeIndex, 1);
    saveTaxonomy(taxonomy);
    return res.json({ success: true, data: deleted });
  } catch (error) {
    console.error('Could not delete product kind:', error);
    return res.status(500).json({ success: false, message: 'Could not delete the product kind.' });
  }
});

app.get('/api/admin/products', requireAdmin, (req, res) => {
  try {
    const products = loadProducts();
    res.json({ success: true, count: products.length, data: products });
  } catch (error) {
    console.error('Could not load admin products:', error);
    res.status(500).json({ success: false, message: 'Could not load products.' });
  }
});

app.post('/api/admin/products', requireAdmin, (req, res) => {
  let newImage = '';
  try {
    const taxonomy = loadTaxonomy();
    const details = validateProduct(req.body || {}, taxonomy);
    newImage = saveProductImage(req.body && req.body.imageData, req);
    const products = loadProducts();
    const id = products.reduce((maximum, product) => Math.max(maximum, Number(product.id) || 0), 0) + 1;
    const product = { id, ...details, image: newImage };
    products.unshift(product);
    saveProducts(products);
    return res.status(201).json({ success: true, data: product });
  } catch (error) {
    if (newImage) removeUploadedImageIfUnused(newImage, []);
    if (!error.status) console.error('Could not create product:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not save the product.'
    });
  }
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  let newImage = '';
  try {
    const products = loadProducts();
    const productIndex = products.findIndex(product => String(product.id) === req.params.id);
    if (productIndex < 0) return res.status(404).json({ success: false, message: 'Product not found.' });
    const taxonomy = loadTaxonomy();
    const details = validateProduct(req.body || {}, taxonomy);
    if (req.body && req.body.imageData) newImage = saveProductImage(req.body.imageData, req);
    const previous = products[productIndex];
    const updated = { ...previous, ...details, id: previous.id, image: newImage || previous.image };
    products[productIndex] = updated;
    saveProducts(products);
    if (newImage && previous.image) removeUploadedImageIfUnused(previous.image, products);
    return res.json({ success: true, data: updated });
  } catch (error) {
    if (newImage) removeUploadedImageIfUnused(newImage, []);
    if (!error.status) console.error('Could not update product:', error);
    return res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not update the product.'
    });
  }
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  try {
    const products = loadProducts();
    const productIndex = products.findIndex(product => String(product.id) === req.params.id);
    if (productIndex < 0) return res.status(404).json({ success: false, message: 'Product not found.' });
    const [deleted] = products.splice(productIndex, 1);
    saveProducts(products);
    if (deleted.image) removeUploadedImageIfUnused(deleted.image, products);
    return res.json({ success: true, data: deleted });
  } catch (error) {
    console.error('Could not delete product:', error);
    return res.status(500).json({ success: false, message: 'Could not delete the product.' });
  }
});

app.post('/api/auth/otp/request', async (req, res) => {
  const email = normalizeEmail(req.body && req.body.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }
  if (!emailTransport && app.locals.sendLoginCode === sendLoginCode) {
    return res.status(503).json({
      success: false,
      message: 'Email sign-in is not ready yet. The store email service needs to be configured.'
    });
  }

  clearExpiredRateLimits(emailRateLimits);
  clearExpiredRateLimits(ipRateLimits);
  const emailRetry = takeRateLimit(emailRateLimits, email, 5, 15 * 60 * 1000);
  const ipRetry = takeRateLimit(ipRateLimits, req.ip, 20, 60 * 60 * 1000);
  const retryAfter = Math.max(emailRetry, ipRetry);
  if (retryAfter) {
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({
      success: false,
      message: 'Too many code requests. Please wait before trying again.',
      retryAfterSeconds: retryAfter
    });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  try {
    await app.locals.sendLoginCode(email, code);
    otpStore.set(email, {
      codeHash: hashOtp(email, code),
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0
    });
    return res.json({
      success: true,
      message: 'Your KTIMES COLLECTION code has been sent.',
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendAfterSeconds: 60
    });
  } catch (error) {
    console.error('Could not send customer sign-in email:', error.message);
    if (error.code === 'EMAIL_DELIVERY_NOT_CONFIGURED') {
      return res.status(503).json({
        success: false,
        message: 'Email sign-in is not ready yet. The store email service needs to be configured.'
      });
    }
    return res.status(502).json({
      success: false,
      message: 'We could not send your sign-in code. Please try again shortly.'
    });
  }
});

app.post('/api/auth/otp/verify', (req, res) => {
  const email = normalizeEmail(req.body && req.body.email);
  const code = String(req.body && req.body.code || '').trim();
  const rawName = req.body && req.body.name;
  if (rawName != null && typeof rawName !== 'string') {
    return res.status(400).json({ success: false, message: 'Enter a valid name.' });
  }
  const name = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ success: false, message: 'Enter the email and 6-digit code.' });
  }
  if (name.length > 80) {
    return res.status(400).json({ success: false, message: 'Your name must be 80 characters or fewer.' });
  }

  const record = otpStore.get(email);
  if (!record || record.expiresAt <= Date.now()) {
    otpStore.delete(email);
    return res.status(400).json({ success: false, message: 'That code has expired. Request a new one.' });
  }

  const candidateHash = hashOtp(email, code);
  if (!crypto.timingSafeEqual(candidateHash, record.codeHash)) {
    record.attempts += 1;
    if (record.attempts >= 5) otpStore.delete(email);
    return res.status(400).json({
      success: false,
      message: record.attempts >= 5
        ? 'Too many incorrect attempts. Request a new code.'
        : 'That code is not correct. Please try again.'
    });
  }

  otpStore.delete(email);
  const users = app.locals.readAuthUsers();
  let user = users.find(customer => normalizeEmail(customer.email || customer.contact) === email);
  let userChanged = false;
  if (!user) {
    user = {
      id: 'usr_' + crypto.randomBytes(6).toString('hex'),
      email,
      contact: email,
      ...(name ? { name } : {}),
      createdAt: new Date().toISOString()
    };
    users.push(user);
    userChanged = true;
  } else {
    if (!user.email) {
      user.email = email;
      userChanged = true;
    }
    if (name && user.name !== name) {
      user.name = name;
      userChanged = true;
    }
  }
  if (userChanged) {
    app.locals.writeAuthUsers(users);
  }

  const token = jwt.sign({ sub: user.id, email }, JWT_SECRET, { expiresIn: SESSION_TTL_SECONDS });
  sendSessionCookie(res, token);
  return res.json({
    success: true,
    user: { id: user.id, email, name: user.name || '' },
    message: 'You are signed in to KTIMES COLLECTION.'
  });
});

app.post('/api/auth/profile', (req, res) => {
  const sessionUser = getSessionUser(req);
  if (!sessionUser) {
    return res.status(401).json({ success: false, message: 'Sign in to update your account.' });
  }

  const rawName = req.body && req.body.name;
  if (typeof rawName !== 'string') {
    return res.status(400).json({ success: false, message: 'Enter a valid name.' });
  }
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80) {
    return res.status(400).json({ success: false, message: 'Your name must be between 1 and 80 characters.' });
  }

  const users = app.locals.readAuthUsers();
  const user = users.find(customer => customer.id === sessionUser.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'Your account could not be found.' });
  }

  user.name = name;
  app.locals.writeAuthUsers(users);
  return res.json({
    success: true,
    user: { id: user.id, email: user.email || user.contact, name }
  });
});

app.get('/api/auth/session', (req, res) => {
  const user = getSessionUser(req);
  if (!user) clearSessionCookie(res);
  return res.json({ success: true, user });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res);
  return res.json({ success: true });
});

// -------------------------------------------------------------
// 8. PAYSTACK — Mobile Money
// -------------------------------------------------------------

app.get('/api/payments/config', (req, res) => {
  res.json({
    success: true,
    currency: 'GHS',
    publicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
    channels: ['mobile_money'],
    ready: Boolean(process.env.PAYSTACK_SECRET_KEY),
    providers: {
      paystack: { ready: Boolean(process.env.PAYSTACK_SECRET_KEY) }
    }
  });
});

app.post('/api/payments/initialize', async (req, res) => {
  try {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) {
      return res.status(503).json({
        success: false,
        message: 'Paystack payments are not configured yet. Please contact the store.'
      });
    }

    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const { channel, items, coupon } = req.body;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'A valid email is required for the Paystack receipt.' });
    }
    if (channel !== 'mobile_money') {
      return res.status(400).json({ success: false, message: 'Only Mobile Money payments are supported.' });
    }

    const quote = quoteCheckout(items, coupon);
    if (quote.error) return res.status(400).json({ success: false, message: quote.error });

    const configuredCallback = typeof process.env.PAYSTACK_CALLBACK_URL === 'string'
      ? process.env.PAYSTACK_CALLBACK_URL.trim()
      : '';
    const origin = req.get('origin');
    let callbackUrl = configuredCallback;
    if (!callbackUrl && origin && allowedOrigins.includes(origin)) {
      callbackUrl = new URL('/', origin).toString();
    }
    if (!callbackUrl) {
      return res.status(503).json({
        success: false,
        message: 'The payment return URL is not configured for this storefront.'
      });
    }
    let parsedCallback;
    try {
      parsedCallback = new URL(callbackUrl);
    } catch (error) {
      return res.status(503).json({ success: false, message: 'The payment return URL is invalid.' });
    }
    if ((parsedCallback.protocol !== 'https:' && process.env.NODE_ENV === 'production') ||
      (parsedCallback.protocol !== 'https:' && parsedCallback.protocol !== 'http:')) {
      return res.status(503).json({ success: false, message: 'The payment return URL must use HTTPS in production.' });
    }

    const orderId = crypto.randomBytes(16).toString('hex');
    const metadata = {
      store: 'KTIMES_COLLECTIONS',
      order_id: orderId,
      checkout_email: email,
      subtotal: quote.subtotal,
      discount: quote.discount,
      delivery: quote.delivery,
      coupon: quote.coupon,
      items: quote.items
    };
    metadata.checkout_signature = createPaymentSignature(secret, {
      orderId,
      email,
      amount: quote.amount,
      currency: 'GHS',
      subtotal: quote.subtotal,
      discount: quote.discount,
      delivery: quote.delivery,
      coupon: quote.coupon,
      items: quote.items
    });

    const paystackFetch = app.locals.paystackFetch || globalThis.fetch;
    if (typeof paystackFetch !== 'function') throw new Error('Fetch is unavailable in this Node runtime.');
    const paystackRes = await paystackFetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email,
        amount: quote.amount,
        currency: 'GHS',
        channels: [channel],
        callback_url: parsedCallback.toString(),
        metadata
      })
    });

    const data = await paystackRes.json();
    if (!paystackRes.ok || !data.status || !data.data ||
      typeof data.data.authorization_url !== 'string' ||
      typeof data.data.reference !== 'string') {
      return res.status(400).json({ success: false, message: data.message || 'Paystack could not start this payment.' });
    }

    res.json({
      success: true,
      authorization_url: data.data.authorization_url,
      reference: data.data.reference,
      orderId,
      amount: quote.amount / 100,
      currency: 'GHS'
    });
  } catch (err) {
    console.error('Paystack initialize failed:', err.message);
    res.status(500).json({ success: false, message: 'Could not reach Paystack.' });
  }
});

app.get('/api/payments/verify/:reference', async (req, res) => {
  try {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return res.status(503).json({ success: false, message: 'Paystack secret key is not configured.' });

    const reference = req.params.reference.trim();
    if (!/^[A-Za-z0-9._-]{8,100}$/.test(reference)) {
      return res.status(400).json({ success: false, message: 'The Paystack reference is invalid.' });
    }

    const paystackFetch = app.locals.paystackFetch || globalThis.fetch;
    if (typeof paystackFetch !== 'function') throw new Error('Fetch is unavailable in this Node runtime.');
    const paystackRes = await paystackFetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` }
    });
    const data = await paystackRes.json();
    if (!paystackRes.ok || !data.status || !data.data) {
      return res.status(400).json({ success: false, message: data.message || 'Verification failed.' });
    }

    const transaction = data.data;
    if (transaction.reference !== reference) {
      return res.status(400).json({ success: false, message: 'The Paystack reference did not match.' });
    }
    if (transaction.status !== 'success') {
      return res.json({
        success: false,
        status: transaction.status,
        reference: transaction.reference,
        message: 'Payment was not completed.'
      });
    }

    const metadata = transaction.metadata || {};
    const email = typeof metadata.checkout_email === 'string' ? metadata.checkout_email.trim().toLowerCase() : '';
    const customerEmail = transaction.customer && typeof transaction.customer.email === 'string'
      ? transaction.customer.email.trim().toLowerCase()
      : '';
    if (metadata.store !== 'KTIMES_COLLECTIONS' ||
      !/^[a-f0-9]{32}$/i.test(metadata.order_id || '') ||
      !Number.isSafeInteger(Number(transaction.amount)) ||
      transaction.currency !== 'GHS' ||
      transaction.channel !== 'mobile_money' ||
      !email ||
      (customerEmail && customerEmail !== email) ||
      !paymentSignatureMatches(secret, metadata, transaction.amount, transaction.currency)) {
      return res.status(409).json({
        success: false,
        message: 'The payment could not be matched to this checkout. Contact the store before trying again.'
      });
    }

    res.json({
      success: true,
      status: transaction.status,
      reference: transaction.reference,
      orderId: metadata.order_id,
      amount: Number(transaction.amount) / 100,
      currency: transaction.currency,
      channel: transaction.channel,
      items: normalizePaymentItems(metadata.items),
      message: 'Payment confirmed.'
    });
  } catch (err) {
    console.error('Paystack verification failed:', err.message);
    res.status(500).json({ success: false, message: 'Could not verify payment.' });
  }
});

app.post('/api/payments/moolre/initialize', async (req, res) => {
  try {
    const apiUser = process.env.MOOLRE_API_USER;
    const publicKey = process.env.MOOLRE_API_PUBLIC_KEY;
    const accountNumber = process.env.MOOLRE_ACCOUNT_NUMBER;
    const businessEmail = typeof process.env.MOOLRE_BUSINESS_EMAIL === 'string'
      ? process.env.MOOLRE_BUSINESS_EMAIL.trim()
      : '';
    const walletSecret = process.env.MOOLRE_WALLET_SECRET;
    const baseUrl = (process.env.MOOLRE_API_BASE_URL || 'https://sandbox.moolre.com').replace(/\/+$/, '');
    if (!apiUser || !publicKey || !accountNumber || !walletSecret ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail) ||
      !['https://sandbox.moolre.com', 'https://api.moolre.com'].includes(baseUrl)) {
      return res.status(503).json({
        success: false,
        message: 'Moolre checkout is not configured. Set its sandbox credentials in backend/.env.'
      });
    }

    const quote = quoteCheckout(req.body.items, req.body.coupon);
    if (quote.error) return res.status(400).json({ success: false, message: quote.error });
    const externalref = createMoolreReference(walletSecret, quote.amount);
    const origin = req.get('origin');
    let redirectUrl = '';
    if (origin && allowedOrigins.includes(origin)) {
      const redirect = new URL('/', origin);
      redirect.searchParams.set('moolre_reference', externalref);
      redirectUrl = redirect.toString();
    } else if (process.env.MOOLRE_REDIRECT_URL) {
      try {
        const redirect = new URL(process.env.MOOLRE_REDIRECT_URL);
        if ((process.env.NODE_ENV === 'production' && redirect.protocol !== 'https:') ||
          !['https:', 'http:'].includes(redirect.protocol)) {
          return res.status(503).json({
            success: false,
            message: 'The Moolre return URL must use HTTPS in production.'
          });
        }
        redirect.searchParams.set('moolre_reference', externalref);
        redirectUrl = redirect.toString();
      } catch (error) {
        return res.status(503).json({ success: false, message: 'The Moolre return URL is invalid.' });
      }
    }
    if (!redirectUrl) {
      return res.status(503).json({
        success: false,
        message: 'The Moolre return URL is not configured for this storefront.'
      });
    }

    const callbackUrl = typeof process.env.MOOLRE_CALLBACK_URL === 'string'
      ? process.env.MOOLRE_CALLBACK_URL.trim()
      : '';
    if (callbackUrl) {
      let callback;
      try {
        callback = new URL(callbackUrl);
      } catch (error) {
        return res.status(503).json({ success: false, message: 'The Moolre callback URL is invalid.' });
      }
      if (callback.protocol !== 'https:') {
        return res.status(503).json({
          success: false,
          message: 'The Moolre callback URL must use HTTPS.'
        });
      }
    }

    const payload = {
      type: 1,
      amount: (quote.amount / 100).toFixed(2),
      currency: 'GHS',
      accountnumber: accountNumber,
      email: businessEmail,
      externalref,
      reusable: '0',
      redirect: redirectUrl
    };
    if (callbackUrl) payload.callback = callbackUrl;

    const moolreFetch = app.locals.moolreFetch || globalThis.fetch;
    if (typeof moolreFetch !== 'function') throw new Error('Fetch is unavailable in this Node runtime.');
    const moolreRes = await moolreFetch(`${baseUrl}/embed/link`, {
      method: 'POST',
      headers: {
        'X-API-USER': apiUser,
        'X-API-PUBKEY': publicKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await moolreRes.json();
    const checkoutUrl = data && data.data && data.data.authorization_url;
    let parsedCheckoutUrl;
    try {
      parsedCheckoutUrl = new URL(checkoutUrl);
    } catch (error) {
      parsedCheckoutUrl = null;
    }
    if (!moolreRes.ok || Number(data.status) !== 1 ||
      !parsedCheckoutUrl || parsedCheckoutUrl.protocol !== 'https:' ||
      parsedCheckoutUrl.hostname !== 'pos.moolre.com') {
      return res.status(400).json({
        success: false,
        message: data.message || 'Moolre could not start this payment.'
      });
    }

    res.json({
      success: true,
      authorization_url: parsedCheckoutUrl.toString(),
      reference: externalref,
      provider_reference: typeof data.data.reference === 'string' ? data.data.reference : '',
      amount: quote.amount / 100,
      currency: 'GHS'
    });
  } catch (err) {
    console.error('Moolre initialize failed:', err.message);
    res.status(500).json({ success: false, message: 'Could not reach Moolre.' });
  }
});

app.get('/api/payments/moolre/verify/:reference', async (req, res) => {
  try {
    const apiUser = process.env.MOOLRE_API_USER;
    const publicKey = process.env.MOOLRE_API_PUBLIC_KEY;
    const accountNumber = process.env.MOOLRE_ACCOUNT_NUMBER;
    const walletSecret = process.env.MOOLRE_WALLET_SECRET;
    const baseUrl = (process.env.MOOLRE_API_BASE_URL || 'https://sandbox.moolre.com').replace(/\/+$/, '');
    if (!apiUser || !publicKey || !accountNumber || !walletSecret ||
      !['https://sandbox.moolre.com', 'https://api.moolre.com'].includes(baseUrl)) {
      return res.status(503).json({ success: false, message: 'Moolre payment verification is not configured.' });
    }

    const reference = req.params.reference;
    const expected = parseMoolreReference(reference, walletSecret);
    if (!expected) {
      return res.status(400).json({ success: false, message: 'The Moolre payment reference is invalid.' });
    }

    const moolreFetch = app.locals.moolreFetch || globalThis.fetch;
    if (typeof moolreFetch !== 'function') throw new Error('Fetch is unavailable in this Node runtime.');
    const statusRes = await moolreFetch(`${baseUrl}/open/transact/status`, {
      method: 'POST',
      headers: {
        'X-API-USER': apiUser,
        'X-API-PUBKEY': publicKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        type: 1,
        idtype: '1',
        id: reference,
        accountnumber: accountNumber
      })
    });
    const result = await statusRes.json();
    if (!statusRes.ok || Number(result.status) !== 1 || !result.data) {
      return res.status(400).json({
        success: false,
        message: result.message || 'Moolre could not verify this payment.'
      });
    }

    const transaction = result.data;
    const actualAmount = ghsAmountToMinorUnits(transaction.amount);
    if (transaction.externalref !== reference ||
      String(transaction.accountnumber) !== String(accountNumber)) {
      return res.status(409).json({
        success: false,
        message: 'The payment details did not match this checkout. Contact the store before trying again.'
      });
    }
    const transactionStatus = Number(transaction.txstatus);
    if (transactionStatus === 1 && actualAmount !== expected.amount) {
      return res.status(409).json({
        success: false,
        message: 'The payment details did not match this checkout. Contact the store before trying again.'
      });
    }
    if (transactionStatus !== 1) {
      return res.json({
        success: false,
        status: transactionStatus === 2 ? 'failed' : 'pending',
        reference,
        message: transactionStatus === 2
          ? 'Moolre reports that payment failed.'
          : 'Payment is still pending. Approve the request on your phone and check again.'
      });
    }

    res.json({
      success: true,
      status: 'paid',
      reference,
      orderId: expected.orderId,
      amount: expected.amount / 100,
      currency: 'GHS',
      channel: 'moolre',
      message: 'Payment confirmed.'
    });
  } catch (err) {
    console.error('Moolre verification failed:', err.message);
    res.status(500).json({ success: false, message: 'Could not verify the Moolre payment.' });
  }
});

app.post('/api/payments/moolre/callback', (req, res) => {
  const walletSecret = process.env.MOOLRE_WALLET_SECRET;
  if (!walletSecret) return res.sendStatus(503);
  if (!verifyMoolreCallbackSignature(
    req.rawBody,
    req.get('X-Moolre-Signature'),
    walletSecret
  )) {
    return res.sendStatus(400);
  }

  const event = req.body;
  const transaction = event && event.data;
  if (!transaction || typeof transaction !== 'object') return res.sendStatus(400);
  if (Number(event.status) === 1 && event.code === 'P01' && Number(transaction.txstatus) === 1) {
    const expected = parseMoolreReference(transaction.externalref, walletSecret);
    const actualAmount = ghsAmountToMinorUnits(transaction.amount);
    if (!expected || expected.amount !== actualAmount ||
      String(transaction.accountnumber) !== String(process.env.MOOLRE_ACCOUNT_NUMBER || '')) {
      console.warn('Moolre callback did not match a signed checkout.');
    }
  }
  return res.sendStatus(204);
});

// -------------------------------------------------------------
// 9. 404 & Global Error Handling
// -------------------------------------------------------------
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Cannot ${req.method} ${req.originalUrl}. Route not found.`
  });
});

app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal server error'
  });
});

// Start Server
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`🚀 KTIMES API running at http://localhost:${PORT}`);
    console.log(`📦 Loaded ${loadProducts().length} products from products.json`);
    console.log(`===============================================`);
  });
}

module.exports = app;
