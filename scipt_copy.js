/* ⚙️ CONFIGURATION */
var MY_WHATSAPP = "233540000000";
var PAYSTACK_PUBLIC_KEY = "pk_test_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";

var allProducts = [
    { id: 1,  name: "Design Short Sleeves",     category: "mens-shirts",     price: 200, image: "images/product/short-sleeves.jpg" },
    { id: 2,  name: "Plain T-Shirt",            category: "mens-shirts",     price: 150, image: "images/product/plain-tshirt.jpg" },
    { id: 3,  name: "Vintage Official Shirt",   category: "mens-shirts",     price: 150, image: "images/product/vintage-shirt.jpg" },
    { id: 4,  name: "Quarter Zip Top",          category: "mens-shirts",     price: 300, image: "images/product/quarter-zip.jpg" },
    { id: 5,  name: "Heavy Design T-shirt",     category: "mens-shirts",     price: 220, image: "images/product/heavy-design-tshirt.jpg" },
    { id: 6,  name: "Baggy Jeans",              category: "mens-jeans",      price: 250, image: "images/product/baggy-jeans.jpg" },
    { id: 7,  name: "Heavy Joggers",            category: "mens-joggers",    price: 180, image: "images/product/heavy-joggers.jpeg" },
    { id: 8,  name: "Men's Fashion Cap",        category: "mens-caps",       price: 120, image: "images/product/mens-cap.jpg" },
    { id: 9,  name: "Quality Sneakers",         category: "sneakers",        price: 450, image: "images/product/quality-sneakers.jpg" },
    { id: 10, name: "Birkenstock Classic",      category: "birkenstock",     price: 450, image: "images/product/birkenstock.jpg" },
    { id: 11, name: "Women Dress",              category: "womens-dresses",  price: 200, image: "images/product/women-dress.jpg" },
    { id: 12, name: "Women's Handbag",          category: "womens-bags",     price: 200, image: "images/product/womens-bag.jpg" },
    { id: 13, name: "Women's Comfort Slippers", category: "womens-slippers", price: 150, image: "images/product/slippers.jpg" },
    { id: 14, name: "Men's Watch",              category: "mens-watches",    price: 350, image: "images/product/mens-watch.jpg" },
    { id: 15, name: "Men's Boxers",             category: "mens-underwear",  price: 100, image: "images/product/mens-boxers.jpg" },
    { id: 16, name: "Men's Singlet",            category: "mens-underwear",  price: 80,  image: "images/product/singlet.jpg" }
];

function resolveImage(p) {
    var saved = localStorage.getItem('ktimes_img_' + p.id);
    return saved ? saved : p.image;
}

var cart = [];
var currentCategory = 'all';

function byId(id) { return allProducts.find(function(p) { return p.id === id; }); }

function displayProducts(products) {
    var grid = document.getElementById('productGrid');
    if (!grid) return;
    grid.innerHTML = '';
    if (!products.length) { grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;padding:40px;">No products found in this category.</p>'; return; }
    products.forEach(function(p) {
        var src = resolveImage(p);
        var card = document.createElement('div');
        card.className = 'product-card reveal active';
        card.innerHTML =
            '<div class="product-image">' +
                '<img src="' + src + '" alt="' + p.name + '" onerror="this.src=\'https://placehold.co/400x500/111111/D4AF37?text=' + encodeURIComponent(p.name) + '\'">' +
                '<button class="add-btn negotiate-btn" onclick="negotiateWhatsApp(' + p.id + ')">Order / Negotiate</button>' +
            '</div>' +
            '<div class="product-info">' +
                '<h3>' + p.name + '</h3>' +
                '<div class="price">GH₵ ' + p.price.toFixed(2) + '</div>' +
            '</div>';
        grid.appendChild(card);
    });
}

function applyFilters() {
    var f = allProducts;
    if (currentCategory !== 'all') f = f.filter(function(p) { return p.category === currentCategory; });
    displayProducts(f);
}

function filterCategory(cat, btn) {
    currentCategory = cat;
    var s = document.getElementById('searchInput'); if (s) s.value = '';
    if (btn) { document.querySelectorAll('.cat-btn').forEach(function(b) { b.classList.remove('active'); }); btn.classList.add('active'); }
    var t = document.getElementById('categoryTitle'); if (t) t.innerText = cat === 'all' ? 'Latest Drops' : cat.replace('-', ' ');
    applyFilters();
    window.location.href = '#shop';
}

function addToCart(id) { 
    var it = cart.find(function(i) { return i.id === id; }); 
    if (it) it.qty++; else cart.push({ id: id, qty: 1 }); 
    renderCart(); openCartDrawer(); 
}

function renderCart() {
    var c = document.getElementById('cartCount'); if (c) c.innerText = cart.reduce(function(s, i) { return s + i.qty; }, 0);
    var box = document.getElementById('cartItems'); if (!box) return;
    if (!cart.length) { box.innerHTML = 'Your bag is empty.'; var t = document.getElementById('subtotal'); if (t) t.innerText = 'GH₵ 0.00'; return; }
    var total = 0;
    box.innerHTML = cart.map(function(item) {
        var p = byId(item.id); if (!p) return '';
        total += p.price * item.qty;
        var src = resolveImage(p);
        return '<div class="ci"><img src="' + src + '"><div class="c-in"><h4>' + p.name + '</h4><p>GH₵ ' + p.price + ' x ' + item.qty + '</p></div></div>';
    }).join('');
    var t = document.getElementById('subtotal'); if (t) t.innerText = 'GH₵ ' + total.toFixed(2);
}

function negotiateWhatsApp(id) {
    var p = byId(id); if (!p) return;
    var msg = 'Hello KTimes! I am interested in the *' + p.name + '* (listed GH₵ ' + p.price + '). Is the price negotiable?';
    window.open('https://wa.me/' + MY_WHATSAPP + '?text=' + encodeURIComponent(msg), '_blank');
}

function orderViaWhatsApp() {
    if (!cart.length) { alert('Your bag is empty!'); return; }
    var msg = 'Hello KTimes! I want to order:\n\n';
    cart.forEach(function(i) { var p = byId(i.id); if (p) msg += '▪️ ' + p.name + ' x' + i.qty + '\n'; });
    window.open('https://wa.me/' + MY_WHATSAPP + '?text=' + encodeURIComponent(msg), '_blank');
}

function openCartDrawer() { document.getElementById('cart').classList.add('active'); document.getElementById('backdrop').classList.add('active'); }
function closeCartDrawer() { document.getElementById('cart').classList.remove('active'); document.getElementById('backdrop').classList.remove('active'); }

function setupSearch() {
    var s = document.getElementById('searchInput'); if (!s) return;
    s.addEventListener('input', function(e) {
        var q = e.target.value.toLowerCase().trim();
        if (q === '') { applyFilters(); return; }
        var f = allProducts.filter(function(p) { return p.name.toLowerCase().includes(q); });
        displayProducts(f);
    });
}

/* NEW: SCROLL REVEAL & UI EFFECTS */
function initScrollEffects() {
    // 1. Reveal animations
    var reveals = document.querySelectorAll('.reveal');
    var observer = new IntersectionObserver(function(entries) {
        entries.forEach(function(entry) {
            if (entry.isIntersecting) { entry.target.classList.add('active'); }
        });
    }, { threshold: 0.1 });
    reveals.forEach(function(el) { observer.observe(el); });

    // 2. Header scroll effect & Back to Top button
    var header = document.getElementById('mainHeader');
    var backBtn = document.getElementById('backToTop');
    window.addEventListener('scroll', function() {
        if (window.scrollY > 50) { header.classList.add('scrolled'); } 
        else { header.classList.remove('scrolled'); }
        
        if (window.scrollY > 500) { backBtn.style.display = 'flex'; } 
        else { backBtn.style.display = 'none'; }
    });

    backBtn.addEventListener('click', function() { window.scrollTo({top: 0, behavior: 'smooth'}); });

    // 3. Hide Preloader
    window.addEventListener('load', function() {
        var preloader = document.getElementById('preloader');
        preloader.style.opacity = '0';
        setTimeout(function() { preloader.style.display = 'none'; }, 500);
    });
}

document.addEventListener('DOMContentLoaded', function() {
    applyFilters(); 
    setupSearch();
    initScrollEffects(); // Start all new animations
    
    var cb = document.getElementById('cartBtn'); if (cb) cb.onclick = openCartDrawer;
    var cl = document.getElementById('closeCartBtn'); if (cl) cl.onclick = closeCartDrawer;
    var bd = document.getElementById('backdrop'); if (bd) bd.onclick = closeCartDrawer;
    var wa = document.getElementById('waOrderBtn'); if (wa) wa.onclick = orderViaWhatsApp;
    var fw = document.getElementById('floatWa'); if (fw) fw.href = 'https://wa.me/' + MY_WHATSAPP;
});