// ============================================================
// KTIMES COLLECTIONS - MASTER STOREFRONT ENGINE (ES MODULE)
// Email verification codes are issued and validated by the KTIMES API.
// ============================================================

window.currentUser = null;
window.currentProfile = null;
let authStateVersion = 0;

// ============================================================
// CONFIG
// ============================================================
const isFileOrigin = window.location.protocol === 'file:' || !window.location.hostname;
const isLocalApiHost = isFileOrigin || ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API_BASE_URL = window.KTIMES_API_BASE_URL ||
  (isLocalApiHost
    ? `http://${window.location.hostname && window.location.hostname !== 'null' ? window.location.hostname : 'localhost'}:5000`
    : window.location.origin);
const CONFIG = {
  wa: "233557584205", // WhatsApp +233557584205
  api: API_BASE_URL,
  currency: "GH₵",
  coupons: {
    "KTIMES10": { type: "percent", value: 10, label: "10% Off Sitewide" },
    "KTIMES20": { type: "percent", value: 20, label: "20% Off VIP Welcome" },
    "FLASH50": { type: "fixed", value: 50, label: "GH₵ 50 Flash Voucher" }
  }
};

// ============================================================
// STATE (persisted to localStorage)
// ============================================================
const STATE = {
  cart: JSON.parse(localStorage.getItem('ktimes_cart') || '[]'),
  savedForLater: JSON.parse(localStorage.getItem('ktimes_saved_for_later') || '[]'),
  wishlist: JSON.parse(localStorage.getItem('ktimes_wishlist') || '[]'),
  appliedCoupon: null,
  filters: { bf: false, cat: [] },
  cat: 'all',
  priceFilter: null,
  sortBy: 'featured',
  currentModalProduct: null,
  modalSelectedSize: null,
  modalSelectedColor: null,
  modalQty: 1
};

function saveCartToStorage() {
  localStorage.setItem('ktimes_cart', JSON.stringify(STATE.cart));
}
function saveSavedForLaterToStorage() {
  localStorage.setItem('ktimes_saved_for_later', JSON.stringify(STATE.savedForLater));
}
function saveWishlistToStorage() {
  localStorage.setItem('ktimes_wishlist', JSON.stringify(STATE.wishlist));
}

function getCartItemId(productId, size, color) {
  const encodePart = value => encodeURIComponent(String(value == null ? '' : value))
    .replace(/[!'()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${encodePart(productId)}_${encodePart(size)}_${encodePart(color)}`;
}

function normalizeCartItems() {
  const normalized = new Map();
  STATE.cart.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const cartItemId = item.id == null
      ? (item.cartItemId || `legacy_${index}`)
      : getCartItemId(item.id, item.size, item.color);
    const qty = Number.isInteger(Number(item.qty)) && Number(item.qty) > 0
      ? Number(item.qty)
      : 1;
    const existing = normalized.get(cartItemId);
    if (existing) existing.qty += qty;
    else normalized.set(cartItemId, { ...item, cartItemId, qty });
  });
  STATE.cart = Array.from(normalized.values());
}

// ============================================================
// PRODUCT FETCHING & FALLBACK
// ============================================================
let allProducts = [];
let storeCategories = [];
let paystackCheckoutReady = false;
let paystackCheckoutInProgress = false;
let paystackCheckoutRedirecting = false;

async function fetchProductsFromBackend() {
  try {
    const response = await fetch(`${CONFIG.api}/api/products`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Products API returned ${response.status}`);
    const result = await response.json();
    if (result.success && Array.isArray(result.data)) {
      allProducts = result.data;
      console.info("Products loaded from backend:", allProducts.length);
    } else {
      allProducts = getLocalFallbackProducts();
    }
  } catch (error) {
    console.info("Backend catalog unavailable; using local products:", error.message);
    allProducts = getLocalFallbackProducts();
  }

  loadProducts(allProducts, 'homeGrid');
  loadProducts(allProducts, 'shopGrid');
  await fetchStoreCategories();
  restoreViewIfNeeded(); // RESTORES PAGE AFTER LOAD

  // If on product.html standalone PDP, initialize product
  if (document.getElementById('pdp-content')) {
    initPDP();
  }
}

function renderStoreCategories(categories) {
  storeCategories = categories.filter(category => category && category.slug && Number(category.count) > 0);
  const section = document.getElementById('dynamicCategorySection');
  const homeLinks = document.getElementById('dynamicCategoryLinks');
  const shopSection = document.getElementById('shopCategorySection');
  const shopLinks = document.getElementById('dynamicShopCategoryLinks');
  if (section) section.hidden = storeCategories.length === 0;
  if (shopSection) shopSection.hidden = storeCategories.length === 0;

  [homeLinks, shopLinks].forEach(container => {
    if (!container) return;
    container.replaceChildren();
    storeCategories.forEach(category => {
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'dynamic-category-link';
      link.appendChild(document.createTextNode(category.name || category.slug.replace(/-/g, ' ')));
      const count = document.createElement('span');
      count.textContent = String(category.count);
      link.appendChild(count);
      link.addEventListener('click', () => openCategoryPage(category.slug));
      container.appendChild(link);
    });
  });
}

async function fetchStoreCategories() {
  try {
    const response = await fetch(`${CONFIG.api}/api/categories`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Categories API returned ${response.status}`);
    const result = await response.json();
    if (!result.success || !Array.isArray(result.data)) throw new Error('Categories API returned invalid data');
    renderStoreCategories(result.data);
  } catch (error) {
    console.info('Category API unavailable; deriving categories from the product catalog:', error.message);
    const counts = new Map();
    allProducts.forEach(product => {
      if (!product.category) return;
      counts.set(product.category, (counts.get(product.category) || 0) + 1);
    });
    renderStoreCategories(Array.from(counts, ([slug, count]) => ({
      slug,
      count,
      name: slug.replace(/-/g, ' ').replace(/\b\w/g, character => character.toUpperCase())
    })));
  }
}

// NEW: Bulletproof view restoration on refresh
function restoreViewIfNeeded() {
  const lastView = sessionStorage.getItem('ktimes_last_view');
  const lastCat = sessionStorage.getItem('ktimes_last_cat');
  
  if (lastView === 'shop' && lastCat) {
    openCategoryPage(lastCat);
  }
}

function getLocalFallbackProducts() {
  return [
    { id: 1, name: "Design Short Sleeves", category: "mens-shirts", sub: "tops", type: "clothing", price: 203.98, orig: 280, image: "images/product/design-short-sleeves.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "BESTSELLER", stock: 6, description: "Premium heavyweight cotton streetwear short sleeve shirt.", sizes: ["S", "M", "L", "XL", "2XL"], colors: [{ name: "Graphite Black", hex: "#1a1a1a" }, { name: "Off-White", hex: "#f4f1ea" }, { name: "Sage Olive", hex: "#5a6857" }] },
    { id: 2, name: "Plain Heavyweight T-Shirt", category: "mens-shirts", sub: "tops", type: "clothing", price: 152.99, orig: 200, image: "images/product/plain-tshirt.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "BESTSELLER", stock: 9, description: "Essential minimalist 240GSM cotton crewneck tee.", sizes: ["S", "M", "L", "XL", "2XL"], colors: [{ name: "Jet Black", hex: "#111111" }, { name: "Crisp White", hex: "#ffffff" }, { name: "Heather Grey", hex: "#9a9a9a" }, { name: "Deep Burgundy", hex: "#5c1d27" }] },
    { id: 3, name: "Vintage Official Shirt", category: "mens-shirts", sub: "tops", type: "clothing", price: 152.99, orig: 220, image: "images/product/vintage-shirt.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "HOT DEAL", stock: 4, description: "Retro-inspired collared casual shirt with relaxed luxury tailoring.", sizes: ["M", "L", "XL", "2XL"], colors: [{ name: "Vintage Stripe", hex: "#4b5563" }, { name: "Golden Cream", hex: "#d5af36" }, { name: "Navy Blue", hex: "#1e293b" }] },
    { id: 4, name: "Quarter Zip Technical Top", category: "mens-shirts", sub: "tops", type: "clothing", price: 224.38, orig: 300, image: "images/product/quarter-zip.jpg", promo: "New Season Essential! Limited Drop", badge: "TRENDING", stock: 5, description: "Sleek quarter-zip mock neck pullover engineered with premium ribbed cuffs.", sizes: ["S", "M", "L", "XL", "2XL"], colors: [{ name: "Charcoal Grey", hex: "#2d3748" }, { name: "Forest Green", hex: "#143a22" }, { name: "Onyx Black", hex: "#111111" }] },
    { id: 5, name: "Heavy Design Graphic T-Shirt", category: "mens-shirts", sub: "tops", type: "clothing", price: 203.98, orig: 320, image: "images/product/heavy-design-tshirt.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "SALE", stock: 3, description: "Boxy streetwear statement tee featuring high-definition screen printed artistry.", sizes: ["M", "L", "XL", "2XL", "3XL"], colors: [{ name: "Vintage Acid Black", hex: "#222222" }, { name: "Mocha Brown", hex: "#4a3528" }] },
    { id: 6, name: "Baggy Relaxed Denim Jeans", category: "mens-jeans", sub: "pants", type: "pants", price: 254.98, orig: 350, image: "images/product/baggy-jeans.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "POPULAR", stock: 7, description: "Wide-leg 90s skater-inspired baggy denim jeans.", sizes: ["30W", "32W", "34W", "36W", "38W"], colors: [{ name: "Washed Light Indigo", hex: "#6b8eb7" }, { name: "Vintage Washed Black", hex: "#3b3b3b" }, { name: "Deep Raw Navy", hex: "#192338" }] },
    { id: 7, name: "Heavy Fleece Joggers", category: "mens-joggers", sub: "pants", type: "pants", price: 183.58, orig: 250, image: "images/product/heavy-joggers.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "COZY DROP", stock: 8, description: "Ultra-comfortable 380GSM brushed fleece sweatpants.", sizes: ["S", "M", "L", "XL", "XXL"], colors: [{ name: "Heather Grey", hex: "#8a8a8a" }, { name: "Pitch Black", hex: "#111111" }, { name: "Sand Dune", hex: "#c7b79e" }] },
    { id: 8, name: "Men's Structured Fashion Cap", category: "mens-caps", sub: "accessories", type: "accessory", price: 122.39, orig: 180, image: "images/product/mens-cap.jpg", promo: "Finishing Touch Deal! 30% Off", badge: "ACCRA EDIT", stock: 12, description: "6-panel structured silhouette curved brim baseball cap.", sizes: ["One Size (Adjustable)"], colors: [{ name: "Stealth Black", hex: "#111111" }, { name: "Vintage Khaki", hex: "#baa88f" }, { name: "Navy Blue", hex: "#1a2538" }] },
    { id: 9, name: "Quality Streetwear Sneakers", category: "sneakers", sub: "shoes", type: "shoe", price: 458.95, orig: 600, image: "images/product/quality-sneakers.jpg", promo: "30% Off Collection! Prices As Marked", badge: "MUST-HAVE", stock: 4, description: "High-cushion lifestyle sneakers with sculpted rubber outsole.", sizes: ["EU 40 (US 7.5)", "EU 41 (US 8.0)", "EU 42 (US 8.5)", "EU 43 (US 9.5)", "EU 44 (US 10)", "EU 45 (US 11)"], colors: [{ name: "Triple White", hex: "#ffffff" }, { name: "Core Black", hex: "#151515" }, { name: "Wolf Grey", hex: "#7b7b7b" }] },
    { id: 10, name: "Birkenstock Style Buckle Slides", category: "birkenstock", sub: "shoes", type: "shoe", price: 458.95, orig: 600, image: "images/product/birkenstock.jpg", promo: "30% Off Collection! Prices As Marked", badge: "TRENDING", stock: 5, description: "Anatomically shaped cork footbed slides with dual adjustable buckle straps.", sizes: ["EU 39", "EU 40", "EU 41", "EU 42", "EU 43", "EU 44", "EU 45"], colors: [{ name: "Mocha Brown Leather", hex: "#4e331c" }, { name: "Onyx Black", hex: "#141414" }, { name: "Taupe Suede", hex: "#9b8d7a" }] },
    { id: 11, name: "Women's Sculpt Silhouette Dress", category: "womens-dresses", sub: "dresses", type: "dress", price: 203.98, orig: 280, image: "images/product/womens-dresses.jpg", promo: "Meet Me in Ghana Exclusive Drop!", badge: "VIRAL FIT", stock: 5, description: "Figure-hugging double-lined luxury midi dress.", sizes: ["XS (UK 6)", "S (UK 8)", "M (UK 10)", "L (UK 12)", "XL (UK 14)", "1X (UK 16)", "2X (UK 18)"], colors: [{ name: "Emerald Green", hex: "#0b5c3b" }, { name: "Midnight Black", hex: "#111111" }, { name: "Wine Burgundy", hex: "#631023" }, { name: "Royal Sapphire", hex: "#17347a" }] },
    { id: 12, name: "Women's Luxury Crossbody Handbag", category: "womens-bags", sub: "accessories", type: "accessory", price: 203.98, orig: 280, image: "images/product/womens-bag.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "LUXE", stock: 6, description: "Structured vegan leather designer shoulder bag.", sizes: ["One Size (Medium)"], colors: [{ name: "Classic Noir Black", hex: "#111111" }, { name: "Mocha Tan", hex: "#875b3b" }, { name: "Alabaster Cream", hex: "#ece7dc" }] },
    { id: 13, name: "Women's Cloud Comfort Slippers", category: "womens-slippers", sub: "shoes", type: "shoe", price: 152.99, orig: 220, image: "images/product/womens-slippers.jpg", promo: "30% Off Collection! Prices As Marked", badge: "RESTOCKED", stock: 8, description: "Thick sole pillow slide sandals.", sizes: ["EU 37", "EU 38", "EU 39", "EU 40", "EU 41"], colors: [{ name: "Blush Rose", hex: "#d8a4b2" }, { name: "Soft Nude", hex: "#cbaf94" }, { name: "Midnight Black", hex: "#161616" }] },
    { id: 14, name: "Men's Luxury Chronograph Watch", category: "mens-watches", sub: "accessories", type: "accessory", price: 356.97, orig: 450, image: "images/product/mens-watch.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "PREMIUM", stock: 4, description: "Precision quartz movement timepiece.", sizes: ["One Size (Adjustable Links)"], colors: [{ name: "24K Gold Plated", hex: "#d4af37" }, { name: "Silver Chrome", hex: "#c4c4c4" }, { name: "Matte Blackout", hex: "#1f1f1f" }] },
    { id: 15, name: "Men's Modal Comfort Boxers (3-Pack)", category: "mens-underwear", sub: "tops", type: "clothing", price: 101.99, orig: 150, image: "images/product/mens-boxers.jpg", promo: "3-Pack Value Bundle · Prices as Marked", badge: "3-PACK", stock: 14, description: "Ultra-breathable modal stretch boxer briefs.", sizes: ["M", "L", "XL", "2XL"], colors: [{ name: "Tri-Pack (Black/Grey/Navy)", hex: "#1f2937" }] },
    { id: 16, name: "Men's Ribbed Athletic Singlet (3-Pack)", category: "mens-underwear", sub: "tops", type: "clothing", price: 81.60, orig: 120, image: "images/product/mens-singlet.jpg", promo: "Black Friday Deals Starting at GH₵ 50!", badge: "3-PACK", stock: 15, description: "100% combed cotton ribbed undershirt singlets.", sizes: ["M", "L", "XL", "2XL"], colors: [{ name: "Optic White Pack", hex: "#ffffff" }, { name: "Solid Black Pack", hex: "#111111" }] }
  ];
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================
function byId(id) { return allProducts.find(p => p.id === parseInt(id, 10)); }
function fmt(amount) { return `${CONFIG.currency} ${Number(amount).toFixed(2)}`; }
function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
function calcDisc(p) {
  if (!p.orig || p.orig <= p.price) return 0;
  return Math.round(((p.orig - p.price) / p.orig) * 100);
}

function toast(msg, icon = 'info') {
  const t = document.getElementById('toast');
  if (!t) return;
  const iconHtml = icon === 'success' ? '<i class="fas fa-check-circle" style="color:#2ecc71;"></i>' :
    icon === 'warn' ? '<i class="fas fa-exclamation-triangle" style="color:#f39c12;"></i>' :
      '<i class="fas fa-info-circle" style="color:var(--gold);"></i>';
  t.innerHTML = `${iconHtml} <span>${msg}</span>`;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3200);
}

// ==========================================
// DIRECT WHATSAPP FUNCTION (FIXED)
// ==========================================
function openWhatsAppDirect() {
  window.open(`https://wa.me/${CONFIG.wa}?text=Hi%20KTIMES%2C%20I%20need%20support!`, '_blank');
}

// ==========================================
// WISHLIST
// ==========================================
function toggleWishlist(productId, btnElement) {
  const id = parseInt(productId, 10);
  const idx = STATE.wishlist.indexOf(id);
  let isAdded = false;
  if (idx > -1) { STATE.wishlist.splice(idx, 1); toast("Item removed from saved wishlist"); }
  else { STATE.wishlist.push(id); isAdded = true; toast("Saved to your wishlist!", "success"); }
  saveWishlistToStorage();

  if (btnElement) {
    const icon = btnElement.querySelector('i');
    if (icon) {
      icon.className = isAdded ? 'fas fa-heart' : 'far fa-heart';
      icon.style.color = isAdded ? 'var(--bf-red)' : '';
    }
  }
  const modalWishIcon = document.getElementById('modalWishIcon');
  if (modalWishIcon && STATE.currentModalProduct && STATE.currentModalProduct.id === id) {
    modalWishIcon.className = isAdded ? 'fas fa-heart' : 'far fa-heart';
    modalWishIcon.style.color = isAdded ? 'var(--bf-red)' : '';
  }
  updateWishlistBadge();
}

function updateWishlistBadge() {
  const badge = document.getElementById('wishlistCount');
  if (badge) {
    badge.innerText = STATE.wishlist.length;
    badge.style.display = STATE.wishlist.length > 0 ? 'flex' : 'none';
  }
}

function openWishlistView() {
  openCategoryPage('all');
  const titleEl = document.getElementById('shop-title');
  const bCat = document.getElementById('bCat');
  if (titleEl) titleEl.innerText = "YOUR SAVED WISHLIST";
  if (bCat) bCat.innerText = "Wishlist";

  const saved = allProducts.filter(p => STATE.wishlist.includes(p.id));
  const grid = document.getElementById('shopGrid');
  if (!grid) return;

  if (!saved.length) {
    grid.innerHTML = `
      <div style="grid-column:1/-1; text-align:center; padding:60px 20px;">
        <i class="far fa-heart" style="font-size:48px; color:#ccc; margin-bottom:16px;"></i>
        <h3 style="font-size:20px; margin-bottom:8px;">Your Wishlist is Empty</h3>
        <p style="color:#777; font-size:13px; margin-bottom:20px;">Tap the heart icon on any outfit or shoes to save your favorites.</p>
        <button class="empty-shop-btn" onclick="openCategoryPage('all')">EXPLORE STREETWEAR</button>
      </div>`;
    const countEl = document.getElementById('pCount');
    if (countEl) countEl.innerText = `0 saved items`;
    return;
  }
  loadProducts(saved, 'shopGrid');
  const countEl = document.getElementById('pCount');
  if (countEl) countEl.innerText = `${saved.length} saved items`;
  toast(`Displaying ${saved.length} saved wishlist item(s)`);
}

// ==========================================
// MOBILE DRAWER
// ==========================================
function toggleMobileNav() {
  const drawer = document.getElementById('mobileNavDrawer');
  const backdrop = document.getElementById('mobileNavBackdrop');
  if (drawer && backdrop) { drawer.classList.toggle('active'); backdrop.classList.toggle('active'); }
}
function closeMobileNav() {
  const drawer = document.getElementById('mobileNavDrawer');
  const backdrop = document.getElementById('mobileNavBackdrop');
  if (drawer) drawer.classList.remove('active');
  if (backdrop) backdrop.classList.remove('active');
}

// ==========================================
// PRODUCT CARD BUILDER (With Black Friday & Ghana Badges)
// ==========================================
function createProductCard(p) {
  const d = calcDisc(p);
  const isWish = STATE.wishlist.includes(p.id);
  const hasOriginalPrice = Number.isFinite(Number(p.orig)) && Number(p.orig) > Number(p.price);
  const card = document.createElement('div');
  card.className = 'p-card';
  card.setAttribute('data-id', p.id);

  const sizeTypeLabel = p.type === 'shoe' ? 'Sizes (EU)' :
    p.type === 'dress' ? 'Sizes' :
      p.type === 'pants' ? 'Waist' : 'Sizes';

  // Check for Black Friday or Meet Me in Ghana labels
  const isBF = p.promo && p.promo.toLowerCase().includes('black friday');
  const isGhana = p.promo && p.promo.toLowerCase().includes('meet me in ghana');
  let badgeText = d > 0 ? `${d}% OFF` : (p.badge || 'SALE');
  let badgeClass = 'sale-badge';
  
  if (isBF) { badgeText = '🔥 BLACK FRIDAY'; badgeClass = 'sale-badge bf-badge'; }
  if (isGhana) { badgeText = '🇬🇭 MEET ME IN GHANA'; badgeClass = 'sale-badge'; }

  card.innerHTML = `
    <div class="p-img">
      <span class="${badgeClass}">${escapeHtml(badgeText)}</span>
      <button class="p-wish ${isWish ? 'active' : ''}" onclick="event.stopPropagation(); toggleWishlist(${p.id}, this)" title="Save item" aria-label="Save to wishlist">
        <i class="${isWish ? 'fas fa-heart' : 'far fa-heart'}" style="${isWish ? 'color:var(--bf-red);' : ''}"></i>
      </button>
      <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async" onerror="this.src='https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=600&q=80'">
      <div class="p-card-overlay">
        <button class="quick-view-btn" onclick="event.stopPropagation(); openProductModal(${p.id});">
          <i class="fas fa-sliders-h"></i> SELECT OPTIONS
        </button>
      </div>
    </div>
    <div class="p-sizes-preview" title="${escapeHtml(sizeTypeLabel)}: ${p.sizes.map(escapeHtml).join(', ')}">
      <span class="size-type-hint">${escapeHtml(sizeTypeLabel)}:</span>
      ${p.sizes.slice(0, 4).map(s => `<span class="size-pill">${escapeHtml(s)}</span>`).join('')}
      ${p.sizes.length > 4 ? `<span class="size-pill more">+${p.sizes.length - 4}</span>` : ''}
    </div>
    <div class="p-name">${escapeHtml(p.name)}</div>
    <div class="p-price-line">
      <span class="p-price">${fmt(p.price)}</span>
      ${hasOriginalPrice ? `<span class="p-orig">${fmt(p.orig)}</span><span class="p-comp">Comp. Value</span>` : ''}
    </div>
    <div class="p-promo">${escapeHtml(p.promo || 'Prices as Marked')}</div>`;

  card.onclick = () => openProductModal(p.id);
  return card;
}

function loadProducts(list, gridId) {
  const grid = document.getElementById(gridId);
  if (!grid) return;
  grid.innerHTML = '';
  if (!list.length) {
    grid.innerHTML = '<p style="grid-column:1/-1; text-align:center; padding:50px 20px; color:#777; font-size:15px;">No products match your current filters.</p>';
    return;
  }
  list.forEach(p => grid.appendChild(createProductCard(p)));
}

// ==========================================
// PRODUCT MODAL
// ==========================================
function openProductModal(productId) {
  const p = byId(productId);
  if (!p) return;

  STATE.currentModalProduct = p;
  STATE.modalSelectedSize = (p.sizes.length === 1 && p.sizes[0].toLowerCase().includes('one size')) ? p.sizes[0] : null;
  STATE.modalSelectedColor = p.colors[0];
  STATE.modalQty = 1;

  const mainImg = document.getElementById('modalMainImage');
  if (mainImg) { mainImg.src = p.image; mainImg.alt = p.name; }

  const d = calcDisc(p);
  const badgeEl = document.getElementById('modalBadge');
  if (badgeEl) badgeEl.innerText = d > 0 ? `${d}% OFF` : p.badge || 'SALE';

  const wishIcon = document.getElementById('modalWishIcon');
  if (wishIcon) {
    const isWish = STATE.wishlist.includes(p.id);
    wishIcon.className = isWish ? 'fas fa-heart' : 'far fa-heart';
    wishIcon.style.color = isWish ? 'var(--bf-red)' : '';
  }

  const catTag = document.getElementById('modalCatTag');
  if (catTag) {
    const catLabels = {
      'mens-shirts': "Men's Tops & Shirts", 'mens-jeans': "Men's Denim & Jeans",
      'mens-joggers': "Sweatpants & Joggers", 'mens-caps': "Headwear & Accessories",
      'sneakers': "Streetwear Footwear", 'birkenstock': "Comfort Slides & Sandals",
      'womens-dresses': "Women's Fashion Dresses", 'womens-bags': "Luxury Bags & Purses",
      'womens-slippers': "Women's Footwear & Slides", 'mens-watches': "Luxury Watches",
      'mens-underwear': "Underwear & Essentials"
    };
    catTag.innerText = (catLabels[p.category] || p.category).toUpperCase();
  }

  const titleEl = document.getElementById('modalProductTitle');
  if (titleEl) titleEl.innerText = p.name;

  const priceEl = document.getElementById('modalPrice');
  if (priceEl) priceEl.innerText = fmt(p.price);

  const origEl = document.getElementById('modalOrigPrice');
  if (origEl) {
    origEl.innerText = Number.isFinite(Number(p.orig)) && Number(p.orig) > Number(p.price) ? fmt(p.orig) : '';
  }

  const savingsEl = document.getElementById('modalSavings');
  if (savingsEl) {
    const savedAmount = p.orig - p.price;
    savingsEl.innerText = savedAmount > 0 ? `Save ${fmt(savedAmount)} (${d}% OFF)` : 'Special Value';
  }

  const compEl = document.getElementById('modalCompValue');
  if (compEl) compEl.innerText = Number.isFinite(Number(p.orig)) && Number(p.orig) > Number(p.price) ? fmt(p.orig) : '';

  const urgencyEl = document.getElementById('modalUrgencyText');
  if (urgencyEl) {
    const viewers = Math.floor(Math.random() * 16) + 12;
    urgencyEl.innerHTML = `<strong>High Demand:</strong> ${viewers} people are viewing this right now!`;
  }

  const stockEl = document.getElementById('modalStockStatus');
  if (stockEl) {
    stockEl.innerHTML = p.stock <= 5
      ? `<span class="stock-low"><i class="fas fa-fire"></i> Only ${p.stock} left in stock!</span>`
      : `<span class="stock-ok"><i class="fas fa-check-circle"></i> In Stock (Accra Warehouse)</span>`;
  }

  const descEl = document.getElementById('modalProductDesc');
  if (descEl) descEl.innerText = p.description || '';

  const pdpLink = document.getElementById('modalPdpLink');
  if (pdpLink) pdpLink.href = `product.html?id=${p.id}`;

  const colorNameEl = document.getElementById('modalColorName');
  if (colorNameEl) colorNameEl.innerText = STATE.modalSelectedColor.name;

  const colorContainer = document.getElementById('modalColorSwatches');
  if (colorContainer) {
    colorContainer.innerHTML = p.colors.map((c, i) => `
      <button type="button" class="swatch-btn ${i === 0 ? 'active' : ''}"
           title="${escapeHtml(c.name)}" data-color-name="${escapeHtml(c.name)}" data-color-hex="${escapeHtml(c.hex)}">
        <span class="swatch-circle" style="background-color:${c.hex}; ${c.hex === '#ffffff' ? 'border:1px solid #ccc;' : ''}"></span>
        <span class="swatch-tooltip">${escapeHtml(c.name)}</span>
      </button>`).join('');
    colorContainer.querySelectorAll('.swatch-btn').forEach(button => {
      button.addEventListener('click', () => selectModalColor(button.dataset.colorName, button.dataset.colorHex, button));
    });
  }

  renderModalSizeChips(p);

  const qtyInput = document.getElementById('modalQtyInput');
  if (qtyInput) qtyInput.value = 1;
  updateModalItemTotal();

  const sizeError = document.getElementById('modalSizeError');
  if (sizeError) sizeError.style.display = 'none';

  const modal = document.getElementById('productModal');
  const backdrop = document.getElementById('productModalBackdrop');
  if (modal && backdrop) {
    modal.classList.add('active');
    backdrop.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function renderModalSizeChips(p) {
  const sizeChipsContainer = document.getElementById('modalSizeChips');
  const sizeNameEl = document.getElementById('modalSizeName');
  const sizeTypeHeader = document.getElementById('modalSizeTypeHeader');

  if (sizeTypeHeader) {
    if (p.type === 'shoe') sizeTypeHeader.innerHTML = `<i class="fas fa-shoe-prints"></i> Shoe Size (EU/US):`;
    else if (p.type === 'dress') sizeTypeHeader.innerHTML = `<i class="fas fa-female"></i> Dress Size (Curvature Fit):`;
    else if (p.type === 'pants') sizeTypeHeader.innerHTML = `<i class="fas fa-ruler-horizontal"></i> Waist Size:`;
    else if (p.type === 'accessory') sizeTypeHeader.innerHTML = `<i class="fas fa-tag"></i> Size:`;
    else sizeTypeHeader.innerHTML = `<i class="fas fa-tshirt"></i> Size:`;
  }

  if (sizeNameEl) {
    if (STATE.modalSelectedSize) {
      sizeNameEl.innerText = STATE.modalSelectedSize;
      sizeNameEl.className = 'size-chosen';
    } else {
      sizeNameEl.innerText = 'Please select a size';
      sizeNameEl.className = 'size-unselected';
    }
  }

  if (sizeChipsContainer) {
    sizeChipsContainer.innerHTML = p.sizes.map(s => `
      <button type="button"
              class="size-chip ${STATE.modalSelectedSize === s ? 'active' : ''}"
              data-size="${escapeHtml(s)}">
        ${escapeHtml(s)}
      </button>`).join('');
    sizeChipsContainer.querySelectorAll('.size-chip').forEach(button => {
      button.addEventListener('click', () => selectModalSize(button.dataset.size, button));
    });
  }
}

function selectModalColor(name, hex, element) {
  STATE.modalSelectedColor = { name, hex };
  const colorNameEl = document.getElementById('modalColorName');
  if (colorNameEl) colorNameEl.innerText = name;
  document.querySelectorAll('#modalColorSwatches .swatch-btn').forEach(btn => btn.classList.remove('active'));
  if (element) element.classList.add('active');
}

function selectModalSize(sizeStr, element) {
  STATE.modalSelectedSize = sizeStr;
  const sizeNameEl = document.getElementById('modalSizeName');
  if (sizeNameEl) { sizeNameEl.innerText = sizeStr; sizeNameEl.className = 'size-chosen'; }
  document.querySelectorAll('#modalSizeChips .size-chip').forEach(btn => btn.classList.remove('active'));
  if (element) element.classList.add('active');
  const sizeError = document.getElementById('modalSizeError');
  const sizeBlock = document.getElementById('modalSizeBlock');
  if (sizeError) sizeError.style.display = 'none';
  if (sizeBlock) sizeBlock.classList.remove('has-error');
}

function changeModalQty(delta) {
  let next = STATE.modalQty + delta;
  if (next < 1) next = 1;
  if (next > 10) next = 10;
  STATE.modalQty = next;
  const qtyInput = document.getElementById('modalQtyInput');
  if (qtyInput) qtyInput.value = next;
  updateModalItemTotal();
}

function updateModalItemTotal() {
  const totalEl = document.getElementById('modalItemTotal');
  if (!totalEl || !STATE.currentModalProduct) return;
  totalEl.innerText = fmt(STATE.currentModalProduct.price * STATE.modalQty);
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  const backdrop = document.getElementById('productModalBackdrop');
  if (modal) modal.classList.remove('active');
  if (backdrop) backdrop.classList.remove('active');
  document.body.style.overflow = '';
  STATE.currentModalProduct = null;
}

// ==========================================
// ADD TO BAG
// ==========================================
function addModalProductToCart() {
  const p = STATE.currentModalProduct;
  if (!p) return;

  if (!STATE.modalSelectedSize) {
    const sizeError = document.getElementById('modalSizeError');
    const sizeBlock = document.getElementById('modalSizeBlock');
    if (sizeError) {
      sizeError.style.display = 'block';
      sizeError.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (sizeBlock) {
      sizeBlock.classList.add('has-error');
      setTimeout(() => sizeBlock.classList.remove('has-error'), 800);
    }
    toast(`⚠️ Please select your ${p.type === 'shoe' ? 'shoe size' : p.type === 'dress' ? 'dress size' : 'size'} first!`, 'warn');
    return;
  }

  const cartItemId = getCartItemId(p.id, STATE.modalSelectedSize, STATE.modalSelectedColor.name);
  const existing = STATE.cart.find(item => item.cartItemId === cartItemId);
  if (existing) existing.qty += STATE.modalQty;
  else STATE.cart.push({
    cartItemId, id: p.id, name: p.name, price: p.price, orig: p.orig, image: p.image,
    size: STATE.modalSelectedSize, color: STATE.modalSelectedColor.name,
    colorHex: STATE.modalSelectedColor.hex, qty: STATE.modalQty
  });

  saveCartToStorage();
  renderCart();
  closeProductModal();
  toast(`Added to bag! (${p.name} · ${STATE.modalSelectedSize})`, 'success');
  openCart();
}

function buyModalWithPaystack() {
  addModalProductToCart();
}

function buyModalProductWhatsApp() {
  const p = STATE.currentModalProduct;
  if (!p) return;

  if (!STATE.modalSelectedSize) {
    const sizeError = document.getElementById('modalSizeError');
    const sizeBlock = document.getElementById('modalSizeBlock');
    if (sizeError) sizeError.style.display = 'block';
    if (sizeBlock) sizeBlock.classList.add('has-error');
    toast(`⚠️ Please select your ${p.type === 'shoe' ? 'shoe size' : p.type === 'dress' ? 'dress size' : 'size'} first!`, 'warn');
    return;
  }

  const subtotal = p.price * STATE.modalQty;
  const msg =
    `Hello KTIMES COLLECTIONS! 👋
I would like to order this item immediately:

🛍️ *${p.name}*
• *Size:* ${STATE.modalSelectedSize}
• *Color:* ${STATE.modalSelectedColor.name}
• *Quantity:* ${STATE.modalQty}
• *Unit Price:* ${fmt(p.price)}
• *Subtotal:* ${fmt(subtotal)}

🚚 Delivery Location: Ghana (Accra/Kumasi/Regional)
Please confirm availability and MoMo payment details! Thank you.`;

  window.open(`https://wa.me/${CONFIG.wa}?text=${encodeURIComponent(msg)}`, '_blank');
}

// ==========================================
// CART DRAWER & COUPONS
// ==========================================
function renderCartItem(item, savedForLater = false) {
  const cartItemId = item.cartItemId || getCartItemId(item.id, item.size, item.color);
  const itemSubtotal = item.price * item.qty;
  const removeAction = savedForLater ? 'removeSavedForLaterItem' : 'removeCartItem';
  const quantityControls = savedForLater
    ? '<span class="ci-saved-label">Saved for later</span>'
    : `<div class="ci-qty-stepper">
        <button type="button" onclick="updateCartItemQty('${cartItemId}', -1)" aria-label="Decrease quantity">−</button>
        <span>${item.qty}</span>
        <button type="button" onclick="updateCartItemQty('${cartItemId}', 1)" aria-label="Increase quantity">+</button>
      </div>`;
  const itemAction = savedForLater
    ? `<button type="button" class="ci-save-btn" onclick="moveSavedItemToCart('${cartItemId}')">Move to bag</button>`
    : `<button type="button" class="ci-save-btn" onclick="saveCartItemForLater('${cartItemId}')">Save for later</button>`;

  return `
    <article class="ci${savedForLater ? ' ci-saved' : ''}">
      <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" onerror="this.src='https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=200&q=80'">
      <div class="ci-info">
        <h4>${escapeHtml(item.name)}</h4>
        <div class="ci-options-badge">
          <span class="ci-pill size-pill"><i class="fas fa-ruler-combined"></i> ${escapeHtml(item.size)}</span>
          <span class="ci-pill color-pill"><span class="ci-color-dot" style="background:${escapeHtml(item.colorHex || '#111')}"></span> ${escapeHtml(item.color)}</span>
        </div>
        <div class="ci-pricing-row">
          ${quantityControls}
          <div class="ci-price-total">${fmt(itemSubtotal)}</div>
        </div>
        <div class="ci-item-actions">${itemAction}</div>
      </div>
      <button class="ci-remove-btn" onclick="${removeAction}('${cartItemId}')" title="Remove item" aria-label="Remove ${escapeHtml(item.name)}">
        <i class="fas fa-trash-alt"></i>
      </button>
    </article>`;
}

function renderCart() {
  const count = STATE.cart.reduce((s, i) => s + i.qty, 0);
  const cBadge = document.getElementById('cartCount');
  if (cBadge) cBadge.innerText = count;
  const drawerCount = document.getElementById('cartDrawerCount');
  if (drawerCount) drawerCount.innerText = count;
  const box = document.getElementById('cartItems');
  if (!box) return;
  const cart = document.getElementById('cart');
  if (cart) cart.classList.toggle('is-empty', STATE.cart.length === 0);

  const savedItemsMarkup = STATE.savedForLater.length
    ? `<section class="saved-for-later" aria-labelledby="savedForLaterTitle">
        <div class="saved-for-later-heading">
          <h3 id="savedForLaterTitle">Saved for later</h3>
          <span>${STATE.savedForLater.length} ${STATE.savedForLater.length === 1 ? 'item' : 'items'}</span>
        </div>
        ${STATE.savedForLater.map(item => renderCartItem(item, true)).join('')}
      </section>`
    : '';

  if (!STATE.cart.length) {
    box.innerHTML = `
      <div class="empty-cart-state">
        <i class="fas fa-shopping-bag empty-bag-icon"></i>
        <h3>Your shopping bag is empty</h3>
        <p>Explore our trending streetwear drops and editorial pieces.</p>
        <button class="empty-shop-btn" onclick="closeCart(); openCategoryPage('all');">SHOP ALL DEALS</button>
      </div>${savedItemsMarkup}`;
    const s = document.getElementById('subtotal');
    if (s) s.innerText = fmt(0);
    const total = document.getElementById('checkoutTotal');
    if (total) total.innerText = fmt(0);
    const discEl = document.getElementById('cartDiscountLine');
    if (discEl) discEl.style.display = 'none';
    return;
  }

  let subtotal = 0;
  STATE.cart.forEach(item => { subtotal += item.price * item.qty; });
  box.innerHTML = `${STATE.cart.map(item => renderCartItem(item)).join('')}${savedItemsMarkup}`;

  let discountAmount = 0;
  if (STATE.appliedCoupon && CONFIG.coupons[STATE.appliedCoupon]) {
    const c = CONFIG.coupons[STATE.appliedCoupon];
    discountAmount = c.type === 'percent' ? (subtotal * c.value) / 100 : Math.min(subtotal, c.value);
  }

  const finalTotal = Math.max(0, subtotal - discountAmount);
  const s = document.getElementById('subtotal');
  if (s) s.innerText = fmt(subtotal);
  const total = document.getElementById('checkoutTotal');
  if (total) total.innerText = fmt(finalTotal);

  const discLine = document.getElementById('cartDiscountLine');
  const discVal = document.getElementById('cartDiscountValue');
  if (discLine && discVal) {
    if (discountAmount > 0) {
      discLine.style.display = 'flex';
      discVal.innerText = `- ${fmt(discountAmount)} (${STATE.appliedCoupon})`;
    } else discLine.style.display = 'none';
  }
}

async function syncPaymentAvailability() {
  const paystackButton = document.getElementById('paystackCheckoutButton');
  const status = document.getElementById('paymentSetupStatus');
  const methods = document.querySelectorAll('input[name="payChannel"]');
  if (!status) return;

  if (paystackButton) paystackButton.disabled = true;
  methods.forEach(method => { method.disabled = true; });
  try {
    const response = await fetch(`${CONFIG.api}/api/payments/config`, { cache: 'no-store' });
    const config = await response.json();
    paystackCheckoutReady = response.ok && config.success === true &&
      Boolean(config.providers ? config.providers.paystack && config.providers.paystack.ready : config.ready);
    status.dataset.state = paystackCheckoutReady ? 'ready' : 'unavailable';
    status.textContent = paystackCheckoutReady
      ? `Available: Paystack${config.mode === 'test' ? ' (test mode)' : ''}.`
      : config.mode === 'test'
        ? 'Paystack is in test mode. Live checkout requires activated live keys.'
        : 'Secure payment is not configured yet. Your bag is saved; use the WhatsApp order option or contact the store.';
    if (paystackButton) paystackButton.disabled = !paystackCheckoutReady || paystackCheckoutInProgress;
    methods.forEach(method => { method.disabled = !paystackCheckoutReady; });
    if (paystackButton) {
      paystackButton.innerHTML = paystackCheckoutReady
        ? '<i class="fas fa-lock"></i> Pay with Paystack'
        : '<i class="fas fa-lock"></i> Paystack unavailable';
    }
  } catch (error) {
    paystackCheckoutReady = false;
    status.dataset.state = 'unavailable';
    status.textContent = 'Could not check payment availability. Your bag is saved; please use the WhatsApp order option or try again later.';
    if (paystackButton) {
      paystackButton.disabled = true;
      paystackButton.innerHTML = '<i class="fas fa-lock"></i> Paystack unavailable';
    }
  }
}

function saveCartItemForLater(cartItemId) {
  const index = STATE.cart.findIndex(item => item.cartItemId === cartItemId);
  if (index < 0) return;
  const [item] = STATE.cart.splice(index, 1);
  const savedItem = STATE.savedForLater.find(saved => saved.cartItemId === cartItemId);
  if (savedItem) savedItem.qty += item.qty;
  else STATE.savedForLater.unshift(item);
  saveCartToStorage();
  saveSavedForLaterToStorage();
  renderCart();
  toast('Item saved for later');
}

function moveSavedItemToCart(cartItemId) {
  const index = STATE.savedForLater.findIndex(item => item.cartItemId === cartItemId);
  if (index < 0) return;
  const [item] = STATE.savedForLater.splice(index, 1);
  const cartItem = STATE.cart.find(current => current.cartItemId === cartItemId);
  if (cartItem) cartItem.qty += item.qty;
  else STATE.cart.push(item);
  saveCartToStorage();
  saveSavedForLaterToStorage();
  renderCart();
  toast('Item moved to your bag');
}

function removeSavedForLaterItem(cartItemId) {
  const savedCount = STATE.savedForLater.length;
  STATE.savedForLater = STATE.savedForLater.filter(item => item.cartItemId !== cartItemId);
  if (savedCount === STATE.savedForLater.length) return;
  saveSavedForLaterToStorage();
  renderCart();
  toast('Saved item removed');
}

function applyCouponCode() {
  const input = document.getElementById('couponInput');
  if (!input) return;
  const code = input.value.trim().toUpperCase();
  if (!code) { toast('Please enter a voucher code', 'warn'); return; }
  if (CONFIG.coupons[code]) {
    STATE.appliedCoupon = code;
    toast(`Promo code applied: ${CONFIG.coupons[code].label}!`, 'success');
    renderCart();
  } else toast(`Invalid code "${code}". Try KTIMES10 or KTIMES20!`, 'warn');
}

function removeCouponCode() {
  STATE.appliedCoupon = null;
  const input = document.getElementById('couponInput');
  if (input) input.value = '';
  renderCart();
  toast('Promo code removed');
}

function updateCartItemQty(cartItemId, delta) {
  const item = STATE.cart.find(i => i.cartItemId === cartItemId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) { removeCartItem(cartItemId); return; }
  saveCartToStorage();
  renderCart();
}

function removeCartItem(cartItemId) {
  STATE.cart = STATE.cart.filter(i => i.cartItemId !== cartItemId);
  saveCartToStorage();
  renderCart();
  toast("Item removed from bag");
}

function openCart() {
  const cart = document.getElementById('cart');
  const backdrop = document.getElementById('backdrop');
  if (cart) {
    cart.classList.add('active');
    document.body.classList.add('cart-open');
  }
  if (backdrop) backdrop.classList.add('active');
}
function closeCart() {
  const cart = document.getElementById('cart');
  const backdrop = document.getElementById('backdrop');
  if (cart) {
    cart.classList.remove('active');
    document.body.classList.remove('cart-open');
  }
  if (backdrop) backdrop.classList.remove('active');
}

function sendWhatsAppOrder() {
  if (!STATE.cart.length) { toast('Your shopping bag is empty!', 'warn'); return; }
  let subtotal = 0, itemsList = '';
  STATE.cart.forEach((item, i) => {
    const sub = item.price * item.qty;
    subtotal += sub;
    itemsList +=
      `*${i + 1}. ${item.name}*
   • Size: ${item.size}
   • Color: ${item.color}
   • Quantity: ${item.qty}
   • Price: ${fmt(sub)}

`;
  });
  let discountText = '', finalAmount = subtotal;
  if (STATE.appliedCoupon && CONFIG.coupons[STATE.appliedCoupon]) {
    const c = CONFIG.coupons[STATE.appliedCoupon];
    const disc = c.type === 'percent' ? (subtotal * c.value) / 100 : Math.min(subtotal, c.value);
    finalAmount -= disc;
    discountText = `🏷️ *PROMO CODE:* ${STATE.appliedCoupon} (-${fmt(disc)})\n`;
  }
  finalAmount = Math.max(0, finalAmount);
  const msg =
    `Hello KTIMES COLLECTIONS! 👋
I would like to place an order from your online store:

🛍️ *ORDER DETAILS:*
----------------------------------
${itemsList}----------------------------------
💰 *SUBTOTAL:* ${fmt(subtotal)}
${discountText}💳 *ITEMS TOTAL:* ${fmt(finalAmount)}
🚚 *DELIVERY:* Arranged and paid directly between you and the assigned courier; not included in KTIMES item payment.

Please confirm stock, delivery address, and Mobile Money (MoMo) payment details. Thank you!`;
  window.open(`https://wa.me/${CONFIG.wa}?text=${encodeURIComponent(msg)}`, '_blank');
}

function getCartPayable() {
  let subtotal = 0;
  STATE.cart.forEach(item => { subtotal += item.price * item.qty; });
  let discount = 0;
  if (STATE.appliedCoupon && CONFIG.coupons[STATE.appliedCoupon]) {
    const c = CONFIG.coupons[STATE.appliedCoupon];
    discount = c.type === 'percent' ? (subtotal * c.value) / 100 : Math.min(subtotal, c.value);
  }
  return Math.max(0, subtotal - discount);
}

async function initiatePaystackCheckout() {
  if (paystackCheckoutInProgress) return;
  if (!paystackCheckoutReady) {
    toast('Secure online checkout is not configured yet. Use the WhatsApp order option instead.', 'warn');
    return;
  }
  if (!STATE.cart.length) { toast('Your shopping bag is empty!', 'warn'); return; }
  const emailInput = document.getElementById('checkoutEmail');
  const email = (emailInput && emailInput.value.trim()) || (window.currentUser && window.currentUser.email) || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast('Enter a receipt email in your bag before paying.', 'warn');
    if (emailInput) emailInput.focus();
    return;
  }
  const channel = 'mobile_money';
  const paystackButton = document.getElementById('paystackCheckoutButton');
  paystackCheckoutInProgress = true;
  paystackCheckoutRedirecting = false;
  if (paystackButton) {
    paystackButton.disabled = true;
    paystackButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to Paystack…';
  }
  toast('Connecting to Paystack…', 'info');
  try {
    const response = await fetch(`${CONFIG.api}/api/payments/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        channel,
        coupon: STATE.appliedCoupon,
        items: STATE.cart.map(item => ({
          id: item.id, name: item.name, quantity: item.qty, price: item.price, size: item.size, color: item.color
        }))
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success || !result.authorization_url) {
      toast(result.message || 'Paystack is not ready yet.', 'warn');
      return;
    }
    const checkoutUrl = new URL(result.authorization_url);
    if (checkoutUrl.protocol !== 'https:' ||
      !/(^|\.)paystack\.com$/i.test(checkoutUrl.hostname)) {
      toast('Paystack returned an invalid checkout link. Please try again or contact the store.', 'warn');
      return;
    }
    toast('Opening secure Paystack checkout. Complete payment on Paystack to confirm your order.', 'success');
    paystackCheckoutRedirecting = true;
    window.location.href = result.authorization_url;
  } catch (error) {
    console.error('Could not start Paystack checkout:', error);
    toast('Could not connect to Paystack. Please try again shortly.', 'warn');
  } finally {
    if (!paystackCheckoutRedirecting) {
      paystackCheckoutInProgress = false;
      if (paystackButton) {
        paystackButton.disabled = !paystackCheckoutReady;
        paystackButton.innerHTML = '<i class="fas fa-lock"></i> Pay with Paystack';
      }
    }
  }
}

async function verifyPaystackReturn() {
  const params = new URLSearchParams(window.location.search);
  const reference = params.get('reference') || params.get('trxref');
  if (!reference) return;
  try {
    const response = await fetch(`${CONFIG.api}/api/payments/verify/${encodeURIComponent(reference)}`);
    const result = await response.json();
    if (response.ok && result.success) {
      STATE.cart = [];
      saveCartToStorage();
      renderCart();
      toast(`Payment confirmed${result.orderId ? ` · Order ${result.orderId}` : ''}.`, 'success');
    } else {
      toast(result.message || 'Payment was not completed.', 'warn');
    }
    const remainingParams = new URLSearchParams(window.location.search);
    remainingParams.delete('reference');
    remainingParams.delete('trxref');
    const remainingQuery = remainingParams.toString();
    const cleanUrl = `${window.location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch (error) {
    console.error('Could not verify Paystack payment:', error);
    toast('Could not verify the Paystack payment.', 'warn');
  }
}

// ==========================================
// SIZE GUIDE MODAL
// ==========================================
function openSizeGuide() {
  const modal = document.getElementById('sizeGuideModal');
  const backdrop = document.getElementById('sizeGuideBackdrop');
  if (modal && backdrop) {
    if (STATE.currentModalProduct) {
      if (STATE.currentModalProduct.type === 'shoe') switchSgTab('shoes');
      else if (STATE.currentModalProduct.type === 'dress') switchSgTab('women');
      else if (STATE.currentModalProduct.type === 'pants') switchSgTab('pants');
      else switchSgTab('men');
    }
    modal.classList.add('active');
    backdrop.classList.add('active');
  }
}
function closeSizeGuide() {
  const modal = document.getElementById('sizeGuideModal');
  const backdrop = document.getElementById('sizeGuideBackdrop');
  if (modal) modal.classList.remove('active');
  if (backdrop) backdrop.classList.remove('active');
}

function switchSgTab(tabName, btnElement) {
  document.querySelectorAll('.sg-tab').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');
  else {
    const autoBtn = document.querySelector(`.sg-tab[data-tab="${tabName}"]`);
    if (autoBtn) autoBtn.classList.add('active');
  }
  const content = document.getElementById('sgContent');
  if (!content) return;

  if (tabName === 'shoes') {
    content.innerHTML = `
      <h4><i class="fas fa-shoe-prints"></i> Footwear & Sneaker Sizing Chart</h4>
      <p class="sg-hint">Measure your foot from heel to toe in centimeters for the perfect fit.</p>
      <div class="table-scroll">
        <table class="sg-table">
          <thead><tr><th>EU Size</th><th>US Men</th><th>US Women</th><th>UK</th><th>Foot Length (CM)</th></tr></thead>
          <tbody>
            <tr><td><strong>37</strong></td><td>-</td><td>6.0</td><td>4.0</td><td>23.5 cm</td></tr>
            <tr><td><strong>38</strong></td><td>-</td><td>7.0</td><td>5.0</td><td>24.0 cm</td></tr>
            <tr><td><strong>39</strong></td><td>6.5</td><td>8.0</td><td>6.0</td><td>24.5 cm</td></tr>
            <tr><td><strong>40</strong></td><td>7.5</td><td>8.5</td><td>6.5</td><td>25.0 cm</td></tr>
            <tr><td><strong>41</strong></td><td>8.0</td><td>9.5</td><td>7.5</td><td>25.5 cm</td></tr>
            <tr><td><strong>42</strong></td><td>8.5</td><td>10.0</td><td>8.0</td><td>26.0 cm</td></tr>
            <tr><td><strong>43</strong></td><td>9.5</td><td>11.0</td><td>9.0</td><td>26.5 cm</td></tr>
            <tr><td><strong>44</strong></td><td>10.0</td><td>11.5</td><td>9.5</td><td>27.0 cm</td></tr>
            <tr><td><strong>45</strong></td><td>11.0</td><td>12.5</td><td>10.5</td><td>28.0 cm</td></tr>
          </tbody>
        </table>
      </div>`;
  } else if (tabName === 'women') {
    content.innerHTML = `
      <h4><i class="fas fa-female"></i> Women's Apparel & Dresses Sizing</h4>
      <p class="sg-hint">Designed with Fashion Nova sculpting stretch for regular & curve silhouettes.</p>
      <div class="table-scroll">
        <table class="sg-table">
          <thead><tr><th>Size</th><th>UK / Ghana</th><th>US</th><th>Bust (Inches)</th><th>Waist (Inches)</th><th>Hips (Inches)</th></tr></thead>
          <tbody>
            <tr><td><strong>XS</strong></td><td>UK 6</td><td>US 2</td><td>32 - 33"</td><td>24 - 25"</td><td>34 - 35"</td></tr>
            <tr><td><strong>S</strong></td><td>UK 8</td><td>US 4</td><td>34 - 35"</td><td>26 - 27"</td><td>36 - 37"</td></tr>
            <tr><td><strong>M</strong></td><td>UK 10</td><td>US 6</td><td>36 - 37"</td><td>28 - 29"</td><td>38 - 39"</td></tr>
            <tr><td><strong>L</strong></td><td>UK 12</td><td>US 8</td><td>38 - 40"</td><td>30 - 32"</td><td>40 - 42"</td></tr>
            <tr><td><strong>XL</strong></td><td>UK 14</td><td>US 10-12</td><td>41 - 43"</td><td>33 - 35"</td><td>43 - 45"</td></tr>
            <tr><td><strong>1X (Curve)</strong></td><td>UK 16</td><td>US 14-16</td><td>44 - 46"</td><td>36 - 38"</td><td>46 - 48"</td></tr>
            <tr><td><strong>2X (Curve)</strong></td><td>UK 18</td><td>US 18-20</td><td>47 - 49"</td><td>39 - 41"</td><td>49 - 51"</td></tr>
          </tbody>
        </table>
      </div>`;
  } else if (tabName === 'pants') {
    content.innerHTML = `
      <h4><i class="fas fa-ruler-horizontal"></i> Pants, Joggers & Baggy Denim Jeans</h4>
      <p class="sg-hint">For relaxed 90s streetwear stacks, stay true to waist size.</p>
      <div class="table-scroll">
        <table class="sg-table">
          <thead><tr><th>Waist Tag</th><th>Standard</th><th>Waist (Inches)</th><th>Hips (Inches)</th><th>Length / Inseam</th></tr></thead>
          <tbody>
            <tr><td><strong>30W</strong></td><td>S</td><td>30 - 31"</td><td>38"</td><td>31"</td></tr>
            <tr><td><strong>32W</strong></td><td>M</td><td>32 - 33"</td><td>40"</td><td>32"</td></tr>
            <tr><td><strong>34W</strong></td><td>L</td><td>34 - 35"</td><td>42"</td><td>32"</td></tr>
            <tr><td><strong>36W</strong></td><td>XL</td><td>36 - 37"</td><td>44"</td><td>33"</td></tr>
            <tr><td><strong>38W</strong></td><td>2XL</td><td>38 - 40"</td><td>46"</td><td>33"</td></tr>
          </tbody>
        </table>
      </div>`;
  } else {
    content.innerHTML = `
      <h4><i class="fas fa-tshirt"></i> Men's Tops, Tees & Quarter-Zips</h4>
      <p class="sg-hint">Heavyweight streetwear cut with drop shoulders.</p>
      <div class="table-scroll">
        <table class="sg-table">
          <thead><tr><th>Size</th><th>Chest (Inches)</th><th>Length (Inches)</th><th>Shoulder Width</th></tr></thead>
          <tbody>
            <tr><td><strong>S</strong></td><td>36 - 38"</td><td>28"</td><td>18"</td></tr>
            <tr><td><strong>M</strong></td><td>39 - 41"</td><td>29"</td><td>19"</td></tr>
            <tr><td><strong>L</strong></td><td>42 - 44"</td><td>30"</td><td>20"</td></tr>
            <tr><td><strong>XL</strong></td><td>45 - 47"</td><td>31"</td><td>21"</td></tr>
            <tr><td><strong>2XL</strong></td><td>48 - 50"</td><td>32"</td><td>22"</td></tr>
            <tr><td><strong>3XL</strong></td><td>51 - 53"</td><td>33"</td><td>23"</td></tr>
          </tbody>
        </table>
      </div>`;
  }
}

// ==========================================
// CATEGORY NAV / FILTER / SORT
// ==========================================
function openCategoryPage(cat) {
  closeMobileNav();
  const homeView = document.getElementById('home-view');
  const shopView = document.getElementById('shop-view');
  if (homeView) homeView.style.display = 'none';
  if (shopView) shopView.style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });

  STATE.cat = cat;
  const sneakerFeature = document.getElementById('sneakerFeature');
  if (sneakerFeature) sneakerFeature.hidden = cat !== 'sneakers';
  STATE.filters = { bf: false, cat: [] };
  STATE.priceFilter = null;
  STATE.sortBy = 'featured';
  const map = {
    'all': 'All Streetwear & Essentials', 'mens-shirts': "Men's Shirts & Tops",
    'women': "Women's Fashion", 'men': "Men's Streetwear",
    'sale': 'Sale & Discounted Styles',
    'womens-dresses': "Women's Dresses & Fits", 'sneakers': 'Sneakers & Shoes',
    'birkenstock': 'Slides & Birkenstocks', 'mens-jeans': 'Baggy Denim & Jeans',
    'mens-joggers': 'Heavy Joggers & Sets', 'mens-watches': 'Watches & Jewelry',
    'womens-bags': "Women's Handbags", 'womens-slippers': "Women's Slippers",
    'perfumes': 'Perfumes', 'jewelry': 'Jewelry',
    'mens-caps': 'Headwear & Caps', 'mens-underwear': "Men's Underwear Essentials"
  };
  const managedCategory = storeCategories.find(category => category.slug === cat);
  if (managedCategory) map[cat] = managedCategory.name;

  const titleEl = document.getElementById('shop-title');
  const catEl = document.getElementById('bCat');
  if (titleEl) titleEl.innerText = (map[cat] || cat).toUpperCase();
  if (catEl) catEl.innerText = map[cat] || cat;
  applyFilters();

  // REMEMBER THIS VIEW FOR REFRESH
  sessionStorage.setItem('ktimes_last_view', 'shop');
  sessionStorage.setItem('ktimes_last_cat', cat);
}

function openBlackFridayPage() {
  openCategoryPage('all');

  const products = allProducts.filter(product =>
    product.promo && product.promo.toLowerCase().includes('black friday')
  );
  const titleEl = document.getElementById('shop-title');
  const categoryEl = document.getElementById('bCat');
  const countEl = document.getElementById('pCount');

  if (titleEl) titleEl.innerText = 'BLACK FRIDAY VIBES';
  if (categoryEl) categoryEl.innerText = 'Black Friday';
  if (countEl) countEl.innerText = `${products.length} products`;
  loadProducts(products, 'shopGrid');
}

function goHome() {
  closeMobileNav();
  const homeView = document.getElementById('home-view');
  const shopView = document.getElementById('shop-view');
  if (shopView) shopView.style.display = 'none';
  if (homeView) homeView.style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  
  // REMEMBER HOME VIEW FOR REFRESH
  sessionStorage.setItem('ktimes_last_view', 'home');
  sessionStorage.removeItem('ktimes_last_cat');
}

function toggleCategoryFilter(subCat, checkbox) {
  if (checkbox.checked) {
    if (!STATE.filters.cat.includes(subCat)) STATE.filters.cat.push(subCat);
  } else {
    STATE.filters.cat = STATE.filters.cat.filter(c => c !== subCat);
  }
  applyFilters();
}

function filterByPrice(range) {
  closeMobileNav();
  STATE.priceFilter = range;
  openCategoryPage('all');
  const titleEl = document.getElementById('shop-title');
  const bCat = document.getElementById('bCat');
  const rangeLabels = {
    'under-150': 'Under GH₵ 150 Deals', '150-250': 'GH₵ 150 - GH₵ 250 Deals',
    '250-350': 'GH₵ 250 - GH₵ 350 Deals', 'over-350': 'Over GH₵ 350 Luxury Drops'
  };
  if (titleEl) titleEl.innerText = (rangeLabels[range] || range).toUpperCase();
  if (bCat) bCat.innerText = rangeLabels[range] || range;
  applyFilters();
}

function sortProducts(criteria) { STATE.sortBy = criteria; applyFilters(); }

function applyFilters() {
  let f = allProducts;
  if (STATE.cat === 'women') {
    f = f.filter(p => ['womens-dresses', 'womens-bags', 'womens-slippers'].includes(p.category));
  } else if (STATE.cat === 'men') {
    f = f.filter(p => p.category.startsWith('mens-'));
  } else if (STATE.cat === 'sale') {
    f = f.filter(p => Number(p.orig) > Number(p.price));
  } else if (STATE.cat !== 'all') {
    f = f.filter(p => p.category === STATE.cat);
  }
  if (STATE.filters.cat.length) f = f.filter(p => STATE.filters.cat.includes(p.sub));
  if (STATE.filters.bf) f = f.filter(p => p.orig > p.price);
  if (STATE.priceFilter) {
    if (STATE.priceFilter === 'under-150') f = f.filter(p => p.price <= 150);
    else if (STATE.priceFilter === '150-250') f = f.filter(p => p.price > 150 && p.price <= 250);
    else if (STATE.priceFilter === '250-350') f = f.filter(p => p.price > 250 && p.price <= 350);
    else if (STATE.priceFilter === 'over-350') f = f.filter(p => p.price > 350);
  }
  if (STATE.sortBy === 'price-low') f.sort((a, b) => a.price - b.price);
  else if (STATE.sortBy === 'price-high') f.sort((a, b) => b.price - a.price);
  else if (STATE.sortBy === 'discount') f.sort((a, b) => calcDisc(b) - calcDisc(a));
  else if (STATE.sortBy === 'newest') f.sort((a, b) => b.id - a.id);

  const countEl = document.getElementById('pCount');
  if (countEl) countEl.innerText = `${f.length} products`;
  loadProducts(f, 'shopGrid');
}

function filterTab(tab, btn) {
  document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  let f = allProducts;
  
  // Black Friday & Special Label Filters
  if (tab === 'blackfriday') {
    f = f.filter(p => p.promo && p.promo.toLowerCase().includes('black friday'));
  } else if (tab === 'sale') {
    f = f.filter(p => p.orig > p.price);
  } else if (tab === 'dresses') {
    f = f.filter(p => p.sub === 'dresses');
  } else if (tab === 'jeans') {
    f = f.filter(p => p.sub === 'pants');
  } else if (tab === 'new') {
    f = f.slice(0, 8);
  } else if (tab === 'sets') {
    f = f.filter(p => p.category === 'mens-joggers' || p.category === 'mens-shirts');
  }
  
  loadProducts(f, 'homeGrid');
}

function searchProducts() {
  const input = document.getElementById('searchInput') || document.getElementById('mobileSearchInput');
  if (!input) return;
  const q = input.value.trim().toLowerCase();
  const shopView = document.getElementById('shop-view');
  const isShopOpen = shopView && shopView.style.display !== 'none';
  let f = allProducts;
  if (q) {
    f = allProducts.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q)
    );
  }
  if (isShopOpen) {
    loadProducts(f, 'shopGrid');
    const countEl = document.getElementById('pCount');
    if (countEl) countEl.innerText = `${f.length} results`;
  } else {
    loadProducts(f, 'homeGrid');
    const target = document.getElementById('homeGrid');
    if (q && target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function toggleF(el) {
  const body = el.nextElementSibling;
  const icon = el.querySelector('i');
  if (body) {
    body.classList.toggle('collapsed');
    if (icon) icon.className = body.classList.contains('collapsed') ? 'fas fa-plus' : 'fas fa-minus';
  }
}

// ============================================================
// Passwordless email sign-in.
// ============================================================
const FN = {
  email: '',
  name: '',
  resendTimer: null
};

function fnCheckOtp() {
  const input = document.getElementById('fnOtp');
  const btn = document.getElementById('fnVerifyOtpButton');
  const v = input ? input.value.trim() : '';
  if (btn) btn.classList.toggle('ready', /^\d{6}$/.test(v));
}

// ---- ACCOUNT MENU + LEGAL PAGES (uses the existing Info Modal) ----
function showAccountSectionFallback(key) {
  const data = {
    account: { title: "My Account", html: `<p>Welcome${window.currentUser ? ', <b>' + escapeHtml(window.currentUser.email || 'member') + '</b>' : ''}.</p><ul><li><b>VIP status:</b> ${window.currentUser ? 'Active' : 'Sign in to activate'}</li><li><b>Saved wishlist:</b> ${STATE.wishlist.length} item(s)</li><li><b>Wallet balance:</b> GH₵ 0.00 (promo credits shown at checkout)</li></ul><button class="info-cta" onclick="${window.currentUser ? 'handleLogout()' : "document.getElementById('fnEmail') && fnShowEmail()"}">${window.currentUser ? 'Log Out' : 'Log In / Sign Up'}</button>` },
    orders: { title: "My Orders", html: `<p>Track any KTIMES order instantly.</p><ul><li>🟢 Confirmed – payment received</li><li>🟡 Packed – handed to courier</li><li>🔵 Out for delivery</li><li>✅ Delivered</li></ul><p>Have an order ID? Message us and we'll send a live status.</p><button class="info-cta" onclick="window.open('https://wa.me/${CONFIG.wa}?text=Track%20my%20order%20ID%20%23','_blank')">Track On WhatsApp</button>` },
    myinfo: { title: "My Info", html: `<p>Manage your KTIMES profile details.</p><ul><li><b>Email:</b> ${window.currentUser ? window.currentUser.email : '— sign in —'}</li><li><b>Delivery city:</b> Accra</li><li><b>Preferred pay:</b> MoMo / Card</li></ul><button class="info-cta" onclick="window.open('https://wa.me/${CONFIG.wa}?text=Update%20my%20KTIMES%20profile','_blank')">Update On WhatsApp</button>` },
    notifications: { title: "Notifications", html: `<p>You're in control of KTIMES alerts.</p><ul><li>🔥 Flash sale & Black Friday drops</li><li>📦 Order & delivery updates</li><li>💳 MoMo payment receipts</li><li>🎁 VIP voucher codes</li></ul><button class="info-cta" onclick="toast('Preferences saved!','success')">Save Preferences</button>` },
    privacy: { title: "Privacy Policy", html: `<p>KTIMES COLLECTION uses your email to deliver sign-in codes and support your orders.</p><ul><li>We do not sell your data.</li><li>Sign-in codes expire after five minutes and are never returned to the browser.</li><li>Request account deletion anytime via WhatsApp.</li></ul><button class="info-cta" onclick="window.open('https://wa.me/${CONFIG.wa}?text=Privacy%20request','_blank')">Contact Us</button>` },
    terms: { title: "Terms and Conditions", html: `<p>By using KTIMES Collections you agree to:</p><ul><li>Genuine quality, verified fit guarantee.</li><li>7-day hassle-free size exchanges in Accra & Kumasi.</li><li>Prices as marked; Black Friday deals non-combinable with some coupons.</li><li>Orders confirmed via WhatsApp / MoMo.</li></ul>` },
    notice: { title: "California Notice of Collection", html: `<p>For visitors from California, KTIMES collects: name, email, phone, delivery address, and order details — solely to process and ship your order. We do not sell personal information.</p>` }
  };
  const d = data[key]; if (!d) return;
  document.getElementById('infoModalTitle').innerText = d.title;
  document.getElementById('infoModalBody').innerHTML = d.html;
  document.getElementById('infoModal').classList.add('active');
  document.getElementById('infoBackdrop').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function showAuthStep(step) {
  document.querySelectorAll('.fn-step').forEach(element => element.classList.remove('active'));
  const activeStep = document.getElementById(`fn-step-${step}`);
  if (activeStep) activeStep.classList.add('active');
}

function fnShowEmail() {
  const message = document.getElementById('fnEmailMessage');
  if (message) message.textContent = '';
  showAuthStep('email');
}

function fnShowAccount() {
  const user = window.currentUser;
  if (!user) {
    fnShowEmail();
    return;
  }
  const profile = window.currentProfile || {};
  const email = profile.email || user.email || '';
  const name = profile.name || email || 'KTIMES customer';
  document.getElementById('fnAccountName').textContent = name;
  document.getElementById('fnAccountDetail').textContent = email;
  const nameForm = document.getElementById('fnAccountNameForm');
  const nameInput = document.getElementById('fnAccountNameInput');
  if (nameForm) nameForm.style.display = profile.name ? 'none' : 'block';
  if (nameInput) nameInput.value = profile.name || '';
  showAuthStep('account');
}

async function fnSaveAccountName() {
  const input = document.getElementById('fnAccountNameInput');
  const message = document.getElementById('fnAccountNameMessage');
  const name = input ? input.value.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 80) {
    if (message) message.textContent = 'Enter a name of 1 to 80 characters.';
    return;
  }
  if (message) message.textContent = 'Saving your name...';
  try {
    const result = await authApiRequest('profile', { name });
    setCurrentCustomer(result.user);
    fnShowAccount();
    toast('Your account initials have been updated.', 'success');
  } catch (error) {
    console.error('Could not update customer name:', error);
    if (message) message.textContent = error.message;
  }
}

function fnShowOtp(message) {
  const label = document.getElementById('fnOtpTarget');
  if (label) label.textContent = FN.email;
  const input = document.getElementById('fnOtp');
  if (input) input.value = '';
  const hint = document.getElementById('fnOtpHint');
  if (hint) hint.textContent = message || 'Enter the code before it expires.';
  fnCheckOtp();
  showAuthStep('otp');
}

async function authApiRequest(endpoint, payload) {
  const response = await fetch(`${CONFIG.api}/api/auth/${endpoint}`, {
    method: payload ? 'POST' : 'GET',
    credentials: 'include',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined
  });
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error('The sign-in service returned an unreadable response.');
  }
  if (!response.ok) {
    const requestError = new Error(result.message || 'The sign-in request could not be completed.');
    requestError.retryAfterSeconds = Number(result.retryAfterSeconds) || 0;
    throw requestError;
  }
  return result;
}

function setResendCooldown(seconds) {
  if (FN.resendTimer) clearTimeout(FN.resendTimer);
  const button = document.getElementById('fnResendCode');
  if (!button) return;
  const deadline = Date.now() + seconds * 1000;
  const update = () => {
    const remaining = Math.ceil((deadline - Date.now()) / 1000);
    if (remaining <= 0) {
      button.disabled = false;
      button.textContent = 'Resend code';
      FN.resendTimer = null;
      return;
    }
    button.disabled = true;
    button.textContent = `Resend code in ${remaining}s`;
    FN.resendTimer = setTimeout(update, 1000);
  };
  update();
}

async function fnContinueFromEmail() {
  const emailInput = document.getElementById('fnEmail');
  const nameInput = document.getElementById('fnName');
  const message = document.getElementById('fnEmailMessage');
  const button = document.getElementById('fnContinueEmail');
  const email = emailInput ? emailInput.value.trim().toLowerCase() : '';
  const name = nameInput ? nameInput.value.trim().replace(/\s+/g, ' ') : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (message) message.textContent = 'Enter a valid email address.';
    return;
  }
  if (name.length > 80) {
    if (message) message.textContent = 'Your name must be 80 characters or fewer.';
    return;
  }
  if (button) button.disabled = true;
  if (message) message.textContent = 'Sending your secure code...';
  try {
    const result = await authApiRequest('otp/request', { email });
    FN.email = email;
    FN.name = name;
    fnShowOtp(`${result.message} The code expires in 5 minutes.`);
    setResendCooldown(Number(result.resendAfterSeconds) || 60);
  } catch (error) {
    console.error('Could not request customer email code:', error);
    if (message) {
      if (error.message && (error.message.includes('fetch') || error.message.includes('Failed to fetch') || error.message.includes('NetworkError'))) {
        message.innerHTML = '⚠️ Store server offline. Run <code>npm start</code> in terminal to enable real email codes.';
      } else {
        message.textContent = error.message;
      }
    }
    if (error.retryAfterSeconds) setResendCooldown(error.retryAfterSeconds);
  } finally {
    if (button) button.disabled = false;
  }
}

async function fnResendCode() {
  const button = document.getElementById('fnResendCode');
  const hint = document.getElementById('fnOtpHint');
  if (!FN.email || (button && button.disabled)) return;
  if (button) button.disabled = true;
  if (hint) hint.textContent = 'Sending a new code...';
  try {
    const result = await authApiRequest('otp/request', { email: FN.email });
    if (hint) hint.textContent = `${result.message} The code expires in 5 minutes.`;
    setResendCooldown(Number(result.resendAfterSeconds) || 60);
  } catch (error) {
    console.error('Could not resend customer email code:', error);
    if (hint) hint.textContent = error.message;
    setResendCooldown(error.retryAfterSeconds || 30);
  }
}

async function fnVerifyOtp() {
  const input = document.getElementById('fnOtp');
  const code = input ? input.value.trim() : '';
  const hint = document.getElementById('fnOtpHint');
  const button = document.getElementById('fnVerifyOtpButton');
  if (!/^\d{6}$/.test(code) || !FN.email) {
    if (hint) hint.textContent = 'Enter the 6-digit code from your email.';
    return;
  }
  if (button) button.disabled = true;
  if (hint) hint.textContent = 'Verifying your code...';
  try {
    const result = await authApiRequest('otp/verify', { email: FN.email, code, name: FN.name });
    setCurrentCustomer(result.user);
    closeLoginModal();
    toast('You are signed in to KTIMES COLLECTION.', 'success');
  } catch (error) {
    console.error('Could not verify customer email code:', error);
    if (hint) hint.textContent = error.message;
  } finally {
    if (button) button.disabled = false;
  }
}

async function handleLogout() {
  if (!window.currentUser) return;
  try {
    await authApiRequest('logout', {});
    setCurrentCustomer(null);
    closeLoginModal();
    toast('You have signed out.', 'success');
  } catch (error) {
    console.error('Could not sign out the customer:', error);
    toast(error.message, 'warn');
  }
}

function getCustomerInitials(name, email) {
  const nameParts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (nameParts.length > 1) {
    return `${nameParts[0].charAt(0)}${nameParts[nameParts.length - 1].charAt(0)}`.toUpperCase();
  }
  if (nameParts.length === 1) return nameParts[0].slice(0, 2).toUpperCase();

  const emailName = String(email || '').split('@')[0];
  const emailParts = emailName.split(/[._-]+/).filter(Boolean);
  if (emailParts.length > 1) {
    return `${emailParts[0].charAt(0)}${emailParts[emailParts.length - 1].charAt(0)}`.toUpperCase();
  }
  return emailName.charAt(0).toUpperCase();
}

function updateAccountUI() {
  const button = document.getElementById('accountBtn');
  if (!button) return;
  const user = window.currentUser;
  if (user) {
    const profile = window.currentProfile || {};
    const name = profile.name || user.name || user.email || 'Account';
    const initials = getCustomerInitials(name === user.email ? '' : name, user.email);
    button.classList.add('account-signed-in');
    button.innerHTML = `<i class="fas fa-user-check account-user-icon" aria-hidden="true"></i><span id="accountIdentity">${escapeHtml(initials)}</span>`;
    button.title = `${name} (${initials}) — account and sign out`;
    button.setAttribute('aria-label', `${name} (${initials}), account menu`);
  } else {
    button.classList.remove('account-signed-in');
    button.innerHTML = '<i class="far fa-user"></i><span id="accountIdentity">Sign in</span>';
    button.title = 'Sign in to KTIMES COLLECTION';
    button.setAttribute('aria-label', 'Sign in to KTIMES COLLECTION');
  }
}

function setCurrentCustomer(user) {
  authStateVersion += 1;
  window.currentUser = user;
  window.currentProfile = user;
  updateAccountUI();
}

async function restoreCustomerSession() {
  const startingVersion = authStateVersion;
  try {
    const result = await authApiRequest('session');
    if (authStateVersion !== startingVersion) return;
    window.currentUser = result.user;
    window.currentProfile = result.user;
  } catch (error) {
    console.error('Could not restore the customer session:', error);
    if (authStateVersion !== startingVersion) return;
    window.currentUser = null;
    window.currentProfile = null;
  }
  updateAccountUI();
}

function onAccountClick() {
  document.getElementById('loginModal').classList.add('active');
  if (window.currentUser) fnShowAccount();
  else fnShowEmail();
}

function closeLoginModal() {
  document.getElementById('loginModal').classList.remove('active');
  const otp = document.getElementById('fnOtp');
  if (otp) otp.value = '';
  const name = document.getElementById('fnName');
  if (name) name.value = '';
  FN.email = '';
  FN.name = '';
  if (FN.resendTimer) clearTimeout(FN.resendTimer);
  FN.resendTimer = null;
  showAuthStep('email');
}

function showAccountSection(key) {
  const user = window.currentUser;
  if (key === 'account') {
    if (user) fnShowAccount();
    else fnShowEmail();
    return;
  }
  if (key === 'myinfo') {
    if (!user) {
      toast('Sign in to view your account information.', 'warn');
      fnShowEmail();
      return;
    }
    const profile = window.currentProfile || {};
    const body = document.getElementById('infoModalBody');
    document.getElementById('infoModalTitle').textContent = 'My Info';
    body.innerHTML = `<p><b>Email:</b> ${escapeHtml(profile.email || user.email || '')}</p>`;
    document.getElementById('infoModal').classList.add('active');
    document.getElementById('infoBackdrop').classList.add('active');
    document.body.style.overflow = 'hidden';
    return;
  }
  showAccountSectionFallback(key);
}

// ==========================================
// GENERIC INFO MODAL CONTENT
// ==========================================
const INFO_CONTENT = {
  help: {
    title: "Help Center",
    html: `
      <h4>How can we help?</h4>
      <p>Our Accra-based support team replies within minutes on WhatsApp and MoMo chat.</p>
      <ul>
        <li><strong>Order issues:</strong> tap <em>Track Order</em> below or message us.</li>
        <li><strong>Size questions:</strong> open the <em>Size Guide</em> in Quick Links.</li>
        <li><strong>Payment (MoMo / Card):</strong> we confirm instantly via WhatsApp.</li>
      </ul>
      <button class="info-cta" onclick="window.open('https://wa.me/233557584205?text=Hi%20KTIMES%2C%20I%20need%20help','_blank')">Chat With Support Now</button>`
  },
  track: {
    title: "Track Your Order",
    html: `
      <p>Enter your order ID (from your WhatsApp confirmation) and we'll send a live status.</p>
      <ul>
        <li>🟢 <strong>Confirmed</strong> – payment received</li>
        <li>🟡 <strong>Packed</strong> – handed to courier</li>
        <li>🔵 <strong>Out for delivery</strong> – on its way to you</li>
        <li>✅ <strong>Delivered</strong> – enjoy your fit</li>
      </ul>
      <button class="info-cta" onclick="window.open('https://wa.me/233557584205?text=Track%20my%20order%20ID%20%23','_blank')">Track On WhatsApp</button>`
  },
  shipping: {
    title: "Shipping Information",
    html: `
      <p>Estimated delivery from order placement, including preparation and transit: <strong>Ghana 2–5 business days</strong>, <strong>Africa 4–7 business days</strong>, and <strong>international 4–11 business days</strong>.</p>
      <p>Delivery fees are arranged and paid directly between you and the assigned rider or carrier. KTIMES does not collect delivery charges through online checkout.</p>
      <p>Estimates exclude weekends and destination public holidays. Busy promotional periods, customs, and remote locations may extend delivery.</p>`
  },
  returns: {
    title: "Returns & Exchanges",
    html: `
      <p>We stand behind our fit. You have a <strong>7-day hassle-free window</strong> from delivery.</p>
      <ul>
        <li>Items must be unworn, unwashed, with tags attached.</li>
        <li>Free size exchanges in Accra & Kumasi.</li>
        <li>Refunds processed via MoMo within 48 hours of approval.</li>
        <li>Start a return by messaging us on WhatsApp with your order ID.</li>
      </ul>
      <button class="info-cta" onclick="window.open('https://wa.me/233557584205?text=I%20want%20to%20return%2Fexchange%20order%20ID%20%23','_blank')">Start A Return</button>`
  },
  story: {
    title: "Our Story",
    html: `
      <p>KTIMES Collections was born in Accra with one mission: bring premium, sculpted streetwear to Ghana at prices that respect the hustle.</p>
      <p>From heavyweight cotton tees to curve-hugging dresses and sneaker culture drops, every piece is quality-checked before it reaches your bag.</p>
      <h4>What we stand for</h4>
      <ul>
        <li>Genuine quality, verified fit</li>
        <li>Fast MoMo checkout & instant dispatch</li>
        <li>A community of ambassadors across Ghana</li>
      </ul>`
  },
  hq: {
    title: "Accra Headquarters",
    html: `
      <p>Our warehouse and studio live in the heart of Accra, Ghana.</p>
      <h4>📍 Location</h4>
      <p>Accra, Greater Accra Region, Ghana</p>
      <h4>🕘 Hours</h4>
      <p>Mon–Sat · 9:00 AM – 6:00 PM (GMT)</p>
      <button class="info-cta" onclick="window.open('https://www.google.com/maps/search/Accra+Ghana','_blank')">Open In Maps</button>`
  },
  ambassador: {
    title: "Ambassador Program",
    html: `
      <p>Wear KTIMES. Get paid. Our ambassadors receive exclusive drops, discount codes to share, and commission on every sale they drive.</p>
      <h4>Requirements</h4>
      <ul>
        <li>Active on Instagram or TikTok</li>
        <li>Love for streetwear & Ghanaian style</li>
        <li>Willingness to create content</li>
      </ul>
      <button class="info-cta" onclick="window.open('https://wa.me/233557584205?text=I%20want%20to%20join%20the%20KTIMES%20Ambassador%20Program','_blank')">Apply On WhatsApp</button>`
  },
  sustainability: {
    title: "Sustainability",
    html: `
      <p>KTIMES is committed to reducing waste across our supply chain.</p>
      <ul>
        <li>Recycled & recyclable packaging</li>
        <li>Local production to cut shipping emissions</li>
        <li>Made-to-order drops to avoid overstock</li>
        <li>Repair & exchange culture over landfill</li>
      </ul>`
  },
  giftcards: {
    title: "Gift Cards",
    html: `
      <p>Give the gift of fit. KTIMES digital gift cards come in GH₵ 100, 200, 500, and custom amounts.</p>
      <p>Delivered instantly to the recipient's WhatsApp or email with a redeemable code.</p>
      <button class="info-cta" onclick="window.open('https://wa.me/233557584205?text=I%20want%20to%20buy%20a%20KTIMES%20gift%20card','_blank')">Buy A Gift Card</button>`
  },
  contact: {
    title: "Contact Us",
    html: `
      <p>Need styling advice or have an urgent order inquiry? Our Accra team is available 7 days a week.</p>
      <ul>
        <li><strong>WhatsApp:</strong> +233 55 758 4205 (Fastest reply)</li>
        <li><strong>Email:</strong> support@ktimescollections.com</li>
        <li><strong>Hours:</strong> Mon–Sun · 8:00 AM – 9:00 PM (GMT)</li>
      </ul>
      <button class="info-cta" onclick="window.open('https://wa.me/233557584205?text=Hello%20KTIMES%20Support','_blank')">Message Us on WhatsApp</button>`
  },
  careers: {
    title: "Careers",
    html: `
      <p>Join the fastest-growing streetwear and fashion movement in West Africa. We are always scouting designers, logistics coordinators, models, and digital creatives.</p>
      <p>Send your portfolio or CV to <strong>careers@ktimescollections.com</strong> with your Instagram/portfolio handle.</p>`
  },
  stores: {
    title: "Our Stores & Pop-ups",
    html: `
      <p>Experience KTIMES in person across Accra. Explore new arrivals, try on your fits, and meet our style team.</p>
      <ul>
        <li><strong>Flagship Showroom:</strong> East Legon, Accra, Ghana</li>
        <li><strong>Pop-up Hubs:</strong> Kumasi Mall & Osu Oxford Street</li>
      </ul>`
  },
  blog: {
    title: "The KTIMES Edit / Blog",
    html: `
      <p>Streetwear culture, Accra nightlife style guides, drop recaps, and trend forecasts from the KTIMES creative team.</p>`
  },
  sitemap: {
    title: "Sitemap",
    html: `
      <p>Quick navigation across all departments:</p>
      <ul>
        <li><a onclick="openCategoryPage('womens-dresses')">Women's Dresses & Fits</a></li>
        <li><a onclick="openCategoryPage('mens-shirts')">Men's Tops & Tees</a></li>
        <li><a onclick="openCategoryPage('mens-jeans')">Denim & Baggy Jeans</a></li>
        <li><a onclick="openCategoryPage('sneakers')">Sneakers & Slides</a></li>
        <li><a onclick="filterTab('blackfriday')">Black Friday Deals</a></li>
      </ul>`
  },
  'giftcard-balance': {
    title: "Check Gift Card Balance",
    html: `
      <p>Enter your digital gift card code below to view your current remaining balance.</p>
      <div style="display:flex; gap:10px; margin:16px 0;">
        <input type="text" placeholder="Enter Gift Card Code" style="flex:1; padding:12px; border:1px solid #ccc; border-radius:4px;">
        <button class="info-cta" style="margin:0; width:auto;" onclick="toast('Valid card! Balance: GH₵ 250.00', 'success')">Check Balance</button>
      </div>`
  },
  terms: {
    title: "Terms of Service",
    html: `
      <p>Welcome to KTIMES Collections. By accessing our platform, shopping our collections, or subscribing to alerts, you agree to our terms of service, dispatch guidelines, and product use agreements.</p>`
  },
  privacy: {
    title: "Privacy Policy",
    html: `
      <p>We respect your privacy. Customer numbers, delivery locations, and order details are encrypted and solely used for order fulfillment, dispatch updates, and opted-in VIP alerts.</p>`
  },
  'promo-terms': {
    title: "Promotion Terms & Conditions",
    html: `
      <p>Promo codes such as <strong>KTIMES10</strong> and <strong>KTIMES20</strong> are valid for online checkouts and WhatsApp reservations. Discounts apply to item totals and cannot be stacked on select flash clearance items.</p>`
  },
  'supply-chain': {
    title: "California Supply Chains Act & Ethical Sourcing",
    html: `
      <p>KTIMES enforces zero tolerance for forced labor, unsafe workshop conditions, or unethical supply chain practices across our textile mills and manufacturing partners.</p>`
  },
  'privacy-choices': {
    title: "Your Privacy Choices",
    html: `
      <p>Manage your data preferences, opt out of personalized marketing tracking, and configure communication channels.</p>
      <div style="margin-top:16px;">
        <label style="display:flex; align-items:center; gap:10px; margin-bottom:12px;"><input type="checkbox" checked> Personalized Marketing & Product Suggestions</label>
        <label style="display:flex; align-items:center; gap:10px; margin-bottom:12px;"><input type="checkbox" checked> SMS / WhatsApp Cart Reminders</label>
        <button class="info-cta" onclick="toast('Preferences saved successfully!', 'success'); closeInfoModal();">Save Preferences</button>
      </div>`
  }
};

function handleFooterNewsletter() {
  const input = document.getElementById('footerSignupInput');
  if (!input) return;
  const val = input.value.trim();
  if (!val) {
    toast('Please enter a valid phone number or email.', 'warn');
    return;
  }
  toast('🎉 Welcome to KTIMES! Promo code KTIMES20 has been applied.', 'success');
  input.value = '';
}

function openInfoModal(key) {
  const data = INFO_CONTENT[key];
  if (!data) return;
  document.getElementById('infoModalTitle').innerText = data.title;
  document.getElementById('infoModalBody').innerHTML = data.html;
  document.getElementById('infoModal').classList.add('active');
  document.getElementById('infoBackdrop').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeInfoModal() {
  document.getElementById('infoModal').classList.remove('active');
  document.getElementById('infoBackdrop').classList.remove('active');
  document.body.style.overflow = '';
}

let aboutReturnFocus = null;
let aboutPreviousOverflow = '';
let aboutResumeStorefrontVideos = [];

function pauseStorefrontVideosForAbout() {
  const videos = [...document.querySelectorAll('#homeHeroVideo, #bfHeroVideo')];
  aboutResumeStorefrontVideos = videos.filter(video => !video.paused);
  videos.forEach(video => video.pause());
}

function resumeStorefrontVideosAfterAbout() {
  const videos = aboutResumeStorefrontVideos;
  aboutResumeStorefrontVideos = [];
  videos.forEach(video => {
    const playAttempt = video.play();
    if (!playAttempt || typeof playAttempt.catch !== 'function') return;
    playAttempt.catch(error => {
      if (error.name === 'NotAllowedError') {
        console.warn('Storefront video autoplay was blocked after closing About.');
        return;
      }
      if (error.name !== 'AbortError') console.error('Unable to resume a storefront video after About.', error);
    });
  });
}

function playAboutPageVideo(video) {
  const playAttempt = video.play();
  if (!playAttempt || typeof playAttempt.catch !== 'function') return;

  playAttempt.catch(error => {
    if (error.name === 'NotAllowedError') {
      console.warn('Automatic playback was blocked for an About video; controls remain available.');
      return;
    }
    if (error.name !== 'AbortError') console.error('Unable to play an About video.', error);
  });
}

function startAboutVideos() {
  const page = document.getElementById('aboutPage');
  if (!page) return;

  page.addEventListener('scroll', updateAboutVideos, { passive: true });
  window.addEventListener('resize', updateAboutVideos);
  document.addEventListener('visibilitychange', updateAboutVideos);
  updateAboutVideos();
}

function updateAboutVideos() {
  const page = document.getElementById('aboutPage');
  if (!page || !page.classList.contains('active')) return;

  const viewport = page.getBoundingClientRect();
  const preloadMargin = 120;
  page.querySelectorAll('.about-hero-film, .about-story-card video').forEach(video => {
    const rect = video.getBoundingClientRect();
    const nearViewport = rect.bottom > viewport.top - preloadMargin &&
      rect.top < viewport.bottom + preloadMargin &&
      rect.right > viewport.left &&
      rect.left < viewport.right;

    if (nearViewport && video.paused) playAboutPageVideo(video);
    else if (!nearViewport && !video.paused) video.pause();
  });
}

function stopAboutVideos() {
  const page = document.getElementById('aboutPage');
  if (page) page.removeEventListener('scroll', updateAboutVideos);
  window.removeEventListener('resize', updateAboutVideos);
  document.removeEventListener('visibilitychange', updateAboutVideos);
  if (page) page.querySelectorAll('.about-hero-film, .about-story-card video').forEach(video => video.pause());
}

function openAboutPage() {
  const page = document.getElementById('aboutPage');
  if (!page || page.classList.contains('active')) return;

  aboutReturnFocus = document.activeElement;
  aboutPreviousOverflow = document.body.style.overflow;
  pauseStorefrontVideosForAbout();
  page.classList.add('active');
  page.setAttribute('aria-hidden', 'false');
  page.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  page.querySelector('.about-page-close').focus();
  startAboutVideos();

  const currentUrl = new URL(window.location.href);
  if (currentUrl.searchParams.get('view') === 'about') {
    currentUrl.searchParams.delete('view');
    window.history.replaceState(window.history.state, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
  }
}

function closeAboutPage() {
  const page = document.getElementById('aboutPage');
  if (!page || !page.classList.contains('active')) return;

  stopAboutVideos();
  page.classList.remove('active');
  page.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = aboutPreviousOverflow;
  resumeStorefrontVideosAfterAbout();
  if (aboutReturnFocus && typeof aboutReturnFocus.focus === 'function') {
    aboutReturnFocus.focus();
  }
  aboutReturnFocus = null;
}

function scrollAboutTo(sectionId) {
  const page = document.getElementById('aboutPage');
  const target = document.getElementById(sectionId);
  if (!page || !page.classList.contains('active') || !target || !page.contains(target)) return;
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  target.scrollIntoView({ behavior, block: 'start' });
}

document.addEventListener('keydown', event => {
  const page = document.getElementById('aboutPage');
  if (!page || !page.classList.contains('active')) return;

  if (event.key === 'Escape') {
    closeAboutPage();
    return;
  }

  if (event.key !== 'Tab') return;
  const focusable = [...page.querySelectorAll('a[href], button:not([disabled]), video[controls]')]
    .filter(element => element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    page.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

// ==========================================
// STANDALONE PDP CONTROLLER (product.html)
// ==========================================
let currentPdpProduct = null;
let pdpSelectedColor = null;
let pdpSelectedSize = null;
let pdpQty = 1;

function initPDP() {
  if (!allProducts || !allProducts.length) {
    allProducts = getLocalFallbackProducts();
  }
  const params = new URLSearchParams(window.location.search);
  const productId = parseInt(params.get('id') || '1', 10);
  
  currentPdpProduct = allProducts.find(p => p.id === productId) || allProducts[0];
  if (!currentPdpProduct) return;

  // Breadcrumbs
  const bCat = document.getElementById('pdp-breadcrumb-cat');
  if (bCat) {
    const catName = currentPdpProduct.category ? currentPdpProduct.category.toUpperCase().replace('-', ' ') : 'COLLECTION';
    bCat.innerText = catName;
    bCat.href = `index.html?cat=${currentPdpProduct.category || 'all'}`;
  }
  const bName = document.getElementById('pdp-breadcrumb-name');
  if (bName) bName.innerText = currentPdpProduct.name;

  // Main Image
  const mainImg = document.getElementById('pdp-main-image');
  if (mainImg) {
    mainImg.src = currentPdpProduct.image;
    mainImg.alt = currentPdpProduct.name;
  }

  // Titles & Description
  const titleEl = document.getElementById('pdp-title');
  if (titleEl) titleEl.innerText = currentPdpProduct.name;
  document.title = `${currentPdpProduct.name} | KTIMES COLLECTIONS`;

  const descEl = document.getElementById('pdp-desc');
  if (descEl) descEl.innerText = currentPdpProduct.description || "Crafted with premium materials for maximum durability and effortless luxury styling. Authentic KTIMES craftsmanship.";

  // Pricing
  const priceEl = document.getElementById('pdp-price');
  if (priceEl) priceEl.innerText = fmt(currentPdpProduct.price);

  const origPriceEl = document.getElementById('pdp-original-price');
  if (origPriceEl) {
    if (currentPdpProduct.orig && currentPdpProduct.orig > currentPdpProduct.price) {
      origPriceEl.innerText = fmt(currentPdpProduct.orig);
      origPriceEl.style.display = 'inline';
    } else {
      origPriceEl.style.display = 'none';
    }
  }

  const badgeEl = document.getElementById('pdp-sale-badge');
  if (badgeEl) {
    const disc = calcDisc(currentPdpProduct);
    if (disc > 0) {
      badgeEl.innerText = `Save ${disc}%`;
      badgeEl.style.display = 'inline-block';
    } else {
      badgeEl.style.display = 'none';
    }
  }

  const promoPriceEl = document.getElementById('pdp-promo-price');
  if (promoPriceEl) {
    promoPriceEl.innerText = (currentPdpProduct.price * 0.9).toFixed(2);
  }

  // Colors
  const colorContainer = document.querySelector('.color-options');
  const selectedColorLabel = document.getElementById('selected-color');
  if (colorContainer) {
    colorContainer.innerHTML = '';
    const colors = currentPdpProduct.colors && currentPdpProduct.colors.length > 0 
      ? currentPdpProduct.colors 
      : [{ name: 'Default', hex: '#111111' }];
    pdpSelectedColor = colors[0].name;
    if (selectedColorLabel) selectedColorLabel.innerText = pdpSelectedColor;

    colors.forEach((col, idx) => {
      const swatch = document.createElement('div');
      swatch.className = `color-swatch ${idx === 0 ? 'active' : ''}`;
      swatch.style.backgroundColor = col.hex || '#111';
      swatch.title = col.name;
      swatch.onclick = () => selectPdpColor(col.name, swatch);
      colorContainer.appendChild(swatch);
    });
  }

  // Sizes
  const sizeContainer = document.querySelector('.size-options');
  const selectedSizeLabel = document.getElementById('selected-size');
  pdpSelectedSize = null;
  if (selectedSizeLabel) {
    selectedSizeLabel.innerText = "Select a Size";
    selectedSizeLabel.style.color = 'var(--bf-red)';
  }

  if (sizeContainer) {
    sizeContainer.innerHTML = '';
    const sizes = currentPdpProduct.sizes && currentPdpProduct.sizes.length > 0 
      ? currentPdpProduct.sizes 
      : ["One Size"];
    
    // Auto-select if only 1 size
    if (sizes.length === 1) {
      pdpSelectedSize = sizes[0];
      if (selectedSizeLabel) {
        selectedSizeLabel.innerText = pdpSelectedSize;
        selectedSizeLabel.style.color = '#111';
      }
    }

    sizes.forEach(sz => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `size-btn ${pdpSelectedSize === sz ? 'active' : ''}`;
      chip.innerText = sz;
      chip.onclick = () => selectPdpSize(sz, chip);
      sizeContainer.appendChild(chip);
    });
  }

  // Reset Quantity
  pdpQty = 1;
  const qtyInput = document.getElementById('pdp-qty');
  if (qtyInput) qtyInput.value = pdpQty;

  // Suggested Products
  const suggestedGrid = document.getElementById('suggested-grid');
  if (suggestedGrid) {
    suggestedGrid.innerHTML = '';
    const related = allProducts.filter(p => p.id !== currentPdpProduct.id).slice(0, 4);
    related.forEach(p => {
      const card = createProductCard(p);
      suggestedGrid.appendChild(card);
    });
  }
}

function selectPdpColor(colorName, el) {
  pdpSelectedColor = colorName;
  const lbl = document.getElementById('selected-color');
  if (lbl) lbl.innerText = colorName;
  document.querySelectorAll('.color-options .color-swatch').forEach(s => s.classList.remove('active'));
  if (el) el.classList.add('active');
}

function selectPdpSize(sizeName, el) {
  pdpSelectedSize = sizeName;
  const lbl = document.getElementById('selected-size');
  if (lbl) {
    lbl.innerText = sizeName;
    lbl.style.color = '#111';
  }
  document.querySelectorAll('.size-options .size-btn').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
}

function changeQty(delta) {
  pdpQty = Math.max(1, Math.min(10, pdpQty + delta));
  const qtyInput = document.getElementById('pdp-qty');
  if (qtyInput) qtyInput.value = pdpQty;
}

function addPdpToCart() {
  if (!currentPdpProduct) return;
  if (!pdpSelectedSize) {
    toast('⚠️ Please select a size before adding to bag!', 'warn');
    const lbl = document.getElementById('selected-size');
    if (lbl) lbl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const existing = STATE.cart.find(item => 
    item.id === currentPdpProduct.id && 
    item.size === pdpSelectedSize && 
    item.color === pdpSelectedColor
  );

  if (existing) {
    existing.qty += pdpQty;
  } else {
    STATE.cart.push({
      cartItemId: getCartItemId(currentPdpProduct.id, pdpSelectedSize, pdpSelectedColor || 'Standard'),
      id: currentPdpProduct.id,
      name: currentPdpProduct.name,
      price: currentPdpProduct.price,
      image: currentPdpProduct.image,
      size: pdpSelectedSize,
      color: pdpSelectedColor || 'Standard',
      qty: pdpQty
    });
  }

  saveCartToStorage();
  renderCart();
  toast(`🛒 Added ${pdpQty}x ${currentPdpProduct.name} (${pdpSelectedSize}) to Bag!`, 'success');
  openCart();
}

function buyNowWithPaystack() {
  addPdpToCart();
}

function buyNowWhatsApp() {
  if (!currentPdpProduct) return;
  if (!pdpSelectedSize) {
    toast('⚠️ Please select a size before ordering!', 'warn');
    return;
  }

  const total = fmt(currentPdpProduct.price * pdpQty);
  const msg = encodeURIComponent(
    `Hello KTIMES Collections! 🛍️\n\nI want to order immediately:\n` +
    `• Product: ${currentPdpProduct.name}\n` +
    `• Size: ${pdpSelectedSize}\n` +
    `• Color: ${pdpSelectedColor || 'Standard'}\n` +
    `• Quantity: ${pdpQty}\n` +
    `• Total: ${total}\n\n` +
    `Please confirm stock and send delivery details for Accra/Ghana.`
  );

  window.open(`https://wa.me/${CONFIG.wa}?text=${msg}`, '_blank');
}

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  normalizeCartItems();
  renderCart();
  syncPaymentAvailability();
  updateWishlistBadge();
  // Show local products immediately while the API catalog loads.
  allProducts = getLocalFallbackProducts();
  loadProducts(allProducts, 'homeGrid');
  loadProducts(allProducts, 'shopGrid');
  restoreViewIfNeeded();
  fetchProductsFromBackend();
  startLandscapePlaylists();
  verifyPaystackReturn();
  if (new URLSearchParams(window.location.search).get('view') === 'about') openAboutPage();

  if (document.getElementById('pdp-content')) {
    initPDP();
  }

  let t = 14 * 3600 + 42 * 60 + 19;
  setInterval(() => {
    t--;
    if (t < 0) t = 24 * 3600;
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    const countdownStr = `${String(h).padStart(2, '0')}h:${String(m).padStart(2, '0')}m:${String(s).padStart(2, '0')}s`;
    document.querySelectorAll('.countdown').forEach(el => el.innerText = countdownStr);
  }, 1000);

  const cartBtn = document.getElementById('cartBtn');
  if (cartBtn) cartBtn.onclick = openCart;
  const closeCartBtn = document.getElementById('closeCartBtn');
  if (closeCartBtn) closeCartBtn.onclick = closeCart;
  const checkoutEmail = document.getElementById('checkoutEmail');
  if (checkoutEmail && window.currentUser && window.currentUser.email) checkoutEmail.value = window.currentUser.email;
});

const LANDSCAPE_CLIPS = {
  home: [
    'videohero/coverr-man-buying-a-jacket-7159-1080p.mp4',
    'videohero/11284-229221013_medium.mp4',
    'videohero/515b99298978de43fcb2207476994345.mp4'
  ],
  blackfriday: [
    'videohero/11284-229221013_medium.mp4',
    'videohero/coverr-man-buying-a-jacket-7159-1080p.mp4',
    'videohero/515b99298978de43fcb2207476994345.mp4'
  ]
};

const MOBILE_LANDSCAPE_CLIPS = {
  home: ['videohero/11284-229221013_medium.mp4'],
  blackfriday: ['videohero/515b99298978de43fcb2207476994345.mp4']
};

function startLandscapePlaylists() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const isMobileOrDataSaver = window.matchMedia('(max-width: 760px)').matches ||
    Boolean(navigator.connection && navigator.connection.saveData);
  const clips = isMobileOrDataSaver ? MOBILE_LANDSCAPE_CLIPS : LANDSCAPE_CLIPS;
  playClipList(document.getElementById('homeHeroVideo'), clips.home, isMobileOrDataSaver);
  playClipList(document.getElementById('bfHeroVideo'), clips.blackfriday, isMobileOrDataSaver);
}

function playClipList(video, clips, loopSingleClip) {
  if (!video || !clips || !clips.length) return;
  let index = Math.floor(Math.random() * clips.length);
  let failures = 0;
  let started = false;
  let isVisible = false;
  let observer = null;
  video.preload = 'none';
  video.loop = loopSingleClip;

  const play = () => {
    if (document.hidden || !isVisible) return;
    const playPromise = video.play();
    if (playPromise) {
      playPromise.catch(error => {
        if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
          console.warn('Unable to play a storefront video.', error);
        }
      });
    }
  };

  const loadCurrentClip = () => {
    video.src = clips[index];
    video.load();
    play();
  };

  const start = () => {
    if (!started) {
      started = true;
      loadCurrentClip();
    } else {
      play();
    }
  };

  const advance = () => {
    if (loopSingleClip || document.hidden || !isVisible) return;
    index = (index + 1) % clips.length;
    loadCurrentClip();
  };

  const onVideoError = () => {
    failures += 1;
    if (loopSingleClip || failures >= clips.length) return;
    advance();
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      video.pause();
    } else if (isVisible && started) {
      play();
    }
  };

  video.addEventListener('ended', advance);
  video.addEventListener('error', onVideoError);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.target !== video) return;
        isVisible = entry.isIntersecting;
        if (isVisible) start();
        else video.pause();
      });
    }, { rootMargin: '120px', threshold: 0.1 });
    observer.observe(video);
  } else {
    isVisible = true;
    start();
  }
}

const VISUAL_SEARCH_MAX_FILE_SIZE = 12 * 1024 * 1024;
const isMobileCameraDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let visualStream = null;
let visualCameraFacingMode = isMobileCameraDevice ? 'environment' : 'user';
let visualCameraRequestId = 0;

function updateVisualSearchCameraMode() {
  const input = document.getElementById('visualSearchCameraFile');
  const switchButton = document.getElementById('visualSearchCameraSwitch');
  const switchLabel = document.getElementById('visualSearchCameraSwitchLabel');
  const nextMode = visualCameraFacingMode === 'environment' ? 'selfie' : 'back';
  if (input) input.setAttribute('capture', visualCameraFacingMode);
  if (switchButton) switchButton.setAttribute('aria-label', `Switch to ${nextMode} camera`);
  if (switchLabel) switchLabel.textContent = `Use ${nextMode} camera`;
}

function resetVisualSearchCapturePreview() {
  const preview = document.getElementById('visualSearchCapturedPreview');
  const captureLabel = document.getElementById('visualSearchCaptureLabel');
  const captureButton = document.getElementById('visualSearchCaptureButton');
  const video = document.getElementById('visualSearchVideo');
  if (preview) {
    preview.hidden = true;
    preview.removeAttribute('src');
  }
  if (captureLabel) captureLabel.textContent = 'Take picture';
  if (captureButton) captureButton.setAttribute('aria-label', 'Take picture');
  if (video && video.srcObject) video.hidden = false;
}

function stopVisualSearchCamera() {
  visualCameraRequestId += 1;
  resetVisualSearchCapturePreview();
  if (visualStream) {
    visualStream.getTracks().forEach(track => track.stop());
    visualStream = null;
  }
  const captureButton = document.getElementById('visualSearchCaptureButton');
  const fallbackButton = document.getElementById('visualSearchCameraFallback');
  if (captureButton) captureButton.disabled = true;
  if (fallbackButton) fallbackButton.hidden = true;
  const video = document.getElementById('visualSearchVideo');
  if (video) {
    video.pause();
    video.srcObject = null;
    video.hidden = true;
    video.onloadeddata = null;
    video.onplaying = null;
    const videoFrame = video.closest('.visual-search-camera-frame');
    if (videoFrame) videoFrame.hidden = true;
  }
}

function openVisualSearchNativeCapture() {
  const input = document.getElementById('visualSearchCameraFile');
  if (!input) return;
  updateVisualSearchCameraMode();
  input.value = '';
  input.click();
}

function toggleVisualSearchCamera() {
  visualCameraFacingMode = visualCameraFacingMode === 'environment' ? 'user' : 'environment';
  updateVisualSearchCameraMode();
  const cameraPanel = document.getElementById('visualSearchCameraPanel');
  if (cameraPanel && !cameraPanel.hidden) {
    stopVisualSearchCamera();
    startVisualSearchCamera();
  }
}

function showVisualSearchChoices() {
  stopVisualSearchCamera();
  const choices = document.getElementById('visualSearchChoices');
  const cameraPanel = document.getElementById('visualSearchCameraPanel');
  const urlPanel = document.getElementById('visualSearchUrlPanel');
  if (choices) choices.hidden = false;
  if (cameraPanel) cameraPanel.hidden = true;
  if (urlPanel) urlPanel.hidden = false;
  const status = document.getElementById('visualSearchStatus');
  if (status) status.textContent = '';
}

function openVisualSearch() {
  const modal = document.getElementById('visualSearchModal');
  const backdrop = document.getElementById('visualSearchBackdrop');
  if (!modal) return;
  modal.classList.add('active');
  if (backdrop) backdrop.classList.add('active');
  document.body.style.overflow = 'hidden';
  const fileInput = document.getElementById('visualSearchFile');
  const cameraFileInput = document.getElementById('visualSearchCameraFile');
  const urlInput = document.getElementById('visualSearchUrl');
  const results = document.getElementById('visualSearchResults');
  if (fileInput) fileInput.value = '';
  if (cameraFileInput) cameraFileInput.value = '';
  if (urlInput) urlInput.value = '';
  if (results) results.innerHTML = '';
  showVisualSearchChoices();
}

async function startVisualSearchCamera() {
  const choices = document.getElementById('visualSearchChoices');
  const cameraPanel = document.getElementById('visualSearchCameraPanel');
  const urlPanel = document.getElementById('visualSearchUrlPanel');
  const video = document.getElementById('visualSearchVideo');
  const status = document.getElementById('visualSearchStatus');
  const captureButton = document.getElementById('visualSearchCaptureButton');
  const fallbackButton = document.getElementById('visualSearchCameraFallback');
  const videoFrame = video ? video.closest('.visual-search-camera-frame') : null;
  const requestId = ++visualCameraRequestId;
  resetVisualSearchCapturePreview();
  updateVisualSearchCameraMode();
  if (fallbackButton) fallbackButton.hidden = true;

  if (choices) choices.hidden = true;
  if (cameraPanel) cameraPanel.hidden = false;
  if (urlPanel) urlPanel.hidden = true;
  if (video) video.hidden = true;
  if (videoFrame) videoFrame.hidden = true;
  if (captureButton) captureButton.disabled = true;

  if (window.isSecureContext === false || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (fallbackButton) fallbackButton.hidden = false;
    if (status) status.textContent = window.isSecureContext === false
      ? 'Live preview needs a secure connection. Choose a camera, then open your device camera to take a picture.'
      : 'Live preview is unavailable here. Choose a camera, then open your device camera to take a picture.';
    return;
  }

  if (video) video.hidden = false;
  if (videoFrame) videoFrame.hidden = false;
  if (status) status.textContent = 'Allow camera access to start the preview.';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: visualCameraFacingMode } },
      audio: false
    });
    if (requestId !== visualCameraRequestId ||
      !document.getElementById('visualSearchModal').classList.contains('active') ||
      !cameraPanel || cameraPanel.hidden) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    visualStream = stream;
    const videoTrack = stream.getVideoTracks()[0];
    const actualFacingMode = videoTrack && videoTrack.getSettings
      ? videoTrack.getSettings().facingMode
      : null;
    if (actualFacingMode === 'user' || actualFacingMode === 'environment') {
      visualCameraFacingMode = actualFacingMode;
      updateVisualSearchCameraMode();
    }
    video.srcObject = stream;
    const enableCapture = () => {
      if (video.srcObject !== stream) return;
      if (!video.videoWidth) return;
      if (captureButton) captureButton.disabled = false;
      if (status) status.textContent = `The ${visualCameraFacingMode === 'user' ? 'selfie' : 'back'} camera is ready. Click Take picture to search similar products.`;
      video.onloadeddata = null;
      video.onplaying = null;
    };
    video.onloadeddata = enableCapture;
    video.onplaying = enableCapture;
    await video.play();
    enableCapture();
  } catch (error) {
    if (requestId !== visualCameraRequestId) return;
    stopVisualSearchCamera();
    if (fallbackButton) fallbackButton.hidden = false;
    if (status) {
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
        status.textContent = 'Live camera permission was blocked. Choose a camera and try the device camera option below, or upload a photo or paste a link.';
      } else if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
        status.textContent = 'No compatible live camera was found. Choose a camera and try the device camera option below, or upload a photo or paste a link.';
      } else if (error.name === 'AbortError') {
        status.textContent = 'Live camera startup was interrupted. Choose a camera and try the device camera option below, or upload a photo or paste a link.';
      } else {
        status.textContent = 'The live camera could not be opened. Choose a camera and try the device camera option below, or upload a photo or paste a link.';
        console.error('Could not open visual search camera:', error);
      }
    }
  }
}

function showVisualSearchUrl() {
  stopVisualSearchCamera();
  const choices = document.getElementById('visualSearchChoices');
  const cameraPanel = document.getElementById('visualSearchCameraPanel');
  const urlPanel = document.getElementById('visualSearchUrlPanel');
  if (choices) choices.hidden = false;
  if (cameraPanel) cameraPanel.hidden = true;
  if (urlPanel) urlPanel.hidden = false;
  const status = document.getElementById('visualSearchStatus');
  if (status) status.textContent = '';
  const input = document.getElementById('visualSearchUrl');
  if (input) input.focus();
}

function closeVisualSearch() {
  stopVisualSearchCamera();
  const modal = document.getElementById('visualSearchModal');
  const backdrop = document.getElementById('visualSearchBackdrop');
  if (modal) modal.classList.remove('active');
  if (backdrop) backdrop.classList.remove('active');
  document.body.style.overflow = '';
}

function processVisualSearchImage(image) {
  const canvas = document.getElementById('visualSearchCanvas');
  const status = document.getElementById('visualSearchStatus');
  if (!canvas) return;
  canvas.width = 64;
  canvas.height = 64;
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is not available.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    matchProductsToCanvas(canvas);
  } catch (error) {
    if (status) status.textContent = 'This image cannot be read. Try a different photo or a direct image link that allows access.';
    if (error.name !== 'SecurityError') console.error('Could not process visual search image:', error);
  }
}

function captureVisualSearch() {
  const video = document.getElementById('visualSearchVideo');
  const status = document.getElementById('visualSearchStatus');
  if (!video || !video.videoWidth) {
    if (status) status.textContent = 'The camera is not ready yet. Wait for the preview or choose another method.';
    return;
  }
  const snapshot = document.createElement('canvas');
  snapshot.width = video.videoWidth;
  snapshot.height = video.videoHeight;
  const context = snapshot.getContext('2d');
  const preview = document.getElementById('visualSearchCapturedPreview');
  const captureLabel = document.getElementById('visualSearchCaptureLabel');
  const captureButton = document.getElementById('visualSearchCaptureButton');
  if (!context) {
    if (status) status.textContent = 'The photo could not be captured. Try again or choose another method.';
    return;
  }
  try {
    context.drawImage(video, 0, 0, snapshot.width, snapshot.height);
    if (preview) {
      preview.src = snapshot.toDataURL('image/jpeg', 0.9);
      preview.hidden = false;
    }
    video.hidden = true;
    if (captureLabel) captureLabel.textContent = 'Retake picture';
    if (captureButton) captureButton.setAttribute('aria-label', 'Retake picture');
  } catch (error) {
    if (status) status.textContent = 'The photo could not be captured. Try again or choose another method.';
    console.error('Could not capture visual search photo:', error);
    return;
  }
  processVisualSearchImage(snapshot);
  if (status && status.textContent.indexOf('Closest matches') === 0) {
    status.textContent = `Picture captured. ${status.textContent}`;
  }
}

function searchVisualFile(file, input) {
  const status = document.getElementById('visualSearchStatus');
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    if (status) status.textContent = 'Choose an image file to continue.';
    if (input) input.value = '';
    return;
  }
  if (file.size > VISUAL_SEARCH_MAX_FILE_SIZE) {
    if (status) status.textContent = 'Choose an image smaller than 12 MB.';
    if (input) input.value = '';
    return;
  }
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    processVisualSearchImage(image);
    URL.revokeObjectURL(imageUrl);
    if (input) input.value = '';
  };
  image.onerror = () => {
    if (status) status.textContent = 'This photo could not be opened. Try another image.';
    URL.revokeObjectURL(imageUrl);
    if (input) input.value = '';
  };
  image.src = imageUrl;
}

function searchFromFile(input) {
  const file = input.files && input.files[0];
  searchVisualFile(file, input);
}

function searchFromCameraFile(input) {
  if (input.files && input.files[0]) showVisualSearchChoices();
  searchFromFile(input);
}

function handleVisualSearchDragOver(event) {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  const dropzone = event.currentTarget;
  if (dropzone) dropzone.classList.add('is-dragging');
}

function handleVisualSearchDragLeave(event) {
  const dropzone = event.currentTarget;
  if (dropzone && !dropzone.contains(event.relatedTarget)) {
    dropzone.classList.remove('is-dragging');
  }
}

function handleVisualSearchDrop(event) {
  event.preventDefault();
  const dropzone = event.currentTarget;
  if (dropzone) dropzone.classList.remove('is-dragging');
  const files = event.dataTransfer && event.dataTransfer.files;
  searchVisualFile(files && files[0]);
}

function searchFromUrl() {
  const input = document.getElementById('visualSearchUrl');
  const status = document.getElementById('visualSearchStatus');
  const urlValue = input ? input.value.trim() : '';
  if (!urlValue) {
    if (status) status.textContent = 'Paste a direct image link first.';
    return;
  }

  let imageUrl;
  try {
    imageUrl = new URL(urlValue);
  } catch (error) {
    if (status) status.textContent = 'Enter a valid image URL starting with http:// or https://.';
    return;
  }
  if (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') {
    if (status) status.textContent = 'Image links must start with http:// or https://.';
    return;
  }

  if (status) status.textContent = 'Loading image...';
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => processVisualSearchImage(image);
  image.onerror = () => {
    if (status) status.textContent = 'Could not load that image. Use a direct image URL and check that its host allows access.';
  };
  image.src = imageUrl.href;
}

function averageFromCanvas(canvas) {
  const data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 16) {
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  return n ? [r / n, g / n, b / n] : [128, 128, 128];
}

function colorDistance(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function matchProductsToCanvas(canvas) {
  const probe = averageFromCanvas(canvas);
  const status = document.getElementById('visualSearchStatus');
  const box = document.getElementById('visualSearchResults');
  if (!allProducts.length) {
    if (status) status.textContent = 'The catalog is still loading. Please try again in a moment.';
    return;
  }
  if (status) status.textContent = 'Finding similar colours in the catalog...';
  const ranked = allProducts.map(product => {
    const swatch = (product.colors && product.colors[0] && product.colors[0].hex) || '#777777';
    const match = /^#?([a-f\d]{6})$/i.exec(swatch);
    const hex = match ? match[1] : '777777';
    const rgb = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
    return { product, score: colorDistance(probe, rgb) };
  }).sort((a, b) => a.score - b.score).slice(0, 4);
  if (box) {
    box.innerHTML = ranked.map(({ product }) => `
      <button type="button" class="visual-hit" onclick="openProductModal(${Number(product.id)}); closeVisualSearch();">
        <img src="${escapeHtml(String(product.image || ''))}" alt="${escapeHtml(String(product.name || 'Product'))}">
        <span>${escapeHtml(String(product.name || 'Product'))}</span>
      </button>`).join('');
  }
  if (status) status.textContent = 'Closest matches from the KTIMES catalog.';
}

// ============================================================
// ⭐ REQUIRED BECAUSE OF type="module":
// Modules are scoped, so inline onclick="..." handlers cannot see
// functions/STATE unless we attach them to window.
// ============================================================
window.STATE = STATE;
Object.assign(window, {
  toast, byId, fmt, calcDisc,
  toggleMobileNav, closeMobileNav,
  toggleWishlist, updateWishlistBadge, openWishlistView,
  loadProducts, createProductCard,
  openProductModal, closeProductModal,
  selectModalColor, selectModalSize, changeModalQty, updateModalItemTotal,
  renderModalSizeChips, addModalProductToCart, buyModalWithPaystack, buyModalProductWhatsApp,
  renderCart, applyCouponCode, removeCouponCode,
  updateCartItemQty, removeCartItem, saveCartItemForLater, moveSavedItemToCart,
  removeSavedForLaterItem, openCart, closeCart,
  sendWhatsAppOrder, initiatePaystackCheckout,
  openSizeGuide, closeSizeGuide, switchSgTab,
  openCategoryPage, goHome, toggleCategoryFilter, filterByPrice,
  sortProducts, applyFilters, filterTab, searchProducts, toggleF,
  // AUTH & MODALS
  openWhatsAppDirect, closeLoginModal, onAccountClick,
  handleLogout, updateAccountUI, openInfoModal, closeInfoModal, openAboutPage, closeAboutPage, scrollAboutTo, handleFooterNewsletter,
  fnShowEmail, fnShowAccount, fnCheckOtp, fnVerifyOtp, fnContinueFromEmail, fnResendCode, showAccountSection,
  fnSaveAccountName,
  // STANDALONE PDP CONTROLLER
  initPDP, selectPdpColor, selectPdpSize, changeQty, addPdpToCart, buyNowWithPaystack, buyNowWhatsApp,
  openVisualSearch, closeVisualSearch, showVisualSearchChoices, startVisualSearchCamera,
  toggleVisualSearchCamera,
  openVisualSearchNativeCapture,
  showVisualSearchUrl, captureVisualSearch, searchFromFile, searchFromCameraFile, searchFromUrl,
  handleVisualSearchDragOver, handleVisualSearchDragLeave, handleVisualSearchDrop,
  fetchProductsFromBackend
});

updateAccountUI();
restoreCustomerSession();
console.log("✅ KTIMES module loaded & global handlers wired.");