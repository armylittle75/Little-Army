// ============================================================
//  LITTLE ARMY — everything in one file
//  Frontend (storefront), Admin dashboard, and Backend API
//  all live right here in server.js.
// ============================================================
//
//  Run:            npm install && npm start
//  Storefront:     http://localhost:3000/
//  Admin panel:    http://localhost:3000/admin.html
//
//  IMPORTANT — change this before you deploy:
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'littlearmy2026';
//
//  You do NOT need to edit the WhatsApp number here — set it from
//  the admin panel's "Settings" tab once the site is running.
// ============================================================

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'data.json');

const STATUSES = ['Order placed', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

const KIDS_SIZES = ['Newborn', '0-3M', '3-6M', '6-12M', '1-2Y', '2-3Y', '3-4Y', '4-5Y', '5-6Y', '6-7Y', '7-8Y', '8-9Y', '9-10Y', '10-11Y', '11-12Y', '12-13Y', '13-14Y'];
const DEFAULT_MASTER_SIZES = KIDS_SIZES.concat(['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size']);

const DEFAULT_DATA = {
  settings: {
    shopName: 'Little Army',
    whatsapp: '923124488456',
    address: 'Dak Khana Road, Mandi Bahauddin 50400, Pakistan',
    locationUrl: 'https://share.google/TpCA3x2Mi9t0YDbNF',
    aboutText: "Little Army brings comfy, everyday kidswear and elegant ladies' fashion under one roof. We handpick every piece ourselves and ship it anywhere in Pakistan, with cash on delivery and easy WhatsApp ordering.",
  },
  sizes: DEFAULT_MASTER_SIZES,
  navDropdowns: [],
  categories: [
    { id: 'kids', name: 'Kids Wear' },
    { id: 'ladies', name: 'Ladies Wear' },
    { id: 'toys', name: 'Toys' },
  ],
  products: [
    { id: 'k1', category: 'kids', name: 'Boys Printed T-Shirt', price: 950, icon: 'ic-tshirt', sizes: KIDS_SIZES },
    { id: 'k2', category: 'kids', name: 'Girls Party Frock', price: 2200, icon: 'ic-dress', sizes: KIDS_SIZES },
    { id: 'k3', category: 'kids', name: 'Kids Zipper Hoodie', price: 1750, icon: 'ic-jacket', sizes: KIDS_SIZES },
    { id: 'k4', category: 'kids', name: 'Baby Romper (0-12m)', price: 850, icon: 'ic-pajama', sizes: ['Newborn', '0-3M', '3-6M', '6-12M'] },
    { id: 'l1', category: 'ladies', name: 'Lawn 3-Piece Suit', price: 3200, icon: 'ic-robe', sizes: ['S','M','L','XL'] },
    { id: 'l2', category: 'ladies', name: 'Embroidered Kurti', price: 1800, icon: 'ic-robe', sizes: ['S','M','L','XL'] },
    { id: 'l3', category: 'ladies', name: 'Classic Abaya', price: 3800, icon: 'ic-robe', sizes: ['S','M','L','XL'] },
    { id: 'l4', category: 'ladies', name: 'Soft Pashmina Shawl', price: 1600, icon: 'ic-scarf', sizes: ['Free Size'] },
    { id: 't1', category: 'toys', name: 'Soft Teddy Bear', price: 1200, icon: 'ic-toy', sizes: [] },
    { id: 't2', category: 'toys', name: 'Building Blocks Set', price: 1500, icon: 'ic-toy', sizes: [] },
    { id: 't3', category: 'toys', name: 'Remote Control Car', price: 2400, icon: 'ic-toy', sizes: [] },
    { id: 't4', category: 'toys', name: 'Kids Puzzle Game', price: 750, icon: 'ic-toy', sizes: [] },
  ],
  promoCodes: [],
  subscribers: [],
  orders: {}, customers: [], carts: [], returns: [], auditLog: [], inventoryMovements: [], idempotency: [], analyticsEvents: [], visitorSessions: [], shippingZones: [], paymentMethods: [{ id:'cod', name:'Cash on Delivery', enabled:true, type:'cod' }],
};

function readData() {
  try { return ensureCommerceData(JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); }
  catch (e) { writeData(DEFAULT_DATA); return JSON.parse(JSON.stringify(DEFAULT_DATA)); }
}
function writeData(data) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
function ensureCommerceData(data) {
  for (const key of ['customers','carts','returns','auditLog','inventoryMovements','idempotency','analyticsEvents','visitorSessions','shippingZones','paymentMethods']) {
    if (!Array.isArray(data[key])) data[key] = [];
  }
  if (!data.settings) data.settings = {};
  if (!data.settings.shipping) data.settings.shipping = { defaultFee: 0, freeShippingMinimum: 0, zones: [] };
  if (!data.settings.storePolicies) data.settings.storePolicies = { returnDays: 7, exchangeDays: 7, codEnabled: true };
  if (!data.settings.paymentMethods) data.settings.paymentMethods = [{ id:'cod', name:'Cash on Delivery', enabled:true, type:'cod' }];
  return data;
}
function audit(data, action, details, actor='admin') {
  data.auditLog = Array.isArray(data.auditLog) ? data.auditLog : [];
  data.auditLog.unshift({ id: require('crypto').randomBytes(8).toString('hex'), action, details: details || {}, actor, at: new Date().toISOString() });
  data.auditLog = data.auditLog.slice(0, 1000);
}
function safeCustomerPhone(v) { return String(v || '').replace(/[^0-9+]/g, '').slice(0, 20); }
function upsertCustomer(data, order) {
  data.customers = Array.isArray(data.customers) ? data.customers : [];
  const phone = safeCustomerPhone(order.phone);
  let c = data.customers.find(x => safeCustomerPhone(x.phone) === phone);
  if (!c) { c = { id:'cus_' + require('crypto').randomBytes(6).toString('hex'), name:String(order.name||'').slice(0,100), phone, email:String(order.email||'').slice(0,160), city:String(order.city||'').slice(0,80), address:String(order.address||'').slice(0,500), orderCount:0, totalSpent:0, createdAt:new Date().toISOString() }; data.customers.push(c); }
  c.name = String(order.name || c.name).slice(0,100); c.city = String(order.city || c.city).slice(0,80);
  c.address = String(order.address || c.address).slice(0,500); c.orderCount = (Number(c.orderCount)||0)+1;
  c.totalSpent = (Number(c.totalSpent)||0)+Number(order.total||0); c.lastOrderAt = new Date().toISOString();
  return c;
}
// Lightweight in-memory API throttling; production deployments should also use a reverse-proxy/WAF rate limiter.
const apiHits = new Map();
app.use((req,res,next) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  if (req.path.startsWith('/api/')) {
    const key = req.ip + ':' + req.path;
    const now = Date.now(), row = apiHits.get(key) || { start:now, count:0 };
    if (now-row.start > 60000) { row.start=now; row.count=0; }
    row.count++; apiHits.set(key,row);
    if (row.count > (req.path.includes('/admin') ? 120 : 180)) return res.status(429).json({error:'Too many requests. Thori dair baad dobara koshish karein.'});
  }
  next();
});
function slugify(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || ('cat-' + Date.now());
}
function genOrderId() { return 'LA-' + Math.floor(10000 + Math.random() * 89999); }
function checkPassword(req) {
  const pw = (req.body && req.body.password) || req.query.password;
  return pw === ADMIN_PASSWORD;
}
function normalizeDiscount(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(90, Math.round(n));
}
function enrichProduct(p, categories) {
  const basePrice = Number(p.price) || 0;
  const itemDiscount = normalizeDiscount(p.discount);
  const cat = (categories || []).find(c => c.id === p.category);
  const catDiscount = cat ? normalizeDiscount(cat.discount) : 0;
  const effectiveDiscount = itemDiscount > 0 ? itemDiscount : catDiscount;
  const discountSource = itemDiscount > 0 ? 'item' : (catDiscount > 0 ? 'category' : null);
  const finalPrice = effectiveDiscount > 0 ? Math.round(basePrice * (1 - effectiveDiscount / 100)) : basePrice;
  const { cost, margin, ...pub } = p;
  return { ...pub, stock: pub.stock || undefined, trackInventory: pub.trackInventory === true, discount: itemDiscount, effectiveDiscount, discountSource, finalPrice };
}

function getMasterSizes(data) {
  if (!Array.isArray(data.sizes)) {
    data.sizes = DEFAULT_MASTER_SIZES.slice();
  }
  return data.sizes;
}
function getPromoCodes(data) {
  if (!Array.isArray(data.promoCodes)) data.promoCodes = [];
  return data.promoCodes;
}
function getNavDropdowns(data) {
  if (!Array.isArray(data.navDropdowns)) data.navDropdowns = [];
  return data.navDropdowns;
}
function normalizePromoCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
}
function evaluatePromo(rawCode, subtotal, promoCodes) {
  const code = normalizePromoCode(rawCode);
  if (!code) return { ok: false, error: 'Promo code enter karein.' };
  const promo = (promoCodes || []).find(p => normalizePromoCode(p.code) === code);
  if (!promo) return { ok: false, error: 'Invalid promo code.' };
  if (promo.active === false) return { ok: false, error: 'Yeh promo code abhi active nahi hai.' };
  const now = Date.now();
  if (promo.startsAt && now < new Date(promo.startsAt).getTime()) return { ok:false, error:'Yeh promo abhi start nahi hua.' };
  if (promo.expiresAt && now > new Date(promo.expiresAt).getTime()) return { ok:false, error:'Yeh promo code expire ho gaya hai.' };
  if (Number.isFinite(Number(promo.maxUses)) && Number(promo.maxUses) > 0 && Number(promo.usedCount||0) >= Number(promo.maxUses)) return { ok:false, error:'Is promo code ki usage limit poori ho gayi hai.' };
  const minOrder = Math.max(0, Number(promo.minOrder) || 0);
  if (subtotal < minOrder) {
    return { ok: false, error: `Yeh promo code kam az kam Rs. ${minOrder.toLocaleString()} ke order par apply hota hai.` };
  }
  const type = promo.type === 'fixed' ? 'fixed' : 'percent';
  const value = type === 'percent' ? Math.min(90, Math.max(1, Math.round(Number(promo.value) || 0))) : Math.max(1, Math.round(Number(promo.value) || 0));
  const rawDisc = type === 'percent' ? Math.round(subtotal * (value / 100)) : value;
  const discountAmount = Math.min(subtotal, Math.max(0, rawDisc));
  const label = type === 'percent' ? `${value}% OFF` : `Rs. ${value.toLocaleString()} OFF`;
  return { ok: true, code: promo.code, type, value, minOrder, discountAmount, label, promo };
}

app.use(express.json());

// ---------------- PUBLIC API ----------------
app.get('/api/settings', (req, res) => res.json(readData().settings));
app.get('/api/sizes', (req, res) => res.json(getMasterSizes(readData())));
app.post('/api/promo/validate', (req, res) => {
  const { code, subtotal } = req.body || {};
  const data = readData();
  const result = evaluatePromo(code, Math.max(0, Number(subtotal) || 0), getPromoCodes(data));
  if (!result.ok) return res.status(400).json({ error: result.error });
  const { promo, ...safe } = result;
  res.json(safe);
});
app.get('/api/nav-dropdowns', (req, res) => res.json(getNavDropdowns(readData())));
app.get('/api/categories', (req, res) => {
  const data = readData();
  res.json(data.categories.map(c => ({ ...c, discount: normalizeDiscount(c.discount), dropdown: c.dropdown || '' })));
});
app.get('/api/products', (req, res) => {
  const data = readData();
  const cat = req.query.category;
  const list = cat ? data.products.filter(p => p.category === cat) : data.products;
  res.json(list.map(p => enrichProduct(p, data.categories)));
});
app.get('/api/statuses', (req, res) => res.json(STATUSES));
app.get('/api/search', (req, res) => {
  const data = readData();
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
  const category = String(req.query.category || '').trim();
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 12));
  const rows = data.products.filter(p => {
    if (category && p.category !== category) return false;
    if (!q) return true;
    const c = data.categories.find(x => x.id === p.category);
    return (String(p.name || '') + ' ' + String(c ? c.name : p.category) + ' ' + String(p.description || '')).toLowerCase().includes(q);
  }).slice(0, limit).map(p => enrichProduct(p, data.categories));
  res.json({ query: q, count: rows.length, products: rows });
});

app.post('/api/quiz/recommendations', (req, res) => {
  const data = readData();
  const a = req.body || {};
  const allowedWho = ['kids', 'baby', 'ladies', 'toys'];
  const allowedVibe = ['casual', 'party', 'winter', 'gift'];
  if (!allowedWho.includes(a.who) || !allowedVibe.includes(a.vibe)) return res.status(400).json({ error: 'Quiz answers incomplete.' });
  const budget = Math.max(0, Math.min(999999, Number(a.budget) || 999999));
  let picks = data.products.map(p => enrichProduct(p, data.categories)).filter(p => {
    if (p.finalPrice > budget) return false;
    if (a.who === 'baby') return /romper|baby/i.test(p.name) || p.category === 'kids';
    return p.category === a.who;
  });
  if (a.vibe === 'winter') {
    const match = picks.filter(p => /hoodie|jacket|shawl|pashmina|romper/i.test(p.name));
    if (match.length) picks = match;
  } else if (a.vibe === 'party') {
    const match = picks.filter(p => /frock|embroidered|suit|abaya|shawl/i.test(p.name));
    if (match.length) picks = match;
  }
  if (!picks.length) picks = data.products.slice(0, 4).map(p => enrichProduct(p, data.categories));
  res.json({ recommendations: picks.slice(0, 4) });
});



app.post('/api/newsletter', (req, res) => {
  const contact = String((req.body && (req.body.contact || req.body.email || req.body.phone)) || '').trim();
  if (!contact || contact.length < 5) {
    return res.status(400).json({ error: 'Apna email ya WhatsApp number sahi likhein.' });
  }
  const data = readData();
  if (!Array.isArray(data.subscribers)) data.subscribers = [];
  if (data.subscribers.some(s => String(s.contact || '').toLowerCase() === contact.toLowerCase())) {
    return res.json({ ok: true, already: true, message: 'Aap pehle se subscribed hain! Shukriya.' });
  }
  data.subscribers.push({ contact, createdAt: new Date().toISOString() });
  writeData(data);
  res.json({ ok: true, message: 'Subscribed! Ab aapko new arrivals aur sale alerts milte rahenge.' });
});

app.get('/api/admin/subscribers', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  res.json(Array.isArray(data.subscribers) ? data.subscribers : []);
});


app.post('/api/orders', (req, res) => {
  const { name, phone, city, address, items, promoCode } = req.body || {};
  if (!name || !phone || safeCustomerPhone(phone).replace(/\D/g,'').length < 8 || !address || String(address).length > 500 || !Array.isArray(items) || items.length === 0 || items.length > 60) {
    return res.status(400).json({ error: 'Valid name, phone, address aur order items zaroori hain.' });
  }
  const data = readData();
  const used = new Set();
  for (const i of items) {
    if (!data.products.some(p => p.id === i.id)) return res.status(400).json({ error: 'Unknown item.' });
    if (!i.deal) continue;
    const d = DEALS.get(i.deal);
    if (!d || d.expires < Date.now() || d.productId !== i.id || used.has(i.deal)) return res.status(409).json({ error: 'Deal expire ho gayi.' });
    used.add(i.deal);
  }
  const safeItems = items.map(i => {
    if (i.deal) {
      const d = DEALS.get(i.deal);
      const p = data.products.find(x => x.id === i.id);
      const ep = enrichProduct(p, data.categories);
      const price = d.source === 'bundle' ? d.price : Math.max(d.price, floorPrice(p, ep.finalPrice));
      return { id: ep.id, name: ep.name, size: i.size || '', qty: 1, price, originalPrice: ep.finalPrice, discount: d.source === 'bundle' ? 10 : 0, bargained: d.source !== 'bundle' && price < ep.finalPrice };
    }
    const qty = Math.max(1, Math.round(Number(i.qty) || 1));
    const matched = i.id ? data.products.find(p => p.id === i.id) : null;
    if (matched) {
      const ep = enrichProduct(matched, data.categories);
      return {
        id: ep.id,
        name: ep.name,
        size: i.size || '',
        qty,
        price: ep.finalPrice,
        originalPrice: Number(ep.price) || ep.finalPrice,
        discount: ep.effectiveDiscount,
      };
    }
    const price = Math.max(0, Number(i.price) || 0);
    return { name: String(i.name || ''), size: i.size || '', qty, price, originalPrice: price, discount: 0 };
  });
  // Enforce inventory only for products whose tracking has explicitly been enabled.
  for (const line of safeItems) {
    const product = data.products.find(p => p.id === line.id);
    if (!product || product.trackInventory !== true) continue;
    const stockKey = String(line.size || 'default');
    const available = Number((product.stock || {})[stockKey] ?? (product.stock || {}).default ?? 0);
    if (available < line.qty) return res.status(409).json({ error: `${product.name}: stock available nahi hai (${stockKey}).`, productId:product.id, size:stockKey, available });
  }
  const subtotal = safeItems.reduce((s, i) => s + i.price * i.qty, 0);
  const originalTotal = safeItems.reduce((s, i) => s + i.originalPrice * i.qty, 0);
  const itemSavings = Math.max(0, originalTotal - subtotal);

  let appliedPromo = '';
  let promoDiscount = 0;
  if (promoCode && String(promoCode).trim()) {
    const pr = evaluatePromo(promoCode, safeItems.filter(i => !i.bargained).reduce((s, i) => s + i.price * i.qty, 0), getPromoCodes(data));
    if (pr.ok) {
      appliedPromo = pr.code;
      promoDiscount = pr.discountAmount;
      pr.promo.usedCount = (Number(pr.promo.usedCount) || 0) + 1;
    }
  }
  const shippingCfg = (data.settings || {}).shipping || {};
  const cityKey = String(city || '').trim().toLowerCase();
  const zone = (Array.isArray(shippingCfg.zones) ? shippingCfg.zones : []).find(z => (z.cities || []).some(c => String(c).toLowerCase() === cityKey));
  const freeAt = Math.max(0, Number(zone?.freeShippingMinimum ?? shippingCfg.freeShippingMinimum) || 0);
  const shippingFee = subtotal >= freeAt && freeAt > 0 ? 0 : Math.max(0, Number(zone?.fee ?? shippingCfg.defaultFee) || 0);
  const computedTotal = Math.max(0, subtotal - promoDiscount) + shippingFee;
  const savings = itemSavings + promoDiscount;

  const enabledPayments = ((data.settings || {}).paymentMethods || [{id:'cod',enabled:true}]).filter(m => m.enabled !== false);
  const requestedPayment = String(req.body.paymentMethod || 'cod');
  if (!enabledPayments.some(m => m.id === requestedPayment)) return res.status(400).json({ error:'Selected payment method available nahi hai.' });
  // Idempotency prevents accidental duplicate orders on a repeated checkout submit.
  const idem = String(req.get('Idempotency-Key') || req.body.idempotencyKey || '').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100);
  if (idem) {
    const prior = (data.idempotency || []).find(x => x.key === idem);
    if (prior && data.orders[prior.orderId]) return res.json(data.orders[prior.orderId]);
  }
  let id;
  do { id = genOrderId(); } while (data.orders[id]);
  const order = {
    id, name:String(name).slice(0,100), phone:safeCustomerPhone(phone), email:String(req.body.email||'').slice(0,160), city:String(city||'').slice(0,80), address:String(address).slice(0,500), sessionId:String(req.body.sessionId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80), paymentMethod:String(req.body.paymentMethod||'cod').slice(0,40), paymentStatus:'Pending', shippingFee, offersOk: req.body.offersOk === true,
    items: safeItems,
    subtotal,
    promoCode: appliedPromo,
    promoDiscount,
    total: computedTotal,
    shippingFee,
    itemSavings,
    savings,
    status: STATUSES[0],
    history: [{ status: STATUSES[0], at: new Date().toISOString() }],
    createdAt: new Date().toISOString(),
  };
  data.orders[id] = order;
  for (const line of safeItems) {
    const product = data.products.find(p => p.id === line.id);
    if (!product || product.trackInventory !== true) continue;
    const key = String(line.size || 'default'); product.stock = product.stock || {};
    const before = Number(product.stock[key] ?? product.stock.default ?? 0); product.stock[key] = Math.max(0, before-line.qty);
    data.inventoryMovements = Array.isArray(data.inventoryMovements) ? data.inventoryMovements : [];
    data.inventoryMovements.push({id:require('crypto').randomBytes(6).toString('hex'),productId:product.id,size:key,before,after:product.stock[key],delta:-line.qty,reason:'Order '+id,at:new Date().toISOString()});
  }
  if (idem) { data.idempotency = Array.isArray(data.idempotency) ? data.idempotency : []; data.idempotency.push({key:idem,orderId:id,at:new Date().toISOString()}); data.idempotency=data.idempotency.slice(-2000); }
  const customer = upsertCustomer(data, order);
  if (order.sessionId) { customer.lastSessionId = order.sessionId; const vs = (data.visitorSessions||[]).find(x => x.sessionId === order.sessionId); if (vs) { vs.customerId = customer.id; vs.customerName = customer.name; vs.orderId = id; } }
  audit(data,'order.created',{orderId:id,total:order.total},'customer');
  writeData(data);
  used.forEach(t => DEALS.delete(t));
  res.json(order);
});

app.get('/api/orders/:id', (req, res) => {
  const order = readData().orders[req.params.id.toUpperCase()];
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  res.json(order);
});

app.post('/api/chat', (req, res) => {
  const raw = String((req.body && req.body.message) || '').trim();
  const q = raw.toLowerCase();
  const data = readData();
  const s = data.settings || {};
  const shopName = s.shopName || 'Little Army';
  const waUrl = s.whatsapp ? 'https://wa.me/' + s.whatsapp : '';
  const locUrl = (s.locationUrl && /^https?:\/\//i.test(s.locationUrl)) ? s.locationUrl : '';
  const products = Array.isArray(data.products) ? data.products : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const enrichedProducts = products.map(p => enrichProduct(p, categories));
  const waLink = (label, text) => waUrl ? [{ label, url: text ? (waUrl + '?text=' + encodeURIComponent(text)) : waUrl }] : [];
  const formatItemLine = (ep, showSizes) => {
    const priceTxt = ep.effectiveDiscount > 0
      ? `Rs. ${ep.finalPrice.toLocaleString()} (${ep.effectiveDiscount}% OFF, was Rs. ${Number(ep.price).toLocaleString()})`
      : `Rs. ${Number(ep.price).toLocaleString()}`;
    const sz = showSizes && Array.isArray(ep.sizes) && ep.sizes.length
      ? ` | Sizes: ${ep.sizes.slice(0, 4).join(', ')}${ep.sizes.length > 4 ? ' ... ' + ep.sizes[ep.sizes.length - 1] : ''}`
      : '';
    return `• ${ep.name} — ${priceTxt}${sz}`;
  };

  if (!raw) {
    return res.json({
      reply: `Assalam-o-Alaikum! Main ${shopName} ka Assistant hoon.\nKids wear, Ladies wear, Toys, sizes, fabric/quality, discounts, promo codes, delivery, exchange ya order tracking ke baare mein kuch bhi poochhein!`,
      links: [],
      suggestions: ['Products & Prices', 'Size Guide', 'Fabric & Care', 'Discounts & Sale', 'Shop Location'],
    });
  }

  // 1) Order ID lookup (e.g. LA-12345)
  const orderMatch = raw.toUpperCase().match(/\bLA-\d{4,6}\b/);
  if (orderMatch) {
    const order = data.orders[orderMatch[0]];
    if (order) {
      const itemsText = (order.items || []).map(i => `${i.name}${i.size ? ' (' + i.size + ')' : ''} x${i.qty}`).join(', ');
      const promoTxt = order.promoCode && order.promoDiscount > 0 ? `\nPromo (${order.promoCode}): -Rs. ${Number(order.promoDiscount).toLocaleString()}` : '';
      return res.json({
        reply: `Order ${order.id} mil gaya!\nStatus: ${order.status}\nItems: ${itemsText}${promoTxt}\nTotal: Rs. ${Number(order.total).toLocaleString()}`,
        links: waLink('Message on WhatsApp', 'Hi, checking status of order ' + order.id),
        suggestions: ['Products & Prices', 'Return & Exchange', 'Shop Location'],
      });
    }
    return res.json({
      reply: `Order ${orderMatch[0]} abhi system mein nahi mila. Order ID dobara check karein ya WhatsApp par confirm karein.`,
      links: waLink('Confirm on WhatsApp', 'Hi, please check order ' + orderMatch[0]),
      suggestions: ['Track Order', 'Contact WhatsApp'],
    });
  }

  // 2b) Trust / Authenticity / COD Reassurance (objection handling)
  if (/(trust|bharosa|real|fake|scam|fraud|original|verified|safe|pakka|pehle paise|advance payment)/.test(q)) {
    const addr = s.address || 'Dak Khana Road, Mandi Bahauddin 50400, Pakistan';
    const links = [];
    if (locUrl) links.push({ label: 'Verify Shop on Maps', url: locUrl });
    if (waUrl) links.push({ label: 'Talk on WhatsApp', url: waUrl });
    return res.json({
      reply: `Bilkul befikar rahein ji! ${shopName} ek asli, trusted store hai:\n• Physical Shop: ${addr}\n• Payment: Cash on Delivery (COD) available — parcel dekh kar, tasalli kar ke paise dein.\n• Exchange: Size ya fault ki soorat mein easy exchange.\n\nAap chahein to seedha shop visit karein ya WhatsApp par live confirmation le kar order kar dein!`,
      links,
      suggestions: ['Shop Location', 'Best Sellers', 'Discounts & Sale'],
    });
  }

  // 2c) Price Objection / Bargaining ("mehnga hai", "kam karo", "final price")
  if (/(mehnga|mehngi|mahnga|expensive|costly|high price|zyada price|kam karo|kam kro|less karo|bargain|final price|last price|thora kam|sasta chahiye)/.test(q)) {
    const activePromos = getPromoCodes(data).filter(p => p.active !== false);
    const bestValue = enrichedProducts.slice().sort((a, b) => a.finalPrice - b.finalPrice).slice(0, 4);
    const promoLine = activePromos.length
      ? `\n\nKhushkhabri! Checkout par yeh promo code use karein aur extra discount payein:\n` + activePromos.slice(0, 2).map(p => `• ${p.code}: ${p.type === 'fixed' ? 'Rs. ' + Number(p.value).toLocaleString() + ' OFF' : p.value + '% OFF'}`).join('\n')
      : '';
    return res.json({
      reply: `Ji main bilkul samajhta hoon! Humari koshish hoti hai ke quality se bilkul compromise kiye baghair sab se munasib rate dein — soft fabric, strong stitching aur lambay arsay tak chalne wali finish.\n\nAgar budget friendly options chahiye to yeh best value picks dekhein:\n${bestValue.map(p => formatItemLine(p, false)).join('\n')}${promoLine}\n\nBataiye aapka budget kitna hai? Main usi range mein best cheez nikal deta hoon!`,
      links: waLink('Ask Best Deal on WhatsApp', 'Hi, can you share your best deal/price?'),
      suggestions: ['Under 1500', 'Discounts & Sale', 'Best Sellers'],
    });
  }

  // 2d) Hesitation / Undecided ("soch kar batata", "baad mein")
  if (/(soch kar|soch k|baad mein|bad mein|later|will think|let me think|husband se|ghar walo|dekhte hain|maybe)/.test(q)) {
    return res.json({
      reply: `Ji bilkul, aaram se soch lein! Koi jaldi nahi hai.\nBas ek choti si tip: popular sizes (especially Kids aur Sale items) jaldi khatam ho jate hain. Jab bhi final kar lein, yahan ya WhatsApp par message kar dein — main aapka size check kar ke foran hold/dispatch karwa doonga!`,
      links: waLink('Save Item on WhatsApp', 'Hi, please hold/update me about stock'),
      suggestions: ['Best Sellers', 'Discounts & Sale', 'Shop Location'],
    });
  }

  // 2e) Best Sellers / New Arrivals / Stock Urgency
  if (/(best seller|bestseller|popular|trending|mashhoor|famous|top|recommend|suggest|new arrival|latest|naye|stock|available hai|in stock)/.test(q) && !/(size|price|hoodie|frock|kurti|suit|abaya|shawl|romper|shirt|teddy|blocks|car|puzzle)/.test(q)) {
    const picks = enrichedProducts.slice().sort((a, b) => (b.effectiveDiscount - a.effectiveDiscount)).slice(0, 5);
    return res.json({
      reply: `Ji zaroor! Hamare customers ki sab se pasandeeda aur trending items yeh hain:\n${picks.map(p => formatItemLine(p, true)).join('\n')}\n\nYeh items fast moving hain aur popular sizes jaldi out of stock ho jate hain — bataiye kis item ka kaunsa size lock kar doon?`,
      links: waLink('Confirm Stock & Order', 'Hi, please confirm stock for these items'),
      suggestions: ['Size Guide', 'Discounts & Sale', 'How to Order'],
    });
  }

  // 2) Thanks / Goodbye / Compliments
  if (/^\s*(thanks|thank you|shukriya|jazakallah|thx|ok|okay|theek|acha|bye|allah hafiz|khuda hafiz|bohat acha|nice|awesome|great)\b/i.test(q) && q.length < 35) {
    return res.json({
      reply: `Shukriya! ${shopName} par aane ka bahut shukriya. Jab bhi zaroorat ho, hum hazir hain — Allah Hafiz!`,
      links: waLink('Chat on WhatsApp'),
      suggestions: ['Products & Prices', 'Discounts & Sale', 'Shop Location'],
    });
  }

  // 3) Location / Address / Directions / Shop Timings
  if (/(location|address|map|direction|kidhr|kidhar|kahan|kaha|shop|dukan|store|mandi|dak\s*khana|timing|time|open|close|band|khulta)/.test(q)) {
    const addr = s.address || 'Dak Khana Road, Mandi Bahauddin 50400, Pakistan';
    const links = [];
    if (locUrl) links.push({ label: 'Open Location on Maps', url: locUrl });
    if (waUrl) links.push({ label: 'WhatsApp Directions', url: waUrl });
    const timingNote = /(timing|time|open|close|band|khulta)/.test(q)
      ? '\n\nShop timings confirm karne ke liye WhatsApp par message karein.'
      : '';
    return res.json({
      reply: `${shopName} ka address:\n${addr}${timingNote}\n\nNeeche button par click kar ke seedha Google Maps par location dekh sakte hain.`,
      links,
      suggestions: ['Products & Prices', 'Delivery & COD', 'Contact WhatsApp'],
    });
  }

  // 4) WhatsApp / Contact
  if (/(whatsapp|number|phone|call|contact|rabta|numbr)/.test(q)) {
    return res.json({
      reply: `Aap hum se seedha WhatsApp par rabta kar sakte hain:\n+${s.whatsapp || '923124488456'}`,
      links: waLink('Chat on WhatsApp'),
      suggestions: ['Products & Prices', 'Shop Location', 'Return & Exchange'],
    });
  }

  // 5) Fabric / Quality / Care / Washing / Shrinkage / Color Guarantee
  if (/(fabric|kapra|kapda|material|quality|cotton|lawn|fleece|linen|khaddar|pashmina|embroid|stitch|silai|wash|dhona|dhone|color|colour|rang|shrink|sukar|fade|guarantee|soft|comfort)/.test(q)) {
    return res.json({
      reply: `Fabric, Quality & Care (${shopName}):\n• Kids Wear: Soft, breathable cotton/jersey T-shirts & cozy fleece hoodies — sensitive skin ke liye comfortable.\n• Ladies Wear: Quality lawn suits, neatly embroidered kurtis, classic abayas & soft pashmina shawls.\n• Wash Care: Gentle machine/hand wash in cool water, mild detergent use karein, aur dark colors alag dhoyein taake color & fitting lambay arsay tak fresh rahe.\n• Kisi specific item ka fabric confirm karna ho to uska naam likhein ya WhatsApp karein!`,
      links: waLink('Ask Fabric Details on WhatsApp', 'Hi, please share fabric details'),
      suggestions: ['Products & Prices', 'Size Guide', 'Seasonal Collection'],
    });
  }

  // 6) Return / Exchange / Refund / Damage Policy
  if (/(return|exchange|tabdeel|change|wapas|refund|damage|defective|kharab|phata|ghalat size|wrong size|size issue|policy)/.test(q)) {
    return res.json({
      reply: `Return & Exchange Policy (${shopName}):\n• Agar size chota/bara ho ya item mein koi fault/damage ho to unused item (tag & packing ke sath) exchange ho sakta hai.\n• Parcel milte hi check karein aur Order ID + photo WhatsApp par bhej dein.\n• Humari team foran exchange arrange kar degi.`,
      links: waLink('Request Exchange on WhatsApp', 'Hi, I need help with an exchange/return'),
      suggestions: ['Size Guide', 'Track Order', 'Contact WhatsApp'],
    });
  }

  // 7) How to Order / Order Process
  if (/(how to order|kaise order|order kaise|order krna|order karna|buy|purchase|checkout|khareed|tareeka|tarika)/.test(q)) {
    return res.json({
      reply: `Order karne ka aasan tareeka:\n1) Website se apna pasandeeda item aur size select karein.\n2) "Add to bag" dabain.\n3) Bag icon khol kar "Checkout on WhatsApp" par click karein.\n4) Apna naam, phone, city, address (aur agar ho to promo code) daal kar "Place order & open WhatsApp" dabain.\n5) WhatsApp par message Send kar dein — hamari team confirm kar ke parcel bhej degi!`,
      links: waLink('Order Directly on WhatsApp'),
      suggestions: ['Delivery & COD', 'Discounts & Sale', 'Size Guide'],
    });
  }

  // 8) Track order prompt
  if (/(track|status|mera order|order kahan|parcel kahan)/.test(q)) {
    return res.json({
      reply: 'Apna Order ID bhejein (jaise LA-48213) — main foran aapka live order status bata doonga.',
      links: waLink('Ask on WhatsApp'),
      suggestions: ['Products & Prices', 'Delivery & COD'],
    });
  }

  // 9) Delivery / Shipping / COD / Advance Payment
  if (/(deliver|shipping|\bcod\b|cash|payment|paisay|easypaisa|jazzcash|bank|transfer|advance|kitne din|charges|courier|tcs|leopard|pakistan)/.test(q)) {
    return res.json({
      reply: `Delivery & Payment (${shopName}):\n• Nationwide delivery poore Pakistan mein available hai.\n• Cash on Delivery (COD) available hai.\n• Order confirm hone ke baad delivery charges aur estimated time WhatsApp par confirm kar diya jata hai.\n• Bulk ya urgent delivery ke liye seedha WhatsApp karein.`,
      links: waLink('Confirm Delivery Charges'),
      suggestions: ['How to Order', 'Discounts & Sale', 'Shop Location'],
    });
  }

  // 10) Wholesale / Bulk / Family / Gift orders
  if (/(wholesale|bulk|reseller|bundle|family|matching|gift|birthday|present|tuhfa|set)/.test(q)) {
    return res.json({
      reply: `Bulk, Gift & Family Orders:\n• Wholesale/bulk quantities, birthday gifts (Kids wear + Toys), ya family orders ke liye special rates discuss kiye ja sakte hain.\n• Apni list aur quantity WhatsApp par bhej dein — hum best deal bata denge!`,
      links: waLink('Bulk / Gift Inquiry on WhatsApp', 'Hi, I want to inquire about a bulk/gift order'),
      suggestions: ['Products & Prices', 'Discounts & Sale', 'Shop Location'],
    });
  }

  // 11) Discounts / Sale / Offers / Promo Codes
  if (/(discount|sale|offer|promo|coupon|voucher|riayat|sasta|\boff\b)/.test(q)) {
    const discCats = categories.filter(c => normalizeDiscount(c.discount) > 0);
    const discItems = enrichedProducts.filter(p => p.effectiveDiscount > 0);
    const activePromos = getPromoCodes(data).filter(p => p.active !== false);
    if (!discCats.length && !discItems.length && !activePromos.length) {
      return res.json({
        reply: 'Abhi koi active discount ya promo code nahi laga hua. Latest offers aur sale alerts ke liye WhatsApp par rabta karein!',
        links: waLink('Ask Offers on WhatsApp'),
        suggestions: ['Products & Prices', 'Shop Location'],
      });
    }
    const parts = [];
    if (activePromos.length) {
      parts.push('Active Promo Codes:\n' + activePromos.map(p => {
        const lbl = p.type === 'fixed' ? `Rs. ${Number(p.value).toLocaleString()} OFF` : `${p.value}% OFF`;
        const min = Number(p.minOrder) > 0 ? ` (Min order Rs. ${Number(p.minOrder).toLocaleString()})` : '';
        return `• ${p.code}: ${lbl}${min}`;
      }).join('\n'));
    }
    if (discCats.length) {
      parts.push('Category Discounts:\n' + discCats.map(c => `• ${c.name}: ${normalizeDiscount(c.discount)}% OFF`).join('\n'));
    }
    if (discItems.length) {
      parts.push('Discounted Items:\n' + discItems.slice(0, 6).map(p => formatItemLine(p, false)).join('\n'));
    }
    return res.json({
      reply: parts.join('\n\n'),
      links: waLink('Order on WhatsApp'),
      suggestions: ['Products & Prices', 'Size Guide', 'Delivery & COD'],
    });
  }

  // 12) Budget filter (e.g. "under 1500", "1000 se kam", "2000 tak")
  const budgetMatch = q.match(/(?:under|below|max|upto|up to|kam|tak)\s*(?:rs\.?\s*)?(\d{3,5})/) || q.match(/(?:rs\.?\s*)?(\d{3,5})\s*(?:se kam|ke andar|tak|budget)/);
  if (budgetMatch) {
    const budget = Number(budgetMatch[1]);
    const affordable = enrichedProducts.filter(p => p.finalPrice <= budget).sort((a, b) => a.finalPrice - b.finalPrice);
    if (affordable.length) {
      return res.json({
        reply: `Rs. ${budget.toLocaleString()} ke andar available items:\n${affordable.slice(0, 8).map(p => formatItemLine(p, false)).join('\n')}`,
        links: waLink('Order on WhatsApp'),
        suggestions: ['Discounts & Sale', 'Size Guide', 'How to Order'],
      });
    }
    return res.json({
      reply: `Abhi Rs. ${budget.toLocaleString()} ke andar koi item listed nahi hai. Sab se kam price wale items dekhne ke liye "Products & Prices" tap karein.`,
      links: waLink('Ask Best Price on WhatsApp'),
      suggestions: ['Products & Prices', 'Discounts & Sale'],
    });
  }

  // 13) Seasonal / Occasion collections (summer, winter, eid, party, wedding, casual)
  if (/(summer|garmi|winter|sardi|eid|party|shadi|wedding|mehndi|casual|daily|everyday|formal|season|collection)/.test(q)) {
    let pick = enrichedProducts;
    let title = `${shopName} Collection`;
    if (/(winter|sardi)/.test(q)) {
      pick = enrichedProducts.filter(p => /(hoodie|jacket|shawl|pashmina|romper)/i.test(p.name));
      title = 'Winter / Cozy Picks';
    } else if (/(summer|garmi)/.test(q)) {
      pick = enrichedProducts.filter(p => /(lawn|t-shirt|kurti|romper)/i.test(p.name));
      title = 'Summer Picks';
    } else if (/(party|eid|shadi|wedding|mehndi|formal)/.test(q)) {
      pick = enrichedProducts.filter(p => /(frock|embroidered|suit|abaya|shawl)/i.test(p.name));
      title = 'Eid & Party Wear Picks';
    }
    if (!pick.length) pick = enrichedProducts;
    return res.json({
      reply: `${title}:\n${pick.slice(0, 6).map(p => formatItemLine(p, true)).join('\n')}`,
      links: waLink('Order on WhatsApp'),
      suggestions: ['Size Guide', 'Fabric & Care', 'Discounts & Sale'],
    });
  }

  // 14) Size Guide & Age Recommendations
  if (/\b(sizes?|ages?|guide|chart|newborn|sal|saal|years?|months?|mahine|baby|infant|toddler|bacho|bachon|chota|bara|fit|fitting|height|chest|length)\b/.test(q)) {
    // Check if user mentioned a specific age like "5 sal" or "8 year" or "6 month"
    const ageY = q.match(/\b(\d{1,2})\s*(?:y|yr|yrs|year|years|sal|saal)\b/);
    const ageM = q.match(/\b(\d{1,2})\s*(?:m|mo|month|months|mahine|mahina)\b/);
    let ageTip = '';
    if (ageM) {
      const m = Number(ageM[1]);
      if (m <= 3) ageTip = `${m} months ke liye recommended size: Newborn ya 0-3M.`;
      else if (m <= 6) ageTip = `${m} months ke liye recommended size: 3-6M.`;
      else if (m <= 12) ageTip = `${m} months ke liye recommended size: 6-12M.`;
      else ageTip = `${m} months ke liye recommended size: 1-2Y.`;
    } else if (ageY) {
      const y = Number(ageY[1]);
      if (y <= 1) ageTip = `${y} saal ke bachay ke liye: 6-12M ya 1-2Y (thoda loose fit ke liye 1-2Y).`;
      else if (y <= 14) ageTip = `${y} saal ke bachay ke liye: ${Math.min(y, 13)}-${Math.min(y + 1, 14)}Y (healthy/tall kid ho to ek size up lein).`;
      else ageTip = `${y} saal ke liye Ladies/General sizes (XS, S, M, L, XL, XXL) best rahenge.`;
    }
    const allSizes = [];
    for (const p of products) {
      for (const sz of (Array.isArray(p.sizes) ? p.sizes : [])) {
        if (sz && !allSizes.includes(sz)) allSizes.push(sz);
      }
    }
    const parts = [];
    if (ageTip) parts.push(`Size Recommendation:\n• ${ageTip}`);
    parts.push('Size Guide (Kids):\n• Infant: Newborn, 0-3M, 3-6M, 6-12M\n• Toddler/Kids: 1-2Y se 13-14Y\n• Ladies: XS, S, M, L, XL, XXL, Free Size\n• Fit Tip: Agar bacha healthy/tall ho to ek size up lena behtar rehta hai.');
    if (allSizes.length) parts.push(`Currently listed on products:\n${allSizes.join(', ')}`);
    return res.json({
      reply: parts.join('\n\n'),
      links: waLink('Confirm Exact Size on WhatsApp', 'Hi, please help me pick the right size'),
      suggestions: ['Products & Prices', 'Return & Exchange', 'Fabric & Care'],
    });
  }

  // 15) Specific product / category search (includes toys, kids, ladies, garments)
  const stopWords = ['the','for','and','hai','hain','kya','kitne','kitni','price','rate','show','list','all','wear','send','please','batao','btao','available','wala','wali','chahiye','chahye','dikhao','dikha','mera','meri','aap','apka'];
  const words = q.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !stopWords.includes(w));
  const matchedProducts = enrichedProducts.filter(p => {
    const cat = categories.find(c => c.id === p.category);
    const hay = `${p.name} ${cat ? cat.name : p.category}`.toLowerCase();
    return words.some(w => hay.includes(w) || (w.endsWith('s') && hay.includes(w.slice(0, -1))));
  });
  if (matchedProducts.length > 0 && !/^(hi|hello|salam|hey|aoa)\b/.test(q)) {
    const lines = matchedProducts.slice(0, 6).map(p => formatItemLine(p, true));
    const catsMatched = new Set(matchedProducts.map(p => p.category));
    let upsell = '';
    if (catsMatched.has('kids')) {
      const toy = enrichedProducts.find(p => p.category === 'toys');
      if (toy) upsell = `\n\nBonus Tip: Bachay ko khush karne ke liye sath mein "${toy.name}" (Rs. ${toy.finalPrice.toLocaleString()}) bhi add kar sakte hain — perfect combo gift!`;
    } else if (catsMatched.has('ladies')) {
      const shawl = enrichedProducts.find(p => p.id === 'l4') || enrichedProducts.find(p => /shawl|scarf/i.test(p.name));
      if (shawl && !matchedProducts.some(m => m.id === shawl.id)) {
        const offTxt = shawl.effectiveDiscount > 0 ? ` — ${shawl.effectiveDiscount}% OFF!` : '';
        upsell = `\n\nStyling Tip: Is ke sath "${shawl.name}" (Rs. ${shawl.finalPrice.toLocaleString()}${offTxt}) zabardast lagta hai!`;
      }
    } else if (catsMatched.has('toys')) {
      upsell = `\n\nGift Tip: Chahein to sath mein Kids Wear se ek comfortable outfit bhi dekh lein — ek hi parcel mein aa jayega!`;
    }
    return res.json({
      reply: `Behtareen choice hai ji! Yeh items available hain:\n${lines.join('\n')}${matchedProducts.length > 6 ? '\n...aur bhi items website par maujood hain!' : ''}${upsell}\n\nBataiye kaunsa item aur kaunsa size lock kar doon?`,
      links: waLink('Lock Size & Order on WhatsApp', 'Hi, I want to order from Little Army'),
      suggestions: ['Size Guide', 'Fabric & Care', 'Discounts & Sale'],
    });
  }

  // 16) General products & prices
  if (/(product|item|price|rate|qeemat|catalog|kapde|kapre|dress|clothes|garment|suit|frock|shirt|kurti|abaya|hoodie|romper|shawl|toy|khilona|teddy)/.test(q)) {
    return res.json({
      reply: enrichedProducts.length
        ? `Ji zaroor! ${shopName} ke sab se pasandeeda items aur unke rates:\n${enrichedProducts.slice(0, 8).map(p => formatItemLine(p, false)).join('\n')}\n\nKisi khas item ke baare mein detail chahiye ya apna budget batayein (jaise "under 1500") — main aapke liye best cheez choose kar doonga!`
        : 'Abhi products update ho rahe hain. Details ke liye WhatsApp par rabta karein.',
      links: waLink('Order on WhatsApp'),
      suggestions: ['Best Sellers', 'Size Guide', 'Discounts & Sale'],
    });
  }

  // 17) About / Shop info
  if (/(about|story|little army|who are you|info|kya bechte|brand)/.test(q)) {
    return res.json({
      reply: `${s.aboutText || (shopName + ' offers kids wear, ladies wear & toys with nationwide delivery and easy WhatsApp ordering.')}\n\nCategories: ${categories.map(c => c.name).join(', ')}`,
      links: locUrl ? [{ label: 'Our Location', url: locUrl }] : waLink('Chat on WhatsApp'),
      suggestions: ['Products & Prices', 'Size Guide', 'Fabric & Care'],
    });
  }

  // 18) Greetings
  if (/^(hi|hello|hey|salam|assalam|aoa|asalam|hola)\b/.test(q) || /\b(salam|assalam|aoa)\b/.test(q)) {
    return res.json({
      reply: `Wa Alaikum Assalam ji! ${shopName} mein khush amdeed.\nBataiye aaj kis ke liye shopping kar rahe hain — Kids Wear, Ladies Wear ya Toys? Apna size ya budget batayein, main aapko best options dikhata hoon!`,
      links: [],
      suggestions: ['Best Sellers', 'Discounts & Sale', 'Size Guide', 'Fabric & Care', 'Shop Location'],
    });
  }

  // Fallback
  return res.json({
    reply: `Ji zaroor madad karta hoon! Bataiye aapko kya chahiye:\n• Kids Wear, Ladies Wear ya Toys\n• Budget range (e.g. "under 1500")\n• Size recommendation (e.g. "5 sal ka size")\n• Fabric/Quality, Exchange ya Discounts\n• Shop Location, Delivery & COD ya Order ID (LA-12345)`,
    links: waLink('Chat on WhatsApp'),
    suggestions: ['Best Sellers', 'Discounts & Sale', 'Size Guide', 'Fabric & Care', 'Shop Location'],
  });
});

// ---------------- BARGAINING BOT ----------------
const crypto = require('crypto');
const SESSIONS = new Map(); // chat negotiation state
const DEALS = new Map();    // accepted deals (24 ghante)

app.post('/api/bundle/quote', (req, res) => {
  const ids = Array.isArray(req.body && req.body.productIds) ? req.body.productIds.map(String) : [];
  if (ids.length !== 3 || new Set(ids).size !== 3) return res.status(400).json({ error: 'Bundle ke liye 3 different products select karein.' });
  const data = readData();
  const products = ids.map(id => data.products.find(p => p.id === id));
  if (products.some(p => !p)) return res.status(400).json({ error: 'Bundle mein unavailable product hai.' });
  const items = products.map(p => {
    const ep = enrichProduct(p, data.categories);
    const base = Number(ep.finalPrice) || 0;
    const wanted = Math.round(base * 0.90);
    const hasCostFloor = Number(p.cost) > 0;
    const minimum = hasCostFloor ? floorPrice(p, base) : wanted;
    if (minimum > wanted) return res.status(409).json({ error: 'In products mein se ek par 10% bundle discount apply nahi ho sakta. Doosra item select karein.' });
    const price = wanted;
    const token = crypto.randomBytes(16).toString('hex');
    DEALS.set(token, { productId: p.id, price, expires: Date.now() + 24 * 3600 * 1000, source: 'bundle' });
    return { id: p.id, name: p.name, token, price, originalPrice: base, size: (p.sizes || [])[0] || '' };
  });
  const subtotal = items.reduce((sum, item) => sum + item.price, 0);
  const originalTotal = items.reduce((sum, item) => sum + item.originalPrice, 0);
  res.json({ items, subtotal, originalTotal, savings: Math.max(0, originalTotal - subtotal), discountLabel: '3-item bundle offer' });
});

const STEPS = [0.7, 0.45, 0.25, 0.1]; // har round mein kitna margin bacha kar counter karna hai
const roundUp = n => Math.ceil(n / 10) * 10;

// Kam se kam qeemat = kharid + margin %. Set na ho to bargaining band.
function floorPrice(p, listPrice) {
  const cost = Number(p.cost) || 0;
  if (cost <= 0) return listPrice;
  return Math.min(listPrice, roundUp(Math.round(cost * (100 + (Number(p.margin) || 0))) / 100));
}

app.post('/api/bargain', (req, res) => {
  const { productId, sessionId, message } = req.body || {};
  const data = readData();
  const product = data.products.find(p => p.id === productId);
  if (!product || !sessionId) return res.status(404).json({ reply: 'Yeh item abhi available nahi.' });
  const list = enrichProduct(product, data.categories).finalPrice;
  const floor = floorPrice(product, list);
  const key = String(sessionId).slice(0, 60) + '|' + product.id;
  if (SESSIONS.size > 5000) SESSIONS.clear();
  const st = SESSIONS.get(key) || { round: 0, ask: list };
  SESSIONS.set(key, st);
  st.ask = Math.min(st.ask, list);

  const deal = price => {
    if (DEALS.size > 5000) DEALS.clear();
    const token = crypto.randomBytes(16).toString('hex');
    DEALS.set(token, { productId: product.id, price, expires: Date.now() + 24 * 3600 * 1000 });
    SESSIONS.delete(key);
    res.json({ reply: 'Deal pakki! ' + product.name + ' aap ka Rs. ' + price.toLocaleString() + ' mein.', deal: { token, price } });
  };

  const text = String(message || '').toLowerCase().replace(/,/g, '');
  if (/(discount|riayat|mehng|mahng|kam kar|kam kro|kam karo|kuch kam|thora kam|less|last price|final price|bargain|mein do|main do|me do|de do|dedo)/.test(text)) st.haggle = true;
  if (/^(ok|okay|done|theek|thik|deal|han|haan|ji|manzoor|le lo|pack)/.test(text.trim()) && !/\d/.test(text)) return deal(st.ask);

  const m = text.match(/\d{2,7}/);
  if (!st.haggle) {
    return res.json({ reply: product.name + ' ki qeemat Rs. ' + list.toLocaleString() + ' hai. Lena ho to "done" kahein.' });
  }
  if (!m) {
    return res.json({ reply: product.name + ' ki qeemat Rs. ' + st.ask.toLocaleString() + ' hai. Aap kitne mein lena chahenge? (sirf raqam likhein, ya "done")' });
  }
  const offer = Number(m[0]);
  if (offer >= st.ask) return deal(st.ask);
  if (floor >= list) {
    return res.json({ reply: 'Maazrat ji, is item ki qeemat fix hai: Rs. ' + list.toLocaleString() + '. Lena ho to "done" likhein.' });
  }
  // bohat kam offer par round zaya nahi hota aur price nahi girti
  if (offer < floor * 0.7) {
    return res.json({ reply: 'Itne mein mumkin nahi ji. Rs. ' + st.ask.toLocaleString() + ' chal raha hai, thora munasib offer dein.' });
  }
  const step = STEPS[Math.min(st.round, STEPS.length - 1)];
  const target = Math.min(st.ask, roundUp(floor + (list - floor) * step));
  st.round++;
  if (offer >= target || (st.round >= STEPS.length && offer >= floor)) return deal(offer);
  st.ask = target;
  const last = st.round >= STEPS.length;
  res.json({ reply: (last ? 'Yeh bilkul aakhri qeemat hai: Rs. ' : 'Aap ke liye special: Rs. ') + target.toLocaleString() + '. ' + (last ? 'Manzoor ho to "done" likhein.' : 'Quality pakki hai. "done" likhein ya apna offer dein.') });
});

app.get('/api/admin/pricing', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  res.json(data.products.map(p => ({ id: p.id, name: p.name, sale: enrichProduct(p, data.categories).finalPrice, cost: p.cost || 0, margin: p.margin || 0 })));
});
app.post('/api/admin/pricing/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  const p = data.products.find(x => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found.' });
  const shown = enrichProduct(p, data.categories).finalPrice;
  const sent = Math.round(Number(req.body.sale) || 0);
  if (sent > 0 && sent !== shown) { p.price = sent; }
  p.cost = Math.max(0, Number(req.body.cost) || 0);
  p.margin = Math.max(0, Number(req.body.margin) || 0);
  writeData(data);
  const sale = enrichProduct(p, data.categories).finalPrice;
  res.json({ floor: floorPrice(p, sale), sale, lossRisk: p.cost > 0 && sale < p.cost * (1 + p.margin / 100) });
});

// Browser mein chalne wala code
function botClient() {
  if (location.hash === '#bag') openCart();
  // picture ya naam par click = product page
  document.addEventListener('click', function (e) {
    const hit = e.target.closest('.product-art, .product-card h3, .product-card h4');
    const link = hit && hit.closest('.product-card').querySelector('a[href^="/product/"]');
    if (link) location.href = link.getAttribute('href').split('#')[0];
  });
  const sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let current = null;
  const original = window.sendBotText;

  function chips(list) {
    const wrap = document.getElementById('botChips');
    wrap.innerHTML = '';
    list.forEach(function (c) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'bot-chip'; b.textContent = c[0]; b.onclick = c[1];
      wrap.appendChild(b);
    });
  }
  function productChips() {
    chips(PRODUCTS.slice(0, 12).map(function (p) { return [p.name, function () { window.sendBotText(p.name); }]; }));
  }
  function addDeal(p, size, deal) {
    cart.push({ id: p.id, name: p.name, price: deal.price, originalPrice: p.price, discount: 0, deal: deal.price < p.finalPrice ? deal.token : undefined, icon: p.icon, category: p.category, size: size, qty: 1 });
    saveCart(); renderCart(); current = null;
    appendBotMsg('bot', 'Bag mein daal diya. Ab checkout kar lein. Saath kuch aur bhi dekhna chahenge?');
    chips([['Checkout', function () { toggleBot(false); openCart(); }], ['Aur items', productChips]]);
  }

  window.sendBotText = async function (text) {
    const t = text.toLowerCase().trim();
    let found = PRODUCTS.find(function (p) { return t.includes(p.name.toLowerCase()); });
    if (!found) {
      const hits = PRODUCTS.filter(function (p) {
        return p.name.toLowerCase().split(/[^a-z]+/).some(function (w) { return ['frock','hoodie','romper','kurti','abaya','shawl','teddy','blocks','puzzle','suit','shirt','car'].indexOf(w) > -1 && new RegExp('\\b' + w + '\\b').test(t); });
      });
      if (hits.length === 1) found = hits[0];
    }
    if (found) current = found;
    const haggle = t !== 'discounts & sale' && /(discount|riayat|mehng|mahng|kam kar|kam kro|kuch kam|thora kam|less|last price|final price|bargain)/.test(t);
    const offer = /^(rs\.? *)?\d{3,6}( *(mein|main|me|rs|rupay|do|de do|dedo|final|last))*[ .!?]*$/.test(t) || /^(ok|okay|done|theek hai|thik hai|deal|manzoor)[ .!]*$/.test(t);
    if (!current && haggle) {
      appendBotMsg('user', text);
      appendBotMsg('bot', 'Zaroor! Pehle batayein kaunsa item pasand aaya?');
      return productChips();
    }
    if (!current || !(found || haggle || offer)) return original(text);
    appendBotMsg('user', text);
    const p = current;
    try {
      const r = await fetch('/api/bargain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: p.id, sessionId: sid, message: found && !haggle ? '' : text }) });
      const d = await r.json();
      appendBotMsg('bot', d.reply);
      if (!d.deal) return chips([['Done', function () { window.sendBotText('done'); }], ['Doosra item', function () { current = null; productChips(); }]]);
      current = null;
      if (p.sizes && p.sizes.length) {
        appendBotMsg('bot', 'Size chun lein:');
        chips(p.sizes.map(function (s) { return [s, function () { addDeal(p, s, d.deal); }]; }));
      } else addDeal(p, '', d.deal);
    } catch (e) { appendBotMsg('bot', 'Connection masla hai, dobara try karein.'); }
  };

  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const input = document.getElementById('botInput');
  if (Rec && input) {
    const words = [['ڈسکاؤنٹ','discount'],['رعایت','riayat'],['مہنگا','mehnga'],['مہنگی','mehngi'],['کم کرو','kam karo'],['کم کر','kam kar'],['کچھ کم','kuch kam'],['میں دے دو','mein de do'],['میں دو','mein do'],['دے دو','de do'],['روپے','rupay'],['ٹھیک ہے','theek hai'],['منظور','manzoor'],['فراک','frock'],['ہوڈی','hoodie'],['رومپر','romper'],['کرتی','kurti'],['عبایا','abaya'],['شال','shawl'],['ٹیڈی','teddy'],['بلاکس','blocks'],['پزل','puzzle'],['سوٹ','suit'],['شرٹ','shirt'],['کار','car']];
    const mic = document.createElement('button');
    mic.type = 'button'; mic.className = 'bot-chip'; mic.textContent = '🎤';
    mic.setAttribute('aria-label', 'Voice chat');
    input.parentNode.insertBefore(mic, input.nextSibling);
    const rec = new Rec();
    rec.lang = 'ur-PK';
    let live = false, busy = false, speaking = 0;
    const listen = function () { if (live && !busy && !speaking) { try { rec.start(); } catch (e) {} } };
    const stop = function () { live = false; mic.textContent = '🎤'; rec.abort(); speechSynthesis.cancel(); speaking = 0; };
    mic.onclick = function () {
      if (live) return stop();
      live = true; mic.textContent = '⏹';
      listen();
    };
    rec.onresult = async function (e) {
      let said = e.results[0][0].transcript;
      words.forEach(function (w) { said = said.split(w[0]).join(w[1]); });
      busy = true;
      await window.sendBotText(said);
      busy = false;
    };
    rec.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stop(); appendBotMsg('bot', 'Mic ki ijazat dein, ya likh kar poochein.'); } };
    rec.onend = function () { setTimeout(listen, 400); };
    const show = window.appendBotMsg;
    window.appendBotMsg = function (role, text, links) {
      const el = show(role, text, links);
      if (live && role === 'bot') {
        const u = new SpeechSynthesisUtterance(text);
        const voices = speechSynthesis.getVoices();
        const v = ['ur', 'hi', 'en-IN', 'en'].map(function (l) { return voices.find(function (x) { return x.lang.indexOf(l) === 0; }); }).find(Boolean);
        if (v) u.voice = v;
        speaking++; rec.abort();
        u.onend = u.onerror = function () { speaking = Math.max(0, speaking - 1); setTimeout(listen, 400); };
        speechSynthesis.speak(u);
      }
      return el;
    };
    document.querySelector('#botPanel').addEventListener('click', function () { setTimeout(function () { if (live && !document.getElementById('botPanel').classList.contains('open')) stop(); }, 0); });
  }

  // visitor aaye to bot khud poochay (ek session mein ek dafa)
  setTimeout(function () {
    if (sessionStorage.getItem('la_greeted') || document.querySelector('.open')) return;
    sessionStorage.setItem('la_greeted', '1');
    toggleBot(true);
    appendBotMsg('bot', 'Ji batayein, aaj kya dhoond rahe hain? Item chunein, qeemat par baat bhi ho sakti hai.');
    productChips();
  }, 8000);
}

function adminClient() {
  const style = document.createElement('style');
  style.textContent = '.lx{background:#fff;border-radius:20px;padding:22px;margin:18px 0;box-shadow:0 6px 24px rgba(0,0,0,.06)}.lx h3{margin:0 0 8px}.lx input,.lx textarea{box-sizing:border-box;border:1px solid #e5ded3;border-radius:10px;padding:9px 12px;font:inherit;margin:4px}.lx textarea{width:100%;margin:6px 0}.lx button{margin:4px}.lx .item{border:1px solid #e5ded3;border-radius:14px;padding:12px;margin:10px 0;background:#fdf8f1}.lx a{display:block;padding:8px 0}';
  document.head.appendChild(style);
  window.uploadPicture = async function (id, file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.85); });
      const res = await fetch('/api/admin/image/' + id + '?password=' + encodeURIComponent(PASSWORD), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      const r = await res.json();
      return r.error || 'Picture lag gayi';
    } catch (e) { return 'Yeh picture nahi lag saki, JPG ya PNG chunein.'; }
  };
  const box = document.createElement('div');
  box.className = 'lx';
  box.innerHTML = '<h3>Bot Pricing aur Pictures</h3><p>Sale = bot ki shuruati qeemat. Kharid + margin % = is se kam bot kabhi nahi bechega. Kharid 0 = bargaining band.</p>';
  const load = document.createElement('button');
  load.textContent = 'Load / Refresh';
  const list = document.createElement('div');
  box.append(load, list);
  document.getElementById('tab-settings').appendChild(box);

  const rv = document.createElement('div');
  rv.className = 'lx';
  rv.innerHTML = '<h3>Customer Reviews</h3>';
  const rload = document.createElement('button');
  rload.textContent = 'Naye reviews dekhein';
  const rlist = document.createElement('div');
  rv.append(rload, rlist);
  document.getElementById('tab-settings').appendChild(rv);
  rload.onclick = async function () {
    const rows = await (await fetch('/api/admin/reviews?password=' + encodeURIComponent(PASSWORD))).json();
    rlist.textContent = rows.length ? '' : 'Koi naya review nahi.';
    rows.forEach(function (r) {
      const line = document.createElement('div');
      line.className = 'item';
      line.textContent = r.name + ' (' + r.rating + '/5): ' + r.text + ' ';
      [['Approve', true], ['Delete', false]].forEach(function (a) {
        const btn = document.createElement('button');
        btn.textContent = a[0];
        btn.onclick = async function () {
          const res = await fetch('/api/admin/reviews/' + r.id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD, approve: a[1] }) });
          if (res.ok) line.remove();
        };
        line.appendChild(btn);
      });
      rlist.appendChild(line);
    });
  };

  const tt = document.createElement('div');
  tt.className = 'lx';
  tt.innerHTML = '<h3>TikTok</h3><p>Apna TikTok username ya profile link likhein. Khali save karein to button hat jayega.</p>';
  const ttInput = document.createElement('input');
  ttInput.placeholder = '@aapkadukaan';
  const ttSave = document.createElement('button');
  ttSave.textContent = 'TikTok save karein';
  const ttMsg = document.createElement('span');
  tt.append(ttInput, ttSave, ttMsg);
  document.getElementById('tab-settings').appendChild(tt);
  ttInput.onfocus = async function () {
    if (ttInput.value) return;
    const r = await (await fetch('/api/admin/tiktok?password=' + encodeURIComponent(PASSWORD))).json();
    if (!ttInput.value) ttInput.value = r.url || '';
  };
  ttSave.onclick = async function () {
    const r = await (await fetch('/api/admin/tiktok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD, url: ttInput.value }) })).json();
    ttMsg.textContent = r.error || 'Save ho gaya';
  };

  const wa = document.createElement('div');
  wa.className = 'lx';
  wa.innerHTML = '<h3>WhatsApp Offer</h3><p>Aap ke add kiye numbers aur checkout par ijazat dene wale customers. Sirf un ke numbers add karein jo offers lena chahte hain.</p>';
  const msg = document.createElement('textarea');
  msg.placeholder = 'Offer likhein, e.g. Is hafte sab frocks par 15% off';
  msg.style.width = '100%';
  const send = document.createElement('button');
  send.textContent = 'Sab ko bhejein';
  const result = document.createElement('div');
  const nums = document.createElement('textarea');
  nums.rows = 5; nums.style.width = '100%';
  nums.placeholder = 'Har line par ek number, e.g.\nAli, 03001234567\n03111234567';
  const add = document.createElement('button');
  const del = document.createElement('button');
  const info2 = document.createElement('div');
  add.textContent = 'Numbers save karein';
  del.textContent = 'Yeh numbers hatayein';
  const saveNums = async function (remove) {
    const r = await (await fetch('/api/admin/offer-contacts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD, lines: nums.value, remove: remove }) })).json();
    info2.textContent = r.error || ((remove ? 'Hataye: ' + r.removed : 'Naye: ' + r.added) + ', kul saved: ' + r.total + (r.bad.length ? ', ghalat lines: ' + r.bad.join(' | ') : ''));
    if (!r.error && !r.bad.length) nums.value = '';
  };
  add.onclick = function () { saveNums(false); };
  del.onclick = function () { saveNums(true); };
  wa.append(nums, add, ' ', del, info2, msg, send, result);
  document.getElementById('tab-settings').appendChild(wa);

  send.onclick = async function () {
    const offer = msg.value.trim();
    if (!offer) { result.textContent = 'Pehle offer likhein.'; return; }
    const info = await (await fetch('/api/admin/offer-clients?password=' + encodeURIComponent(PASSWORD))).json();
    result.textContent = '';
    if (!info.clients || !info.clients.length) { result.textContent = 'Abhi koi number nahi. Pehle numbers add karein.'; return; }
    if (info.auto) {
      if (send.dataset.sure !== offer) { send.dataset.sure = offer; result.textContent = info.clients.length + ' customers ko jayega. Pakka karne ke liye button dobara dabayein.'; return; }
      send.disabled = true; delete send.dataset.sure; result.textContent = 'Bheja ja raha hai...';
      const r = await (await fetch('/api/admin/send-offer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD, offer: offer }) })).json();
      result.textContent = r.error || ('Bheje gaye: ' + r.sent + ', fail: ' + r.failed.length + ' ' + r.failed.slice(0, 5).join(' | '));
      send.disabled = false;
      return;
    }
    // API ke baghair: har customer ka link, ek ek kar ke Send
    info.clients.forEach(function (c) {
      const a = document.createElement('a');
      a.href = 'https://wa.me/' + c.phone + '?text=' + encodeURIComponent('Assalam o Alaikum ' + c.name + '! ' + offer + ' (Offers band karne ke liye STOP likhein)');
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = c.name + ' (' + c.phone + ') ko bhejein';
      a.style.display = 'block';
      a.onclick = function () { a.style.opacity = '0.4'; };
      result.appendChild(a);
    });
  };

  load.onclick = async function () {
    const rows = await (await fetch('/api/admin/pricing?password=' + encodeURIComponent(PASSWORD))).json();
    list.innerHTML = '';
    rows.forEach(function (p) {
      const row = document.createElement('div');
      row.className = 'item';
      const name = document.createElement('b');
      name.textContent = p.name + ' ';
      row.appendChild(name);
      const inputs = [['Sale', p.sale], ['Kharid', p.cost], ['Margin %', p.margin]].map(function (f) {
        const i = document.createElement('input');
        i.type = 'number'; i.min = 0; i.value = f[1]; i.style.width = '90px';
        row.append(' ' + f[0] + ' ', i);
        return i;
      });
      const save = document.createElement('button');
      const out = document.createElement('span');
      save.textContent = 'Save';
      save.onclick = async function () {
        const r = await (await fetch('/api/admin/pricing/' + p.id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD, sale: inputs[0].value, cost: inputs[1].value, margin: inputs[2].value }) })).json();
        out.textContent = r.error || (' Bot ki had: Rs. ' + r.floor + (r.lossRisk ? ' (khabardar: sale price margin se kam hai)' : ''));
      };
      const pick = document.createElement('input');
      pick.type = 'file'; pick.accept = 'image/*';
      pick.onchange = async function () {
        if (!pick.files[0]) return;
        out.textContent = ' Picture lag rahi hai...';
        out.textContent = ' ' + await window.uploadPicture(p.id, pick.files[0]);
      };
      row.append(' ', save, ' Picture: ', pick, out);
      list.appendChild(row);
    });
  };
}
// ---------------- WHATSAPP OFFERS ----------------
const waNumber = phone => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '92' + d.slice(1);
  else if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  return d.length >= 11 && d.length <= 15 ? d : '';
};
// sirf woh customers jinhon ne checkout par ijazat di (latest order ka jawab maana jata hai)
function offerClients(data) {
  const map = new Map((data.offerContacts || []).map(c => [c.phone, { phone: c.phone, name: c.name, ok: true }]));
  Object.values(data.orders || {}).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).forEach(o => {
    const n = waNumber(o.phone);
    if (n && typeof o.offersOk === 'boolean') map.set(n, { phone: n, name: String(o.name || 'Customer'), ok: o.offersOk });
  });
  return [...map.values()].filter(c => c.ok);
}
const waReady = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_TEMPLATE);
let waBusy = false;

app.get('/api/admin/offer-clients', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  res.json({ auto: waReady(), clients: offerClients(readData()) });
});

app.post('/api/admin/offer-contacts', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  const map = new Map((data.offerContacts || []).map(c => [c.phone, c]));
  let added = 0, removed = 0;
  const bad = [];
  String(req.body.lines || '').split('\n').map(l => l.trim()).filter(Boolean).forEach(line => {
    const m = line.match(/\+?\d[\d\s-]{8,}\d/);
    const phone = m ? waNumber(m[0]) : '';
    if (!phone) return bad.push(line);
    if (req.body.remove) { if (map.delete(phone)) removed++; return; }
    if (!map.has(phone)) added++;
    map.set(phone, { phone, name: line.replace(m[0], '').replace(/[,:;|]/g, ' ').trim().slice(0, 60) || 'Customer' });
  });
  data.offerContacts = [...map.values()];
  writeData(data);
  res.json({ added, removed, total: data.offerContacts.length, bad });
});

app.post('/api/admin/send-offer', async (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const offer = String(req.body.offer || '').replace(/\s+/g, ' ').trim();
  if (!offer) return res.status(400).json({ error: 'Offer likhein.' });
  if (!waReady()) return res.status(400).json({ error: 'WhatsApp API set nahi hai.' });
  if (waBusy) return res.status(409).json({ error: 'Pehla broadcast abhi chal raha hai.' });
  waBusy = true;
  let sent = 0;
  const failed = [];
  try {
    for (const c of offerClients(readData())) {
      try {
        const r = await fetch('https://graph.facebook.com/v27.0/' + process.env.WHATSAPP_PHONE_ID + '/messages', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + process.env.WHATSAPP_TOKEN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: c.phone, type: 'template', template: {
            name: process.env.WHATSAPP_TEMPLATE, language: { code: process.env.WHATSAPP_LANG || 'en' },
            components: [{ type: 'body', parameters: [{ type: 'text', text: offer }] }] } }),
          signal: AbortSignal.timeout(15000)
        });
        const d = await r.json();
        if (r.ok) sent++; else failed.push(c.phone + ': ' + (d.error && d.error.message));
      } catch (e) { failed.push(c.phone + ': ' + e.message); }
    }
  } finally { waBusy = false; }
  res.json({ sent, failed });
});

// ---------------- PRODUCT PHOTOS ----------------
const sitePath = require('path');
app.use('/images', express.static(sitePath.join(__dirname, 'images')));
app.post('/api/admin/image/:id', express.raw({ type: 'image/jpeg', limit: '3mb' }), (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  const p = data.products.find(x => x.id === req.params.id);
  const b = req.body;
  if (!p) return res.status(404).json({ error: 'Product not found.' });
  if (!Buffer.isBuffer(b) || b[0] !== 0xff || b[1] !== 0xd8) return res.status(400).json({ error: 'Picture sahi nahi.' });
  const fs = require('fs');
  const name = String(p.id).replace(/[^a-z0-9_-]/gi, '') + '-' + Date.now() + '.jpg';
  fs.mkdirSync(sitePath.join(__dirname, 'images'), { recursive: true });
  fs.writeFileSync(sitePath.join(__dirname, 'images', name), b);
  p.image = '/images/' + name;
  writeData(data);
  res.json({ image: p.image });
});

(function addSuitOnce() {
  const data = readData();
  if (data.suitAdded) return;
  data.products.push({ id: 'k-maroon-suit', category: 'kids', name: 'Girls Maroon Velvet Suit', price: 2500, icon: 'ic-dress',
    sizes: ['6-12M', '1-2Y', '2-3Y', '3-4Y', '4-5Y'], image: '/images/maroon-velvet-suit.webp' });
  data.suitAdded = true;
  writeData(data);
})();

app.get('/visitor-tracking.js',(req,res)=>res.type('js').send(`(function(){
 try {
  var choice=localStorage.getItem('la_analytics_choice');
  function start(){
   var sid=localStorage.getItem('la_visitor_session');
   if(!sid){sid='la_'+Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem('la_visitor_session',sid);}
   var started=Date.now(),path=location.pathname,product=(path.match(/^\\/product\\/([^/]+)/)||[])[1]||'';
   function send(type,extra){var data=Object.assign({sessionId:sid,type:type,page:location.pathname,productId:product,device:/Mobi|Android/i.test(navigator.userAgent)?'mobile':'desktop',referrer:document.referrer?new URL(document.referrer).origin:'',consent:true},extra||{});try{if(navigator.sendBeacon){navigator.sendBeacon('/api/track',new Blob([JSON.stringify(data)],{type:'application/json'}));}else{fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:true});}}catch(e){}}
   window.LAtrack=send;send('page_view');if(product)send('product_view');
   document.addEventListener('click',function(e){var el=e.target.closest('a,button');if(!el)return;var label=(el.innerText||el.getAttribute('aria-label')||el.title||'').trim().replace(/\s+/g,' ').slice(0,90);var txt=label.toLowerCase();var type=/add to (bag|cart)|add to basket/.test(txt)?'add_to_cart':(/checkout|place order|buy now/.test(txt)?'checkout_start':'click');send(type,{label:label});});
   document.addEventListener('submit',function(e){var f=e.target;if(f&&(/checkout|order/i.test((f.id||'')+' '+(f.action||''))))send('checkout_start');});
   function exit(){send('page_exit',{durationSeconds:Math.round((Date.now()-started)/1000)});}window.addEventListener('pagehide',exit);document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')exit();});
  }
  if(choice==='yes'){start();return;}if(choice==='no')return;
  var box=document.createElement('div');box.style.cssText='position:fixed;z-index:99999;left:12px;right:12px;bottom:12px;max-width:720px;margin:auto;background:#fff8f1;color:#2a2420;border:1px solid #e5ded3;border-radius:14px;padding:14px 16px;box-shadow:0 8px 28px rgba(0,0,0,.18);font:14px/1.45 Arial,sans-serif';
  box.innerHTML='<b>Website analytics</b><div style="margin:5px 0 10px">We can collect pages and products viewed, clicks and cart activity to improve this store. We do not collect passwords or payment card details.</div><button data-choice="yes" style="background:#1f8a9e;color:white;border:0;border-radius:20px;padding:8px 16px;margin-right:8px;cursor:pointer">Allow analytics</button><button data-choice="no" style="background:#eee;color:#222;border:0;border-radius:20px;padding:8px 16px;cursor:pointer">Reject</button>';
  document.body.appendChild(box);box.addEventListener('click',function(e){var v=e.target&&e.target.getAttribute('data-choice');if(!v)return;localStorage.setItem('la_analytics_choice',v);box.remove();if(v==='yes')start();});
 }catch(e){}
})();`));
app.get('/bot.js', (req, res) => res.type('js').send('(' + botClient.toString() + ')();'));
app.get('/admin-bot.js', (req, res) => res.type('js').send('(' + adminClient.toString() + ')();'));

// ---------------- ADMIN API (password protected) ----------------
app.get('/api/admin/orders', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const list = Object.values(readData().orders).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  res.json(list);
});

app.patch('/api/admin/orders/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const status = req.body.status;
  if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  const data = readData();
  const order = data.orders[req.params.id.toUpperCase()];
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (status) { order.status = status; order.history.push({ status, at: new Date().toISOString() }); }
  if (req.body.paymentStatus !== undefined) { if (!['Pending','Paid','Failed','Refunded'].includes(req.body.paymentStatus)) return res.status(400).json({error:'Invalid payment status.'}); order.paymentStatus=req.body.paymentStatus; }
  if (req.body.trackingCode !== undefined) order.trackingCode=String(req.body.trackingCode).slice(0,100);
  if (req.body.courier !== undefined) order.courier=String(req.body.courier).slice(0,80);
  if (req.body.adminNote !== undefined) order.adminNote=String(req.body.adminNote).slice(0,1000);
  audit(data,'order.updated',{orderId:order.id,status:order.status,paymentStatus:order.paymentStatus});
  writeData(data);
  res.json(order);
});

app.post('/api/admin/sizes', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const size = String((req.body && req.body.size) || '').trim();
  if (!size) return res.status(400).json({ error: 'Size name is required.' });
  const data = readData();
  const list = getMasterSizes(data);
  if (list.some(s => s.toLowerCase() === size.toLowerCase())) {
    return res.status(400).json({ error: 'Yeh size pehle se maujood hai.' });
  }
  list.push(size);
  writeData(data);
  res.json(list);
});

app.delete('/api/admin/sizes/:size', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const target = decodeURIComponent(req.params.size || '');
  const data = readData();
  data.sizes = getMasterSizes(data).filter(s => s !== target);
  writeData(data);
  res.json(data.sizes);
});

app.post('/api/admin/sizes/apply', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const { sizes, targetType, categoryId, productIds, mode } = req.body || {};
  const cleanSizes = Array.isArray(sizes) ? [...new Set(sizes.map(s => String(s).trim()).filter(Boolean))] : [];
  const data = readData();
  const targets = targetType === 'category'
    ? data.products.filter(p => p.category === categoryId)
    : data.products.filter(p => Array.isArray(productIds) && productIds.includes(p.id));
  if (!targets.length) return res.status(400).json({ error: 'Koi product select nahi hua.' });
  targets.forEach(p => {
    if (mode === 'add') {
      const existing = Array.isArray(p.sizes) ? p.sizes.map(s => String(s).trim()).filter(Boolean) : [];
      cleanSizes.forEach(s => { if (!existing.includes(s)) existing.push(s); });
      p.sizes = existing;
    } else {
      p.sizes = cleanSizes.slice();
    }
  });
  writeData(data);
  res.json({ updated: targets.length, products: data.products.map(p => enrichProduct(p, data.categories)) });
});

app.post('/api/admin/nav-dropdowns', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const name = String((req.body && req.body.name) || '').trim();
  if (!name) return res.status(400).json({ error: 'Dropdown ka naam likhein.' });
  const data = readData();
  const list = getNavDropdowns(data);
  const id = slugify(name);
  if (list.some(d => d.id === id)) return res.status(400).json({ error: 'Yeh dropdown pehle se maujood hai.' });
  const dd = { id, name };
  list.push(dd);
  writeData(data);
  res.json(dd);
});

app.delete('/api/admin/nav-dropdowns/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const id = req.params.id;
  const data = readData();
  data.navDropdowns = getNavDropdowns(data).filter(d => d.id !== id);
  data.categories.forEach(c => { if (c.dropdown === id) c.dropdown = ''; });
  writeData(data);
  res.json({ ok: true });
});

app.post('/api/admin/categories', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Category name is required.' });
  const discount = normalizeDiscount(req.body.discount);
  const data = readData();
  const rawDd = String(req.body.dropdown || '').trim();
  const dropdown = rawDd && getNavDropdowns(data).some(d => d.id === rawDd) ? rawDd : '';
  const id = slugify(name);
  if (data.categories.find(c => c.id === id)) return res.status(400).json({ error: 'That category already exists.' });
  data.categories.push({ id, name, discount, dropdown });
  writeData(data);
  res.json({ id, name, discount, dropdown });
});

app.patch('/api/admin/categories/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  const cat = data.categories.find(c => c.id === req.params.id);
  if (!cat) return res.status(404).json({ error: 'Category not found.' });
  if (req.body.discount !== undefined) cat.discount = normalizeDiscount(req.body.discount);
  if (req.body.name !== undefined && String(req.body.name).trim()) cat.name = String(req.body.name).trim();
  if (req.body.dropdown !== undefined) {
    const rawDd = String(req.body.dropdown || '').trim();
    cat.dropdown = rawDd && getNavDropdowns(data).some(d => d.id === rawDd) ? rawDd : '';
  }
  writeData(data);
  res.json({ ...cat, discount: normalizeDiscount(cat.discount), dropdown: cat.dropdown || '' });
});

app.delete('/api/admin/categories/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  data.categories = data.categories.filter(c => c.id !== req.params.id);
  writeData(data);
  res.json({ ok: true });
});

app.post('/api/admin/products', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const { name, price, category, icon, sizes, discount } = req.body || {};
  if (!name || !price || !category) return res.status(400).json({ error: 'Name, price and category are required.' });
  const data = readData();
  if (!data.categories.find(c => c.id === category)) return res.status(400).json({ error: 'Unknown category.' });
  const id = 'p' + Date.now().toString(36);
  const cleanSizes = Array.isArray(sizes) ? sizes.map(s => String(s).trim()).filter(Boolean) : [];
  const product = { id, name, price: Number(price), category, icon: icon || 'ic-tshirt', sizes: cleanSizes, discount: normalizeDiscount(discount) };
  data.products.push(product);
  writeData(data);
  res.json(enrichProduct(product, data.categories));
});

app.patch('/api/admin/products/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  const product = data.products.find(p => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  const { sizes, discount } = req.body || {};
  if (sizes !== undefined) product.sizes = Array.isArray(sizes) ? sizes.map(s => String(s).trim()).filter(Boolean) : [];
  if (discount !== undefined) product.discount = normalizeDiscount(discount);
  if (req.body.name !== undefined) product.name = String(req.body.name).trim().slice(0,160);
  if (req.body.description !== undefined) product.description = String(req.body.description).slice(0,3000);
  if (req.body.price !== undefined) { const price=Number(req.body.price); if(!Number.isFinite(price)||price<0||price>10000000)return res.status(400).json({error:'Invalid product price.'}); product.price=Math.round(price); }
  if (req.body.sku !== undefined) product.sku = String(req.body.sku).slice(0,80);
  if (req.body.trackInventory !== undefined) product.trackInventory = Boolean(req.body.trackInventory);
  if (req.body.stock !== undefined && req.body.stock && typeof req.body.stock === 'object' && !Array.isArray(req.body.stock)) { product.stock={}; for(const [k,v] of Object.entries(req.body.stock).slice(0,50)){const n=Number(v);if(!Number.isInteger(n)||n<0||n>100000)return res.status(400).json({error:'Invalid stock quantity.'});product.stock[String(k).slice(0,40)]=n;} }
  if (req.body.lowStockThreshold !== undefined) product.lowStockThreshold = Math.max(0,Math.min(10000,Math.round(Number(req.body.lowStockThreshold)||0)));
  writeData(data);
  res.json(enrichProduct(product, data.categories));
});

app.delete('/api/admin/products/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  data.products = data.products.filter(p => p.id !== req.params.id);
  writeData(data);
  res.json({ ok: true });
});

app.post('/api/admin/settings', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const { shopName, whatsapp, address, locationUrl, aboutText } = req.body || {};
  const data = readData();
  if (shopName) data.settings.shopName = shopName;
  if (whatsapp) data.settings.whatsapp = String(whatsapp).replace(/[^0-9]/g, '');
  if (address !== undefined) data.settings.address = address;
  if (locationUrl !== undefined) data.settings.locationUrl = locationUrl;
  if (aboutText !== undefined) data.settings.aboutText = aboutText;
  writeData(data);
  res.json(data.settings);
});

app.get('/api/admin/promos', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  res.json(getPromoCodes(readData()));
});

app.post('/api/admin/promos', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const code = normalizePromoCode(req.body && req.body.code);
  const type = (req.body && req.body.type) === 'fixed' ? 'fixed' : 'percent';
  const rawVal = Number(req.body && req.body.value);
  const minOrder = Math.max(0, Math.round(Number(req.body && req.body.minOrder) || 0));
  if (!code) return res.status(400).json({ error: 'Promo code likhein (e.g. EID20).' });
  if (!Number.isFinite(rawVal) || rawVal <= 0) return res.status(400).json({ error: 'Valid discount value daalein.' });
  const value = type === 'percent' ? Math.min(90, Math.round(rawVal)) : Math.round(rawVal);
  const data = readData();
  const list = getPromoCodes(data);
  if (list.some(p => normalizePromoCode(p.code) === code)) {
    return res.status(400).json({ error: 'Yeh promo code pehle se maujood hai.' });
  }
  const promo = { code, type, value, minOrder, active: true, usedCount: 0, createdAt: new Date().toISOString() };
  list.push(promo);
  writeData(data);
  res.json(promo);
});

app.patch('/api/admin/promos/:code', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const target = normalizePromoCode(decodeURIComponent(req.params.code || ''));
  const data = readData();
  const promo = getPromoCodes(data).find(p => normalizePromoCode(p.code) === target);
  if (!promo) return res.status(404).json({ error: 'Promo code not found.' });
  if (req.body.active !== undefined) promo.active = Boolean(req.body.active);
  if (req.body.minOrder !== undefined) promo.minOrder = Math.max(0, Math.round(Number(req.body.minOrder) || 0));
  if (req.body.value !== undefined) {
    const v = Number(req.body.value);
    if (Number.isFinite(v) && v > 0) {
      promo.value = promo.type === 'percent' ? Math.min(90, Math.round(v)) : Math.round(v);
    }
  }
  writeData(data);
  res.json(promo);
});

app.delete('/api/admin/promos/:code', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const target = normalizePromoCode(decodeURIComponent(req.params.code || ''));
  const data = readData();
  data.promoCodes = getPromoCodes(data).filter(p => normalizePromoCode(p.code) !== target);
  writeData(data);
  res.json({ ok: true });
});

// ---------------- FULL COMMERCE BACKEND ----------------
// Public checkout helpers
app.get('/api/payment-methods', (req,res) => {
  const d=ensureCommerceData(readData());
  res.json((d.settings.paymentMethods || d.paymentMethods).filter(x=>x.enabled!==false).map(({id,name,type,instructions})=>({id,name,type,instructions:type==='cod'?'Payment cash mein parcel receive karte waqt.':(instructions||'')})));
});
app.post('/api/shipping/quote', (req,res) => {
  const d=ensureCommerceData(readData()), subtotal=Math.max(0,Number(req.body.subtotal)||0), city=String(req.body.city||'').trim().toLowerCase();
  const cfg=d.settings.shipping||{}; const zones=Array.isArray(cfg.zones)?cfg.zones:[];
  const zone=zones.find(z=>(z.cities||[]).some(c=>String(c).toLowerCase()===city));
  const freeAt=Math.max(0,Number(zone?.freeShippingMinimum ?? cfg.freeShippingMinimum)||0);
  const fee=subtotal>=freeAt && freeAt>0 ? 0 : Math.max(0,Number(zone?.fee ?? cfg.defaultFee)||0);
  res.json({city,shippingFee:fee,freeShippingMinimum:freeAt,freeShipping:fee===0,zone:zone?.name||'Standard delivery'});
});
app.post('/api/carts/sync', (req,res) => {
  const b=req.body||{}, token=String(b.cartId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);
  if(!token) return res.status(400).json({error:'Cart ID required.'});
  const d=ensureCommerceData(readData()), items=Array.isArray(b.items)?b.items.slice(0,60).map(i=>({id:String(i.id||'').slice(0,80),qty:Math.min(99,Math.max(1,Math.round(Number(i.qty)||1))),size:String(i.size||'').slice(0,30)})):[];
  let cart=d.carts.find(x=>x.id===token); if(!cart){cart={id:token,createdAt:new Date().toISOString()};d.carts.push(cart);}
  cart.items=items;cart.updatedAt=new Date().toISOString();cart.email=String(b.email||'').slice(0,160);cart.phone=safeCustomerPhone(b.phone);cart.status='active';
  writeData(d);res.json({ok:true,cartId:token,itemCount:items.reduce((n,x)=>n+x.qty,0)});
});
app.post('/api/returns', (req,res) => {
  const b=req.body||{}, orderId=String(b.orderId||'').toUpperCase(), d=ensureCommerceData(readData()), order=d.orders[orderId];
  if(!order) return res.status(404).json({error:'Order not found.'});
  if(safeCustomerPhone(b.phone)!==safeCustomerPhone(order.phone)) return res.status(403).json({error:'Order phone number match nahi karta.'});
  const policy=d.settings.storePolicies||{}, days=Math.max(0,Number(policy.returnDays)||7);
  if(Date.now()-new Date(order.createdAt).getTime()>days*86400000) return res.status(400).json({error:`Return window ${days} din ki hai aur expire ho chuki hai.`});
  const itemIds=Array.isArray(b.items)?b.items.map(String):[];
  const ret={id:'RET-'+require('crypto').randomBytes(4).toString('hex').toUpperCase(),orderId,items:itemIds,reason:String(b.reason||'').slice(0,500),phone:safeCustomerPhone(b.phone),status:'Requested',createdAt:new Date().toISOString()};
  d.returns.push(ret);audit(d,'return.requested',{returnId:ret.id,orderId},'customer');writeData(d);res.status(201).json(ret);
});

// Privacy-conscious first-party visitor analytics. No passwords, card data, form contents or raw IPs are collected.
app.post('/api/track', (req,res)=>{
  const b=req.body||{}, sid=String(b.sessionId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);
  const allowed=new Set(['page_view','page_exit','product_view','click','add_to_cart','remove_from_cart','checkout_start','search','newsletter_signup']);
  const type=String(b.type||'');
  if(!sid || !allowed.has(type)) return res.status(400).json({error:'Invalid tracking event.'});
  const d=ensureCommerceData(readData()), now=new Date().toISOString();
  const page=('/'+String(b.page||'/').split('?')[0].replace(/^\/+/, '')).slice(0,240);
  let session=d.visitorSessions.find(x=>x.sessionId===sid);
  if(!session){session={sessionId:sid,startedAt:now,lastSeenAt:now,pageViews:0,eventCount:0,pages:[],device:String(b.device||'').slice(0,80),referrer:String(b.referrer||'').slice(0,240),consent:b.consent===true};d.visitorSessions.unshift(session);}
  session.lastSeenAt=now; session.eventCount=(session.eventCount||0)+1;
  if(type==='page_view'){session.pageViews=(session.pageViews||0)+1;session.currentPage=page;session.pages=Array.isArray(session.pages)?session.pages:[];session.pages.unshift({page,at:now});session.pages=session.pages.slice(0,100);}
  if(type==='page_exit') session.lastDurationSeconds=Math.min(3600,Math.max(0,Number(b.durationSeconds)||0));
  const event={id:require('crypto').randomBytes(7).toString('hex'),sessionId:sid,type,page,at:now};
  if(b.productId) event.productId=String(b.productId).slice(0,80);
  if(b.label) event.label=String(b.label).replace(/\s+/g,' ').slice(0,100);
  if(type==='search' && b.term) event.term=String(b.term).slice(0,80);
  d.analyticsEvents.unshift(event); d.analyticsEvents=d.analyticsEvents.slice(0,12000); d.visitorSessions=d.visitorSessions.slice(0,5000);
  writeData(d);res.json({ok:true});
});
app.get('/api/admin/analytics', (req,res)=>{
  if(!checkPassword(req)) return res.status(401).json({error:'Wrong password.'});
  const d=ensureCommerceData(readData()), events=d.analyticsEvents||[], sessions=d.visitorSessions||[], since=Date.now()-30*86400000;
  const recent=sessions.filter(x=>new Date(x.lastSeenAt||x.startedAt).getTime()>=since);
  const pages={}, products={}; events.filter(e=>new Date(e.at).getTime()>=since).forEach(e=>{if(e.type==='page_view')pages[e.page]=(pages[e.page]||0)+1;if(e.type==='product_view')products[e.productId||e.page]=(products[e.productId||e.page]||0)+1;});
  res.json({summary:{visitors:recent.length,pageViews:events.filter(e=>e.type==='page_view'&&new Date(e.at).getTime()>=since).length,productViews:events.filter(e=>e.type==='product_view'&&new Date(e.at).getTime()>=since).length,addToCart:events.filter(e=>e.type==='add_to_cart'&&new Date(e.at).getTime()>=since).length,checkoutStarts:events.filter(e=>e.type==='checkout_start'&&new Date(e.at).getTime()>=since).length},popularPages:Object.entries(pages).sort((a,b)=>b[1]-a[1]).slice(0,15).map(([page,views])=>({page,views})),popularProducts:Object.entries(products).sort((a,b)=>b[1]-a[1]).slice(0,15).map(([productId,views])=>({productId,views,productName:(d.products.find(p=>p.id===productId)||{}).name||productId})),sessions:recent.slice(0,250),events:events.slice(0,500)});
});

// Admin overview, analytics and operational reports
app.get('/api/admin/dashboard', (req,res)=>{
  if(!checkPassword(req)) return res.status(401).json({error:'Wrong password.'});
  const d=ensureCommerceData(readData()), orders=Object.values(d.orders||{}), now=new Date(), today=now.toISOString().slice(0,10), month=now.toISOString().slice(0,7);
  const sum=a=>a.reduce((n,o)=>n+Number(o.total||0),0), todayOrders=orders.filter(o=>String(o.createdAt||'').startsWith(today)), monthOrders=orders.filter(o=>String(o.createdAt||'').startsWith(month));
  const counts={}; orders.forEach(o=>counts[o.status]=(counts[o.status]||0)+1);
  const lowStock=d.products.filter(p=>p.stock && Object.values(p.stock).some(n=>Number(n)<=5)).map(p=>({id:p.id,name:p.name,stock:p.stock}));
  res.json({currency:'PKR',totals:{orders:orders.length,revenue:sum(orders.filter(o=>!['Cancelled'].includes(o.status))),todayOrders:todayOrders.length,todayRevenue:sum(todayOrders),monthOrders:monthOrders.length,monthRevenue:sum(monthOrders),products:d.products.length,customers:d.customers.length,pendingOrders:orders.filter(o=>['Order placed','Confirmed'].includes(o.status)).length,returns:d.returns.filter(r=>r.status==='Requested').length,activeCarts:d.carts.filter(c=>c.status==='active').length},orderStatuses:counts,lowStock});
});
app.get('/api/admin/customers', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData());res.json(d.customers.slice().sort((a,b)=>String(b.lastOrderAt||'').localeCompare(String(a.lastOrderAt||''))));});
app.get('/api/admin/carts', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).carts.slice().sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))));});
app.get('/api/admin/returns', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).returns.slice().reverse());});
app.patch('/api/admin/returns/:id', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData()),r=d.returns.find(x=>x.id===req.params.id);if(!r)return res.status(404).json({error:'Return not found.'});const allowed=['Requested','Approved','Rejected','Received','Refunded','Exchanged'];if(!allowed.includes(req.body.status))return res.status(400).json({error:'Invalid return status.'});r.status=req.body.status;r.updatedAt=new Date().toISOString();r.adminNote=String(req.body.note||'').slice(0,500);audit(d,'return.updated',{returnId:r.id,status:r.status});writeData(d);res.json(r);});
app.get('/api/admin/inventory', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=readData();res.json(d.products.map(p=>({id:p.id,name:p.name,sku:p.sku||p.id,stock:p.stock||{},trackInventory:p.trackInventory===true,lowStockThreshold:Number(p.lowStockThreshold)||5,price:p.price})));});
app.patch('/api/admin/inventory/:id', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData()),p=d.products.find(x=>x.id===req.params.id);if(!p)return res.status(404).json({error:'Product not found.'});const size=String(req.body.size||'default').slice(0,40),qty=Number(req.body.quantity);if(!Number.isInteger(qty)||qty<0||qty>100000)return res.status(400).json({error:'Stock quantity invalid.'});p.stock=p.stock||{};const before=Number(p.stock[size])||0;p.stock[size]=qty;p.trackInventory=true;p.sku=String(req.body.sku||p.sku||p.id).slice(0,80);d.inventoryMovements.push({id:require('crypto').randomBytes(6).toString('hex'),productId:p.id,size,before,after:qty,delta:qty-before,reason:String(req.body.reason||'Manual adjustment').slice(0,120),at:new Date().toISOString()});audit(d,'inventory.adjusted',{productId:p.id,size,before,after:qty});writeData(d);res.json({id:p.id,size,quantity:qty});});
app.get('/api/admin/inventory/movements', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).inventoryMovements.slice(-500).reverse());});
app.get('/api/admin/shipping', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).settings.shipping);});
app.post('/api/admin/shipping', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData()),b=req.body||{};const fee=Math.max(0,Math.round(Number(b.defaultFee)||0)),free=Math.max(0,Math.round(Number(b.freeShippingMinimum)||0));const zones=Array.isArray(b.zones)?b.zones.slice(0,100).map(z=>({name:String(z.name||'').slice(0,80),cities:Array.isArray(z.cities)?z.cities.map(c=>String(c).trim().slice(0,80)).filter(Boolean).slice(0,100):[],fee:Math.max(0,Math.round(Number(z.fee)||0)),freeShippingMinimum:Math.max(0,Math.round(Number(z.freeShippingMinimum)||0))})):[];d.settings.shipping={defaultFee:fee,freeShippingMinimum:free,zones};audit(d,'shipping.settings.updated',d.settings.shipping);writeData(d);res.json(d.settings.shipping);});
app.get('/api/admin/payment-methods', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).settings.paymentMethods);});
app.post('/api/admin/payment-methods', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData()),list=Array.isArray(req.body.methods)?req.body.methods:[];if(!list.length||list.length>10)return res.status(400).json({error:'1 se 10 payment methods dein.'});d.settings.paymentMethods=list.map((m,i)=>({id:String(m.id||('pay'+i)).replace(/[^a-z0-9_-]/gi,'').slice(0,40),name:String(m.name||'').slice(0,80),type:['cod','bank','wallet','manual'].includes(m.type)?m.type:'manual',enabled:m.enabled!==false,instructions:String(m.instructions||'').slice(0,500)})).filter(m=>m.name);if(!d.settings.paymentMethods.some(m=>m.enabled))return res.status(400).json({error:'Kam az kam aik payment method active rakhein.'});audit(d,'payment.methods.updated',{count:d.settings.paymentMethods.length});writeData(d);res.json(d.settings.paymentMethods);});
app.get('/api/admin/reports/sales', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=readData(),from=String(req.query.from||'').slice(0,10),to=String(req.query.to||'9999-12-31').slice(0,10),orders=Object.values(d.orders).filter(o=>String(o.createdAt||'').slice(0,10)>=from&&String(o.createdAt||'').slice(0,10)<=to);const byDay={};orders.forEach(o=>{const day=String(o.createdAt||'').slice(0,10);byDay[day]=byDay[day]||{orders:0,revenue:0};byDay[day].orders++;if(o.status!=='Cancelled')byDay[day].revenue+=Number(o.total)||0;});res.json({from,to,orders:orders.length,revenue:orders.reduce((n,o)=>n+(o.status==='Cancelled'?0:Number(o.total)||0),0),daily:Object.entries(byDay).sort((a,b)=>a[0].localeCompare(b[0])).map(([date,v])=>({date,...v}))});});
app.get('/api/admin/export/orders.csv', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const rows=Object.values(readData().orders);const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv=['Order ID,Date,Customer,Phone,City,Status,Items,Subtotal,Shipping,Discount,Total',...rows.map(o=>[o.id,o.createdAt,o.name,o.phone,o.city,o.status,(o.items||[]).map(i=>i.name+' x'+i.qty).join('; '),o.subtotal,o.shippingFee||0,o.promoDiscount||0,o.total].map(q).join(','))].join('\r\n');res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="little-army-orders.csv"');res.send('\uFEFF'+csv);});
app.get('/api/admin/audit-log', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).auditLog.slice(0,300));});
app.get('/api/admin/backup', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=readData();audit(d,'backup.exported',{});writeData(d);res.setHeader('Content-Type','application/json');res.setHeader('Content-Disposition','attachment; filename="little-army-backup.json"');res.send(JSON.stringify(d,null,2));});
app.post('/api/admin/restore', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const b=req.body&&req.body.backup;if(!b||!Array.isArray(b.products)||!b.orders||typeof b.orders!=='object')return res.status(400).json({error:'Invalid backup file.'});const d=ensureCommerceData(b);writeData(d);res.json({ok:true,products:d.products.length,orders:Object.keys(d.orders).length});});

// ---------------- FRONTEND (embedded) ----------------
const STORE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Little Army — Kids Wear, Ladies Fashion &amp; Toys</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  :root{
    --cream:#FFF8F3; --cream-2:#F5F0EB; --paper:#FBF7F2; --sand:#F5E6D3;
    --dark:#14100C; --dark-2:#15110D; --dark-hover:#2C231C;
    --gold:#C9A87C; --gold-light:#DCC097; --gold-ink:#8D6B42;
    --nude:#B07D62; --nude-ink:#8A5A3C; --rose:#E8C4B8; --sage:#A9BCA0;
    --teal-900:#14100C; --teal-700:#8D6B42; --teal-500:#C9A87C; --teal-100:#F5E6D3;
    --coral-700:#8A5A3C; --coral-500:#B07D62; --coral-100:#FFE9E2;
    --ink:#1A1A1A; --ink-soft:#4A4440; --ink-muted:#6B6560; --price-old:#8A8079;
    --card-bg:#FFFFFF; --border-soft:rgba(20,16,13,0.09);
    --shadow-soft:0 12px 34px rgba(60,35,15,0.08);
    --radius-lg:24px; --radius-md:22px; --radius-sm:16px;
    --font-display:'Cormorant Garamond', Georgia, serif;
    --font-body:'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
  }
  *{box-sizing:border-box;}
  html{scroll-behavior:smooth;}
  body{margin:0;background:var(--cream);color:var(--ink);font-family:var(--font-body);line-height:1.55;overflow-x:hidden;-webkit-font-smoothing:antialiased;}
  img,svg{max-width:100%;}
  a{color:inherit;}
  .wrap{max-width:1240px;margin:0 auto;padding:0 clamp(18px,4vw,48px);}

  .top-strip{background:var(--dark-2);color:#EFE3CF;font-size:0.72rem;font-weight:600;letter-spacing:0.11em;text-transform:uppercase;padding:9px 16px;border-bottom:1px solid rgba(201,168,124,0.28);position:relative;overflow:hidden;}
  .top-strip-inner{max-width:1240px;margin:0 auto;display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap;text-align:center;}
  .top-strip .diamond{width:5px;height:5px;background:var(--gold);transform:rotate(45deg);display:inline-block;flex-shrink:0;opacity:0.85;}

  header.site-header{position:sticky;top:0;z-index:60;background:rgba(255,248,243,0.96);backdrop-filter:blur(14px);box-shadow:0 4px 20px rgba(60,38,20,0.06);border-bottom:1px solid rgba(20,16,13,0.06);}
  .header-inner{display:flex;align-items:center;justify-content:space-between;padding:11px clamp(18px,4.5vw,56px);max-width:1320px;margin:0 auto;gap:16px;}
  .brand{display:flex;align-items:center;gap:11px;text-decoration:none;flex-shrink:0;}
  .brand img{width:42px;height:40px;object-fit:contain;border-radius:10px;}
  .brand-word{font-family:var(--font-display);font-weight:600;font-size:1.55rem;letter-spacing:0.08em;text-transform:uppercase;color:var(--dark);line-height:1;}
  .brand-word .t1{color:var(--dark);}
  .brand-word .t2{color:var(--nude);font-style:italic;text-transform:none;letter-spacing:0.02em;font-weight:500;}
  .brand-tag{display:block;font-family:var(--font-body);font-weight:600;font-size:0.58rem;color:var(--gold-ink);letter-spacing:0.2em;margin-top:2px;}

  nav.main-nav{display:flex;align-items:center;gap:28px;}
  #navCategories{display:flex;align-items:center;gap:28px;}
  nav.main-nav a{font-weight:600;font-size:0.74rem;letter-spacing:0.17em;text-transform:uppercase;text-decoration:none;color:var(--ink);position:relative;padding:6px 0;white-space:nowrap;transition:color .2s;}
  nav.main-nav a:hover{color:var(--nude-ink);}
  nav.main-nav a::after{content:"";position:absolute;left:0;bottom:0;height:1.5px;width:0;background:var(--gold);transition:width .22s ease;}
  nav.main-nav a:hover::after{width:100%;}

  .nav-dd{position:relative;display:inline-flex;align-items:center;}
  .nav-dd-btn{display:inline-flex;align-items:center;gap:5px;border:none;background:none;padding:6px 0;font-family:var(--font-body);font-weight:600;font-size:0.74rem;letter-spacing:0.17em;text-transform:uppercase;color:var(--ink);cursor:pointer;white-space:nowrap;position:relative;}
  .nav-dd-btn::after{content:"";position:absolute;left:0;bottom:0;height:1.5px;width:0;background:var(--gold);transition:width .22s ease;}
  .nav-dd:hover > .nav-dd-btn::after,.nav-dd.open > .nav-dd-btn::after{width:100%;}
  .nav-dd-arrow{width:13px;height:13px;transition:transform .2s ease;opacity:0.7;}
  .nav-dd:hover .nav-dd-arrow,.nav-dd.open .nav-dd-arrow{transform:rotate(180deg);}
  .nav-dd-menu{position:absolute;top:calc(100% + 12px);left:-12px;min-width:230px;background:linear-gradient(160deg,rgba(255,252,248,0.98),rgba(255,244,236,0.96));backdrop-filter:blur(16px);border:1px solid rgba(201,168,124,0.28);border-radius:18px;box-shadow:0 18px 42px rgba(60,35,15,0.14);padding:10px;display:none;flex-direction:column;gap:4px;z-index:90;}
  .nav-dd:hover > .nav-dd-menu,.nav-dd.open > .nav-dd-menu{display:flex;}
  .nav-dd-menu a{padding:10px 14px;border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:0.76rem;letter-spacing:0.12em;}
  .nav-dd-menu a::after{display:none;}
  .nav-dd-menu a:hover{background:var(--sand);color:var(--dark);}
  .nav-dd-disc{font-size:0.65rem;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--dark);color:var(--gold-light);letter-spacing:0.05em;}

  .header-actions{display:flex;align-items:center;gap:10px;}
  .icon-btn{position:relative;border:1px solid var(--border-soft);background:rgba(255,255,255,0.8);width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--dark);transition:transform .15s ease,border-color .15s ease;}
  .icon-btn:hover{transform:translateY(-1px);border-color:var(--gold);}
  .icon-btn svg{width:18px;height:18px;}
  .cart-count{position:absolute;top:-4px;right:-4px;background:var(--dark);color:#fff;font-size:0.62rem;font-weight:700;min-width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;padding:0 4px;border:2px solid var(--cream);}
  .nav-shop-btn{background:var(--dark);color:#fff;font-size:0.72rem;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;padding:11px 20px;border-radius:999px;text-decoration:none;white-space:nowrap;transition:background .2s ease,transform .15s ease;}
  .nav-shop-btn:hover{background:var(--dark-hover);transform:translateY(-1px);}
  .burger{display:none;border:none;background:none;cursor:pointer;color:var(--dark);}

  .btn{font-family:var(--font-body);font-weight:700;font-size:0.78rem;letter-spacing:0.14em;text-transform:uppercase;border:none;cursor:pointer;border-radius:999px;padding:14px 26px;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;transition:transform .18s ease,box-shadow .18s ease,background .2s ease;}
  .btn:active{transform:scale(0.97);}
  .btn-gold{background:linear-gradient(135deg,var(--gold),var(--nude));color:#fff;box-shadow:0 10px 26px rgba(176,125,98,0.32);}
  .btn-gold:hover{transform:translateY(-2px);box-shadow:0 14px 30px rgba(176,125,98,0.42);}
  .btn-teal{background:var(--dark);color:#fff;box-shadow:0 8px 20px rgba(20,16,13,0.18);}
  .btn-teal:hover{background:var(--dark-hover);transform:translateY(-1px);}
  .btn-coral{background:linear-gradient(135deg,var(--gold),var(--nude));color:#fff;box-shadow:0 8px 22px rgba(176,125,98,0.3);}
  .btn-coral:hover{transform:translateY(-1px);}
  .btn-outline{background:transparent;border:1.5px solid rgba(20,16,13,0.18);color:var(--dark);}
  .btn-outline:hover{border-color:var(--gold-ink);color:var(--gold-ink);}
  .btn-link{background:none;padding:10px 4px;border-radius:0;color:var(--dark);border-bottom:1.5px solid var(--gold);font-size:0.75rem;letter-spacing:0.15em;}
  .btn-link:hover{color:var(--nude-ink);}
  .btn-sm{padding:10px 18px;font-size:0.7rem;letter-spacing:0.13em;}
  .btn-block{width:100%;}

  .hero{position:relative;margin:12px;border-radius:26px;padding:clamp(42px,6vw,78px) clamp(22px,4.5vw,56px) clamp(40px,5vw,66px);background:radial-gradient(ellipse at 18% 20%,#F6D7C8 0%,transparent 52%),radial-gradient(ellipse at 85% 15%,#EFD9B9 0%,transparent 48%),radial-gradient(ellipse at 55% 95%,#FFE9E2 0%,transparent 55%),var(--cream);overflow:hidden;border:1px solid rgba(201,168,124,0.22);}
  .hero-inner{max-width:1220px;margin:0 auto;display:grid;grid-template-columns:1.05fr 1fr;gap:clamp(28px,4vw,56px);align-items:center;}
  .hero-eyebrow{display:inline-flex;align-items:center;gap:8px;padding:7px 15px;border-radius:999px;background:rgba(255,255,255,0.72);border:1px solid rgba(201,168,124,0.38);font-size:0.68rem;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:var(--gold-ink);margin-bottom:20px;}
  .hero-eyebrow .dot{width:6px;height:6px;border-radius:50%;background:var(--nude);}
  .hero h1{font-family:var(--font-display);font-size:clamp(2.8rem,5.4vw,4.65rem);line-height:0.98;margin:0 0 20px;font-weight:500;color:var(--dark);letter-spacing:-0.015em;}
  .hero h1 em{font-style:italic;background:linear-gradient(120deg,#9C6A4E 0%,#B07D62 50%,#C9A87C 100%);-webkit-background-clip:text;background-clip:text;color:transparent;padding-right:4px;}
  .hero p.lede{font-size:clamp(0.96rem,1.25vw,1.1rem);color:var(--ink-soft);max-width:46ch;margin:0 0 30px;line-height:1.65;}
  .hero-ctas{display:flex;gap:18px;flex-wrap:wrap;align-items:center;}
  .trust-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:34px;padding:16px 18px;background:rgba(255,255,255,0.68);backdrop-filter:blur(10px);border:1px solid rgba(201,168,124,0.28);border-radius:18px;}
  .trust-strip span{display:flex;align-items:center;gap:9px;font-size:0.78rem;font-weight:600;color:var(--ink-soft);line-height:1.3;}
  .trust-strip svg{width:19px;height:19px;color:var(--gold-ink);flex-shrink:0;}

  .hero-art{position:relative;display:flex;align-items:center;justify-content:center;min-height:380px;}
  .hero-arch{position:relative;width:min(410px,92%);aspect-ratio:4/4.4;border-radius:220px 220px 28px 28px;background:linear-gradient(170deg,#FFFBF6 0%,#F5E6D3 100%);border:1px solid rgba(201,168,124,0.35);box-shadow:0 28px 60px rgba(60,35,15,0.12);display:flex;align-items:center;justify-content:center;padding:38px;overflow:hidden;}
  .hero-arch img{position:relative;z-index:2;width:100%;max-width:300px;object-fit:contain;filter:drop-shadow(0 16px 28px rgba(60,35,15,0.16));}
  .float-pill{position:absolute;z-index:3;background:rgba(255,255,255,0.92);backdrop-filter:blur(10px);border:1px solid rgba(201,168,124,0.32);border-radius:999px;padding:8px 14px;font-size:0.74rem;font-weight:700;color:var(--dark);box-shadow:0 10px 24px rgba(60,35,15,0.1);display:inline-flex;align-items:center;gap:6px;white-space:nowrap;}
  .float-pill i{width:7px;height:7px;border-radius:50%;background:var(--gold);display:inline-block;}
  .float-pill.fp1{top:12%;left:-4%;}
  .float-pill.fp2{top:24%;right:-4%;}
  .float-pill.fp3{bottom:20%;left:-6%;}
  .float-pill.fp4{bottom:8%;right:-2%;}

  .prl-marquee{overflow:hidden;padding:18px 0;border-bottom:1px solid var(--border-soft);background:var(--paper);}
  .prl-marquee-track{display:flex;gap:14px;width:max-content;animation:prlScroll 28s linear infinite;}
  .prl-marquee:hover .prl-marquee-track{animation-play-state:paused;}
  .marquee-pill{display:inline-flex;align-items:center;gap:8px;padding:9px 18px;border-radius:999px;background:#fff;border:1px solid rgba(201,168,124,0.28);font-size:0.76rem;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:var(--ink-soft);white-space:nowrap;box-shadow:0 4px 14px rgba(60,35,15,0.04);}
  .marquee-pill b{color:var(--gold);font-size:0.85rem;}
  @keyframes prlScroll{from{transform:translateX(0);}to{transform:translateX(-50%);}}

  .cat-strip{padding:44px clamp(18px,4vw,48px) 22px;}
  .cat-grid{max-width:1240px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;}
  .cat-card{border-radius:22px;padding:28px;position:relative;overflow:hidden;text-decoration:none;color:var(--dark);min-height:148px;display:flex;flex-direction:column;justify-content:flex-end;box-shadow:0 10px 28px rgba(60,35,15,0.07);border:1px solid rgba(201,168,124,0.25);transition:transform .22s ease,box-shadow .22s ease;}
  .cat-card:hover{transform:translateY(-4px);box-shadow:0 18px 36px rgba(60,35,15,0.12);}
  .cat-card h3{font-family:var(--font-display);font-size:1.85rem;font-weight:500;margin:0 0 2px;line-height:1.1;}
  .cat-card p{margin:0;color:var(--ink-muted);font-weight:600;font-size:0.78rem;letter-spacing:0.1em;text-transform:uppercase;}
  .cat-card svg{position:absolute;top:16px;right:18px;width:54px;height:54px;opacity:0.42;}
  .cat-disc-badge{display:inline-flex;align-self:flex-start;margin-bottom:8px;padding:4px 10px;border-radius:999px;background:var(--dark);color:var(--gold-light);font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;}

  .shop-section{padding:clamp(48px,6vw,76px) clamp(18px,4vw,48px);border-top:1px solid rgba(20,16,13,0.05);}
  .section-head{max-width:1240px;margin:0 auto 30px;display:flex;align-items:flex-end;justify-content:space-between;gap:20px;flex-wrap:wrap;}
  .section-head-left{display:flex;align-items:baseline;gap:18px;flex-wrap:wrap;}
  .section-num{font-family:var(--font-display);font-size:clamp(2.4rem,4vw,3.6rem);font-weight:400;line-height:0.9;color:var(--gold);opacity:0.72;font-style:italic;}
  .section-head h2{font-family:var(--font-display);font-size:clamp(2rem,3.4vw,2.9rem);font-weight:500;margin:0 0 4px;line-height:1.05;color:var(--dark);}
  .section-head p{margin:0;color:var(--ink-muted);font-weight:500;font-size:0.86rem;}
  .eyebrow-pill{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:0.68rem;letter-spacing:0.16em;text-transform:uppercase;padding:5px 12px;border-radius:999px;margin-bottom:8px;border:1px solid rgba(201,168,124,0.3);}
  .eyebrow-disc{background:var(--dark);color:var(--gold-light);margin-left:8px;border-color:var(--dark);}

  .product-grid{max-width:1240px;margin:0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:22px;}
  .product-card{background:linear-gradient(165deg,#FFFBF6 0%,#F6EADB 100%);border-radius:22px;padding:12px 12px 18px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.8),0 10px 28px rgba(60,35,15,0.08);display:flex;flex-direction:column;border:1px solid rgba(201,168,124,0.24);transition:transform .25s ease,box-shadow .25s ease;}
  .product-card:hover{transform:translateY(-6px);box-shadow:0 20px 42px rgba(60,35,15,0.14);}
  .product-art{position:relative;border-radius:16px;aspect-ratio:1/1;background:rgba(255,255,255,0.62);display:flex;align-items:center;justify-content:center;margin-bottom:14px;overflow:hidden;border:1px solid rgba(201,168,124,0.14);}
  .product-art svg{width:54%;height:54%;transition:transform .3s ease;}
  .product-art img{width:100%;height:100%;object-fit:cover;transition:transform .3s ease;}
  .product-card:hover .product-art svg,.product-card:hover .product-art img{transform:scale(1.05);}
  .disc-badge{position:absolute;top:10px;left:10px;background:var(--dark);color:var(--gold-light);font-size:0.68rem;font-weight:700;letter-spacing:0.06em;padding:4px 10px;border-radius:999px;z-index:2;}
  .product-card h4{margin:0 6px 6px;font-family:var(--font-display);font-size:1.32rem;font-weight:500;color:var(--dark);text-align:center;line-height:1.15;}
  .product-card .price{font-family:var(--font-body);font-weight:700;color:var(--dark);font-size:0.96rem;margin:0 6px 10px;display:flex;align-items:baseline;justify-content:center;gap:8px;flex-wrap:wrap;}
  .price-old{font-family:var(--font-body);font-size:0.82rem;font-weight:500;color:var(--price-old);text-decoration:line-through;}
  .price-sale{color:var(--nude-ink);}
  .size-row{display:flex;gap:5px;flex-wrap:wrap;justify-content:center;margin:0 4px 12px;}
  .size-chip{border:1px solid rgba(20,16,13,0.16);background:rgba(255,255,255,0.65);border-radius:8px;padding:4px 8px;font-size:0.69rem;font-weight:700;cursor:pointer;color:var(--ink-soft);transition:all .15s ease;}
  .size-chip.active{border-color:var(--dark);color:#fff;background:var(--dark);}
  .product-card .rev-link{font-size:0.74rem;color:var(--gold-ink);text-align:center;margin:0 6px 10px;text-decoration:none;font-weight:600;}
  .product-card .rev-link:hover{text-decoration:underline;}
  .product-card .btn{margin:auto 6px 0;}
  .empty-note{max-width:1240px;margin:0 auto;color:var(--ink-muted);font-weight:500;}

  .promo-banner-wrap{padding:28px clamp(18px,4vw,48px) 60px;}
  .promo-banner{max-width:1240px;margin:0 auto;background:radial-gradient(circle at 85% 50%,rgba(201,168,124,0.2),transparent 52%),var(--dark);color:#F7F0E9;border-radius:26px;padding:clamp(34px,5vw,56px) clamp(24px,4.5vw,56px);display:grid;grid-template-columns:1.2fr 0.8fr;gap:32px;align-items:center;position:relative;overflow:hidden;box-shadow:0 24px 52px rgba(20,16,13,0.2);}
  .promo-banner::before{content:"";position:absolute;right:-80px;top:50%;transform:translateY(-50%);width:420px;height:420px;border-radius:50%;border:1px solid rgba(201,168,124,0.18);pointer-events:none;}
  .promo-banner .eyebrow-pill{background:rgba(201,168,124,0.14);color:var(--gold-light);border-color:rgba(201,168,124,0.35);}
  .promo-banner h2{font-family:var(--font-display);font-size:clamp(2.1rem,3.8vw,3.3rem);font-weight:500;line-height:1.05;margin:6px 0 12px;color:#fff;}
  .promo-banner h2 em{font-style:italic;color:var(--gold-light);}
  .promo-banner p{color:rgba(247,240,233,0.8);font-size:0.98rem;max-width:46ch;margin:0 0 24px;}
  .bundle-orbs{display:flex;align-items:center;justify-content:center;position:relative;z-index:2;}
  .bundle-orb{width:78px;height:78px;border-radius:50%;background:linear-gradient(155deg,#FFFBF6,#F5E6D3);border:3px solid var(--dark);color:var(--nude-ink);display:flex;align-items:center;justify-content:center;margin-left:-16px;box-shadow:0 10px 24px rgba(0,0,0,0.35);}
  .bundle-orb:first-child{margin-left:0;}
  .bundle-orb svg{width:34px;height:34px;}
  .bundle-orb.plus{background:transparent;border:2px dashed rgba(201,168,124,0.65);color:var(--gold-light);font-family:var(--font-display);font-size:2rem;font-weight:500;}

  .reviews-section{padding:56px 0;background:var(--paper);border-top:1px solid var(--border-soft);border-bottom:1px solid var(--border-soft);overflow:hidden;}
  .reviews-head{text-align:center;max-width:680px;margin:0 auto 30px;padding:0 20px;}
  .reviews-head h2{font-family:var(--font-display);font-size:clamp(2rem,3.5vw,3rem);font-weight:500;margin:4px 0 6px;color:var(--dark);}
  .reviews-head h2 em{font-style:italic;color:var(--nude);}
  .reviews-head p{color:var(--ink-muted);margin:0;font-size:0.94rem;}
  .rev-marquee{display:flex;gap:18px;width:max-content;animation:prlScroll 38s linear infinite;padding:6px 0;}
  .rev-marquee:hover{animation-play-state:paused;}
  .rev-card{width:300px;background:#fff;border:1px solid var(--border-soft);border-radius:18px;padding:20px;box-shadow:0 8px 24px rgba(60,35,15,0.06);flex-shrink:0;}
  .rev-stars{color:var(--gold);font-size:0.9rem;letter-spacing:2px;margin-bottom:8px;}
  .rev-quote{font-size:0.88rem;color:var(--ink-soft);margin:0 0 14px;line-height:1.55;}
  .rev-meta{display:flex;align-items:center;gap:10px;}
  .rev-avatar{width:34px;height:34px;border-radius:50%;background:var(--sand);color:var(--gold-ink);font-weight:700;font-size:0.78rem;display:flex;align-items:center;justify-content:center;}
  .rev-meta strong{display:block;font-size:0.84rem;color:var(--dark);}
  .rev-meta span{font-size:0.74rem;color:var(--ink-muted);}

  .about-section{padding:72px 24px;background:var(--cream);}
  .about-card{max-width:780px;margin:0 auto;text-align:center;background:linear-gradient(165deg,#FFFBF6 0%,#F6EADB 100%);border:1px solid rgba(201,168,124,0.28);border-radius:26px;padding:clamp(32px,5vw,52px);box-shadow:var(--shadow-soft);}
  .about-pill{background:#fff;color:var(--gold-ink);border-color:rgba(201,168,124,0.38);}
  .about-card h2{font-family:var(--font-display);font-size:clamp(2rem,3.4vw,2.9rem);font-weight:500;margin:4px 0 14px;color:var(--dark);}
  .about-card p{color:var(--ink-soft);font-size:1rem;font-weight:400;margin:0;line-height:1.7;}
  .about-actions{margin-top:24px;display:flex;justify-content:center;gap:12px;flex-wrap:wrap;}
  .about-actions svg{width:16px;height:16px;flex-shrink:0;}

  .track-section{padding:64px 24px;background:var(--cream-2);}
  .track-card{max-width:640px;margin:0 auto;background:#fff;border-radius:24px;padding:clamp(28px,4vw,42px);box-shadow:var(--shadow-soft);text-align:center;border:1px solid rgba(201,168,124,0.25);}
  .track-card h2{font-family:var(--font-display);font-size:clamp(1.85rem,3vw,2.4rem);font-weight:500;margin:0 0 8px;color:var(--dark);}
  .track-card p.hint{color:var(--ink-muted);margin:0 0 22px;font-weight:500;font-size:0.9rem;}
  .track-form{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;}
  .track-form input{flex:1 1 220px;padding:13px 18px;border-radius:999px;border:1.5px solid rgba(20,16,13,0.14);font-family:var(--font-body);font-size:0.92rem;background:var(--paper);color:var(--ink);outline:none;}
  .track-form input:focus{border-color:var(--gold);}
  .track-result{margin-top:24px;text-align:left;}
  .track-result .status-badge{display:inline-flex;align-items:center;gap:6px;background:var(--sand);color:var(--dark);padding:6px 14px;border-radius:999px;font-weight:700;font-size:0.76rem;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;}
  .track-order-row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed var(--border-soft);font-size:0.9rem;}
  .track-order-row:last-child{border-bottom:none;}
  .track-empty{color:var(--ink-muted);font-weight:500;font-size:0.9rem;}

  .faq-section{padding:72px clamp(18px,4vw,48px);background:var(--cream);}
  .faq-grid{max-width:1240px;margin:0 auto;display:grid;grid-template-columns:0.85fr 1.15fr;gap:clamp(28px,4vw,60px);align-items:start;}
  .faq-intro h2{font-family:var(--font-display);font-size:clamp(2rem,3.4vw,3rem);font-weight:500;line-height:1.05;margin:6px 0 12px;color:var(--dark);}
  .faq-intro h2 em{font-style:italic;color:var(--nude);}
  .faq-intro p{color:var(--ink-muted);font-size:0.94rem;margin:0 0 22px;}
  .faq-wa-pill{display:inline-flex;align-items:center;gap:8px;padding:11px 20px;border-radius:999px;background:#EBF6EF;border:1px solid rgba(37,211,102,0.35);color:#14532d;font-size:0.82rem;font-weight:700;text-decoration:none;}
  .faq-wa-pill:hover{background:#dcfce7;}
  .faq-list{display:flex;flex-direction:column;gap:12px;}
  .faq-item{background:#fff;border:1px solid var(--border-soft);border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(60,35,15,0.04);}
  .faq-q{width:100%;background:none;border:none;padding:18px 20px;display:flex;align-items:center;gap:14px;cursor:pointer;text-align:left;font-family:var(--font-body);font-size:0.94rem;font-weight:600;color:var(--dark);}
  .faq-q .fn{font-family:var(--font-display);font-style:italic;font-size:1.25rem;color:var(--gold);min-width:26px;}
  .faq-q .fp{margin-left:auto;font-size:1.2rem;color:var(--gold-ink);transition:transform .2s;}
  .faq-item.open .faq-q .fp{transform:rotate(45deg);}
  .faq-a{display:none;padding:0 20px 18px 60px;font-size:0.9rem;color:var(--ink-soft);line-height:1.6;}
  .faq-item.open .faq-a{display:block;}

  footer{padding:64px clamp(18px,4vw,48px) 30px;background:var(--dark);color:rgba(247,240,233,0.82);border-top:1px solid rgba(201,168,124,0.22);}
  .footer-inner{max-width:1240px;margin:0 auto;display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:38px;}
  footer .brand-word{font-size:1.55rem;color:#fff;}
  footer .brand-word .t1{color:#fff;}
  footer .brand-word .t2{color:var(--gold-light);}
  footer p{color:rgba(247,240,233,0.7);font-size:0.9rem;max-width:34ch;}
  footer h5{font-family:var(--font-body);font-size:0.7rem;letter-spacing:0.18em;text-transform:uppercase;color:var(--gold-light);margin:0 0 14px;font-weight:700;}
  footer ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px;}
  footer a{text-decoration:none;color:rgba(247,240,233,0.84);font-weight:500;font-size:0.9rem;transition:color .2s;}
  footer a:hover{color:var(--gold-light);}
  .pay-badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;}
  .pay-badge{font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;padding:5px 11px;border-radius:999px;border:1px solid rgba(201,168,124,0.32);color:var(--gold-light);background:rgba(255,255,255,0.04);}
  .footer-bottom{max-width:1240px;margin:38px auto 0;padding-top:20px;border-top:1px solid rgba(247,240,233,0.12);display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;font-size:0.8rem;color:rgba(247,240,233,0.62);}

  .overlay{position:fixed;inset:0;background:rgba(20,16,13,0.48);backdrop-filter:blur(4px);z-index:80;opacity:0;pointer-events:none;transition:opacity .2s ease;}
  .overlay.open{opacity:1;pointer-events:auto;}
  .drawer{position:fixed;top:0;right:0;height:100%;width:min(420px,100vw);background:var(--cream);z-index:90;transform:translateX(100%);transition:transform .28s ease;display:flex;flex-direction:column;box-shadow:-12px 0 40px rgba(0,0,0,0.2);}
  .drawer.open{transform:translateX(0);}
  .drawer-head{padding:20px 24px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border-soft);}
  .drawer-head h3{margin:0;font-family:var(--font-display);font-size:1.7rem;font-weight:500;color:var(--dark);}
  .drawer-close{border:none;background:none;cursor:pointer;color:var(--ink-muted);display:flex;}
  .drawer-body{flex:1;overflow-y:auto;padding:18px 22px;display:flex;flex-direction:column;gap:14px;}
  .cart-item{display:flex;gap:12px;background:#fff;border-radius:16px;padding:12px;border:1px solid var(--border-soft);align-items:center;}
  .ci-art{width:56px;height:56px;border-radius:12px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:var(--sand);}
  .ci-art svg{width:30px;height:30px;}
  .ci-info{flex:1;min-width:0;}
  .ci-info h5{margin:0 0 2px;font-family:var(--font-display);font-size:1.1rem;font-weight:600;color:var(--dark);}
  .ci-info .ci-meta{font-size:0.74rem;color:var(--ink-muted);font-weight:600;}
  .qty-row{display:flex;align-items:center;gap:8px;margin-top:6px;}
  .qty-btn{width:26px;height:26px;border-radius:50%;border:1px solid rgba(20,16,13,0.16);background:var(--paper);cursor:pointer;font-weight:700;color:var(--dark);}
  .ci-remove{background:none;border:none;color:var(--ink-muted);cursor:pointer;font-size:0.72rem;text-decoration:underline;padding:0;margin-top:4px;}
  .ci-price{font-weight:700;color:var(--dark);font-size:0.9rem;text-align:right;}
  .drawer-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:var(--ink-muted);padding:40px 20px;}
  .drawer-empty svg{width:54px;height:54px;color:var(--gold);opacity:0.5;margin-bottom:12px;}
  .drawer-foot{padding:18px 22px 24px;border-top:1px solid var(--border-soft);background:var(--paper);}
  .subtotal-row{display:flex;justify-content:space-between;font-weight:700;margin-bottom:14px;font-size:1.02rem;color:var(--dark);}

  .modal{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(20,16,13,0.45);backdrop-filter:blur(4px);opacity:0;pointer-events:none;transition:opacity .2s ease;}
  .modal.open{opacity:1;pointer-events:auto;}
  .modal-card{background:var(--cream);border-radius:24px;max-width:480px;width:100%;padding:28px;max-height:90vh;overflow-y:auto;box-shadow:0 30px 60px rgba(0,0,0,0.3);border:1px solid rgba(201,168,124,0.3);}
  .modal-card h3{font-family:var(--font-display);margin:0 0 6px;font-size:1.85rem;font-weight:500;color:var(--dark);}
  .modal-card p.sub{color:var(--ink-muted);margin:0 0 18px;font-size:0.88rem;}
  .field{margin-bottom:12px;}
  .field label{display:block;font-weight:700;font-size:0.74rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--ink-soft);margin-bottom:5px;}
  .field input,.field textarea{width:100%;padding:11px 14px;border-radius:12px;border:1.5px solid rgba(20,16,13,0.14);font-family:var(--font-body);font-size:0.9rem;background:#fff;color:var(--ink);outline:none;}
  .field input:focus,.field textarea:focus{border-color:var(--gold);}
  .field textarea{resize:vertical;min-height:68px;}
  .field-row{display:flex;gap:10px;}
  .field-row .field{flex:1;}

  .toast{position:fixed;bottom:26px;left:50%;transform:translate(-50%,120%);background:var(--dark);color:#fff;padding:13px 22px;border-radius:999px;font-weight:600;font-size:0.84rem;z-index:120;transition:transform .3s ease;display:flex;align-items:center;gap:10px;box-shadow:0 12px 30px rgba(0,0,0,0.28);border:1px solid rgba(201,168,124,0.35);}
  .toast.show{transform:translate(-50%,0);}

  .whatsapp-fab{position:fixed;bottom:22px;right:22px;z-index:70;background:#25D366;color:#fff;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 26px rgba(0,0,0,0.26);text-decoration:none;transition:transform .15s ease;}
  .whatsapp-fab:hover{transform:scale(1.06);}
  .whatsapp-fab svg{width:27px;height:27px;}

  .bot-fab{position:fixed;bottom:90px;right:22px;z-index:72;width:56px;height:56px;border-radius:50%;padding:5px;border:2px solid var(--gold);background:#FFFBF6;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 28px rgba(20,16,13,0.22);transition:transform .15s ease,box-shadow .15s ease;}
  .bot-fab:hover{transform:scale(1.06);box-shadow:0 14px 32px rgba(20,16,13,0.28);}
  .bot-fab img{width:100%;height:100%;object-fit:contain;border-radius:50%;pointer-events:none;}

  .bot-panel{position:fixed;bottom:160px;right:22px;z-index:80;width:360px;max-width:calc(100vw - 24px);height:480px;max-height:calc(100vh - 190px);background:#fff;border:1px solid rgba(201,168,124,0.35);border-radius:22px;box-shadow:0 24px 54px rgba(20,16,13,0.24);display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(14px) scale(0.97);pointer-events:none;transition:opacity .2s ease,transform .2s ease;}
  .bot-panel.open{opacity:1;transform:translateY(0) scale(1);pointer-events:auto;}
  .bot-head{display:flex;align-items:center;gap:10px;padding:13px 15px;background:var(--dark);color:#fff;border-bottom:1px solid rgba(201,168,124,0.3);}
  .bot-head-avatar{width:38px;height:38px;border-radius:50%;background:#FFFBF6;padding:3px;flex-shrink:0;display:flex;align-items:center;justify-content:center;border:1.5px solid var(--gold);}
  .bot-head-avatar img{width:100%;height:100%;object-fit:contain;border-radius:50%;}
  .bot-head-info{flex:1;min-width:0;}
  .bot-head-info strong{display:block;font-family:var(--font-display);font-size:1.2rem;font-weight:500;line-height:1.05;}
  .bot-head-info span{font-size:0.7rem;color:var(--gold-light);font-weight:600;display:inline-flex;align-items:center;gap:5px;letter-spacing:0.06em;}
  .bot-dot{width:7px;height:7px;border-radius:50%;background:#4ade80;display:inline-block;}
  .bot-close{border:none;background:rgba(255,255,255,0.14);color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;}
  .bot-close:hover{background:rgba(255,255,255,0.26);}
  .bot-messages{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--cream);}
  .bot-msg{max-width:86%;padding:10px 13px;border-radius:16px;font-size:0.85rem;line-height:1.48;font-weight:500;white-space:pre-line;word-wrap:break-word;}
  .bot-msg.bot{align-self:flex-start;background:#fff;color:var(--ink);border:1px solid var(--border-soft);border-bottom-left-radius:5px;}
  .bot-msg.user{align-self:flex-end;background:var(--dark);color:#fff;border-bottom-right-radius:5px;}
  .bot-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
  .bot-link{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:999px;background:var(--sand);color:var(--dark);font-size:0.73rem;font-weight:700;text-decoration:none;border:1px solid rgba(201,168,124,0.38);}
  .bot-link:hover{background:var(--dark);color:#fff;}
  .bot-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-top:1px solid var(--border-soft);background:#fff;}
  .bot-chip{border:1px solid rgba(201,168,124,0.45);background:var(--paper);color:var(--dark);font-family:var(--font-body);font-size:0.72rem;font-weight:600;padding:5px 10px;border-radius:999px;cursor:pointer;}
  .bot-chip:hover{background:var(--dark);color:#fff;border-color:var(--dark);}
  .bot-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--border-soft);background:#fff;}
  .bot-form input{flex:1;min-width:0;padding:10px 13px;border-radius:999px;border:1.5px solid var(--border-soft);background:var(--paper);color:var(--ink);font-family:var(--font-body);font-size:0.85rem;outline:none;}
  .bot-form input:focus{border-color:var(--gold);}
  .bot-send{border:none;background:linear-gradient(135deg,var(--gold),var(--nude));color:#fff;font-family:var(--font-body);font-weight:700;font-size:0.78rem;letter-spacing:0.08em;text-transform:uppercase;padding:0 16px;border-radius:999px;cursor:pointer;flex-shrink:0;}
  .bot-typing{display:inline-flex;gap:4px;padding:4px 2px;}
  .bot-typing i{width:6px;height:6px;border-radius:50%;background:var(--gold-ink);opacity:0.45;animation:botPulse 1s infinite ease-in-out;}
  .bot-typing i:nth-child(2){animation-delay:0.15s;}
  .bot-typing i:nth-child(3){animation-delay:0.3s;}
  @keyframes botPulse{0%,100%{opacity:0.35;transform:translateY(0);}50%{opacity:1;transform:translateY(-3px);}}

  @media (max-width: 960px){
    .hero-inner{grid-template-columns:1fr;text-align:center;}
    .hero-eyebrow{margin-left:auto;margin-right:auto;}
    .hero p.lede{margin-left:auto;margin-right:auto;}
    .hero-ctas{justify-content:center;}
    .hero-art{order:-1;min-height:290px;}
    .hero-arch{width:min(300px,80%);}
    .float-pill.fp1{left:0;top:8%;}
    .float-pill.fp2{right:0;top:18%;}
    .float-pill.fp3{left:0;bottom:14%;}
    .float-pill.fp4{right:0;bottom:4%;}
    .product-grid{grid-template-columns:repeat(2,1fr);}
    .promo-banner{grid-template-columns:1fr;text-align:center;}
    .promo-banner p{margin-left:auto;margin-right:auto;}
    .faq-grid{grid-template-columns:1fr;}
    .footer-inner{grid-template-columns:1fr 1fr;}
    .footer-inner > div:first-child{grid-column:1/-1;}
  }
  @media (max-width: 860px){
    .nav-shop-btn{display:none;}
    nav.main-nav{position:fixed;top:0;right:0;height:100%;width:min(300px,82vw);background:var(--cream);flex-direction:column;align-items:flex-start;padding:90px 26px;gap:20px;transform:translateX(100%);transition:transform .25s ease;box-shadow:-10px 0 30px rgba(0,0,0,0.16);z-index:99;overflow-y:auto;}
    #navCategories{flex-direction:column;align-items:flex-start;gap:16px;width:100%;}
    .nav-dd{flex-direction:column;align-items:flex-start;width:100%;}
    .nav-dd-menu{position:static;box-shadow:none;border:none;background:transparent;padding:6px 0 0 14px;min-width:0;width:100%;display:none;}
    .nav-dd:hover > .nav-dd-menu{display:none;}
    .nav-dd.open > .nav-dd-menu{display:flex;}
    nav.main-nav.open{transform:translateX(0);}
    .burger{display:block;}
  }
  @media (max-width: 560px){
    .trust-strip{grid-template-columns:1fr;text-align:left;}
    .float-pill{font-size:0.66rem;padding:6px 10px;}
    .product-grid{grid-template-columns:repeat(2,1fr);gap:12px;}
    .product-card{padding:10px 10px 14px;border-radius:18px;}
    .field-row{flex-direction:column;}
    .footer-inner{grid-template-columns:1fr;}
    .bot-panel{left:12px;right:12px;bottom:86px;width:auto;height:68vh;max-height:500px;}
    .bot-fab{right:16px;bottom:84px;width:52px;height:52px;}
    .whatsapp-fab{right:16px;bottom:18px;width:52px;height:52px;}
  }

  /* Auto-hide header */
  header.site-header{transition:transform .28s ease, box-shadow .2s ease;}
  header.site-header.nav-hidden{transform:translateY(-100%);}

  /* Search Modal */
  .search-modal-card{max-width:620px;}
  .search-box-wrap{display:flex;gap:8px;align-items:center;margin-bottom:14px;}
  .search-box-wrap input{flex:1;padding:12px 16px;border-radius:999px;border:1.5px solid rgba(20,16,13,0.16);background:#fff;font-family:var(--font-body);font-size:0.92rem;outline:none;}
  .search-box-wrap input:focus{border-color:var(--gold);}
  .search-results{display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow-y:auto;}
  .sr-row{display:flex;align-items:center;gap:12px;padding:10px 12px;background:#fff;border:1px solid var(--border-soft);border-radius:14px;}
  .sr-art{width:48px;height:48px;border-radius:10px;background:var(--sand);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;color:var(--gold-ink);}
  .sr-art svg{width:26px;height:26px;}
  .sr-art img{width:100%;height:100%;object-fit:cover;}
  .sr-info{flex:1;min-width:0;}
  .sr-info strong{display:block;font-family:var(--font-display);font-size:1.12rem;color:var(--dark);line-height:1.1;}
  .sr-info span{font-size:0.78rem;color:var(--ink-muted);font-weight:600;}

  /* Interactive Outfit Finder Quiz */
  .quiz-section{padding:72px clamp(18px,4vw,48px);background:var(--cream);}
  .quiz-wrap{max-width:980px;margin:0 auto;}
  .quiz-head{text-align:center;margin-bottom:28px;}
  .quiz-head h2{font-family:var(--font-display);font-size:clamp(2.1rem,3.6vw,3.1rem);font-weight:500;margin:4px 0 6px;color:var(--dark);}
  .quiz-head h2 em{font-style:italic;color:var(--nude);}
  .quiz-head p{color:var(--ink-muted);margin:0;font-size:0.94rem;}
  .quiz-card{display:grid;grid-template-columns:0.85fr 1.15fr;border-radius:26px;overflow:hidden;box-shadow:0 22px 54px rgba(20,16,13,0.14);border:1px solid rgba(201,168,124,0.28);background:#fff;}
  .quiz-left{background:radial-gradient(circle at 20% 20%,rgba(201,168,124,0.22),transparent 58%),var(--dark);color:#F7F0E9;padding:clamp(26px,4vw,40px);display:flex;flex-direction:column;justify-content:space-between;gap:22px;}
  .quiz-step-num{font-family:var(--font-display);font-style:italic;font-size:3rem;line-height:0.9;color:var(--gold-light);}
  .quiz-left h3{font-family:var(--font-display);font-size:clamp(1.6rem,2.6vw,2.2rem);font-weight:500;margin:8px 0 0;line-height:1.12;color:#fff;}
  .quiz-progress{height:4px;background:rgba(255,255,255,0.16);border-radius:999px;overflow:hidden;}
  .quiz-progress-bar{height:100%;background:linear-gradient(90deg,var(--gold),var(--nude));transition:width .25s ease;}
  .quiz-right{padding:clamp(24px,4vw,38px);display:flex;flex-direction:column;gap:10px;justify-content:center;}
  .quiz-opt{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:13px 16px;border-radius:14px;border:1.5px solid var(--border-soft);background:var(--paper);color:var(--dark);font-family:var(--font-body);font-size:0.9rem;font-weight:600;cursor:pointer;transition:all .15s ease;}
  .quiz-opt:hover{border-color:var(--gold);background:var(--sand);transform:translateX(3px);}
  .quiz-opt b{width:26px;height:26px;border-radius:50%;background:#fff;border:1px solid rgba(201,168,124,0.45);display:inline-flex;align-items:center;justify-content:center;font-size:0.74rem;color:var(--gold-ink);flex-shrink:0;}
  .quiz-results-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;}
  .quiz-res-item{background:var(--paper);border:1px solid var(--border-soft);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:6px;}
  .quiz-res-item strong{font-family:var(--font-display);font-size:1.12rem;color:var(--dark);line-height:1.1;}
  .quiz-res-item span{font-size:0.8rem;font-weight:700;color:var(--nude-ink);}

  /* Bundle Builder Modal */
  .bundle-modal-card{max-width:720px;}
  .bundle-slots{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0 16px;}
  .bundle-slot{border:1.5px dashed rgba(201,168,124,0.6);border-radius:14px;padding:10px;text-align:center;min-height:74px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;position:relative;font-size:0.78rem;color:var(--ink-muted);font-weight:600;}
  .bundle-slot.filled{border-style:solid;border-color:var(--gold);color:var(--dark);}
  .bundle-slot button{position:absolute;top:4px;right:6px;background:none;border:none;color:var(--ink-muted);cursor:pointer;font-size:1rem;line-height:1;}
  .bundle-tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;}
  .bundle-tab{padding:6px 12px;border-radius:999px;border:1px solid var(--border-soft);background:#fff;font-size:0.74rem;font-weight:700;cursor:pointer;color:var(--ink-soft);}
  .bundle-tab.active{background:var(--dark);color:#fff;border-color:var(--dark);}
  .bundle-pick-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;max-height:38vh;overflow-y:auto;padding-right:4px;}
  .bundle-pick{background:#fff;border:1px solid var(--border-soft);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:6px;text-align:center;}
  .bundle-pick strong{font-family:var(--font-display);font-size:1.05rem;color:var(--dark);line-height:1.1;}
  .bundle-pick span{font-size:0.78rem;font-weight:700;color:var(--ink-muted);}
  .bundle-foot{margin-top:14px;padding-top:12px;border-top:1px dashed var(--border-soft);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;}

  /* Newsletter Card inside Dark Footer */
  .newsletter-card{max-width:1240px;margin:0 auto 44px;background:linear-gradient(135deg,rgba(201,168,124,0.12),rgba(255,255,255,0.03));border:1px solid rgba(201,168,124,0.28);border-radius:22px;padding:clamp(22px,3.5vw,34px);display:grid;grid-template-columns:1fr 1.1fr;gap:22px;align-items:center;}
  .newsletter-card h4{font-family:var(--font-display);font-size:clamp(1.6rem,2.6vw,2.2rem);font-weight:500;color:#fff;margin:0 0 6px;}
  .newsletter-card h4 em{font-style:italic;color:var(--gold-light);}
  .newsletter-card p{margin:0;color:rgba(247,240,233,0.74);font-size:0.88rem;max-width:44ch;}
  .newsletter-form{display:flex;gap:10px;flex-wrap:wrap;align-items:center;}
  .newsletter-form input{flex:1;min-width:190px;padding:12px 16px;border-radius:999px;border:1px solid rgba(201,168,124,0.35);background:rgba(255,255,255,0.08);color:#fff;font-family:var(--font-body);font-size:0.88rem;outline:none;}
  .newsletter-form input::placeholder{color:rgba(247,240,233,0.55);}
  .newsletter-msg{width:100%;font-size:0.8rem;font-weight:600;color:var(--gold-light);margin-top:2px;}

  /* Scroll-to-Top Button */
  .scroll-top-btn{position:fixed;bottom:156px;right:26px;z-index:68;width:44px;height:44px;border-radius:50%;border:1px solid rgba(201,168,124,0.45);background:rgba(255,251,246,0.95);color:var(--dark);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:1.1rem;font-weight:700;box-shadow:0 8px 22px rgba(20,16,13,0.16);opacity:0;pointer-events:none;transform:translateY(10px);transition:opacity .2s ease,transform .2s ease;}
  .scroll-top-btn.show{opacity:1;pointer-events:auto;transform:translateY(0);}
  .scroll-top-btn:hover{background:var(--dark);color:var(--gold-light);}

  /* Social Proof Toast (bottom-left) */
  .proof-toast{position:fixed;bottom:22px;left:22px;z-index:65;max-width:300px;background:rgba(255,252,248,0.96);backdrop-filter:blur(12px);border:1px solid rgba(201,168,124,0.35);border-radius:16px;padding:11px 32px 11px 13px;box-shadow:0 12px 30px rgba(20,16,13,0.15);display:flex;align-items:center;gap:10px;opacity:0;transform:translateY(16px);pointer-events:none;transition:opacity .3s ease,transform .3s ease;}
  .proof-toast.show{opacity:1;transform:translateY(0);pointer-events:auto;}
  .proof-dot{width:9px;height:9px;border-radius:50%;background:#22c55e;flex-shrink:0;box-shadow:0 0 0 4px rgba(34,197,94,0.18);}
  .proof-text{font-size:0.78rem;line-height:1.35;color:var(--ink-soft);}
  .proof-text strong{color:var(--dark);display:block;font-size:0.8rem;}
  .proof-close{position:absolute;top:5px;right:8px;background:none;border:none;color:var(--ink-muted);cursor:pointer;font-size:1rem;line-height:1;}

  @media (max-width: 820px){
    .quiz-card{grid-template-columns:1fr;}
    .newsletter-card{grid-template-columns:1fr;}
    .quiz-results-grid{grid-template-columns:1fr;}
    .bundle-slots{grid-template-columns:1fr;}
  }
  @media (max-width: 560px){
    .proof-toast{left:12px;right:78px;bottom:16px;max-width:none;}
    .scroll-top-btn{right:20px;bottom:146px;width:40px;height:40px;}
  }

  /* LITTLE ARMY — bold logo-matched storefront redesign */
  :root{
    --cream:#F7FBFC; --cream-2:#EAF4F6; --paper:#FFFFFF; --sand:#DDF0F2;
    --dark:#103F4A; --dark-2:#0B3540; --dark-hover:#155968;
    --gold:#E83E36; --gold-light:#FF6B61; --gold-ink:#B82E2A;
    --nude:#2D91A5; --nude-ink:#176879; --rose:#F7D8D4; --sage:#B9DDE2;
    --teal-900:#103F4A; --teal-700:#176879; --teal-500:#2D91A5; --teal-100:#DDF0F2;
    --coral-700:#B82E2A; --coral-500:#E83E36; --coral-100:#FCE8E6;
    --ink:#183943; --ink-soft:#45636B; --ink-muted:#6D858B; --price-old:#8A9A9E;
    --card-bg:#FFFFFF; --border-soft:rgba(16,63,74,.13);
    --shadow-soft:0 16px 42px rgba(16,63,74,.10);
    --radius-lg:28px; --radius-md:22px; --radius-sm:16px;
  }
  body{background:#F7FBFC;color:#183943;}
  .top-strip{background:#0B3540;color:#F4FCFD;border-bottom:0;}
  .top-strip .diamond{background:#E83E36;}
  header.site-header{background:rgba(255,255,255,.97);box-shadow:0 5px 24px rgba(16,63,74,.08);border-bottom:1px solid rgba(16,63,74,.10);}
  .brand-word,.brand-word .t1{color:#103F4A;}
  .brand-word .t2{color:#E83E36;}
  .brand-tag{color:#287F90;}
  nav.main-nav a,.nav-dd-btn{color:#174651;}
  nav.main-nav a:hover{color:#E83E36;}
  nav.main-nav a::after,.nav-dd-btn::after{background:#E83E36;}
  .nav-shop-btn{background:#E83E36;color:#fff;box-shadow:0 8px 20px rgba(232,62,54,.22);}
  .nav-shop-btn:hover{background:#C92F29;}
  .icon-btn{color:#103F4A;background:#F7FBFC;border-color:rgba(16,63,74,.16);}
  .cart-count{background:#E83E36;border-color:#fff;}
  .btn-gold,.btn-coral{background:linear-gradient(135deg,#F04A40,#D92F2A);color:#fff;box-shadow:0 12px 26px rgba(232,62,54,.25);}
  .btn-gold:hover,.btn-coral:hover{box-shadow:0 16px 30px rgba(232,62,54,.32);}
  .btn-teal{background:#176879;color:#fff;box-shadow:0 10px 24px rgba(16,63,74,.2);}
  .btn-teal:hover{background:#0B3540;}
  .btn-outline{border-color:rgba(16,63,74,.28);color:#103F4A;}
  .btn-link{color:#176879;border-color:#E83E36;}
  .hero{margin:16px;border-radius:30px;padding:clamp(44px,6.5vw,86px) clamp(22px,5vw,64px);background:radial-gradient(ellipse at 78% 20%,rgba(65,160,178,.34),transparent 42%),radial-gradient(ellipse at 12% 90%,rgba(232,62,54,.20),transparent 38%),linear-gradient(125deg,#0B3540 0%,#105363 58%,#176879 100%);border:1px solid rgba(16,63,74,.16);box-shadow:0 22px 55px rgba(16,63,74,.16);}
  .hero-eyebrow{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.28);color:#F5FCFD;}
  .hero-eyebrow .dot{background:#FF5A50;}
  .hero h1{color:#fff;font-size:clamp(3rem,6vw,5.25rem);letter-spacing:-.025em;}
  .hero h1 em{background:linear-gradient(110deg,#FF766D 0%,#FFB2A8 55%,#F8D8D1 100%);-webkit-background-clip:text;background-clip:text;color:transparent;}
  .hero p.lede{color:rgba(245,252,253,.88);}
  .hero-art{min-height:420px;}
  .hero-arch{background:linear-gradient(150deg,#FFFFFF 0%,#EAF7F8 100%);border:5px solid rgba(255,255,255,.28);box-shadow:0 30px 65px rgba(0,20,26,.28);}
  .hero-arch img{filter:drop-shadow(0 12px 24px rgba(16,63,74,.12));}
  .float-pill{background:#fff;color:#103F4A;border:1px solid rgba(16,63,74,.12);box-shadow:0 12px 28px rgba(0,25,32,.18);}
  .float-pill i{background:#E83E36;}
  .trust-strip{background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.23);}
  .trust-strip span{color:#F5FCFD;}
  .trust-strip svg{color:#FF8B82;}
  .prl-marquee{background:#EAF4F6;color:#14515E;border-block:1px solid rgba(16,63,74,.10);}
  .marquee-pill b{color:#E83E36;}
  .section-kicker,.eyebrow{color:#B82E2A;}
  .product-card,.category-card,.info-card,.feature-card{border-color:rgba(16,63,74,.12);box-shadow:0 12px 32px rgba(16,63,74,.07);}
  .product-card:hover,.category-card:hover{box-shadow:0 18px 38px rgba(16,63,74,.13);}
  .price,.product-price{color:#B82E2A;}
  footer{background:#0B3540;color:#EAF4F6;}
  @media(max-width:760px){.hero{margin:8px;border-radius:22px;padding:38px 20px 30px}.hero-art{min-height:280px}.hero h1{font-size:clamp(2.65rem,12vw,4rem)}.trust-strip{grid-template-columns:1fr;gap:10px}.hero-arch{width:min(280px,82%)}}
</style>
</head>
<body>

<svg width="0" height="0" style="position:absolute">
  <symbol id="ic-bear" viewBox="0 0 200 190">
    <path d="M62 62c-14 4-24-6-22-20 2-12 14-18 24-12 8 5 10 14 8 22" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>
    <path d="M138 62c14 4 24-6 22-20 -2-12-14-18-24-12 -8 5-10 14-8 22" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/>
    <path d="M40 100c0-38 27-64 60-64s60 26 60 64c0 42-30 74-60 74s-60-32-60-74z" fill="none" stroke="currentColor" stroke-width="10"/>
    <circle cx="82" cy="108" r="8" fill="currentColor"/>
    <path d="M104 96c10-8 22-6 26 4 4 9-2 18-13 18h-13" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  </symbol>
  <symbol id="ic-tshirt" viewBox="0 0 64 64"><path d="M20 8 L8 18 L14 28 L20 24 V56 H44 V24 L50 28 L56 18 L44 8 Q38 14 32 14 Q26 14 20 8Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/></symbol>
  <symbol id="ic-dress" viewBox="0 0 64 64"><path d="M24 6 H40 V16 L52 56 H12 L24 16 Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><path d="M24 16 Q32 22 40 16" fill="none" stroke="currentColor" stroke-width="3.2"/></symbol>
  <symbol id="ic-jacket" viewBox="0 0 64 64"><path d="M22 8 L10 16 L15 26 L20 22 V56 H44 V22 L49 26 L54 16 L42 8 Q37 13 32 13 Q27 13 22 8Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/><line x1="32" y1="20" x2="32" y2="54" stroke="currentColor" stroke-width="3"/></symbol>
  <symbol id="ic-robe" viewBox="0 0 64 64"><path d="M26 6 H38 L40 16 L48 58 H16 L24 16 Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/><path d="M28 6 Q32 12 36 6" fill="none" stroke="currentColor" stroke-width="3"/><line x1="32" y1="18" x2="32" y2="56" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3 4"/></symbol>
  <symbol id="ic-trouser" viewBox="0 0 64 64"><path d="M18 8 H46 L48 30 L44 58 H36 L32 32 L28 58 H20 L16 30 Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/></symbol>
  <symbol id="ic-scarf" viewBox="0 0 64 64"><path d="M8 20 Q32 4 56 20 Q40 26 44 40 Q32 34 20 40 Q24 26 8 20Z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/></symbol>
  <symbol id="ic-pajama" viewBox="0 0 64 64"><path d="M16 8 L8 16 L13 24 L18 20 V38 H28 V56 H36 V38 H46 V20 L51 24 L56 16 L48 8 Q40 13 32 13 Q24 13 16 8Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></symbol>
  <symbol id="ic-toy" viewBox="0 0 64 64"><circle cx="20" cy="18" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="44" cy="18" r="6" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="32" cy="34" r="16" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="26" cy="31" r="2" fill="currentColor"/><circle cx="38" cy="31" r="2" fill="currentColor"/><path d="M27 39 Q32 43 37 39" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>
  <symbol id="ic-star" viewBox="0 0 24 24"><path d="M12 2 L14.6 9 L22 9.4 L16.2 14 L18.2 21.2 L12 17.1 L5.8 21.2 L7.8 14 L2 9.4 L9.4 9 Z" /></symbol>
  <symbol id="ic-cart" viewBox="0 0 24 24"><path d="M3 4h2l2.4 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="21" r="1.6" fill="currentColor"/><circle cx="17" cy="21" r="1.6" fill="currentColor"/></symbol>
  <symbol id="ic-menu" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
  <symbol id="ic-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
  <symbol id="ic-truck" viewBox="0 0 24 24"><path d="M2 6h11v9H2zM13 10h4l4 3v2h-8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="1.7" fill="currentColor"/><circle cx="17.5" cy="18" r="1.7" fill="currentColor"/></symbol>
  <symbol id="ic-cash" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></symbol>
  <symbol id="ic-shield" viewBox="0 0 24 24"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>
</svg>

<div class="top-strip"><div class="top-strip-inner"><span>Cash on Delivery all over Pakistan</span><i class="diamond"></i><span>Easy Size Exchange</span><i class="diamond"></i><span>Delivered in 2 to 4 Working Days</span><i class="diamond"></i><span>Mandi Bahauddin Store</span></div></div>

<header class="site-header">
  <div class="header-inner">
    <a href="#home" class="brand">
      <img src="data:image/png;base64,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" alt="Little Army bear logo" style="width:44px;height:41px;object-fit:contain">
      <span>
        <span class="brand-word" id="brandWord"><span class="t1">Little</span> <span class="t2">Army</span></span>
        <span class="brand-tag">KIDS &amp; LADIES WEAR</span>
      </span>
    </a>
    <nav class="main-nav" id="mainNav">
      <a href="#home" onclick="closeNav()">Home</a>
      <span id="navCategories"></span>
      <a href="#about" onclick="closeNav()">About</a>
      <a href="#track" onclick="closeNav()">Track Order</a>
    </nav>
    <div class="header-actions">
      <button class="icon-btn" onclick="openSearch()" aria-label="Search products">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </button>
      <button class="icon-btn" onclick="openCart()" aria-label="Open cart">
        <svg><use href="#ic-cart"/></svg>
        <span class="cart-count" id="cartCount">0</span>
      </button>
      <a href="#catStrip" class="nav-shop-btn">Shop Now</a>
      <button class="burger" onclick="toggleNav()" aria-label="Menu">
        <svg width="26" height="26"><use href="#ic-menu"/></svg>
      </button>
    </div>
  </div>
</header>

<section class="hero" id="home">
  <div class="hero-inner">
    <div>
      <span class="hero-eyebrow"><i class="dot"></i> Kids Wear · Ladies Fashion · Toys · Pakistan</span>
      <h1>Little styles,<br>made <em>effortless.</em></h1>
      <p class="lede">Soft, breathable kidswear from Newborn to 14Y, elegant ladies' fashion, and adorable toys — handpicked in Mandi Bahauddin and shipped across Pakistan with Cash on Delivery.</p>
      <div class="hero-ctas" id="heroCtas"></div>
      <div class="trust-strip">
        <span><svg><use href="#ic-truck"/></svg> Nationwide delivery</span>
        <span><svg><use href="#ic-cash"/></svg> Cash on delivery</span>
        <span><svg><use href="#ic-shield"/></svg> Easy WhatsApp ordering</span>
      </div>
    </div>
    <div class="hero-art">
      <div class="hero-arch">
        <img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAZAAAAF2CAYAAABAos5TAAEAAElEQVR42uz9d5xl11Unin/X2vucGyqnzjlK6lbslizJsqx2wNjYMGAkBph5pB8wA28Svwczv8eM1ZoAb+DHwAzDAGaAIZgZWoDNOBvbLctBllVtK3QrdM6huitX3XDO3nu9P/Y+996qruru6iCr5bP8ue6rqlv3nnv23iuv75dwk4uI8B5ATQLSsWcPbd++PW39/ZTInW1Ax0gKqU1VqW6MktTYuKP9d8sF2lpJnSlHrKer7sDI+NhPxlGkCkpbHQHFYhFFHbnOCAzgOSKqt7734KBE2AZsAwwRCXLJJZdcvoOEbkaDAQBE5Ob6/Vg1fU+xqLcdPD0siXEEyIc6evsK49PTqNZSVOt11I3B+fFx1JwFAyAn0Eqhva0NhUihqDWKcYRyqYRYRVjcXcLZ88MfLxfjr3eUi7SoEIkCfo2IzEKuLZdccsklNyCvv9GgfUBU2wPZvp3S8DMFgE5U6h/oLBf+yemhCVdNU65Vqw+Uu7qLp86ew2Td4Mip06gYY+rOoWIsEmNRtw7EpIQVCTkoAeAgIs5CHBQRYq1QiGIU4gIRSNYs7tarBnrR096OxT2dGD53/pv9XR0jy7vadAz8HDO/IuKDkEGRaBvgiMjmWyyXXG7uDAcADUD27dtHW7ZskX0AbfHn2+QG5CaT6STZXkEko5XpX0uJ7z1w9EQphdKnRsdRd8CFkWFMTE0niXWUGCeGEBErMkRwDAAKQgJYAQGQcBMo3A5m9lEJqHFzCAKCMUUlrqBjFFhh+UBf3Fsuo7+9hIGuzlqb5ue6ujp+oSuKuDumb4TNFxFRmh/Db6sCUAB4D4BtAPZc7g/me+G2y3/WNgBPAu4xIisiOlcwN80eIQB6xpLv8Rshc1jnksHBwcgv/LbG+n+nnXd6Iy8qAQCRiEgbgH+0/8IEGWt/fdwC+0+cwsnhcQxPTmG0ktiJxMICUExMShEIECJYCAgEIYIwQEQgJlBqQRAIWqyIsL8hBAgIWUQhIiC2YAUoMOAElDqriVCAQ197Wa1f0o871q7Bks4yVncVf7kOfLaNaA9ECMwizlFeJ7lmTxAAsHPnTjzxxBPuzfjdAEi+T27sfV5IillElgD40Ym6tYBTAKSzEFHFmENtUfSxK32fxx8X3rnzzbe+bygD8rgI7wTUU09BduwgEzyDwsHRqad1W9u9rxw7hedeetldqNTdWC1VdRCc0gQVwYoCiABxDaUvJAAJnAACB8mMAQQ6WA1BOLvkQAK4zGiAwYpBBDAxEpsARNAqAoFgnfOGxFlosSiLkd5Y21UDfbLjvm2RTmrnl/d1PdcXqR8mogmI0CCgt+cRyeUObIRZAcCePXvws7OaI5jIr2AII2XWZrbOacVsRlL3s10Kf2+oYo1xTjtxcAK/fhA4AE58ptFYi4laBYwWfe4AZkJHsQwQQKx8hEoEYoBhQAwUlE4Xl0rRqLX/sz+K/vR8LflPA6X4F6x1rJhnKCxpOXzZfpvh2YpEWSS0rWlU8mjmWqKLPXvQ2mDDzLDWkmIW69zqBPi9s+MVW0utqlmDemqomqSioNasX734lum6hWK/eIVY4dTJk0iS9DOFuMiFSLuO9ja0lcq2P8IPKeZp6xwp5sbqSss6Dw5KFIIWe7PXS+kNtNKEFst8oW5+AiS//vzB4+5CNRl44cCx5Pz0NGpKxTVHSASADzQgAoAURPzBnvEFiZo/o+bpFfHRhxBAAggJSACI9T9o3BofwYCUV1QiXvGQwMGBAGgQtDhEzqJNR9Dg5NalnfE965di7bIVI92F4l93EP1M+Nw8tTFHegkADof0zzyvvQ2APjGViKT1dW3lwh9dGJ+09dSoxFjUjIEVgTEWiXNwTig1EOK4t7OzC0lqYJ2FEQfjLOq1OgQCK65hTFJrMVGvBasEkPO7QIHQ3tYGCoqHiMHMUCSINcCKoJhRjGJMjI/DOoz0dHX2VqYrI0orRCpCpDUUA10FQsSCWEd2oKNd1Yz58vjU1L9ZuXgxtwEOwEEiqs5nVLY1U2k2b9a47P6acdbq9fqdiGN3fnzyt4Sju06eH3K1WsrT9TSOO9rbh0bHMZ061J2gai3qxmFquoqp6nRSUEQkECKARFBgjnu6OqGJ0FYsoaO9De1tZUxNTI61F7VrjxiFKEJbqSi9HR2UOvvBNe3FYQCvtF5TcJhu2nrpG8GAkIgw+bxxL4AffvbEUMlEpV8/eOoMjp0+izPDo3YaUIkQjFJICXDw9oYgEOcAYUCaxiIzHM65hmFp/s6f1ODbBYPR9A0p/CtOAHJwDlBKg4nhrIUT59+DxCuT7G+cgAXQzND1adcfidy6fp162923o8Tqj8vEn11a1n8ZvCJ8J6QqxEeVPvV0BeH7pMj/WU+Beppiqp5idGoKU9PTauWigd+qQOPcVAX1eh0jI8OYrtRQS1LUTQpjHQwJrBVYZ/2/YFTqFsY6IyJkxYkLESoRwUmISiEQJ7AAbIvzQC0HhIjB4vcOEQNMYADsDJgEBCIikkgpHUUR0tS4YqHAWjEUKyitwAR0xkBJA3FcQCmK0Vkqoa1URG9nJ1b2dOLk2QufdlCf6mpvV+VCIV1SBhvgZJHoY5dOkTzO2LkTO/Gd3QUoIkRE8vjjj/MTTzzhRKQdwI8fGK6oQkS/NVGtYu+JcxianEalnqCWJJis1DAyOWkSJ3DMMGAYIjgwhMCawCTidYhXJmDnxImzBCAiBWaCUoxisaBLBLRrRqkYobOtHT3tbehqa8PmVUswOTa+S0m0+87lXQUAf0tER+dIs900aS56Iyx2eN5xvGqftkrdNXj4JL6896AbryVUr9cBJnJMSJ0FlPK2oiUVAADs05M35g4JQcTh4kTJHBFPdj0CFMFoU0BPUdu3bt2s7t28Aq6a/tyKtvh3Mw/8zdap1VqQ/Dhgn5hDmTETnBOMVM3PdxbVu46PjNvJSlVNVevFFatXf/dkLcVEtYqpxGBsahpj0xUcPnrMTSaQafjFt2LZWQvnBE4ETlzQ7ggRo3cSjNftLcvm/1MEjXpXqzRTSq0tFl5pEJrpsuwVLN5pmJWqCOG0SHYtfq8IyBkoCBQxIvbRjQZcQYMiVrJyyWK1fPFStLeVUIo1lnaVMDU8hHrNfKyrvZ1LhWK6trdNVYD/0EY0SHPs+l27dql16x7lLP/1nZA2zdLfrUXskVT+U9XgbZZk+6unh/D83lfc6eERGbFgE8VwIrAOcE4aOcng2vkaaNPFnVs1ZK8VF/aFwDkn7AwYQMQKETMKzIhFpAjI5tUr1Oqli3HrigFMjoy/tmJl3yuuap/vL+snsn2ZRZw3w7p92wzI4OBg1LltG28iqg8n6R+er6YfeOnoyYFvvHIwOTs5TXWKokQITAQVaQgExloQ+0WW2Vc+ow55QxTjPJto7luoAChhkEmgTYKegko3L1usbl2xmO/csPpcfWT6+1Yu7Xr2zWJEdu3apW579FG1lSiZdd82DdehXQFmesq+vzvGLx4+P2HHJ6dVxaRLorYSxicnMVmpYbxSw+mhC0nNGNSMQ0pAYh2MFQgkBimI0iDxuYRWRQ6mkIpsUeYUalwNLXt5B8MtYJ0pOAozjlF4ao1pGKtg1aBAEFh//SJghH/FAWKhQCAmq5isVj5NFgnQXoii5UuXUFe5hO5yGZ2FCGmtOt1VKk12l4ro7epAdWry77d3ls8MFApERK/NTn8VQwvqm7FLqFXZToncOTZR/+yxofMyWk+WnJ2YxkuHjiTj9RpZ4chYQcIMx8ovF6ssrPSOYtglmX4JLTiX3BOtukEAMADVksUgJ1DOIoJAwZmighSVltXLFsdrVy1DSQRLOtrP9rWXqyu7Su8HcJiIantF4i0+VWlzA9Lioe4EKPNMj41N/9FwPfmJzzzzHA5dmLBTIJVCw2mGCwVMFRbbWRu8A/ELLARhmZG6ulGGYqF3VawDCyHWGkqcr5HYmiztKOGB2zbT7WuWVYsufceSrq6v7xbRO26iukiWgssOkfjwPoskNYCfOF+DnUxqa/o6i//m5HAN49Uazk9MYnhsEmNT0xgZH8eFqSlUIEbEwQpgHQDFGmA4IjhiCIdwkxVImsoXAGzw/EAAhz2CGXUtWvAWdwt0FAhoGK7sXwBwzqJR5Q9pDxJAnAP7hJd/z5AGJXEQiI9bIBBxXnmJ8jNKLrVMggIBMQOdhUj3drShv7MDnYUC+rra0dXegVX9fRgZOf+hcrF8uq+vg0tAtUz05/Ot382cSg3fI0t/99eAv/fyiaFfOz022fPy8VM4ePa8mzBGjIqUYQaRaqYlQ/G0kbQWgZDfd9mvs9CZG47ApQ1I9i81YtDmFqCQ/lQgiEkhNgXgXEEr11nQak1vN60ZWIS33rkZtpJ+uqsUP9lToD+e47zJd6wBafW2T4+M/dy0U9/z2qnT7/vyK6+5E+MVrnIBVGqHsEItrQHOggRQzNCkoEJNA6H9NpvkEHpdrn1BigUUWoet+OsHgV2Koq1jUTm22zetwQO3bZ7Safr+5Z3lr3xq//7C+zZtqr+BD6sGgA/v2UOzO6IAYDRNP6i0fvTgydH+xYt73nlmZBJD4+PYf/S4G6vWMFapYLJuYETICiN1gkSEoBSUUiBmOBCss6EpgiCCGY0OxAJuTTGF7JDN6mAtXiBldQtSC/ue1+tgZRHSbOWS5V9bT584MHFLls2hUYlTGg4KYi1EUkAEmgSwiWgSFBRDiUArlrZijO5CjM2rVnJ/dxcGurvRHkWYHh/7y55yO4ox15e0xT82+1p/f3Aw+plt2+RJQB67SaLhUDd1ADCUyn+5MF15qGrd3Z/+0lflxOgEJi2hKkwpaYjSIfVNgHUgl4LFNe83E5wIiJWvb4V94KjpIPCVRiBh00p4d5cZKGq+LtYRiATWGZATsCQoiJG+tjbqKRTcnWtW8+1rVmFpd/zXCtjVQbRrrrT/d5QB2bVrl3rsscfscKWycjKx3zdSrf/2nv1H8OzBQ2mFo6gGDcRlWGEk1kCp4BU4B4iAhXyIP6fCFsgNrhsu1IBYApwAFFIoBEBZCw2HIiw6yLk716zg+2/ZWOnW/M61/W+8SCRDAMC+fdi6dWvS8vMlU8AOGPv/HDp7wY1OT6uaMUtQ6oqOnRnGoePHkkpSR9VZqpk0cqxhWSF1DkIMVgpEGo6k0VqddcVlCpdC3YKJQMRQxDDOwhgDZgqdUNSISI27eP2V0A03II5w2fRGq4eqOA5JEfEF2RBtMHHjuQ/FfITlmAHWICaf8kKIYsjXXlgcSHwLOpODEgFE0phJCprRXS7yplWrdH9XO3rLJZjp6ZN9Xe3SUyqaVV3t7wdwpLXra+9eibdseeNOWYuI2gMUthNVxoz8PMH90uDp4VWHzl/A4Iv7kskkiVOO4HQBDhEMGNY5r8gV+b3jDJT45FQ2F5ZFIXbWDhAC2C3MgDgR2FBkI+KGUQIExAytYgACYxI4a0EkUOwQkUCnBiVHdml3l7l/y+ZCF5Nd0t15cvPizu/DaRyg5VTZKxLPThW/qQ1IFnmcGB+/33H0pZeOn4m/uu9VOTY6blMda8MawhEcKZjQo89Zt0umVIIXwMyNuhbNMCCCG1JEv0oDYkgg4EaKR5zzdRFWgEkR2Tq6FLnbV63kt9y2sY5a7e0PrFv67auJCCgL6HeGW9taAJ8Sef9o1fYePnnaluL4t5yO+w+fOoOhyXFMVKsYr9QwVjUmMUQGVjn2KahULMAMhLV0Pk/kw3tmNOJJ8akcTRyKkXZW7dIfcn/YZ25cQZauuvhLsaNviwGZa9+IiG8H95oFBNvYP845kPNzS+GbeiPC7Adfs2MQDAyF1AqTf0AAcQaukTNxfkaJABZrigoo6wiLO9t1b3sb+js6sGn9GlTGpj/fQdEf37GmJ7bAngLRS4AvSmPnToTOrjdEV1Cr9310Mvn5BPxfn33lAL5x9Li9UK0iNUYJK7BSqFsBs/bDxBIyF9kQMdzsxsuwC+kijXgpA9LIa81aYyGCUzRz/4o0KirEDHI+/Uoh+nE2QaS0d5iNQZEJETmztL2sNy5Zgge2rEdvoe0pNT38gcWLF0/t3i36kUdgv93rQq/DosdElAxVkodrzJ/Y/cJL5WdfO4oRA1VnhhCBHIeuB4JlgmOCCnkpmXWxjeg/GJSQeV9wBLLQWsd8hmK+93GNbo6ZN9mPyDuQMygzUBLYW9auwo6tmyv9bN6/rrfz6dfbw5hvNkVE2kec+Z0Tp887igo/PiWEE0PDePnwUYxWajKdWlRSCwMCKQ0hRS4oRxdallxjBMd73I10AAkMFCw3u5tmdLlRpvxD8lia73MpZd9aACXM20Bz3WRh9okgrmVftzg93MhshTpI8GBd1hwiYc8L0DgtMvsQE9JsOJa8kfapGoEmgGCANJWIgHJcRKQjWT0wwLcuX4GNKxdhYmTkdHdH6e86Yj6/vK30i7Ov/tsZIWd6ZCKRt7kIP/Xs/pM/9o39h+XQyJiMW2LHvkUBYkHOxxHCaNTSKLT5N9IBC1i3mc7qFewJDmMGLcaD4Vv/GeyvcdacGYt3piikuywJICm0S6VdAf1a24e3bNEruju/1tde+tKavq7/O3POg36ybzoDkimmA8PjD04JPvfVF/e1PX/kpJtWBa5zBOOCtxWmwx0xLPnjocNxaj2grbWO7DABzUHAN5IBmX1zHQXgFPJFNBKHWCmwMGKt3R3L+vh77r51ukP4u9b0lb92owcOQ2Eu+vSBA/S+TZvqYSMuGUmxSrP9s1PnR93JCyOlqL1jxanzF7D38BE3PJ2YaWthdRxZZjKO4Eh5/DBS3pPKVHyLcvTrGyJI17w3lgBLqlHTAs3MIze9Bv8LBWC+EYebowpMYUPzrKjZzxgIZSP1rlmMD0/Yzaf3XKMrUQA4UY2mEp/iEigSMAhCDmINbBiWZWawgy0RXJvSsqynI75lzSr0lmMoaw+uXNJPxUgNrSgWHlXMp5wIPrV/f2HVxo2CfcDWra+Pk5OdhZPjlQerTJ979dyFts88+y0zVK1ro2I4LgaECQsSC8CCxIcNLuvE8zOrzXrEAnbRQg2IBBOPsF/9/g9R41x6Sjjs7iz9LRAWODEQMSiIRcFYtIvYuzbdotYN9OChjSsPOqf+fVeB/qS1RPCmMSCDgxJt307pvhMX3jJmzZe//Or+6NWTp920U2yiIlLnO160Vsh8MufzGgAYHKBFWlt2HXno9WypWw0I+PoYiusl3KIEXcDWsuSgVKjlWAPNGkYYRoAOSdxDG5bzu++6I23n6G1L2+i6p7NCCiD7t6GJR0S+t1pPfzBi+oevnTmPC2PjOHlhBGcnpnF+dCKdqiUwRFp0RI4VHGm/VkSwaHZi+cXgUPRuhuwQaSg/alkz7x1SS9vtHIY3u5+NqNPNZ+EvUgN0dffohh43EmrZrK5xr1wjeyKNm9TS0zOnEnOtNim7f075uhscWHzXD5MLA7XNAdgM2ofDQzkBGeuKim1XqcBL+3tUX3sZfe0F3L5mJaSe/GF/qfyxRe3FT7TcK94J3NAUV9ai+9qF8bdMpsmXnzt4JPrqa4eSKahYohKcIxBUw2HxLoxtASkiZO5LptiFmkXu1mfzxrRCC9xLwWAF4+H3rAufJY26XQal5Avs3LJpPTw4yCODkzjAGmgixCqyA3GEe1cvUXevX4/1Ax0/PzWKr/T20ovfjgjxhhiQvXsl3rqVkhNVeeTc5PQnPje4p/jiyZNwUUkJR7DCMNaBlPYtr9RyXIRb0lKXdhKoRVO80SIQEj8HIiSwwdo5clAhrSBOwKQhrGCJwUkVfWzsu++5C+++Y32Nqviez3/iya8MDDxKO3Zc26YI063UaoymRJZq4PHDw1OOC9E/PnlhFC8cOCTDU1M0PFVx4/U6aqRJKCKAELFfK2dsyBUTRBEcPNaYEwdSyufjWw0FxDsFWUujzIwopZmbgsxxjJuNln4KWLdsWTfHBn69U1hXY6CkJXcuLXMijbkSuXjDz/4a2RzMjDMi5FM1mYoi8lPyBHimAgEzgRvGI8zYkIJmb3hIgqER62J2aNdE/YUId2/cQKt7e5BUa7+3dvliKhXial9E/yL76F0i6tEssLzOxuTwROXto4n75O7nXyi+fPocLtTqSuIStC7AJqZRu/DBHTfSpSrbA8HCOg73TJpuyMyRwTkum1wz9bUAA0Lg4DgJuAGP1FS50uI8CTg4EN6YKefA4lOZTEBqjF9LHUGURpRW0FWflrUDfe57Hn6bWt3Xdt6keO9ATHv2ixQ2AunrhUZAN+CA+IL5SHVw//nhzd86drL9+WNHXU1FLKz95DAYpGOANYwzLdPbcy9k63T3TOVz9SmMG21AWBTYMYQcLDmAjffKGw+GsIePhwicM4hsgjVtbW7H1k14620bK0WF2w/t23f65S1b7NW2V7bWUwKyqDsxPv07NcEDY7Vk+bEL4/jWq/vNWM3QVJKourUQHYGjGBXrkAQPNaLQ126NVzQhKPeBiB/GcrDNLqpWpQbMiDIyj5kFnotl1nqKuNCV1eJ2C83ENbtMDULIv/+NNiALLdGLuEa9joSbxq71e7UMxWYpv9YBt4sMBy42mBRQJqlRj2ruVwrwPj5dQhAhxKyg4IfejDUQOLAGNAEFAWIrtk1H2Lx2uVq1qB0DHR1Ysaj3VanZP1jVXvhTIrrQWq/ANQ7AhZTqwImp+ie/deTYphdPnG1/9fQ5l0YxJx7HtOFYpAqhYcXXOgiMxsQHZZ6/a+xCNyMKbLojdJFGkZYYhRawytRwaBmuEY37AJ3D1YSIqOFM+NcqAZS4MCwLGLEwzsGCg4OmocSA0wl0K0JvVEju27QmvnvdmtFlnT2PdBToxZs2Atkloh4jst88cO7BWqS/+sUX9+HVM0OSFGKyrCAiSFMD5ggUaZhGb3xmt5s3ulE/bUlhtL52/jzmXD+XOTxVH+yyXLoQC7IhlRZSa7MKl432U7TMKzQiKQ6IwBZCtmFABAzKuslAgAtDZOLQCYOVbSXzfQ/epwdK8b9Y29/1W4+L8BNX6lFIIxbjJwE8RmSrImsZuO/oWOV/jkzV6NzIGE6cv4BDp8+lY/UUiaPIKA0T1sinDRmifeusiGu0ULPPPYX21ExZ+chjdiecvw80E3aGWtNS2VxHc56H4Kd3Xeb9ZQtCwbMjvjiNg7kaYmZ2M71xQhDbctXBB26dAZmx22feghn7nuaIxGdm8hpr4KiZZhRp5cDx6RxnvfPm1ZpPmTj2m1kAkA3T1MRQkqRFTtHf3kHrly/Tyzu7sKyzw0aRfvSuZd0GwKcyw3G1KdjM6XltaOyLZ1O342+e/grOVBIxXCBfuhMg4JgRMxIKZzn8r+HgNO6FDbolpA19QD6X2p8jScgLd05b06jkZq2Pv8uYlUrzDQ/SeGQ6ykBASnnz5/xYgE/vpyhrgkrrKNQr9i2bN6pbly6deGjTmh8dr9Ve6SoWj/pA58ZGItftdO3duzfeunVrcuJ8dce5xHzycy/s06+cHuIaK2WEIRoXwW834dUvltmeZWvufK4r57D8wjLTjxBphKmtC+kYcOTAToEctzq6vmZBYQNlBiQAFASE+Bmvn21AWOYxZaFIOhM1mBqQ8X5ILEW7S7Gxt9P+8LseVt1M/9/uQvSbIQXlLlMU59YDKyJ8eGz6Pw2dO//+qG/R+s8//6obSwyPjY7LVHUaRogsE8DaZ2kpdIA0itfSVEpyldvpkgUJadyThrcw4/V08fvLJSLEVmPeOk9ynVJPre/VnAHAwtULyRV9p8b7N8pLdIURsVyTEpi93I3G6ayLThgKDpDUdRcUrezppjvWrsZd65dj+NTZ/33numVHqnV8vr1In5idmbhSPXLg/OQjh0cnPvLZF/b1H5uq6lQV2FqBEgstWf3Ip4Gy2IJbgFQvlR0QWViWgRZ4P+UKP0NmlfDoMu/Z0qDYcEQUE1ytgm6G3LJowPzcB94RjQ9X/tnK/rb/IiJqJyBP3EAjQtfTeLx8euTtVdAnPv/8S+UXj5+Bi8tsKUKatXPSlaeA5ktNzBkxECA8s2U2U/QZP8jF1iiEmI4bXqpIhrPlwoK5hjeQdXPMTou0pmQuvka5YmVEROFSDYpI0a/Ifs99d2N1R/mlLcsW3T0fuNpu2a0H8Ai3pKk6JmHeZSx/6LnXDpOJind+65UDOHh6KE3iODJQjalYX24EmHUoaM+c/OYFa8erKlu3xnNzPJd51NrFB/OimYurSEleLuVJFympq/m+C/ncua/5RhqQy12POEARIDYF2QRFJhS0pN1aYeuGtdHt69cA1VptSV//q6vbow8COBbgRvRTAOYr9GZ65PRI5eGzldonP/etF9pfOnfBVaMyJ+F8KBGorJEmOHpunvvzRjcgwPyR42XXyxokJoGONEgsCtagWym3pFw2b7ll/dk7Nqw7fmLkzHc9uGpVtXVq/3qLvua01a5dauvWrcnBcxNvHanVdn/xpb304ukzrq4j1ppgjM/hsVa4kQ0uramkWTZibotDLnTEZC/0vfMiWbziB32yju2M4raRomr9yxYMpCvNuc82IggT684xEjDOVSr00rGTKK5bjXGRjd8EjsxOZbW2+opIB4D79505/8cXKtPLT41O4dC58zh49nxaFa0kLkaGnIcDIfa4P84P79kQLs8epFowfMs1+zBzPadL+MZXX9+62m6rbN0uXr8rff/rY5TnV443dqAWAKACukJAE6iyICFEk/UU5/cfMHsOHZHVfb3Fzavrd00t7z/YE/OnqiL/hYg+N3vfZvK4CG8lSoYryYPnpmtPffXll+mFo4ddrdDGRiyscMgyyAJnb66Hbrl+63Y99iMRQSsFBx0sj0KdHEat4+roaOz2H1wVd7SvWr9oyZdPjo+/B8DIjaLXvqalyHKVJyer7xyvm0987psvRt88fgq1SCmrNMQRrPUYMwKeMx99PSKQzITLrFoHzedukEBgmzWL0DrsU2uq4dVIS95MOWm0PLbuJTtHzjnL/rjLeMwzIxCGcwSDwHyWVDEQcf2n3vfdhWUx/7u1XYUP7d8vhY0bfV07SweM1c2PqFjdsf/k+Xuicse7P/+1Z3ByfBSjdeumLJAqzU4XAcVwth6wxJoQC0r5z239Bo3/cu713E7X5L3f6AjEOTdPBEDX7TvcFBEIfDcTrIXYAMMSpuWhAAULSlMUHaSr3CZLO0u8fdMKbFmzGp1x9Ptk8NmeiD7amtqCH4KwI9PT32Xb2v7m04P7oudeO4izU9MqjYtIKYYDfEsrECbJueEMZuf0OykCIU9pAJdB5TAQKYZyFkWbykCkzMO33xLdsmrpc0tI3t3b2zt+I1AurvrEZ4MrZ6rVHVOOPv7p575V/Pr+w5TGJbYcIRUHC4EOw3LirmaS+8oNCM9I1EtDEUrL4JprKVwI2xZ7Qi2mp4lbI5kypQy3qJlZyV7tZhmOLHXmCBfh6lzagCiIEOo2hY412Fm0mVTuWbbY/NBD954tVdN3j/YXjm7yqSqpi2ytAH/48sFj99RVrF88cgKvHj+eTiQucppRs4BTClCxjzYgYOUhVVwo5jfKjsQtiSJqfEeR16ETkGTuLNVFz+myBmEuAzJvlxzzgg3IXCmsG+/9ylUYkBvrjWf7JzsQHLhenThESnnStdRCs0abJnTHxvWWiub+rXfEqlpL1q1Z9q0lHcUf7wAOtCq0AyMjf3iiUv3J//XFZ5NpR3HVOlgVwxIHcE3nC/3On1Pv5FEj1XrlBuTGR9YL/YyFfLYfGPWGw2dECKTYDyA6izIL2m2CYn3aPnDHFnXv5k0H+jn+u0U9xZ+/3pGIvsqbQwAwmso7zo6MfeErBw9hz9FjblLAGhoukLSQ9hvLOgOSCDfyzHk+OWopcEuAEGhiMDV8M4KvoofnbkYLqQVnPCShrTGLRshXuwNW00xGomv/as5HBZmNIo3UGTp5fpRG67IyLuv3bSL6TRHpBnDHi0NjHx2qpr3PvXYUB06dSaYEysaFyMURrAgo8kx4YO3B5KyDWJ99UMSBXY0uThi12GC5zit00V3K8oyXy2I1Xkt4XaCXL+VpBWj2y6WwrlbhvF6G6VqEvQUGSDyagFjAeUBIcQQJEDVQGhXFSFPHI9VqfOiLX05XdHXFI9a8ZdPyRS/1aPXl0xOVnd0dJYzUce/pyfF/8JmvPpeOJCZOOQYogoSzSESw4maliPkywDZvTvG1n3B+haE569JKAVaoGZ9pcKqoBvcfTkHxxgc3beaXT473EdHw9ayJ0FVudk1E5rVzY0f3nbuw+u9e2mcuJEbXBWBV8NEGkad89T09EMfzdLHM4yUwLSgCccggsUM3jgjEOiilLjIgTiwafg9To80xMyBEfnCORQBPZuSjiRCqW888NiPdw9IcBCPJ8HCu3MOg8BpLPhpiAWJr0Y4U21Yvlw8+sp0i4ImJydoOaSs+/LHdz8iRCxOuYixPWUN1IRj2ik0rbuBOZb3mAoDnTcPMpe7nrzcs1MvNEGkv+uwFAWCGGE8W6PEtMIW1UM/RXSdvdnaEczkveq6ZmOvtLc/1c4LHxfRde83W68YZkMwxCR1SoT1YCUGLoEAinQUlAyXFm5b0464Nm7C4vx2nJgw+/41v4MWTZzAlUYC4CZXHwJHSOp/oG1441CC/PUCqV6Vwr0ME4sg39fgRF+VnHSEQJdARICYBpwkKIigpBZXY5Lvv3Rbfd9va51YV8B4ijPnjeO1GZMERyK5doojIHDw//ouvDY/1fOWVA+Z8NdVWRdA6gnXNSVt2FFBYBXJJ9/LKj/78i5m187mGl8ixh3LOIB0gYcKTCUK2ASeALAwkwFjnYdgVfP+15kB/KmHgzwHM4Eg3UHZbe/WF5ne4rygKER8zcSBEqjnBoZFR+tzzr9mtGzc8fuzUWXz9lVfMmamKrlNBpUaQOu/t+boG4GBndcE2h2dmY041eCtoth8n89ebrtofmbX+QlhYF5a7bo0YV2MEF7ZPr08N5BImcO7y3lXYlIXhQboGoRuhyeJH2fU0YD9c2D8Z3bCGgYJzoHrN0mS9jtNjR9xLx8+6rrYOVJ3QmYkpNVJzUAXVrDxQCwyOk4b33dghV7Uf6CpevdA6CF3vqsFFTrRktFfMAT/OwaYeeQA6ghWgBo24SPHTL79qC+3Fe6v9XV8WKb8VwDSAazYgtMBDpE4DBV1Pf+70lPn1v3r6K+7Q8BhXoCFgKKVDUZlavPLQNSF+xoCutFd7nggkw8K6OJXut7EvLBkwA7FScEkdCoJI2EYkrqQ0inHkR3TERxHcSEN5FsS6dR5llkhZrdmIj54UMRwTDAksnC+Sh4qZcjNZtGeX3i7vYUjoMeEWlGEHhkVBAZ2RBoxNkjRRVSaVxhGMJUCiUJRRsI5DN5VpTuDKjLPvax+t9zbMfrSGx42Naq9fx9BcbbBX59nJQi3FDc13y3Uqosu8eXws8PrluimBudfHNorWTdXODWXe+EkWFZDn4mCKAuBmmJCHAUsKMinEOgg0JC6AdAxjTNN4ZBP1HvDDu0aUjTyipZPymrfEJe6P3PB9QbTASDkMIsI1Da2IH1jW5OuajIAtaB0KlGKgECWPPfK2eEWBn1rT27Yja5t+XQxIC61i28nETf7PL35d9p49S5MisKoIm1goYkBxA1W0dfRDbqABIQA6GCtrUziTQLNIOdLSWYy5u1jAmuVLsbS7G21RjGKs0NHWBlbeW1IhVFbCSK3DeKWOC9NTOHLmLE6MjGB0uuImqilZ0iSKkIog5ZALD99BycVXRa0TxVdiQFjCUGM2DWy8QbA+BaCIPSieJrBmmMSCOIaQ8iF9wJzKgNiy5tysUE0u46FoblrX0nwwu7ywUAMiV5BemmlAsIAIBDOGG681hXW9Ug9vNAPioeBvpAFpuv1ZqirbOBmmHcHPazS+KwuMdWEKXmUNj54QTHyDSsadk2GeSZYiU9LAF2wd3s3gXtjRvDh4C40aL72xZUFOyI02IEQh6qBWEiwL5wSKFRR5PHPnfJYkZqBkE7epr9u+667bLgwUij+waUnX16+1M2shKSxFRObY6RO/v+fUsDs0MoaqExJWfqEjDUCDXUDFJBsG1pqscdfD65u9KSjAVFtrECugHCnEhWK6vLsrWr98KfUUonTTin5lUvd7AH+0rElHSplisQjd8u1VuBl1o1BmF3W1dafrF3X8ctW5tx8+dZpfPjGKY6M1Ga9OEZyDipWPtpxrwkXMfc6ueAcJuInGGbrECBRoTX1ISgxocUBiwND+B0SepY49fa4ztmFofS2GG6g+3IJAmOFFzUAmlebPcZ07fWavP5HM6sKaayo9MLsJQ+AuqjkQza8Q6FK1i3lalC9VG5nT113wPbo+ObhLKccFH7OFzCAE7orgpoQh3pZv1pjXCD4MwzfTUApxpsF7Is7PXkm2/6QZhc8MmT1gp7A00rut20auIod1qT0z94pdTUfJ3Dns69HG2+pwihioxhL6cQAIw2Yp/UDAYwVIRfGB02fQU4qXfvf2Oz81nky/dx/wrV27duFqoeD1FW5WJiLz2a8+v+j0dPq+l0+eo6FKItARWCk04RmoJRUTOK3p6rqUaAa3EDW8m0bPN+B7dMV7OwWqoSeO3eKuTvPAHbfH7SCzYXnfS2XGj7cDx5ho/CoAF7+UAJtWdG34s/6O0a2vnBnR33r1Nblg6wQuoy6C1Dkwq5Cicw3mRGpEA1da/WiN2AhO2HuTWYEMAucIigOyrSiwjnyh0loYsd7mCLeyETS9RLpYedGsluTZcDFyvTz5WbWYjErU15DCYaBmOoLCTI+0INE6CdTGrVAQIhCXoZpRs55z0WdTwyeUBu7avCYnQ/C+SOE3SIKoBU+q0SfeGDUNjtPF99vXnGYrDLrYIWqpWc3GFsPlIneaOdR6w3q6whCVzEIvyDwQG+iIBYAzxtciWSFgh4bXSWgGaNYgiQTONM85S4YC0XI6WvDoZnOXz7f1ZqSXpTk83IQtUmFfuAaKbhMhHC04TM1dIWG1mv+NRscYgXynZlYhaoEFmmuPOqJGzWi2GRKaWftofZVv/3fN8x6aZhqOVktAL0ohUTG/cOyE6+5q77l3zYqntywqF88PDKir5Vq/rAHZtUsUADk/LctGTPq5v3vh1fZXh2tOdKycr9h6hUkAxPjuWGn4zk1lxDQnTLdA5tzoJGhwJzBlANQWognOJhBroeAQgaRIkBUdMe5Yu5Lfcvc9cQ/zn2jgsx1E/3N2DWeBHnMKYB+Aey5Mpz+4YXHPk7EZM1/ef5AnTZUjVYRz7DtPtIKzBHHWw7mpWbWFObyQi1BVXSsQ28zJfYJvwQUcUgHAqkmBSoRINZfSirSOszRwwDyAo1yxR+xaVoVl1mHK8q4z1mxmKqPxcw5gic41CvcsAiYFcQEKPnCcO2fgWs44aZ92M86AxSFiPSP9aUV8Vx38+0EFKljru+l0dh/9B3mZ5XU3EG+JAaVCC7M0PGUigJRiIdcEUw5eqaJwb7P2pBDtceC2kcBzk31vzxnY0kKdMVdmMO8zes1DSopanAzxRenMYF6sbMijPIf0hgTASgoL08qJ4bOdMmcE0sCpm51yRst8UyCqmiPP7KFyWiguVPhuJm0qVeYZpNSNNW9A3AfnJ+twJKYZjiUaxtwCQiHyCdRN5OHcM5DIpuuiPKI0+3tlxKODK2ZPo20BJQawiQicQBw0R1BQcNb5/QYJClpASrGjzJgynAgUKR8JOOv3iCIwa2BG+z9aBpYpWBZf5+HAB+KoyWyagb1zRgJDmf8calCtayh+lSXU2AmAdSkSYhSKbZhOU95z5JztaO+JhQo/tWPHjv/+uEeYvL4GRBrQl2h3Eb549NT5zS8dPGTrpNRsDmq6Snd1TuMR/AHPpeEa/NjMvtZgrIMSi8imsqKnm25btYIeuONWoDL5hUXMv9VOHsQtI1jJrOvV5vrC8M1fnTp//vsfvvuuj9ZI4euvHcRUmiDi2KMKO2lBOF04gueCvMXLDUHP2+y2sFwxt+AjN8ZDWBq9GyTkOQtkVtVCZhtGX0wlavKfW2cAjvyBDmstgc8hg6WR0AnGYMQ6ArkU5ELRVRyYCEVvFJ0VYxmhmYE9jL4WoCiu4Tm2lYtRqVQkJobWeoYnO5vgSiRr/vCdd2MT46kRILUGxlg4Y2HFQUdRSIkFvklWOvNfHRhuFvpnRlzaKCkKIKSgGnFjptmVv1fcSOIALrSzCjV50lucEAkGRoX7RzMGK31NIdPSItTgoOArOwMzDdZsZ1Wu2Cm7qk66eSOMLOJH6/CxtKB2S8MQec8cIBV5R4MAZS2UWBRIgFpqNYnriBQW9fREnR0liggo6xgREerGIjUWVWNRt4KEHC5MTLiJas0mcAC0BoHqxkCYEUWR1wfGp14zaH3JIuxWqoKWBKkE695wTOTiKLl1yPdSnESN54pBrABWMMpitFbjFw8fMRtWLvmDQyMT0XHgDz4gorYvcMiQrsCA8LAxO4Yq9u92feHL5sCFUV1TBaSs59wz8+acaT7ejLkvir0bByMOzgoUCBEzyCQosENHgdL1i/r1+oG+9O5bNh3ojNWZXsb3EFGyW0Q/4q/lurFz7RcpbCKqXxD54Lmq+d2/+runuw8MXdA1FVOCgMaQKb7QLDAff/dcEQi1ePA3ThbeVeVohnZqbNiM+IhbKiitk/6tu1esAdin31gxJKAUQDxHeHC+wNykviXxLHrkAM2+7qoJaUH51K9WCpFmYrB0t5fjJQMDiJRCMY4RRxqKGREEBcVQANpLRZwbujCVWns80hEVojjASc68O3VjZ9g98RFGYWBR//rEGBhjkKYpjLUwTpAaTxhmnEO1XsPQ8HDiIFSpJ5KKQ5Ja1I2BsQapNWQc+6+qWGdwN04UiFS4GgJr35LtJHT7OdNEGibfGt+KxTajc65hEFqIq1rXp8F8Jw0oab5EBDK78WEhNaNL/exKBzGvqG4qtrFXs1SQj1RsC3o2+6FH9tGfIgVNDpEzKLGgAEpuWbU8XtrThWU9nahMTg63FaJzxTiismKJQahZh8Q61KxF3YGqzgqUus2ywoWJSZw4fQYj4xPJlDWqCigHhjjPOGpciIxUM0Jqjdyppf05cz/8glILoVXrw824p5cbRHUsgddHQZyBMgnakMpda5bX//473lrsBd72MeCZRz3qt7kuBiQD73v1wsjQs4dP9T1z8CgNTyeUsIbMY0DmgogIAdkVG5AMOoTJt9Ua6xAxo6wZVJ9GjyL3znvv5rvWrkKB5IPL2qK/yf70RtI6HhcprSKqnpq2f3SmmvzEH338k8lIYuNUl2DAHkcrwMQjMKLdzAbEtnhJre2SLHNvIBusCgmBpdnKLaGgT1l6iZwH2AQQZflr5yc2WSxKWqEcRVRUjHIhorKOpbujg1YuW4yOOEKxEKOtWESsI3SXNU6fvXAGQn+rNVQpimykCtCeQBGxIhBrM1BgbYC/jIieuooIVFeB364ZiLEgawyMtbBwgGNYAdVNKs7YFWuWdr1/3ACpAElqUanXMVWtolKvITEGI5UEY9MVnL8wLNY6qptUjAMqSR21xCJ1IlA+KkuMBSnNYIa13iAQe2IhJ80T1dhHItCBbeIiEiSiRkPLrHjxkims62FAWlu2rxeR2wxn00d/MNxMnXuPxDVq8SwESwyrCGItikRoY0g3M9Yt6qF3vOVumMmpL3W3lV9a312KAfwO0eXJmS6I/AsGbjk9PGFsrf5j7d3dbd/cfwDPHzkmI1PTNF43zuqIUo4oBcOxaqmfZYyF3GLYXaj/uOAQ0IwUVmt9ay7onnnXQ/laqRJAKQaTQexS9GhnvnvbPfr2pcv/YG1X8WcW2pWlL3VoiMicGp/85wdHJsovHjshY4llw9oT4NCVK6m5umFoHsjzbPFD9zgA375aVAplFvR0tKUfeOt90bL28q8U0+rnl/Z07A4RhyMiuZGcwCuB+u7du3VXmf9r3arv3rZxQ//XXz0o49aSZfbMrew7Sxj2yqZO6eqbc+ZbgwVPU8/TkcSNhgg053hmW40s9SahCBheJC283qJCZSDk4rVnsXbKJrbMoFKhKH0dXVFvRzu1xRq9bW3oKBbQFmu0xTEW9XVRUkuOTtdq/1exoFUximwpLiFWcN0KvHR5/ytE9PKV3LNdu3apfY8+KluefJIWoMQMgH98udcxAdbJB1NrXFzQnEQKCRSqFKOqgXqa6u44Nh1L+t6+7J7b/smp0UkYAVnnMF6tYrJSRTVJqZIkmK5WMV2p4Pj4pIxbYxiiBMLOcYMBEgEElFqsCBODuIWGNSxYSLE1DEej40/cJb3I6zUv04pgfFllt4D9Sy3ngFsbbhot6n5dPFmOr4doV0d/KU43LV0S3blmLfo0n7qzs/DP0Fn4LBFNte6VRx99VJ6cY69ke6if6Dezn1US+UgpwlKsXv6B+zev/bFvHTiOC5UaHzxzHifHxmXKCdm4AEstXZFh3osanWzk9YhkCBoyE3KoMXrm0CzlSeP5vO3AgYzNZgyJrJCyw1jq9Fdf2OfWLlr60+cmE0VEP7UQqBOaL3V14MCBeOPGjW2vDo197Nljp972medfMtWopAkRiBlWFtYGORdBFGGuttysEJxCqcj3oVqLHsWyuKTqP7DjoeJAgf/Duq7Sv241dHidJIvKDg6Nb0wKpf3/63NP4eCFMdSiIlId+YE+MWARXzicg9N6ziL6VdCv3kgDQo18vWsOsmfljIuizBCChxkTF2ZRKBS3xVlo54Qd0kgrKupIejva4g3LFqO3GGGgrwfVyamptlLhbE+5za3q6+Bqyv9IObxCZXCfd8eqRDQ6373Yu3dvXNuyRYr7QNhy8e/Dj66KZjWkcqN9871g3z4AW7B1K6VX6gqIyLJMm1erUFKCHavU7+uM9a+fHBk31WotmqxWZUxogym24diJkzh2+kwyldSpUk/FsdaOFFvhBp0rsmJsS+dZYxrINX+WdXplCodmNUPMVUS/1gjkcnvzSv52XgPSyg/SaOQQnwkggK1rOENaHFaUVPrOe+6KtqxdnpYi/UOLgS9nlLx790qMLcAWwFyJEh0UiYoAYR+wdWuDk0cBWDySYrUl+6f7Dp1Zv+/0WbfvxEkznKaRiSI2FHjTw7oQeS4iJy1w9dRsROJZNJRNA9IEr/O50XkqWgHSyVrbSDsLLNil6IJ1D61fbx/evHGyt71z6742nH/kCrnt51z9DKZ9xMg/uJDiz/7zX320PmSkUKcIznos+lYDciX4So7mLhTPx0iYGgsdRSAIijbF+u5O+/ceeIta2l74dys71Ice371b73zkEbne8MRXokyeegrqkUegTlbcx795+MS7PvWNb8kFJ4xSO6qpB5ZTgXdjLgPSCiEiTDOQfK/kYF023zkHcuzVTH4TBGL97dVh1sSkBqyjoLDCwCc1C7hMBBYHOCsRBCXFKGlCX7lMG1evRkchwuplizE1MjZSZPzvzqKWdUsHyAB/WCb6yqWuZ7dII2J+pOXnTwLy2Ou8Dy5haC7q9Huq9ckj8xMqzSVnasm/kijaPHTm/L39AwNbDp+7gIl6igMnTuLMyJhM1VNMpSnqIWUGVh7wk5VH3wnergS4Hm5wDfjaCrMCKeWpi7MifdaKukDE4stFMVe6f+czUJcaFs3Sqq2OqnUGzARrE5BN0EYKyzo75b13bqZ7N6/9ixj46zaiv8kcUVyh0rzE+ivMUUM4O5b8jCpFv39wZBJffXkf9h4/IRUwpRzBCQdgSg9KaawL+j7y3XRZkV2ayB5Xl7AIZHloUuaCBA4Gul7FqlIpefSt90dLS9H/WL+k9yf375fCpk1UX3AKS0RoJ2AmRPqHRuv/51cOHLYTKUU1J4GGjDx/BF0JhGprxDG3oZhvC2kdIVaMyNSxurc9/YGH3xq11+v/fmWH+lBW53ji26AkiEh+f1BoB1G9IrLzjg2r3j34ymvJxPhkIYGD0gQYmgUvf8ldd0VTRHMfnkulyK6NOU8IsA5wzPANiAqiPAilCopFxMKZwEbNAjF1q0mkFEVY3NOll/Z0o79UxvoVyxCLGaknyT/t62yTjT0lUj2lV4jom7Oju51zjqDPSCW9YSUoH7MAYzPn2+wEgJ07gZ07sZTo/wmvXwngYervwXRisba7/ZeKbcU7jp8fw+h0FefHxjEyMYrxWh1TqcHI2IRJHDOiAnNUgAVgUutbjTlLdfl0qw3t1QLx3B5EuN7Q2TcWZl5amj2ac2cRMZxNEbFAi6C/EJv3bL9LLyvxr/QQ/XK2DqFD01yH9W+lk840ABHRhy9M1C6s7e0omQ2rf37lksUP7N7zrdr5aiUWipgKBb/ZUwutGCrSAHmsPeuarYISBoGFWmfjrvweUdbSnzmrwh4qPy5hJLH6mX2v2e998C0PjyVyX1eEb15JPYTmWGgGwGMGbz8yWvn8n37uaXuiUlOJUmClIMaFYh61DLNciSdxCQU6j2Urk5NVPZ32Aw9s08vbS/92ZUk9fuSIFNesQf1aPIVr1xTA3pckXrwFhemJ+u+9MjT6Ix/54peSaqEYG1XwSnUW7IbMc1OaHVuXjkDmLpjxAg/xwrDTGjnkbGBKHMSkKMUxWCxMvQYlgnKxIMVCMb1l+aJ4cVc7lvT1IqlUR3vayqMbBrq1iPq/e2J8gYjOzpV22ub3oaEbyN18s8puET0ANCiLW/ZAF4CBUSCtVdMPaU3vOn5uyAxPT+vxeqLL7V3LDhw9iSPnhpPp1FIqip1Wqh7oCYyzMMYAYHDWOi3egGQI1naBhGKXqvldLdnXlUQgAtsYmJUWHD5NhDSZQswWXUqSv/e2h6ItS5b84bqO+KdPnZLysmVIXg+npLWxR0Ta949VvzicuHs/+/XncGRoSOqsyRBghcBRBCFGaiWghDfPOIvMAlK8mpqVNCI2ASElgWKA61V02XryY+99b7yyo+1fbuiJf21wcDDavn17uqAIJBxid2i4smvPawfdWL3GjhWUUr5Xfo72wOstLA6cTmGgrd29deMa10tu58qSemK3iF5LVPu2n2oBzm+B20o0OVQxH+8pF767v6PceWK6KsSaJAxC3ATUDpdeB5MpEAcHB0UOkRaRZAJFzejpbpP+cgkrFy/h7bffFteHhr/UXdIn1gx0RwAeJ6LXWt/v9wcHo03btkkHQNt800OSm4hLS4vi4T2AmgSkY88eIqJxAOPhZT81y7i0DdXNH6wtF3dEb7l7yasnz+LQ6XM4eOasm7QpT6VGnFKklIZICwPldYSIf70dOo8CwbOaBzxGXjsgd61eTXeuXOa6lfpUSDUlr1dEu4PIhEYfIqIpEXnH2RQf3nHH5nesGepdPPjKQTOaOG0CRHsifm6ElZ4BIEHXwNHjSGY4qX6AkcFEMGIQFWLUE4k//bVn7Q/tePg/DldlrLeIP7jchDrNkcOT4dT+kwNnRn/14889XzgyPs11FXtucOcxaIk5oGpeeQ1kzm6rOb0KhpY6BlRd3rZ5E71l/Qa3ob/jqkftb6RkFvqrh04/89zJU/d/bf8hlxba2Ag3IE3m+vYzaiA3IALJPMqL/3aBNRArIHIg6xCToKRgBjrLuq9cxvLeTqxduhjrli1CrVI5sqqj7d8r4C+oxcC3hPGtKZ5crl+9ZU7ZuRP0xBPkROQOAPc/f+psYkT+QbG7653ffPUwzo5P49SFURmenLIVMEtcYuuaNAgZFIdcJ9yu+SKQ61IDCcVy71UT4HxTgTDAzqLsUmzu7TLvf8tdenFb/D0ru9o/dT0Jla5m3XZiJz1BT7hzIndNT1e+8Nrp4d4vv3Icp4dHkZAgJYVEANbaj7hkY7U0u61+4QaEpQkoJFBwcLAwiLWCNnV0WCsP3bIRb1+3rLJxSX/7LhF1qfri7AhEEVFyeGz6A8OJKZ2ZmExTZvaIsOI7cLRPX8EunPCitWNV5igBsAT48rQmd69ZJm+7/VbTVyp8cK9IHHLLbygFNDk5KSKi9o9U4p7hUUSsYImg2MMeQF7/y3WNijyF7pSMWKoJj0ygecmC0CiyCWI2iAmuLdZmUUc737vlFh0l9cr6ZcsmIue+Xlb0SwOKNDraRojoHADau3dvvGXLFtnpC5IOuPFM6d+JchljLHv3ShzmGF4MimsXgPVdt278xGg1iUfGp5aMVap6z6Fj2D80krDmOHHOpy2JAVa+QaKBcEFXYADmH569cRq5pV4TnDZHAYvPGhQZ5h3bt+l2Hf3Qyq7yp/bu3Rt/OyPfsG4iIjERPX/ixIk71y5evIPirt/+wjPPRkPTUyWnmUgAZ02DbEJIWsYHr/1MSQC89VBUBGP9MOaUgPadOG3uXL1Unbow9uvLiX7xUrDvumVT8FOAq4ls3Hdmsv3Vk+dcFYpNxrTHHnJB6DLtYvN4zWBpMJY5cnAcWu4Cj4diBiVVtJN1tw302O+6/Q5qN/bRNqKP7969W9OOHe4NepDtsbGKtMcFRMSYTiyE/QbGZeZAmsWsS3dWzGafaxTJW1pOhDI4EPEUowh97wGrjCFwJGD2/CHOSQs+EyA29ZvBpiCx0lEqyOICycZli9Q9t98RF51gWXfHR8Xgd7sj+rs51joKdYw8LfUGkK1bKRERtQdg7NkDIqoAeAnAagA4Pzn576D6tixtK9yue3o2fP4rz9hTF85j0lquCMMIQyQigQ6FdQVxAgPn5xSsA8h3cFnrO7g0c8sUuI8MPJ5TRpjQBIScPUXPcvUjUUwaJk0gECj2DSziHGJr3J2rVmNtb3lvX1k/OygSPXmFTQ6vg95IQpH6JIA/Ozwy9eCGH3z3P/rdv/hY/Vy9WogLBdRBSE0S6KcZWkfQIrDWNtpyr7wsMPPeZoOMzdEt3zxh4xjHJqo0ePhM4bvu2PRIVWTdvj17TswXtTUMyD5A7yBKTo7XPlDo7HjLwRMn64mVgtO6aeBFZiAhLDRRKY18ZTa+z1CR7wRRYhCxYFVvr3twyy3R9OToe9euXfuZ3bt36x07dryxu2+cNAELQ1hFfGN97zC23RLO+lY/1QJ0SC1FN9/FoZAY4z01raECkqc1CdoUoazIthdiWt7Xy+uXLaF7N61AfWL8xf7O9t+PgWo70R+3XkPomvL2a4EYOrm8Ps4N4DmlQ8qrQWM60NHxb8LP11vgPaV77/rtGsAHTp7C8fMjODs5heFa3SRideq80XAgqABWmAFzOuuPpmf5DOCoaKLVXpaZk3DtoYrzRskfOQexDtoJumOdvm37XQVK7B+X26Jj+/fvLzyxaVP6RlqfUBuxI2n6Z6ngwNu23PIb3zp+CvtHRmFBEBWFAdGAf6UYxNoPZF0nTdKYyQtNCCqO1L5jJ+o77r59++i4fff27dt/P2SBkjkNSLAuqYisOJO6X9j99DNmolaNU1IBpyjk7FtZSBcwrOaoiW5K2eSkBBJa8WGvS6soK7Y73nKf7o31928ZaPvM6z0keP12xtxw3pe6R1ccybV4aY4CCmkLlo6fMaYZAHv+YAdq3hA5kjhAHLRNEcNKt4rTbRvXxmv7e3DLsr5hocKHlhfwNAYGzof0VBZlNFJTTxC5J3I9fTOlvKRlTykATESHAPy3usjTCYDFpfK/TW+hh187frpcYVV67uVXzemRMaTOatIxEhCqiYVSUQPfjoJeEGez0dNGerqxfwVz7uGsMVDmgCq/UrFiA7eM58CATVESsndv3FAo2PSl7v7SX+zdK/HGjXjDRcctM0FfA/C1E6O1XyLitqpzbYfHJijVGpLROMAiDeCgNItt9Gp1y8WL4pGLx+u1+JNPf8380CP3/2sR+RsCLswVhbSmsDCUpt97Znx6+fELF2zKIFIqDCBdH62aeScQbuThrUmh2EJL6javWCXLOtr2bu5Qzw4GZZUf/fkdt2AWwFAeWrtBFtXUFdJSaNesQCRITQKb1tEWx+grxXZdX4965/Y746JzL3UWo68uKcU/15pjD4YjjzLehNFJaNtXRLQ3/OoHmAnn6u6dSuMXFheL7zs3WcG3Xt1vRianaDRNmXSBLKyvN6jQUCMtuVRcDOk//x6+DrUSkpAiC0CTkqC3WKDV3d31Dq0+1k50drd3Rt+wTRwiovYNDZVW9hSXHB6p/kbP8hW/8Oef+3z9QpoW6hbgOAazgtgUQhRQLq7LPrjISXUAaiA6OnKBzk9XV7TFbR+Apj/CHI0bOryJE5F4ulL7nef27pORWpWdjvyvW+fcKEBJQy4xgyBzPG/WAzK2OwI1cGAKYrG0q5x+4JEHC6Uk/W0ifWavLzLdnHMBgTnwupneeTaLgmowUhPETyCHiC+DJaeQRiAASFMwWbQ5g7JWdl1vFz9w+62qL9ajd/SW/j2APyWiC3j8cRZpYCfkhuPNbUgcPFMKZ//tnGAgoi8A+MKZKfMTq/rk3Q/csuaHv/78Xrx28gzOVGoYrlZkWhwJYhAXAAo5+aAXsh6uVhKsuU4EtZJzXUUk7s+B1y/WeUTnApMs6erkReUCr+4pfCh0cL7Rh1DtLpGqiPAE8FeYtv/wXXfdPvClva+YoemqTg0BOoYK6NWkFjpIuJBsh8Cyxnia8HOvvSadt274PQB/dMkaCBElXz98+sLZ8cn+8aQurlAIg2fcaugbNJML8xukUURrFnP8AIt2QDuR3b5xIzA19em+7vb/PSgSbQFypXVpGwURbjCnUZNBw5PqBAY1fzAdlLMouNR1xtos6+3BXRvWxLetXI4C0U8v6oi/REQHwgbSRGToiSeui3OYy01lSFoVCQPQRPTHIvInAH5j68qlHWsHev/20IXRzpdPn5L9Z8+ZmlCUWsBBgzhqAG14no4M7fcSG+k6ZDi8g+VpAsRjJrjF3R2KFf2oiOidYezhjb4GjxFZEaEuomdOjNfeet+6lc+JsV1f3veyG0mEU9fku78RX6YJNQNYZlQtcGJ0lE6Njg+fE2n/ElCd3dKrs/mKaZFtT79ypDQyVRGnYhhjYAWItfZcBA0iYpnHl7jYS2i0+4UCb1Y7aXQVuRSxGFm3qE9t6O91t/Z0vO+mPHyKYa2f7FWFIoxYGGOhNc/dLkt0yZD+4rTkxYGYA2DZI9siYFYRKSit4BwgxkArBY0UyhmUycnKziI/eOed8arFi7Cyu/CUTexHegr6vwMe/2wLkN6UNadcbpRBSQYHJQoR6J5wpvs7yu0/fdv61b+z59Ah/vqr+9OxeqKrzhBiTxGbGs8wGSsFYwwcHHRgzDSBKZKZgVn72l2hgrtIrO84ZBBgLNoKBSzp63Gpqz9PnlCOn7h57rsMikQriQ5MiDzwwK1rvzg1PbHkSy++bFNVVnFcgiNCcp1NyOxOT2cdDJiOn79gKps3LakMj/3hY/09PxTI9RrOvd7jo5B0dLT+e4ZU29h01TpVUFAR2HHDYDQr9S2x55WbNoh1IOd8B5ZikDgom6IrIrlj9UoaKJf+I9BEu705lvuRLIRmxQrOhRa7AIJ2I8dA/CH0BURxNrAhE8T635WiCNqmiNKaLOvpxFu2bqKV5eJQuVj4z70Flk6iXw2Hknbu3Elb8/bbXOaQ7dspzTq4du7cmeGR/bdj4yNT92/e8K7tW279h1969ps4fPYCTo5P2jSKGdBkoJBaryeUzNy3znmyMMXcwhx49dfIAmilPB2sE3QVImxYvYL72HXdlPecKB0cHIw6iV45dHbkPQ9tveVzTmTx4KGTbtIJp3R9mtfm1S0ANDPEKiRQ/MrJU3ZV75ZtI5XkoSeBZ1oxsjT27IGI6D1Hh8ZPDZ1H1QigNRQrWDRHDWjG+N9CwdF8BJLBLhMBziUossOK7h63ZdWKZHVH/FsAsBPAzdbZQ1pXtfb98jZEAmDGDY2aJeMYDx6d1uAADx1BUHQWbWzTjSuXRnetW4XNq5adX1aK3kZE+7NU1ZNPPpmhGeepqlwu6RW37pHdu3fr1V29f8pEf2qd+z299dbfvHezu+eFI8f0Nw8dlrNT06kulKJEbAMUEC6QYc1RtL1WZSgiHknYpVBST29bs0FVpyZ+wyzpeWX3TdrJuX379nSXiFpP9OLxc+ce2r5u9TOVWtL10qkRqkNIhBZ0zxbKvaKI4ZhgKeKXj56oP3TnHesn6/X7HivHXwktvRYAePv27emYxb8o93buOHjyTEIqUsQq5NIBRxzacLPMmyzYW6AAbMYN8ngHLQ4dWiff8/aHtbLm/wdgYtCHRzdN4XzHDr8xy2X1valJTbFY4EYS8WoPwhyPeeN2k0KFzCJbB6QJVFJFm6thZXtsvv/ht0Q/8PYHZPOSRT+anDu1ioj27927Nw5hqHnsscfyLrdcrmLf7zCDg4ORc46I6Gvr+7sf3Ly094H3br/7K++47Ra8Z9sdUTeMKUkVCtXGKEA2DsDsARwhPiV+Zft97vMBETgrMKYGsTWUnXF3rlvD3UV1cinR9ADAN+t9fozIDopEqxYvPtjfU37/ux68P+qInNOmDrrhPp8D+eopJhOjXjh02E2JWnlOpP18S7ZRA8DI1KQemqzw+HQVUB4N0jkLSxxa49CKT+bDRizEogWMe1Y+ChGHoiZ32/rVqlPTyz26/NSTTz7p8OijN+VCdwK1YrGIYqEINrUZ6Ao3LgIBmDxbIzlAOUGb0q6nXMDKnnbesf0uvbK//Q84sX/X11Z+UkTocRHOU1W5XC8PWUToyWY6YxDA205VzI+M18y7Nixd9hO7B5/FifGKVOMi1aw00KAbSAxOrlMqxr9DqaDcbcuWc4nsgc620jd2iagtN/kowDbADA4ORt3l8hFbcZ+955YN7xp76RWbEFRIlF9rdDlnCivLFAkIVkX6lUNH7bu3b/3nBeDPdxDtyWZCtIjQ4KlzfHZ0AtNJHa7YASeAcQJRHkyvkaPMsPZlIUadfFXfOHCkPKQJHLpibTevWEZI06+2t0XPf+pT+wvvo8sTmLxBhQtxZIqR1ooEpsFKLY3BS6HQSBCs8VwehMzzfL7FZWLExNBiUSRxW5Yt4/VLerF9/dKkVCr9536iXwKAXc1Dnqeqcrneqa3WSXdNRH8B4C9GRSYXdT78j5564eX4m6dGE5DTibNsJRtqDd2cTYi2xqDyTHahrLswDB6DPC6UcOM8KAIKLOgvFdwDt2+NyozBvjj+2uyC7816j0PkNjRi5M/fve3W9xw8cTydGp5WaVRswLrPnKm5drMs4oe8RQiONKYSg/3Hz7q13aUZFkenwP0dXf3/5lvPvmxMVIwTCFJnwUp7/o/QAccBeuRyubPWHGeDBzl8PScCcQZkK7Jp1cqoH25qVVfpn4eiTP1mXue1S/qKnZEDJzWouD1s/BROCMIMId08IU5CXC0zakvZDIcQh0czbNccYEdSAyYg0gpsEsRk0KkkeWDzxviWZUvOLOvq/ObyttKPENHELhG1DuDt+RxHLq+PMUkHRaKPA7aH6J+JyL/mLbd+5s47ogd3PzeIQ6fPSo0jSh2QOocoKqBeq4GIwZGCFYHL4DTYUzsqODhn4awFa4JzgHMCgs7aRlBUFm02lTuXrKVu4OlSd8dPB6cpfZPc2zQM8/712bHx7Ttu3fAzQ88M8rnEKhTaYISgnINihcRJ0CEEDhP6HhSDMZtk7lLxXOoEKophrIGGRlUMHzh5hlaW131cRNZk+lpPVVNVTaQwWTPGBXA0RlbskhbrRg28lEv7yHMbF2JP3Ugi6ChorBzole5y/F+JqHIpaOo3uoRrr5vq9F+sXrTohw+eG5EqWbbMsGHoJ8MEanawMQQuGGXXuKOOvKG2IAREeBCxJ4K0FkS+rdqJhatV0SZG1i4acO996L54eUf5eCkx717UVdzfzKHCAZTXOXJ5/VJbXtnRTj8eMCnn5D3n+/AhbN7wI5uXLV7+3MsH3LmJCtWEyVkFsFd2ibVwArDSQeF4XYHguDJ7fnMnBg5+eJCZEDlBuzhsWrzYfc9b71RdNfyDMtF0Nhj5JjLQKfxs3D/fd+zkz9yyYjmPHzsjU2mNoAqextrBUxo39HMrfu8CUypKQ8jjnjkipAKMTE5islJtI+puOPs8WathbGwMaVoHBTayBkNZQGwVhysudM2pZJkgKkxQiqC9WMKm9RtpdV/fr7wJ1paJqN5TLP//77nlNuoplgw7C4HAsYKQBjkFdhJyvg5ggRDDsqeMFVJ+6C+gFWcovQ2ONRHErFBkRpGAMhE6IXLHsiX0nrvuULcNdPxoEeodi7qK+/fu3Ru3bLs8ZZXLtyUaacCGLML0IqJfun3xkne9bcPGoQ9sv5vvXLaIejTS2NWh4ECKvN4BNbjanUnhjIExnlrZCsOBQSryiLuSoiAJii4xmxb1137wXQ+pLsJvlkoYD/zmb7q9/7gI79q1S/UMDPyj++68i7rKBYGzUIqD4Q2p8axpjlxwXhUuNbc318PP6XkbwIrhCHT2woirOymO1e2v7dq1S4mI0orwqVPnzsKJ06wULBhOXGhHJXCkm4hn1+KpE+DEgp2Vga5+lBQfB9AtIlM3+bqKiFA1RdGwPbNmUV//8OnTkoAJEjUiOA6cHC7kch0RWHyNxBIQHCxvkcTneJ0QbIChjBiw9Rq0tehpK6W3bdiAd9y+SYrkHusm+ttwIZzDqefyRjMme0XiTqJXR0Zk023Ll75n1eL+v3jlzFD0ya9+PZW6iSqJgS4UwMohsRZQGk485ZDigHLFYXaM/fmIXIruOEq2blwdv+/+e3TJmN8qE/3C448L79wJeTOSl+0EgEcfdQA+WSV9cmVv77KhiZPinCOwhnOm4TYKOx97hKISy4KVGqyzIYJREFaYqE7JWKUWDY+OP/DYY4/ZvXv3xpyKdExUKj6EJMD5cCN0X/nWW5rjscDLgYOFeMCD9Ja1G+jMyMQ/JaITT3kgN7mJD4g7cABxOaZnUJf/8V0P3h/1l+MkbjANUjMWEF/zYAKIBVCAKA+RLywtCLre2xJikJ/uANkE7XBY3lZwH9h+T/S+7XdEA22Fx9YNdP7t/v1S+HayrOWSy6Vkq+e+4N5eGu8r0K4uzT98//rl/+PRt78t2rqoF4vYQFfHnapPudjVXCR1aEmgJIF2CQpiULSpRPWaa7OpWxJFsmXxYvz4+98b379x3dNRLXlioBT9CxGhJ54g92ZlviQit8c3KgzXJyd/6d5bb+USUyppCmsMjLEtiQe50vec98EU4Ps9LhJSZjpw+qRNI9U3liTbX375ZaunKjWZriWUWgfLDtajnyFSUUAeaY6gz+QauyQhWssFAkYcxFloMApao6tUQl+p3A5ks9w3t3xkI1IR0XXgzydHpn/g1mVL1o0fPeUSZxjkYdQdLBw8w5sEXskGYqln4gQJhbxjxpkiUORQEIOyM1jd25G+7/77ooFy8d8V6pW/G+jq/PIuEbXp5m5AyOU7IxJxLVHykwCevFCXc2v7H/qX3zp0GOO1lM+MjWCsUsG5qanUOo+0EInvsupoK0VL+1dQd6mEVQP96I716c09xZ8ro/hFIpq8aakfFijbwr+rervadSro72hDUkmRhMJ5RhTlO0ApdH8uvCuLlfKBggDOWaQkEDAfHzpf7+jpvJVS8/2PPfbYoJ6oVGlscgIq0g3wPc0KJAQL10BnhAQGwctcyFz1EVYKBIGtpSjEMbrLbegpRm8ab/kJIrdTRIpELw+++upD29atPX9uYjLZPzQW1a2QJQbHMVJHSJ0DQ0GpQNQlDi4MQzEAaN/55kwC5Swia1ByxtyyeCD57gfuLXcW1BPre0o7w73WOXZVLjebIRER/RSAfqJ/JSK/2XHHbe0XRiY/OTzRg4npKhc7uzdaAZxz0KTQ1V7G0IUL5/q6uy+s7evQiVW/vKiALxLRaDgH0XcKYjQHmJM2hT9Pxyfffc/G9T84tvc1kzqnucH1I163kHdYvZ5ZmAGxJvDMAwAzLHwTT8WCjpwZdus72scBQCdOkEB8oRuC1sHN6xUHsni6VSaBIkIMgO2b7mDI7t2it23G8Kmp6kd/6F07vv8TX/oajp4dkpF6HSmDoGIIK9+iKxmyZiies+cwdyYB2xSxs9KhCN0xsG3DZv2ObXdpqVY/tKqn/O927xb9yCOQ3HjkcpOelbBvhQJZ2TkAt2S/PzeV/i5IVGoMFLNd0l5Q6Gv/VSI60vo+GZvfdxLdgADo7OxkIqqemJgurVrURyVmV3ECUXSR0m7C5C8kCskYTqVJ8wKGI42KtZhMUq4YowFA161D6sRXKMRDgTdYCEM6zc1Z81jAJHqgeNVEKDAjZloope9NIY88AhsGfx5LgB94ePPGx7euXnXb4Guv4fjYBEaTSiocMXSsjHEQ68lWFCsochBj4EzdaGNkRU9HtLq3B9tvXY+BUuljKq1/ZFlv+a8eF+EdueHI5c1hSqSlhT8kzyGLif7xPLqFW33b71QHauPGjamI0Eg1/ZV2cg8v6e5oHz8/LkbC1Ec2tCzUBKucobPp0voa0sLT4n/vBCDSqDiD8aSOiTqnwYBYpA6Nl2aeMc1rs7Lx+QXygTgPt6yZoRW/KQ1IS/HOFoh2icjfnR6vPt1TKpZPjo6uG7MuOnjqNIZGJhJLQj4wIygCNBOiWGHNurXxuiWLoGq16c2rVpzrKuq9i9qKj1EIXfOhwFzepGemoVACWJ+XfcCWLQAAkzeJNO6ZExHqK8fPvDY08tKK3u63HhwaE+csoNgbjjDaTy1Dytf4qb6NWuvotSNHzYOPPPjLichTOrUO1jlPfdr6KS7rClpYAWZubBXfsqoY0JFCxAz1Jl/kUJ8YBXA7AByZrP3zhHHPslK8ZfmK5feMTUx5hFIwNClEDPT1dODMmVOfuG3titG0ho/0leizs94vNx65vOklx2u7Yh2jpoAPLh2ePFvUJzFlGnRezURU1gMlc0Pmz9tRO6venb3MsaLz42OYrNW72hllbQM2v5CCa0XapUsRR2UTjq0fcqnn/j8Z5IeA+M29sMGrMll4vnPnTlrbUfytsOiLAHz3OYhNU6dUqDlFSkl/kWjNupV/mt25xx9/nHfu3PkdHa7nkksu8+oZWxEpLu7psm0R84gJnZ6zSIJ9NmuBMciswrvAd4k6IUxWqxgaHZEOdFU1s59iFOehAUAEMRZMgGKGETcHtKy7iB/kks/F+UEgWAhST5+sviMWuBGe7969Ww888ggT0RCAP73Un+31lL6GiNwTTzyRn5RccsllTikBtHpxl+oss+hqFTXhAMROcHBA6KjlhUKaSOpHmIPuVxJmRhwjNYzzkzVa3NG5XHtjE8bdJIt5LK6Q5v5qgy9cOxPyzSU7duwwIQLhPYDCnj0XvWbbtm2ANxx5CJ9LLrlcWov6DMfU5OTUswPdnfcdGJ5wBMeZd56Bsaqr0rUZjbyaobGdp5HSQ8Nj6F6/9m+0BnlqSZdFCwIBwYmEfuK5qUsa8yEXe91zmwshgBWEFIwTJJa+Ixc9FALzYmAuueRyTdmN3SJ6B9GFrxw88m9Xr1z1yWePnk4gtqCyeENCy5MIBFeRwgrxhGQ2IPyfiMA5i0p1WnQhVihECjAGIhLYwgCxGTg/zWmZZN4IZY4iOnnyGCcWqXWoJgZlUvkuyCWXXHK5SnkkRCFHJqb70kodBRXTdOIanCrsAJ9Fv3pnfXaYQMxQ4GBEhHR7XERRR2BJPbifhO5fkVB4mdtILAQOK8PVSq1BJTGYrNXRrQv5Dsgll1xyucZIZKgupptiFLQC1awH323wMXkzwLwwI+KNBl/0QyICMcE5B2scdDnWKCoGuxBdCIOIATEQmctQXEXdI3BipNahYoCKsZhMbM5TkUsuueRyjRLHQFki6ADBThwcf2np4b0qlsJWZBIf1jhrYMXBGIMkTcGlSKVtxSIYglhrEBGsCJTWgReE5zQel0JxvAi5lwiOGCouIBXg3Og4KrV65/79UngqX/9ccskll6uWEoCCBgo6momeHjgbF46enul3nqnLQVBaA8xITQrrLHjJ4v4oDiGPiDT+lUCt6u0Gtw6/X9WXzJDlrVC879AhKRSLH964EXoHkbmZGQlzySWXXL7dQiG91EqQ7bGsHK42azT7PyVQVHhmSADE4PHR0d/t6+oCnHUuNRDnG4Q89LjHY2wQXHmM8VCav/KHA0FYYJxDagUXJis4PjxCp2rul+e+3FxyySWXXK7YOQ+w60TOEwCSr2FLGA73EFV0hQ+BFcBlwQSk8dyJNMocDAIXof/r4t4+aGaHAKAoyEgI5wFMhMASXfFD4GkRmRSEGRNpioNnh2RkuvJPHg9ESHkUkksuueRydRZELCBWwtR5pqe9Cm9qVrnCBxp8RY4ACSC7gROvOaHOBC52FgdK5bIrFoqe+Y5VS/V+vuiGFlgD8VekiECskCpF+0+dsqdGRuJ/mrhPT0/L8j2Azo1ILrnkkstVRCBWAiRVMBpoMQBYWM36Uo9sooQCdxRHUcSL+jtYs/iBQg40tnMCy19d/UOcQFILytJjSuH81KR+9qW9YjR/17iZeOd2ovTo0aN5b28uueSSywINiHATmr3phtM1wPBSg099hi7PaD4y2tt2YM/I0NCHt6xeqsRWUiUOZB2UFShxAKzn6wYg4iDi4CBgWcADzYlGS4RUGHUd48jYVPyRzz1tRw3/8mhV1q5du7a2W0TnWyKXXHLJ5QqccxEaq1X12fFRTKc1KNJQonwHFRQYDG6MkV95CosbmayA7Bvq4ZHSUMSIwIgiBSaiiRLTq6sX9VAsTkisTzUBgHNhkjG8GxFcEzTrir8kwyOqEPv3EBCcKmFalWj/hTH+1tGTm85WJ585fHpk9Q4is0skH1PPJZdccrmEPOUjATl5fnh4rFZF3YlQg02Qce2g59QgpWrwQwWIK60YzOzrDufqtlzVBbQXCqilKSSKAQYcHKjlDQA/yu6bsNwCjIiEzgDypkQAJwyLCGNpSk89/7IRJ4vfedetX6mJvKtI9JrMHEBBTiaTSy655NKURwAnIt37h8f+j5dfPQwBa6cyfduspDfhFa9cXVvO3scHCxSA4p11EAgiraFZQRORjInYvs72tKdYxOh4BVY7WCY4J1CB1SqDxWLiDOYRV55g8x8qkvGuKzgwEgCGACvQX9l3wBYK0Yp7N639uzGRdwA41AKHDhGJgiHJSZVyySWX72gREQrdq8Xunu4fOn76jFhAOSI4ACziHf8AYSJy5cUQIYT5EQ5liOznAhIDxYRSIYIiOD04KFEX8JvnJqd++M5bNt1x+hvP29RZBVZhet0bCg6j7CLsA4kFYWEpEHwE4s1R+JcYVoCKScEQ9YVvvejOj4yu3LZx7YuLSoWvHRkd/cU13d26BpwnoqMAsHv3bt3R8Qhh28JueHi5aTVKueSSSy43s1yoYcuB06fNdJKqBIAjnrODlhYGXhhe7xuqlAQrkHGDwJmlixbpqpH36cPb4LYTpaenk9/rK5b+U0+5FFfqBgkERApwDsrXT2DJt/iSYMHwwBIghh0JhCw8T7oDnIOOYtQkxXBq+dmDJ9zR0+dLt61e9M71K5Z/s9TdjdpE/fzZmvxqBwNtMf3mdbjvlFnwfAvmkksuN6EQAJlOa395ZmJaj9cScSryzrl4VhCZoacXCKYYZsZZwgQIhQiEHLQilOIIWuzEjHf95tGz1c+/9Erx+TNDUoliMo4QsacjESZYJoBCDcTOrXtbLV0WNoXKBxzBDxYGI5RxkPi5E+eLM05AJkGbSqS3rc31d/diZX+fumXtOrQrhXPnzn5OM5lCrKAiBTDABHBWdw8fr8jjwMA5FJW2ywc6lAP+SRvTYRfu6e7du3VG9JRLLrnkchOlrwQAnj508vCzR06sff7oKZkiJqfj0DHVAm1Cza6qKzUehixIgMgqcCipCDsgqWBZrMxPvvsRWtnd8XbdclGFE6OVV1cN9N9+bGSErRN48nKeGW3IwvJpM/4waHiPhiI+FSYCB+fDI2I4JmilMOlA1bpRF86P4ujIuDx38FhaYKZlixd9V6wVlGawQlbagXYWLAARwxH8LIsTxFqho1DE6eo00qnpB85Uata66A9jm/5Jf2fxlV0i6jGiHBk4l1xyuSmMxx7s0bJrlzv2gUc/8s2jx1YeODdkEiYN1oBknbKhcH5Vo9nB8Z8x1y0AHGJSKLLCssW9qsyIKVwUE5GbFNkyBez9b09+whyZrOmaKsD6BlyfevIa2r/XPCp3zgiEHBgujMP79yPnzaITP2fiRIVZRW9gdBgeEScen8s5iAiiSBsKMy4WgHO+w4vrFWgROKLQgOCrLZqAUhShQEBXoaCX9PVh4+qV2LZ2JWR68geW93R+VEQU5UYkl1xyeWMbD37qqad4x44d5mxN/tfhsYkf+usvf8WeGJ9SdURQhSJS63nMhQIQexjDYHflTb1CAgsLFoJv6wrz52RQssbdt3oFPrD9jueWd5V+NItAZLeIbgfOTNTSP7t706Z/ePSr3zBU0Jp0BEu+duHtUGjtXYBpE/EDhP4tfHXf+UKK78xyISIJn+ApdVUDz16U8sYLgGHW/j1Dbxf5QUWOYwhcYyLThRuXOotEBGwthutTcraW4OD5EXduaMg+uOXWvzlWMX+fiP5y/34pbNpE9Xyb5pJLLm9E45HRYR+r1P/q+MT0Bz/+la/ZsxMVlUD7hiTrQOBGCy8FY3CZ950zAuEwQugBGf2/2gmUk3TNypWFC2Pjf76hu3xIh6hBBn1ebeTMWOUT65Yu/d5F3T2l0zUDwxQIvBmAg4gNF6cWEB8RCDrjJLlIuOUX2dfxMyjhB+yJrQgEWD8Jn31xRQRm9vDCUHDW+VpL48t7U6dYI1IRVQBUpuvq2f1HeGRiwjx0151/8eKZIdm0lHaJSJS3CeeSSy5vJDkiUiSi2pTIL1XS5J8NHj2+7OmXDpoz0xVdAYOiGGQBWAnD2iGTE5BxHTtgnrHCObuzwt+RCBx8VoeD116KY+oql93SrraOx0W48a7bidK9IvHS7vIuSuvP37Pl1jhSOoUDQByq8rIgOKzmcDzBQcGF+oRAAmGv81PqjqAchWKNwHGYG6GMVtf6QRYS6IihFcBkQWQBsgCFyCMU6CX7nwCsfJXdkYIRRiKMOhhjUPTymSH1xT17OGX1l4cuTHyQiNJdu3blU/C55JLLtzPaoOyxa9cutZaodmoq+VdTwH/84t69y3a/8II7Njaqx6yDZQXrvCFQyquujHGjWcO4CkKplulzUNPBL0SxrFjSzZ1tUdsTRG4G7tSTgBEROjo2tXPJ1PSnV7QX9KHJmjhElFoDEgtNNhSqNRr9VaHdK5itRruuY2l8CW5MNYYvFF4uaKbHMsspIdFFLfELh+K9wPn2tEB25ajlxYHDnaGQmRHOvrwT30EGgOIIKQmmRdPh0Zp88YUD5r3b7/qrkxXzwyvK+n/tFtE7iPLurFxyyeV1MRhoDovbWbNq9lRFfqnK+NVPf+Eb5rXTJ9X5Wp3rugjHkY8sBI26R6v7LkGfNusfV2hIhADSSJ0Fs8CZBJoANqm7ZdWaCPXaAd1W/J8iomYYkCeI3BP+6VOvnTp36P7bNm0Z/dZLblQcOTT7gjkbRg9DgdyoiHiwxYzMpAHoKPC4WrMvEmgQnsxIaQnB0UwOREstt4AIoGag4AggJxclzQgEOMy4eVlbm4AgHGNahF45OYS1y4bk1iVd33de5JPn9iGvheSSSy7XXXaL6EcA3rcPAPZlaaQEgGkxKGtHATs+Mr2FCvHvPn/kyOrnj560R4aG1YQBGd0OUbqZDcr6mkRCSkpaNGcWiSxwDgQMIec5PwygRdBdKMraxf0ci3umg2jfoEik57KGe/ZAb1qGHdN6/ONbVq3Y/s2jJ11dLItSgMtwrHxXloiFIW8+/dBJVswITIZZ2y6uzwD4XEUfuoowzTmAWJA4ASf16KuDg/VN3/uev59U09/ZujX+yu8PDkY/u317Xg/JJZdcrim62AkQdu4Edu7EXJkNESkC+MEj49XUWXv7qJFffu3MMIYmpnDi/AW8duq0DE1OqURFQKQhioIevIH0SU6gwWAhQClom8qaRf2qnfXomo62HwtF/fQiA0JEsnevEBGdPz1Z/6/f88Cdf3bs+Omkam2cag0rBGcFpH1jbtYdJa7JxdvATWxV8Av8rjMGX67gXs03mzLfCL8fXvRmzTBjrFaNBvfulfs2rv2QiHzvzp07k9aBnVxyySWXhcjjzc4pr0OeeAIVI/9HSeGRUxNVU01snErqXr4wtm5Rf/fbhyo1DI2OYf/gizI8OY2hyQqmrYMhIlfqgGiGNQlsmkDr4nXRg/PO9ImAmX0GRyyKClja0eZW9vaURURTMIR0iZycBtBxcHj6t184ceYHnn75QDRkrapbgbUEVgqGsyK3b/lSjsCNBrCW9BXND3wy7xeej5xwHn0uVxGiOSEwLMoKKCSTWNlWwA++/SEsbo+3LOvsfDk3ILnkksvVpqp2EBkRWXp8vLqTIv3Og0dPp9VaZXP/ksU0Ua2hlqZIrMVkrYrjp84kI5NTNFlLyEVFXQOjZgGrtafRcAJnEzAJFCnIQrqqriJDI9YFThGBtjWsKGv7/3nvu1V/TN+/pK34saytWM9zEQIgBTAC4EefPzM8fXqsj8cOn5aENBF5NF52GXG7nwJnKHCjhTaEDtc5yprXYl7F5xARjLGoEyO1DkNT0+7ombOyeOO6jwLY/OSTYMw7MplLLrnkMqfzrYjInBqd+umTVffhF4+dxZGhYZybnMDI1CTqL76aOgic+OFoEBGRihMncFyAkIIhhZR9S5A4gTUO5BhaK2hmJG6hammh2IVh7JsJKkndmkVL0BnTCx3lwjfCdxSEKONSN4MByJlq+m/uXr/2N46ePm9r06lCXIB1gAtVes3Kd0dZC8e+5dfBQ5WQhCo2MXAdKM/ntbC0wBpIYOkiZqTOQpFCzQkma6mq1NOwOk/mJyKXXHK5ItnVRLQwL58d/ulz1fTDX332BfvauQt8vppIXSlYEgJxxGAwNIikgXwLRRBmCDGMy4YRHAgEpRkKCiSAdbLglNSVvL71NRwpiLVgEfQU4/T+rbcW0krl99vaiqf3isRbfeEfl6OPFQBYWor+AIv6fvXu9aviiZcPuQmbslPaD/U5AQdMKwFDRAIZCWY472Hw/A0iBCIHEQZrhrMOUBEEQM0YJCYH6c0ll1wWFHkwEdmz08n9qVL//dm9+7fsP3nGnRwb55FUqBbF5OIIiUl9pgaAAjV4O4QD8KGDZ4GlMGDdqooDVNProUl9EsogBsx9t20qxMbsWbS4/6/3isRbfHYKlzUgRCS7d4seeAT1PuH3vO2OLR+fNq709f2HnXWWodjDlIgAYBA3+42FZPbXv+FGYeF/4sASMLUAWGLUUot6kuQnIpdccrkieTywp1ZEHjxxYeoLL5w4U/zqq4flwuQUWx0h1ZHXT9ZBEUE71+LxUxgruJSe8nVm57FFGpiB118/tkQgziCCw9KuDlo/MFBd1N720Q6ioVBAb1zuZRG2duwgswWwS0v0lKtNv/+hW9ebbetWULtYG9s6YOtgYhApWBeiEBcGAkU1p8NF5nzMm2IKMySOs2HDWc+p+VxCKLagBzy3byvjFpFCkljU6/kMYS655HJl8oE9exQRuXPjtf90ZHSs+JUX9qVjNUNpVESqYyREMAQIAyrgTDFJGL4OuH6ZTiOCY2roTSADmPWPgFSyYH26kNczAC1AWZzctmyxWtoey4ru8n8ITUUzlKO+khtERDYg1n7p5HjlHQ/dsv5L5KBfOnHCna/UOEUKKAaxx8diokCla+GgkIH4LiRn12qVW9nRWw1vg/aXfDi4MHvsIyQW/2gM2xDjOrDR55JLLt8BMjg4GC1atEgfH6v+9KnpyqYvv/BiOlpPtY1K4EjDCMGKATF7nCrxsEssFCCePDOrZMoscNzRrDGGBnxt43WyIH26sJqJIHIWS9ra7C2LF9c7SsUf3i2iMUdDkb7SGxWMSExEXzs9kbzz/fff+4nOto7yM/sPuBELToRhAxKkp6t1EMc+t8ehmP4GaoilsFgzhxx91wFRbkFyySWXS0twqtOayNrRBL/z1S99Vc6MT5IpxrDkEcGTMBRHRGiJH+BIYMGBu4Ob9Y4AYsgzFHuLp9xwlJvjJdf5WwHWIobU3//2RwqLSf7l0rbixwPQrFy1AQlGJBkUiZYRPX18JPnAw7dt/Ey5VCw+u/+wnBqfQk2YrChA+XhAaQ0rFrU0gVYRQA7KeQefMq4QphYr2JywVDMWquUetsyYzAxFqGXe0DVyi2ipObVCi1nrwCQQYY8r7ARaLMqxQnspzi1ILrnkcjlxIqKPj1T/5ctnz+P4WMVVoZUhDUcM6yQM5FHIU9lG4CAICOMEQCzYhyfwyB1ysVLHxU2szRTXPPpaWk2Q50eSEOEIwZcYwIDzfE2KHWJNiMm5h9au1itLdLS3UPzi4OBghHnGGfRC79h2ojRLZw1XkndsX7v887FI+ZuHjrqjYxPG6jiqOoeatYB1HiUyYAyT7wr2ql6aA4hN4ltq3LBGfjCDem9OJQaGRJpxp2Qm/IsPBR0gyq+SkICFGjeViUDMcM5TXGkYdGhGX3vJdBZLlfxs5JJLLpdxqEVEIqP0T752+hymQMqoCKkVOM5AZDM8PpmhnoK7DNVwbt0sBTZPdBB+34oVeGXJe2oMfQMOFCjAJYwzaEVQaRVFQDYtWWTvXjGQqPOn3t6+fv3xFi6SazcgLeksRUTPHDlypO+2lYt/5pa1K//zN/cf4q+9st8SnBJmiI4Ap1BWEUSMV+iZnSVPvSjiAgS7t8TUkpvLQA8RMLUyu0F0MUCYCx1VyPh/Mx5fkVCUAiya/dMqq9IrAiRFQYDeUowNK5bpsuD7AODRRx/N+3lzySWXSwmfGjo3eWFstGO6XgMVir5a8QZK1/u5POtBZ4Nzzs6C4cCkYcnDlmgCOsHuHXfcGS0q4QvLe7qOX46tVV/tRRGRffzxx3nt2rU1AP/lwlR96s6Vi9/V21H64S+/9LKcq1uZdpZSJ2TEGwfnBDaDPmEOpO+qyd2RRRfSDM8yMMaL0lmCGbkppmZRPGtxkxA5ipNGGAd4iHljHEgxiAWRpCghtQ/cfo8qEf66t7d0/lJWN5dccskl6MHpv/3WK2qsWoHlUOq+ioHpS3VQzReLzNCJl4pHyDvYQr4VTAhZ+R6CFM5aWOvQFyvz3fdu18vKxU8v74rfPzg4GPFlCPb0tdy8J554wgHA7t27dX974Y8A/NFQLa2tWNTzIy8eO1t4+eQZHDl3IYl0HBshpBBYZ33XAYVitZMG4om4JguIUAuGIs3M5WXUhjMA311rMTzUP4RA7P8iK19lZCtQEUgLxFRRJmvu23IrLevp+t+bFvc8+uSTT/Kjjz6aY2Dlkksu8yl8RUR2qJb+t68dOFKcsqkTHXOGwrFQI0J09a+/cvSrZhpNQs3FmBQRHDojMg9uuQVrF/d8qTZ07Pv3HJxQH//4x+3llKC+Hjdzx44dRkQiAswiop8UkV8sU/TRFT2dWyfu3NzzxWe+YcYqRiesUAUhgcAEO+DEdyeQQ+DzBQTWQ41k4+sthXDFHMzBbP4PBxeK5xRMiU+NcdMYiZ+aFwgiFpRIUFAity5eZt59z11FrlQ+S0TYu3fvJcO2XHLJJQ8+AKBarz1YtYYTm1qjIw9CyK8Hqalc4RWGVzvX+G9yBBt+HYGwuK0sW1YsMu+6+5aiTE9+dvmmTfW9IvET27dfNgOjr9vd9MV1P1tJNAzg4WmRt0wDH2y/965ffP7VEzg3NYUz4+Nu0jliFMgiCoVsBydZsd2P0TtnAr+v78zyHQsMJwKImeN2OhALWELBnriBYikcuh04sBRahwIM2o3F6q4O+v63PljU9fr/tay77b/t3r1bb926NR9FzyWXXC4rVjBZT2owmVIm4NuN351FJ60Dh1pHMMaAHaBCV1gEoF2z27SoX77/oe1FldT+7eL2zl8N0dUV6UB9nS+8cet27xbdRvQsgGerIq9uGFj83/cePG7PTU/poyOjODo6llZdEtUtkFjfUsZKgYhhnQWRgyINInijAQITQ2Z1M2T5P2JqcHwQAOdc6OASaGJoZohLQdZAQdDJ1mzs7TDvve8thQ6SfznQXvyNVpz7XHLJJZfL6jwGu5A+J1YgaLjQfbrAlNhVp7Na/1YCK2H2Ht45FyilwdaTbSBNUYCgJ2azfdM6veOeLWgH/m1XofR4mPe4YiI9faNu7I4dZERE7QNUieiPROSjZs0ArU4G/npjdelWG8f9z7z4sjl+bkgqLEiN0akYss4hdYCNInBobeOA8MtMSI1tWFeHbEgREGM9tLxQyO9lNRbnhxitgzZ1tBdidETF5D33bY0XF3DkliWd9xHR2O7du3PjkUsuuSxInPXNQc5JgPh+vcIPuuTvwpQEmBSYgVq1ilhrxEwoiKA/1u7eTWv1O7bd8nJM/FddRI/vFykAWFD2Rd/Qr+jrCDZ0NI1mtmW0Xr+rGMc/MRDf+U+p1IZzo2N45eBhnBsdxURlGpP1BJMQ58j6LirYMIdjALEQn80i55pdWwy/gL52QgBpYXICSRE5QWwturTm5d1d7qFtd8dL2qOP9RflKSIay8hf8uOQSy65LEyNa2hSUEIgOxN26dslrJSvFVsH6xwYQAkOKqmg6EhWtJfd9779QdUb8WeWav3eELkQEdUX+ln6dbnJRC5j99slonqIngfwz6oif6uBjjgtu6V3bv6wAS05feYsRqdrOFdNuWYc0jRBPU2QJCnqxgKaUavVMV2vpaIE1vniuQpT7B5YkVCMOOrq6KCYGR3FCP3lMjoYuOe2zdzX2faRvoj+AeCRNHPjkUsuuVyNFKOIO8vtaIvLqLkwa6bo23ItIgJrLVgpP//mPGEVkyBGmvYVFDYsWhK99fbb1NpF3X/bq/DooEg0+RTkarMv+vX6cll95DE/hMgANBF9seXL3wqgsEytlxFb61CkPl5LU6rX6khsinqaop4YqqV1Ic0rlixa1D5Vq8E4C2MtHPkOLuUI7aUSxkfH4ax7tauzncolbZb3daiJiYmfWt3bdvDJxx4bhoD27tsbbb3CYlEuueSSS4s+MwDQ2RZ/P6w90tneXhyeqAQmPwXAfbuuC9SCtBtFMUrK2W3rNkcPbFiDDisnbh3ofvjDH/7wqZ/92Z/1jU87rr7sr79NX9IBSEREAaCn/M/GWl4yBOC2+f6+IvL2EvAjZ6cik6apTq2FjiNAGOScW9nTztP93V9vL9Afz2utIURbc+ORSy65XL20Aee7SwXXFjFiOAAqoGtYNKbPmuNpQfdcO9M3NwapQ7NQaDIqFCOQM4CpoSQiS9sKuGPDWtWh5cO39HahE/j3RHQC1EhbXVPRRn87b37rrIXIzMmbJ5988qJs4r59j8qWLU9SmehLAL50uffftWuX2vfoo7LlyScJaEKTEJFc643LJZdccgEQL+3pjPo7Cu7EuLCzAgOBiG1ajZbCSIN5EGGoOUPHWKBF8bBNDgLnDZUEsMS0jhgpFpULuGVxPz105y0ok/yrdd3d/7FV114vHajfKKswx5eZd5AvRC5q376GaQG2bJn91OVdVbnkksuNkl0iipmrh8en/v6O++7760NnPmWmk7pmVYBQi2qlZszhB5ybkYiSq9PhjjwxVUMnkh+UVuKwvLsbd69aXn/HHetOFrT+cA/Rr/3vwVPlWzqn7Uc2bkyvJ0STvhkXLuvuyrdwLrnk8u2SRwF51H2IqygP6jq+efvq1XdceOVlVzXEHBU9pAlaW3szy8Ge8jvAnvAlbMi8GFlK4Dw6oscSDJ9WjiLZtHw53b127fSSKNoAAI8//jh/7/blNwRhXOfbIJdccsnlqhxZt3///sKmTXT89Hjykfc8cNc9r508lpycTmILbyQcJFBJiIdsEmkA/EmITi5VE5lvqNC1cBw58pSvzlgkiUEEoMieqiqkq25YRT8nTsoll1xyuUrZuHFjMjgo0dLO6E+kUvvb+27dJJ2anDIpGALHHkrJkWoofI+E63BtnVoMIYYLKtzBwSlCIsDZ4WGcGxlhEVkMNMkOcwOSSy655PLGikJk+3ZKiWh4TXfp763t7Sys6e6igqTCMB7kVSS09xI41ClYmujgV/GpgONQnJ9pHVJiOnLhghmztuvo8OifEJHd9ZLEuQHJJZdccnmDioiwiPCy7u6dD999O/WVIhvbFFHg4LBOGjMaSgTsZvKeZ6CHV8oLQuINiGRshwEv0LHGhBV+6ehJY8ulLVMi78PLsLtFbki5IjcgueSSSy7XHok4ALyiu/2J7mLhNx/ZdqcumSQpC1AkBeUI4kJNRAQkqcfpa2BoXWWeiQB2DOUrLGAh1FLhIxfGbIXiFaPT9dsfe4zs8gMHbgjGfG5Acskll1yuk+wW0cu6ez532/LFya0rlqqoXnWc1qCpJXKYU/kuMJdFBgTTINEjIbD4+RBhjYnEqGde2G+HK7VbRKTv1KlTdvasXW5Acskll1zeOFGIOQ9IX4k+k06Ovf/OdavSgXLBxWmKCD7L5IjCg0NdxLUwqV7pB7lgPAxIHFygsYAAJA5RHCMlrb+5/4CjQtuPnx9LVj3yyCPuySevv76nfNlzySWXXK6f7BJRjxHZ/edHDr10emTd5557QcYRUZUVLAgg34FF4nzkQQRi3ZgwvCwfCDlAkhC3KFiKfPThHNg5qDhCah0KtioPrlvh3rVlw76ti/rvvBHfNY9Acskll1yuozwKuMHBwai/rWfH8q72vav7O52yVafCsJ8TgTgBwBBmCKmFc6gLBfJuhVZ2dAosrBCBEUUnx6Z5qC53nKokbwuF/usaNOQGJJdccsnlOgoRSbFYpN4yHV/RVfiN99y/TXVomxbJQLGAwwgIkYJQDEfcYFS9IjZCIYAiADEIDCXk+UiIwSoCCyECQ3OECzVxx6cMxieq/yUU+q9rN1ZuQHLJJZdcrrNs2bIl3bt3bxxF0WfamL/21jvuKqh63SprwIqgdeRnQHwf7gKrIIRQ8mhSe5N/2MAD4kRgxaFSr/MrBw+liKI1Y9XkHwOwgyJRbkByySWXXN7AUUittkUWt7ef7e/s+uSmlSsqizq7gKQKss5DkDgHcQ7kHOBkxizI5WZCnMi8Dws/cwIiGGvo9Llz7kJluvvE8EgfEbmhAweum97PDUguueSSyw2Q7dspFRHuL9KvdDpKblm2hNsYApdCnIWIgyJAhWpGlsJqfcwnwgSh8Gh57kh8OUURSDFIMRInevCV16yNCu8aqcjqqeefN4HULzcgueSSSy5vYBERUT3t7T9x54Z1tKi9LEX2CLogglYEkMUlIXnninAy7Z2hmYTnohhgBQegblIIERArdej0WYdC6e0Ttfrtjz32mMV16sDNDUguueSSy40Vt7gDu3uK0f71iwekSCKKLEh7GHai6ztNIQxY52DFQSCwQqiRjp57aZ+Fdn8hIh2tZH65Ackll1xyeQMKEcm+ffsiIhpvL8SPf9db71ftSpICOTA5pGkdC55Cz95b5gZjFBGACYW44NuGmVF1wNmJKTUyPV2+6g/MDUguueSSy+srW7ZsSQdFos529TQq01966K47CiV2RmwKBkMsgRY8B9I0HrONCAUL0VqEr1mH0UoNZ0cn3TgQBVbX3IDkkksuubzRoxAAaCM63VMqfu6WVSum+9uKiJz1BuQqyhEUHiwzjYmETixq6erynVmM4YkpO5ak0fnx6SeJyO7efe0IvbkBySWXXHK5wbKdKBUR1V/Wv1K2yfRty5erThU5Db6qGgi7ZhU8MyaZIeEWBt2GoWGFuoCOnj1na9bdOpLI2x95BO5aI5HcgOSSSy65vD7iRIT7Otr/8cZly6ivVCJNDGa94KJEI/poMRwkviVYEYHJT6dzoyWYAcV8/Ow5kxgsS+v1HyUid+AaJ9NzA5JLLrnk8vqJ9BX0pzpidXxpZwe0S0VdRROWR/Oli4zKzNd4lF4HhiWBIYVpAzp8+pyM19NxEeFk37UV1HMDkksuueTyOggRyVOAAlAvx9HP3r15PZXJpNrVG6SCAoJjhij/cEQN0+BI4Nj5YUEgAMHTRTiM8v+y999xclzXnSj+Pefequ6ePJgZRCIwAAwAMySREiUBVLAl50A4yOuc1n5er9f2vvWz3xLY3d+GZ+/67XNYJ9le21pJgO21JVmBCgAlMQOMGIIEiJwxOXSqqnvO749b1dMDzIAYYBAI1uGnOYOemZ6eqnvv98TvN3se7LXYyUDYoqYWVRPqYJTQoYHBKhHJkSNfuKQe4hxAcsstt9yukG1IgaSvs7P9hoW96G4pwoqndicCKFUsnMZzlYlGobntii54FFDVC1kpESLRYP/Ro663r++HRlXf8ZGPfCTeuvXi6yA5gOSWW265XbkoJNmpGnQafLZWqX583S03WXb1hMlrg0gacGQdVKRNw+ZZgVwxI2/W+R6skrX38sDIqKMwuKUyEbcQkYyM7LpoHMgBJLfccsvtCloHwERU62sr2tVLl3Ars1gRMDyIEODHyZWnRRmNjqq5gpbCEzaqAGzgmM2effullkTfparFn/3Z+y96Kj0HkNxyyy23K2irgVhVudRS+P0W0jOrFvVajutqyUvcCvzsBtIIJAOB5pmPlGz3wh4MMNT/vGE4w2bv0WNsSi2/AiAkIrlYoakcQHLLLbfcrqARkWwDqItoZ0doXljRs4CtiPo001R5HDolVDgfbFm+5ZcQKWGsVseeQ4eTU1G0/FJeMweQ3HLLLbcrbI8AslXVrOrpemRxZ4cs7uxgSmLAJb72QQRpEpvSJhjQ8xzbs9VARBxIBUqEhBjjsZPxemyTGP+gqrTtIrEgB5Dccsstt6tgm4jcBFBctrCHF3a0o0AAE4GJAQUM0RR4ENIKSRaV0BweADPAzAARHBiVRDFYrmBoYrKSUa3kAJJbbrnl9hYwIlJVNe3AMAl+au0tN4PEJSzOd1ulNO/NfFYCrzYo5+m2mjUyET8ZYhRQYtQEfPDk6SQstdx2ulzfsonooqRubX4rc5urNRXcaBtA2DYVlz9yVsR9Kd5Nbrldz7Zjxw7auHFjcnJCDy7qslog1nHnoEYANeA00lBSSOrtN2uhX+jOUgCJCqxyujMthGJM1Os6GcVhK8wyACheRKklB5DcLhQ0zI4doI0bKWkChTddwtvVM35uJEryq5hbbk22YQMAoKMNbdTWQm2lEoYrFSRQEBiqBDBSwdu0wZd9WoqEZjztZ4tCiBlEDBHy+SxY1JIIw+Mj6GhrqQIA+vvn/CfkAJLb+UAj6O8HvYp+EFGUPQegdwKIJyeqv9jdUtg0UK7EiROzoKONa5F71ZWCf77Ur60KEY3nQJJbbufaRsDt3LkzaAG2Hzoz9merV9zwk8de3xsbpUDhVQWJszqGprMhF9eRxdaAieGcA4HgiFAXweDEJJa1tbSqaqG/v3/O2YIcQHI7xx5V5c0AEVGcPTeh+vBkHS39x4d+wRTDjxw6OSiVRLjmHGIAxloUwlEETHeUVL9/cmEvWgwOjdX0l1oK4IDoMxmQ5CCSW24AiLRDlYlo8vh4pX7T0j7+xu7+WBhIGCmjVVZIJy97nkYYc0sMExwIEN/dBXYgZsSxCV5443D03rvv+Ik68E/r1q37O1W1NIf9mQNIbs0RB/t1TbIFwGBN/+1kJAsOnzwprxw48St1Nti9bz+ODg6hpuByPdG6EwUZkGGEYQCjQq2GaUGpgFVLFq6646YVn+3VEoZV/4yAz3cT/e/0dxkAktdIcns724tAsnXrVlMq2q3VifHv7O3sXnqqrmKIOHIJrAmauq4A0ovbLkoZk5bn0SL4YnoERTlycAVzUS+cA0huWVE8yNJUw6r/LAB+Ze9A5d6RaoRjYxPYvXevnh4fSyJjjFrLsRKEDDFbImKQMiqRg4rDoDicqNSwf2xCv7F3X7KorUXet/7un25V+dFBp/2tjE1E9Eb6u4PmSCe33N5OtonIbd++3S4Iw6//7xdeOdbd0b789KkRx8aCmBvEioDCY4de7B5v1Ec86y8AJUR1h4nJMiZd4aJeNweQ3LJOqaimescI8OChM+N/9sbJM3jx4PFksFzWWhIhFtg4bAlgQ0QicMxgDgDyxT5VAZPn2gETnBJqEGJJgrGJGo49/nR844LOcDxK7u0kflxVfwzA00Q0uVM1WJ+DSG5vbyfOfP3AsbA4MAZ1MSAhjGEophQGqWky/aJ/D6anv6I4wcj4BPrEM/LuyAEkt7ksWiJyqto5DvybV08O/cQ42UWPffNpOTYyhjJb64xJC3cGMBZKBko6NfAEA4VAFCD1o07OAUQWZANQUEAdDlFSC3afGtKDJ07rTT09SzuXLPlyECdfOzk5+ZUlRP8pvxu5vc2dOPfy6WHX096OUE+ikkQgGzbq5/57pv3ELHtaZnp1X/sgAqtCyaewiBhR4jBZq+MM3FgegeQ250WrquHxSv1rZTL3Pfb8K9h7ciCpkbWxLSIGg4LAez5pR0gSJ54TmhgCB4LzCxQKk65wkxX+0ljZiSIRgqOAhJleHxnHH/zd5+N33Hrjwx+8b93Dw3XtWVCgX1NVymsiub3tLG3n7Wpra1/U2YmCZUzEsReDshaeG2umWGIu3iI1hR8+lFEQHCE4evykrn/Xfb+vqu8GMDSXfZgDyNsz8qBdgF1Wqy07XXefOjo+cd9nn3i2dnS0UoiCoq0LgdiCRKGRa2gUiIjvQ+cUNtL8rGfnIagyWAFNF6lKAoliqCpsuh4TY1GFoBbHwY7+15PRsclk08MP/Oq4KkZGRv69qpYp79I6372zF3xkELn8il37NpCiQSkIniow3xYwKDSExBrEIk1gISnZO53PKZwxAvH8WdJ4JQLSmRJDwxMTCrarK0Ch1U/IX3CiLKcyeRvaU0ePFtcTxaMT5R8+E8Xv+syTz1WPjFeK4wKqwyCBQSIAK4PTMSbxJxLEkNdapun5WFKFwH/Nf6+npmYkYCQgdalQDpDAIrEhyrD2jcHR4t9+fVdcBX611N29gIiS7Rd+SF63tnXrVrN161YzwwGRXOCjAR5bVc3F0nXndvltU3qv+kL6KY3qUWtgGYkDRJqw4kIjjpm5sPxEO50TlcQCxA4YGRmXykVU6PMI5G1macG6uvfMyL2DtfinHvv648nxsXJxQhnOhjDgtE2DoAZQMJQAImmsY20s1FRjIP2nAHCUKqelqsw+3yXpZ15Wk4QAZcRgnKrWER09blueDt07blrxcYV+4O0egWzfvt1u3LgxyaJFAA2OotPV+O/rIu21el0jEUoSl+oEGRSMRcDiFi/oMLVa9FRPMfy3AAwRVdPXyjveru3osuvF44OF1iAAoQoRB5igoXB+LlDM+BozxglTIrna6MCSlKUxEkEtiRmVub/nHEDeZqkrIooPD02sHahUv/HCvsOtR0YnEQclEAgMnpK/ZIY08e5A2S9iUtiM4VMIIA8iCkCM+shDNBW+ISgxhPxrQX27LyuBU5oGIWAkqdMLBw5j5dIlG49W4q9NlvSHnwMGNgDu7VQTyVKL64niwXL0QBwEenC0/rvKuOvY6UEZLVeYC2FrJYkxWa+iFidInEAVMGxgjEGrNeg5XUJLYN/XVWr9P7pKpQlV/R4A/UQ0sVs1fBVwm/L01rV28wlAvSUsvLJwQfed+0YnZkglKeZHGaQp1GADp4R64i4GP3IAedukRFTNZkDPRNF7x2rJP7x08EjrSwcOu7oNTSQ+7STqQEQwlkEs6ZqeTimtoMbqU0xrEpn6jNL9QIDCeGhSgkLT6ANAqlEAQ4AJMFyPzWPPPFe98bs/smF4ovozGzta/t3u3RoCiN4OwOGzUyQA4pPV+k+4QvDnJ4aH8dqh0zgxWMboxBjGqlWUo8jFBDjydahEABIPIERAwAoLRYmJ+9paW1f09rR+8IF7n0om6zuOjUWfvYHovzU5E3nDwrWyP73MbfWlM5M/fuOqm3Y9c/RkAqXgnGOfPNHirAmsWWogzf8xKdIGYagSYieIogiq5TyFldvMdg9gHwHckUQ3DVTj7mdeP1CfhCk4GIBMepAJiP36dC6BSUsRPkWVDjI11T40TVelWAGWKZCZyrcSSD0NAylBU7U1JYA4HW4yFnXncHJk0jzZv0/7rFZVlXedOGGvdwBRT2UhAPRkOXpXbIN///y+fR/ad+aEO3jqlIzXQxtJQHWXwDGgFJgYCmYDsAGpPxRcekMqiEGsKAAYHa/gdDXC6ycHkrU3rtiwZvniDadVP2KATxDRXz6pWnoQiPJi+9W3R9KPC9pbuybjGKXAYjxSkOpUzEF0kYMgimaSbEpFRZQUSaKInaASO3CN5lwTzwHk7ZEaMURUH67X744Q/vhjz3wzGhcUpNACB4uIAGX10YAKRABlm9bwmrXQZufgyZ5mPfuZqbDbdxJq40VUyddQRAEKIEUOn927D/etWPLvDpWrv7x+2bIb3g7gcezYsZ6OZcvWvrD/9BcPjE+Unn71NRmPIhMhMALjwTgseNBVgqVzrmx6XQnMBky+W8fBYjRRjLrInuh/zb148JB79x23fvCuFcs+eHiwipVEfwl47rMtjSJXblfTWjV2C9tDdBWAwWodoPT+U1pVZD+XxZjL7VIwEp9mTguWRAJWhWWgJqSjsVAS0OcA3HtOYiEHkLevUeOs0vDAwOTPvTZ4snVgYtI5G/oeqTQizugSplYOpaOv83JUTvt8Kv/KKZb4mZKqAqNRgmOjE8VTY2NLRpPkBzuN+XRTeue6sUc975gePz7eSz3tX3zlxNj9T+57Q984M+TGqhHHzBA2gDHIuIt8A4Nm/0qv3VnXVvwhoZq2WRMAskgMzKlqzXz1hZfc4cOHzT03rvqLAdVFqOArfUS7sqHSfMdcXbMWKBKhaBgWmk5Z+bvs0mie5rwps2aWbJeblFPL73dRQj1OUIuSLgDYnEcguTV5ubQNoEeAliQI//nO/lcxXq8btUUkSeL7w9WfOAQFpVGHkn9upqU6c571ot4chDxQOSIkiYM4wf7Tp5PbBvvs0vaO3+jqaP1UOvtw3QDI1q1bzSOAjoyMdJyG2753z8l133j55bgiJihHzigzCtZCmRGD4HTG+zrb/U7jkSnQAQRgwKlDFMWmduYUTk+Mx7ZnwX++bXHHwKTqt/YDu7eqIi+uX2WHj4iKxRIKYYi0ec7f68ae0/Pe/9lqIM0/S1lBEwyQQFRQqdZQq9Xm3P2Yz4Fc7wAC8CYid3S8um3/qdPJmUpVIvL0zrEkqd6ApyEhUbBmHVRXBNzgnIMTARQQMGIYjMcJ7z1+WgfK1fKE6qJdmKaC+Ja2vXv3FjZt2uROjk/+x9Gw/eCuA0fXfWnXC27IcTBBBi4IYcIQZAzA2hSvzeWG+Dkdx1MpCyUGggK0pRWTQRFH61Hw6e3fiJ7cc6hvYKL2jbXYnGwCJJ8XuWrA4VR3Bm3WPjEwNPRfV61cFahqzGnNEGhOD1/shqMZn1JVRHGMejT3cmMOINd39MEAdCyK3l12bt2+k6e57EAJW58RNQyQwpCACTCkIILnuUr5c2Z6zJcx+RpI5jWDGUQWykU+cGowUlt68MzAxE+vJ4oPAYXr4X584hOfiN84eXLhqMPGx1/e3f3U63ujqi2YiENEynBgRALUXIJqommvfrMXOeVpzvYQmmpsyH5WHBAJEIMQEaOijJHYhU/v2e9eP3mm5bWBf/njOtMvyu2KWX///UREcWjteFtLGwxRGnzQjJHGXPZm8wQ6NYGRpqG9E+dpiuaacstv2/Vr+4BgDVH9TDn6aQlKi/edOB1XQUEkCjEEG1hILCCjTZ5EOnJ02Y8RRcABVAWxJj7LIgQihiJANdHgyed3J9+/8f4fqqp+qkS0f+/evYXt4+Ny/wX/jvuB+6f9CwCSq9G+mnr2ZvPmzaXDE5Wv9B89cec3X33VjQqHhiwAC4JC0rdGbGCshcYOKnPI3jGQTuz4JFbaKZeogypBEgWxhbWeSO/AwBnqPVrSzuIt/4GI/hzzVPXK7SJsrf9QKpRMaGvg2fz7Rm3ywm9V5lCQ0Fm7kNKZL7qoPZ8DyHVsUX+/qir3nxoee+3MkI5UqtBCEQyFgOFEwGnUkXX0SFOHz9zyrBccqk+lWZwPzw37afeQGVCGtRYC4n2nB9yZsq4tdeHdqjpJRKfn47ps3b07xKsA7ph67o6z9/LatdgByHyqJxJR/MbxoXeejKI7v/LMrmRCyVJYRJw4X/RmgjJBjafEb3iWTLP4kzOnBZUELFOHTwICWwsm3/FGIoAIlBQxE/cfPZGsXrq08/Bk/Q86WsPf3A+U30EU50hydYzBaC0U04wANdJXlNEEIdP20DnuR5o1OkmcQ+TyCCS3Jjty5AitW7dOHt97qFJxQpFODfhxFrsCUDUgkrRNNI0+rkQNJB04VMr4UBSsPt2SOMUEa/CFp59NPnT/vX/Vye7kS4dP/IYSmdCyMyZAEIQIw8DXUZzAmOkeW2AMWoth+jmk5FO2f50JZ12IPfroo7x582bdvHkzbd68WWcAhTe9UlkqcVz1/UfOlP9p5+59yYTARGCoeI6xbJ7GK8f5f3Ci0Ln2DtAU0QwpGkSYU3XYqe4bhYDCIupQu+v1ffLA7at+wZVr/7i+rfRYrtFy9cxaILAWlg3UKXzftviGl3nLDExtcgUgohAVqCptzgEkN/WT5/Gk6r1Hx6rf+/jeZxyYjGgzn6fv1hGobw/Muq40I0Oct/cy4/MubRXWtAMMShA4gAwoDFBnh0MjI/bvdjyuy7u7lixb2PeXIjGCwCIMQgRhCGss2Hj+Lu+JUSOiCtigVEu8502M9lKAPW/s/9F/emnPiYINmZkksBahNTCBRYEMOlpCWMAt7mo345F7vLtg/2zLli0AoOnHabZd1W5oxsQZupj27UOwZg3VDw2P/usTk3Hr3pOn44oQCXvSysCyp3xhgqTkYiSSTu9TE4fqhWOIp51JI70M41JiV08x49s3jQ2QOIdjg6P2i998QT6w7vb/a1z1hXZgMJ9Wv0oAwhYF4xCwBYk0ND4oizyaovjzRRazRa2UeYhphKPinQlxTolIH51DI0UOINep7QBoC5H717He1NpRum1gZCQGNGjoWVKatCLTIEhU8jxYaJC3Xd4eC/+bOKV6c+mwlELV+RZiVcRRgvFqhU6NjukzBw7HTvyiZzZgZjBnwlYAUqGc7KMhQmi9nkn6lPb1dD8chgEgZRhj0AAQaxEyobNgEBqDY9UY1XL5R765/9hvtoaFZPXibjtWk//a3Rb8Y8nvmwRe0/1489+0e/fuEABqa9fqeqJYVQMA8Zmx2reXmd/z1O6notHYhTEHIGMBp/4esE2HAR1IBQaStlFzgyngQkCZUvqZLG4RSrvq0Fw89V1ZRAxxBFJGVZX3Hj+uD9217v3tQJ3mSOud23wCCGDZgCkViKKpVntklECXEHGgwa/NWQzC45PlpK9v0arhav13FhD92oVGoDmAXOdWB+rD41VRY6BIUr/fgBWQrIW3icHAOzfSSHvMS7BMM8vhaBYxeF6ThidFBKgoEieIAURkUTMgAw7ZmIa+s4jCtyll0UdaOqYm0rnEeZhKv+9I+USiKiqJ8wcqqd+f4rUVQ0MoMlOhEGp7qSXo6WhbVTCM3Sfa0FIMf6+7teX3Otra0N5SgqvXZf9w8s8KjGRZp6EqcKqF6PHsb9yqarb1gzatIzk0XPme106c6jw1MZHUmCDGQphTvzIEkclI80HkoBJDNQGoCMDMLeLD9CYIk7VmY6pQSmr9dVeBYQMJQowmCV47ctiVli35LlX9m3z3XB0T8QJuEG0SMJ/X/EQDULJKinNO2dhAiJYAQPECk2U5gFzv5hLPn8bkVBUqCiLPmgvVdNbAGzf5J9Ar047ToKpO0yogQJ2fC7FsoYYgpIjFc3GZpsytZDTABDDz1L4gAqmHyiQrNLL3tkjIMgGmSFNDdkrpQBVQU4MaAE4UA+M1PTReBqcMxQZAwRoUwxAtpSI6CgW+e9WNn2gPGVXqRmVs0L1y8uSfL1242JBzBxcQ/QcAbkj1L8+U9cee7H9VKs5ZRwxlRqLqSRDZq64Y9V3/oj4iUwjmeheUaKquBA8cDE0nj7lBkElkfau2+hRfogZj9boO1+omEv1/ieivs2n5fBNdYUsEmiQQ8eSmTrUB/tNTWBez34BmNgglXycT8vx3OkfuuRxArnczfr5DkxhMxnNcpWih5Iu0RNM5rLIyLF3GBAZh6mBrVGWmNatTo6jvqea9x+TSCWvNslZp8Vkyn4qaAnYCWKcP4mVAkmQ5HsqaJQ1ADEqBKCEFqRdFoSzhpooJBajmQPUKrE7gtePHoxZDVAoLurCzI7x55cqfOV4+A6vA5189/SOFlgK9fKa2Zmd/vxuMxJQFYGMhIBhKOY0kmsI+VTAxiIoe3MnM6Qjn9I8XUOYfQJSz2C4Fad9BIQDYKpwqxBHYlnDkzBiOd08MD6t2/vfNmIBqFtLldoWMiJ1HfAdmA8eBXx/EYEpVQOnsiOLCY48GvxGnwCQCJQPnObnntOtzALneAxD4Dgt/YvJUl092+qadTzOlQPgyHxt0AW3CqlM5fDR5TRf2uc7gfZ3jsntATbsHqImrXtE8jWdSCdDGG/NDeSxhVRyoHuPMmWF9/cxYEoIRWmt6e3pvDUoFDE2Ou4nKpBmp1OFM6AWA1RPdIwOnpndLymjkpy/yHpDodAKL5hPHh2IN73Mqq254cHQ8bu3sukVj/P6WLfTPdm/WcN3bgFL/WrAjjRwuulrbWkng0ph7KjoHpfroOrf6ZPPal6a90axZeDFLLQeQtwOCaKaJjHnRpLkc8yHXuqlqoyjUPOFNQcGnnJwgUaWa08CKQCpVnK4cFTIEMBsxBEkJLLOumgvzRumy3KuzHQZiIFZBLU4wPjGJaoH9m+zPt9CVskkgUVWuAJ86eez0d3a0d6waHK+K9ygIMynwXLizduEAMxfLqUyu+wyWhYGBNW/HW03npfy4WJqWZnWFWAgJDJwJkJgAzgSoBwHQ2gIpFTk2AdeJESsjIZ63gsLs7/8ijwLyg6WVJMJ4eRL1ej4CcqVtE5HbAXAr0bNDo2OH21pbjcj81aDoLEBhxSVXuHIAud4BxEALxkopKGC+ppAuN0fWNQlF5zmws0YZIUJMiro61MQhUoVjStOGgDq9LIB2PoAD0bR/61nfA5VUSIyhDETOoRrX4Tgve1zFaNeUioXwcu2p+axo5QByndqG9GPBIuxsN2wb2hu5Xfjx++YPiWPfveJ7LyEqcCpIVOAgvrrAno6E+fKDrKYddud7SPPnqbwwOB0uhCIRuSLvNbdZnRVHYCW+9o/nHECuX3M7d+4MCsBXB05NfHLV0mUWkCRreVUAouLbX99C3v9cD/jL/t4spSMsvj3aGkIhMDCGwJYAAwirV3zkN+GwmuFxKdfsfNFTszvKzBARuBRIEpegFmd187wIcjUiEGIiEXcxPzvjg2gaPfPU+hIfPhMRDBtlPyCbA0juxZAWi/cTEY0ZwfEbli6hIAyViFLqkIbO3bW4gS7p8LxSJil3FVJg83oqXqOcs/RW+nUl8uJZV+Lez+UxQ1OFH9LMFW6vZgRSq9fq882srzrzK/p1QCgVS0RKPUBTR1gOIG9jW+uJ/No6S0Hvgm6EhaJn9BTxdCBpUXc2r2W+veK5et3Z51cWUGY+alVneKCJmlAYJAwSAjn/YCGQTH0/hC77NfWcZjM8ZOZH1lzmBw6p8Reb/Gi4KpHHDkAmYv1AT1fX6onJCcc0c7/uXNdR5jRm3YSk08SltaVYNOPj40PG8p+rKk1eYCSSr5Lr1Lar2hpgiUictTYC/IDaWWclXZsb6U0/vwrv6pwHpRom7ACW9BCWpu4WbXpOcFVrUDrLf40/LR3qNEpg8FsitXm92RcAu4VIVOSjXR2dKyYmJhJmMy9bNBtSpab1QIKsgUJbWlt5olwe7AyCz24G6EKljfM5kOvTk2HyOhbJiOqvjVTrP/fMK3sSUReoTqWuVBQwWbrl3BV3ucHlvApqqtdUZ9eMqnDNH8l7Y9R87ejs6GB2oa7LDY6zXkslz/jaTLpIdB0p0L91bEUK5VEcj42NjqmK0KyaUrPcz9nWkao2if7oOdODTIRCGNrtqnbHHO5+7mZcP6BBqsqPevCQgWr14VHV/3JqdPy3v/LibvvqoYO2GkXe4zCeb0lUrmn90uYU1rXLyJSGGVlXE091OUnTo/F919y71wa9RVYTafZUc7uC1t9Y9yYRocQls6yZi531yeSjp/aXwlPnsOdj07kKqOURyHUCHqlug6pq8DNV3TicRP944NDJ1ide3B2fqcbBSMQQw77wmzLWGuU0D66zLFGe83E0L38PT+VzG9w9KmDlWTfP7Iy/0wWWpqIBmtGLcnM85Jsv3dluW/NL6Zvs/csRbV3IaxITRBxUFawxAifoKBbVmvlTYsxtbibMfoZIFQLv6GUVqoxhP7u3ehbX2+w7kxpNH54fjkAwUFK4pI4CA+2lwpzfaw4gb3Hb6fUmkt26O1yLtXe9ePLM3xwZGrt5/+khu/voyagMDhMKoUEJTt00iKDzsSLMA+XJHByjab+WMyW9JjIoauSAGohynldI/76mVl46+/soFdGaxuCoF0XTcqGQcwUv6ZxAJoGCSREEBkUHdHd0UCGwvhsnDPNg5ApbJIJYHRxpqiiZsinrua24Zzsy5/MZzt4xvlHQ87JZAxRMkAPI2ynq2AxQJvpyMtJPvxbXv/srL72KN84MYCwRjcmGwhZKgHPxOYVRT6F39c4HOvfMTztFpiKGJvG0VPpWZzsJp5/Qmm28qR/J9p8P1dIW27N24NuJ50uh/voaAyQxDET7ujuZnBsrhMVPAUofWY08ErnCOawkSZAkyRR/3eXcgKqwTAiMwcX0TeQA8tYED5sWyfVMRX9rzCXfuuuNI+/5yq5dyalK3UqpBXULEmWAU85XnjlVpdA5F+TmK4Wlsz2R0bmfHTRgdpGrGSN5pWlPTcn1IhWwOhfN6HxFyDeNny7o3l3W9NRcXl9T1UlrDCiqw8SxrrhpETqKhVMLW+yn0nqay3fclXUM95wZNtU48u5d6hR5Cvf5jWE1lT62TF6V8yL48nIAeestMCai5PUTg7eXOjq+f1zcv3v8xZfx9J7XkzFlq6V21ISmKLwl1TcXhZ2ji3G5ve4GnXgWnTcDCKZPPWWRSPOmas4L0QwRSHPaqgFG1KQbok3q8NnvZ50xyJn9wMY1dU3n8vo+py6wAFqNxeJCQdffeqvpa2v9flU1AGRLvuWumB05coTWrVunT75xZDwWQJhUieZM3X6+/Xb22iZVBMwoWAvLnADAZgAXet9zAHkLRh6DsX7YGXzppf0n8NQrr+jR4RGpBKFNYKHKgCgoayolSfv6CXPvzbx8XUOefHCqrfWC1LebNKeav7+ZhLZZUMpvkNkZainTQ2x8WWCMmRFAZp/Mnus1utypsLm9H1IBKlW0Gus+9OCDZlFHafviFhxErkR4xSOPbUBSVl12YrKy4fnn94gq2XPXi17UOpIZopfG0CgBATEKhvvyCOQ6tK1bt5oHHnggJKLqqZp+51iEv31iT3/8zVdeparCRsYasQHUERLnYI2FKEEFgLJv0yPAncWtMxdvtTk1Mlcveta6QhNdFTXlmQylQxU69fOUooNr/JxCGmPUDDaMqbHqNFrxFLjTI5Cz0jea4ioRZc1eVzwSuEIH1HQISzsoAhG0ESUP3nG7ubG3Z/vSFv42APX0b8hB5MoZbyJyVdU7ettaPnJyYCA2QRgoeEbBp7P31NR60/M4Cw3dy3TmRyBJDGuYWgsBmOUX5uqF5ADyFvBM0jx09dBY7dtPT9b+9hsv7TavHD9OQ7AEY6AAnBOoEgwzVBMAXmvb65sSnMo5edSrPaxHMpsfJSDXlJ4CYDRtQ2QPjKwpiWGTRnTWb+VJ4pBqv8tZG8x/tM2qh9nvTEHq7XJqEghGHJZ1deq9t95SbWd8mYiqu1XDdUS5CuFVsGqM+qly5OrikIiCzPyuR25qKsk6sQrGoLUQgkulz+cRyHVk29OU1bEzY2t6+jo2fnPPwT/adeA49pw4o5NsKCkUvSetgCJJUzwpzUY6ECbEEGYo6CIkammOz1/6UvdRgO99N6n4M6UyvAoDzWR5UyAk9kDoZGrSNgtEOG1P9ReDADKNqXtRrwfv3zY3ohwzZ0C98tdoflJkHmgLxsidq28OWkgGFnUU/tMfqwY5eFw9SwCqxZGpRYkkotBmJhOSaXW7OXtrylBMl7G1BJQCg1IYwFbRDWAyB5DrwHbu1GA9UayqN40Bj70yUF752Iv97lQl5rotkGMLJ1MeO9giI2BS0RQsFKoCRdJoWW1y2OclHXIph2NzG23zojbMIEzplzRSWKBp0+kEhYinIw+smT65TvCEgZoqgqqvdXAjveUvREYfmGkv6JxZaOfWDTXXaz/XtuIL7cIiIjgRlEpF6mxtQakY/pKq2s1eBDm3q2T1Oky5HkNAIGtTrfp0XTc6BS/WtziXS0dVYJhRCkMUS3O/9zmAXJtpKyaieN++Y8sPj8dP7R8aWfhPz+6sH52oFVBsAdhCIgGxST1xBomPT72HMdXBxI2DXc/bsjundThPbb/cdAZTOqRB6SEuIo0Qm9LquUECEm3UK7LohNRBncveRINh2MADRsZU6tLoBgRYw/7zdJRQsulcY+Z4r+Z2jS53BDKXe0MA4iTSRGNSin+YKPz7J49oaQtQzXfhlbVt6cfBsdHhyWoVkQjIWKjMf9tFczKXVBFai2IQJC0XsThzALlG01ZnzoytqRdav7bzwKGFO159PRkWFOpB0R9y4gBWCAis3KDhZvFedqySDon5NJAVvy5iuszT0ETnnKjTZjdoygPPetAZaeFaBSQKiCgRwOzZgwNisLHKAAokKJLCGIa1FtZYGGsaTQKiTdEFgFgcakkCpwonAif+o6ogcY6EAKcOToDEOSgziaZvMm0L1hTcsuvm/91MhD1zIEJnfelaq6toKiIUxwkdPn5cVvf2bBxWvXMB0SuPqvJmQPMi+pWzfk9DZPeeGv/egYEBVGt1Fls6i2ThUnbuzD9rjYUhwuLeDgvAzPVVcwC5ptJWO4P1RPFoVW8pA4892b9v2fbde5LhWG0clAD2B56yeiU8J9MOJ0kBhDOKvLQs4Ih8PUCnyPMaBzl02lDdNP6mBkOrryM0xjOYIc7XHfx0u08ROYnBqeKhEOAgniYhsGAiuCSBSyIfTTALOycBBNYwAmNRCAx1trSblmIB7cUCCmzQViqivbWVCjZARyFAa2BBRmGsgbUMywYEAimDNf3L0wgllgTlJIIq4EQRiyBxgkQcxisVVKo1TFYrKFdrqNZqGBwvu+E40mrsEKuCbGjBDNfgVfGgwuRTXoYYMFnNJmk0JTARnFPfvk8GThVEfmDPd8I1wbiezQWg0+ZhdJZzY9axxgtOefn3WlNDLx45pS3F9gU3Lej80lBNH4tw6heJlpTTSDjn5b0CtoVINqu2tna0/99HBoaRwBgVRWAULuWvUyWAXRq985wiYjjyM05GwY4hmTNFLrlx+VI7MV7+/e6O1uGtqmYuw6M5gFw7aStDRPGBE8Mrz0xOPvXKiTO9j7/6moyosVFgIWr8pmfxDK9QBJia7Tj7oGk+LoQ8dQdhirLb1x+kcRqdPT9xNpikpWdPW04eqLyjziAycA4gNiDyGuAqDqwCYxVWInh1VxVrOAmYsKCjPVy5eBG3WEZLMUR7SxtaCgEqY6PH24oFtIdFFAOTLFnQaqtV9y9agsJLxSK4MKdhFoMaCs1/A9cAiRPc2WHx+ycnaq5aj0wlqqJcrSFsbV82UIkwODGJwfFxHBkYiMr1BJV6RAoEmsZMTgGIQBrkdl7vXBupNc/Ga9h4QNNUPx1T0cvU9W4aYKFzx+mVLt+kiQKIyWAkAX9jzz4dXrJoSW/vwh/rri24defO4x8gokoOIlfUzNEzZ6oTsSs5GLAxYHUQmJQTK3X5SACdY7Ag7MEnfY2MBY5UZHFPN5K49o9EbZXtqnPChBxArh3wcPuPja2h1sKOlw4e7H3s+ZeT4UitFNrgG3AdQOJZU6VJb+ICTxdNQSRDBtYMRBRE0jSvbZrAw39dUjnWjEsqduLFlGCyIgXIpBGQ8d9TYNKQGCUDlAy03VhdtbDH3LJsabhiUR+GzgyMGzKPtRZDtta4jtY2spYn+pYt+MkrcMn3A/iHs58cdvrxlQk6h0fGZbSrrfN73nXfh0+PjmN4soxX9+5zE1GM0XIFk3HCNRE4tkgQQJTIEXvmVBHESQIDT5lv2JPVsTqQujSqoAYXl5KkEynTi6VZ+7HqZZ5ch2/xLouj/mPHZXRkJPqu9z34wJr7lz42PKzftnnz5okcRK6MEdHoF15+w5arNSQqsMxQJ9Oo9i/6jOHUExEBYEBpQ0mRGaEhLZVKXapKO/IU1lsTPFR1zZDgy4+/vGfJ9t2vJoNObGRsmtJI5exU/I0XzySrPMeBvjSvz4ppTLxT2nRTNQzSpgMt+3raBthMM6KSeIlMKDiJXBCrFgxjYVurXdrdjb62Fqxa2Eu33dCH0eGxnYb0T1a3BuHqG5e+QERPnt+B1kZYvnnz5vT5zU0PNJ7aDOguwN4PuIs57B599FFeYOinmp+rqv58UAqlJ6AF7/zW9/2n4YkahiYmceT0AAbGxjBWjXFmoo7hiUpSjROQNZYMg20AYW50vbACBJdGH1PdX16tVBvXWmmKgj4DEJyHwn6O62yWKMSn0xITokbgU7W4+MVndiX07vvfc8ui7i9s3rz5IwAmmiQDcpv/M4CJSE5NRv/2uYPHTDmJRZjY0VR6mTRjTKDz3s/zgFPacCJQ9cSJRoHWMMTi3oXUQmAi0rm+bg4gV3fh0C6AVfXGE+PRN/pPnV74+CuvykAtstTWCQuLOIrT/LU/eBi+ME6kF0GTmk21Oh8SZ94up7rfyDS0Oa2RiK+ppDKnjXSqJCAoDByMJghUlcTFq5ctChd3dWHxgi6YOCn3tXWM376001Zj/o3FIT+5ZHH3ABENZq+zdffu8KbaWi0W+wkA1q5dq5SyCzdjybQ5wQZLzxRbj25W3geE64nq6XXtm0gLDZMTs1yKdqBt6lMQ0QAAnFZtGwPiT2zeHJeI/qjpXn2ms72ofe3FzhWdbZ8Zm5jERLmOEyOVFiq1tB4fGMQbJ07EY1GiVSQ2geU4USTqa0LWBP64ljgjCk51GXgaXGojxZB2iM1TBf58XWHKBMcWdWJESQSZqNjPPPFssunh9z44RPGtR1544fkdO3YIcnqTy2I7doBVlQ6PVn+04hxH4pyyQazi62zncGHRnLrtJJ0P8yNR5LMZMCC4ZPWqG4PBocFPrV7a+4U/3rkzAJALSr2Vcp7rieJDg6OfOzxRXfiF519JhiK1CYeAIyTi0twl+cK5Zse8Yu69PdRo5m20y/LZjn9ajAb7QISkQX/QPLdt1CGAaHvI1G0KblVfj7l/7R1hZfD0swtaW0/cfuOSQIDfbCN6iYnSFllvO3dqcP/96bqeh4G1pqJffSTWjXXBRwbqya8fHhqTyCmXqzXESYI4iXz6j72IUiGw6GhpQUsQ6g1dHXTS6b+TevyVRUTfAIDt29Vu3rzZ7AJwwL/XV5t+7UIiP5MyUdd1GuI/9h+02HD3bd9xYnwSu17bh+NDo65MMJNRog4gkSbalXQj+9YGv8EFUzNiJuUzY/Vb3c0pAJnbGS9QKDOIDSKnEGGABG5k3HzhqWfde2+7+W83bty44lFVxpacWvEyQQiINrrnjg2cGJqcuLkaxdCigSgaHZZZWjnLaAqdL6KcIVGZlTzT7INhBSdOe9vayIoOENHE7t0azjXKzAHkKtlu1ZCIov3jte87OTa56Ksv7UmOV2rGmdAXpRPxaQ5OD3Mh+NK5NqbNm1S4LyB9pQ09Dc1mKzIgEvUT2ApAnF+4bJukLwUQh4AAdomUSHVFX7dZ1dON9beuNqZePb5ycftvty1u/zMiKk87oPwMRlYCPCvCuLS0HwBsInLD9fpdHIY/+drR07885oDdBw6hXIt4shohiiKICBKN00OaYMj3vheMRVuhSF1tbXrHbbf/W6qM/+aA6u8D9f/RR/Q6AFJVXs/kVD3cbobvmMk8vfYC7QbwnQAwnOgvGThecu8dv17jwrIXXz+Io0NDdGx4zFWTmNQwizEQUagCouLdAeZUsyVpPGdNFn3MjR0YRHOYRcfUNclCPWPhDDAe1+m1E6ewavHiBTsPnfrYeqJPbFe1c5U8ze3N1/K2bdu0rPrdrw9X1hwfHHYwhlUVbBiqBHZNQlJq/B6eU9TpO14MM0zaqShJhDbL6G1v1e6WklFV6u+f+/vPAeQq2MGDB4s3EtUGa/H3jTh8aueBo+bw6CQiU6TspnO6AATwXT9QcHoOSyoFNZfcuAIgPhs8fD3Ex7huqiYiQJTEYKsILcGIwGqMNhNEa5YvDVcvWYw21sF1Ny013aH9+RClp4noyFkRRpJ5M5nc7nxcu52qQQZCqrrgjTMjW/sPnbqrVgj7vvlyvzs5VkakbKqJIBH1g4QZXS83KbdFDnARLCooDZfp5ZMjSVeBuc76yz0Fu+l4PXlxaWi+izwbwKytjSk42h2ALiD6vfS5v58A3rW07ZY/efVQh5SVeg6fOom9x05Go3EtTMhA2UCUkaRsAWwMiCxEHBiemcuJ8y3Dsxz+l3x4ASlrM9KuuZS1WRUSFDARO95z/FTxjptu/pujY/HIcqLPN2nR5DYPtg+wmzZtqp+ouA1igkVnRsfqHIYFZDx16jMF06UO5n73VZo6+yAgFbQFARYv6KYW1lYi0t0XoVWTA8iV9ziIiGoD5fJ3T8Tub7+6czd2HzutVbKUgYNv11WocsrPxGnOUny7U6MN78IXEqtCG5K2BFJNC7mp5ykCZgYZ3yMucQKrghZltAfGLWnrwre++51hGLnDfZ3tzy1t4x9MIwoBgN27NVy7FvF8RBjnuXZMRPGJ8fH31xx//+6hsV94ft8hPnBmEIdHRuOamiDSdJqcCnBWkZhG4i7tYPQoIiIwNoSDoi4ErTs7XKng2GOPR3csX7Jk4/33LBmU5HNV1d8hoi9vVTWb/A3Qs7w8BRBn4Hagv5+I6CiAo6r69zfctpRORPjkzQuK79hw962r/uGbz7mBaoRyFJlJib0bwAEgDgSCZQPnnHcSjI8+55ZUmNvh0tzaDUij64tNAKCFDpwZklePHOd7ly/5NlV9fMcO1POC+vydBTsAN67aOzBRWdy//6hM1iLjghDGWIikRfRmJef0TvGbCas1JZ41HbJVcRAIBAoD0a6WEllJJguB2ZU6QpIDyDUerhKRG1X9wcnIffKrT+2Slw+foAm1FLOFiDSKqFN85B5WKFPXUwKRadB1nD90Pev5phZgygbY0lQKG/IAlcQIAbQYkXYmrFrQye+8c51ZWAhkdV/bvykAf0dEbzz66KO8ZcsWSaeWQZeZgG/nTh95nBir/DMqlv7qpdfewNN7XsfJ8YpWicC2GMSiUFgwG6j62os0byXJAhGCYYNMw1P8Xw4xBYgz4aunR/TUlx/Xe1cs+/Dixb0fHqy73+4l+tcewGaPpNZPRUbZNZH0Om2qVqs3F4vF76d33Pf/G3Zqntn9Mg4ODshIFCPRhGEDEAWA+ICQATAHjS63GdbS3IDifJruM0zWizJiMqg6DV56/bXkvetW/UI5wp9u3Egvpum8HEAu0XYAZiNRUlZ9d1d7yw/s2X8gjhUBEcOSRd35lklJZ7ga0fMc65+k8AO36vxQrTowqy7t67FJtXKod8HC3/MO0twjyxxArmS4ug/2oGowXKn85N4zY/rsG0dkOIGVQghR8Y3ZzUQ1KWiQasqsQWnJwjaAZa6HCDcKc9ygLheNfTlXYtjEoY2Nu3Fxn7l18QLcvXrVZEeh9b8sKuCzRPSSP8x3BuvXr4+R1gMud2l1+3a169dTPFbXnxxT/fjnv/5cfdehg2bYiY1tgSgIffGf0SCRBPuJ/Mx7Y50CUUr//sQ5P5FLfrqeiSEcgMjScBLTcwdOyGT9qejb3/OuXz9VdUREv757t4br1iLGeTzw5jbiLVu2yM6dO4NSqbQfwH+pq37hTDn+9hveu/439hw+0XZgcBC7Dx+LykkUJORIYBEYCwLDJQ4Oc9VonzubMDcPKxJBwCklvu/QqqujIyeG3LIFLcP5Lp5PBNkBVaVj5cSdKdekEkdQa0EwYDAMBEKmsdc9M0RWVpdZnYGZzKSMCpTu/tCG6G5tQ3dHR11VzbaL/BNyALlCtlM1WENUH6zVvndI7fu//PSz0Si04ApFaHryOZL0oPPdUA2KElZ/8Klv6dN0UWXzF3OKggi+syvtK3cEWGvBGqPIjO5SGD10153h8vb2A4u77LM3drT+OE21x4bwtY34Sl23Rx99lNs3gMaq9Z8cqsUf/8LOV9zuQ8fC8QgkYQlkgrSbSX0KBvBDj2lhmhoki1Mf0l6BRkeLpalJLSeCmijEhHAa86snzxRHv/BY/fs2vufXzlRjXViif71d1W5QdReaxlm/fn2ceu2WiF4G8LKq/tf2VSv+/Oaehe96aN1dNz/29E49MjLuRmo1E4mAg8I5XFqXi8esef69MfneoMUXJEmCieqkcVX7HgBH8t08f0ZE2n90cHC4XuXJKHI2CBE536nHzA2YkEu88SICcQI2CmMILWHAxcBgjJJvX05Fpxc5sZoDyBXKdfoPGrwyHP34E3v2hsfGExeHLVBmJC6BZZsKLE0NmE3LZjZNkWd0GEJTaVFqktKjpv7cKdlYBZGmRVlqtAdadbAaozsI3MruNnp4/X3hDZ1try0J8CEiOpblzTz33pXXidi8ebMSUdx/avjjX3llH148fNrUEMKFIYQJovAMvfChvsArFWrK5stCaMilE00JRrGkrL7pEJ8IQISAGYlESNSBIRhOHKojE4Vtjz/lfuhDD//66cm6XUT0r+aaxkmjkkhV07o+1QF8TFVvqAI/RXff/n+OOSrt2PW8HJ2YRDWpcGILELVInMAywYsuylRGS89yDNIBkzmOlyKlcgbSmhuJgDNOLyJUnOPhahWm0Pc/AXwyn0qfnzNh82bIaT3ddvhg7ZdeOzmMuhojbKAGiKBIJJsj1CayVMX5erD0HNXNdP1JgpSzFAEUXa1F9LS2yA2trfVL+Ts4v5VXxJiIkgMj0ReGavQdLxw+I3XbYmKycM4XdFUERk3T4U9T/zWmkX3Rm+HAcGlx1dOcKGUPhaStujoDQ6wTQYwESoBloKQJlhWL8qG7bjPfcvdafUdv23ck40c/SETHdvuIAyDSq3FobN++3RKRHhmt//fD41H08olBNwJGFFg4axp07tkWS5i8eBZzQyhdG5y/viUy+xlmCyZOJ3RT2V8QSBQhEywlXvLThqjaEo5VEv7yrpfdybGJX/Z4cHHXg4gkS3+lzMvHWoi23Las98E1i7r+1Y986P38gXW38uKCTdo1QiBuKvxQ+AK7SGNwpKGXJReXwPI/qCm5gK+RWQDsnH8tE6IOQkQEZ8zpfCvPn23ZQrLwlKgptXzswMAInAlZQBBjEJPCwTdWcFq7bMBC0/4+54HZH2QsUgIidJVKWNbXw50XwcCbRyBX1tNgInL9J06sPDww8NDX+vfH1cTZbKyXDSMwxqvuzSEbRf5InKYrruRlXyXT12h0W2WaIQQLT4kSmBi9paJb2bVE3rX6pmDtDd3PqPBvEdFXmt53dBWvG+0CaLiiKw4NDn3roZOnw3oizlg75wLy+RM3M3hwvucZjgiqDMeMiTih/oNHsKi9GL8xPPbVxd0dH3sOGNjgqVMu6g1tJErSJgSb1pdeGlPFh++57YdX9i5a/8wre+J9o2N2KEkoFkKcvheGZwog0YwQH5g2YDqXy8ANKd9GL1ambCkKSz4jj0SgUbw039HzusbNQLV634HdbyTlasWKpESkac3TGJs2UFw6HQFn5FcGKIC1t6ODIPHrQBDrJRCu5RHIZQYPADSqen+pc8E39pw6afadOmEm4xqxNT7tkk51OHEN4aMLfXgeJYVRhRWkR4mXr5WUHTZLfxnxIXAARptlLAyNvu/2W8yPf+AdwR3Lev5VjzEP9Ab0la1b1Tz66NUnz/vCvn3heqL4zPjQj5WBNf0HD9YlnXfTma/11EP8A80Khef7/qaHqEKUoWIhYuBASBSoCWEkTszTr71Bcall40S9/uPpUN0lOWFbiISIIlVlVaVOot9dZMw7bl/S88mf+raHggduWkFLSyxBVFYrCQqBBZmmCXZOh0s5rQGpzHEdASqUDjZqOjTqV2WqxgUS1SIHUNHfy1Ka+e6+NNvmsxJueKzyl2PVyI5NlMUPkWYKzAzDfO7axJudCTObiAPUwaigRJSsWbUKYoKfJqKxHTtgLtYJyiOQy2tmB6ArRia+5XQky58/cLAeh6GN02loSoWOfCMpgeZEjuhJFjkFEV/1JBglKDGm6iZTowsBGAUXY2ExrH37e95ZXGDwCZvgL7oD+qp6Gmc3Fy2Ayxq1AdFYTVefqlR+9JvPPJVUlAKxAdTJNCncptRQQ+OEpgUZM6swzvScpJ1vvmtLU6c8Hd5kghbbMRhXsWvfAb21u7MGgHbN09+cAXbWEdMLfAzAnz9466r/5+YVi+/94hPP4MhEVaKEOU4UaizAPoWljRazrLY11/Od00aNNLJVQNmkUU6MIlvtbm1148OV/5ReVqK8jfdS1rfdtg06nOgvHzw91PPGiZOJIzW+IzJVGs1kmYmmRoanzQ7PTRVUxG/rkBMsKBbR11rU3pLpBABsuITIJr+dlzV1FW8AFgkX/q8vPvF0XFYUqFjygkxJApUEkg73sWGv83GBjzQb2lTvyIgQAaNNRff0O40mKEqEJaUg/s4H31lcVgr/1z1Lu38kAw8iSq6V4bBtqRM2GdU2DJYrtxw8PUAVJU5AqS6CTj0wnw+/MVN9x/SffiMrCxKyiIIgfG7P6y4slf5jpHpfqls/b/uIiNymFMSJ6Cu3LWjfcFNby1Pfcvfa0QdvXsGlWlla1CGYemspMeM5J8wFJ0OVaVoOPXNGVAQBCEXLWL5ssVl+w6Jl+c6+dNsHmE2byI3X6mtGEu0cKtclKIQEplR8LJVREGmkVS815iNSEBJYkei2FSuDsYGRP+gAvrR79+7wUuhp8gjksmKI0v4z4/987+BI64mJipSFUgEmn2ogEGxayD0flque60ULC1gw1Y2l/jWMmLQN00ceBg6BOhRcjC7AfdsDDwW9lj99a2/rx9LuKr7WqCk2eXr7dqfyJ8+/+ppEQcFEMEhcAsOzNy6fq7k3R29KPW2Ml7CVhhgUwQECRC4GmDES1XBqvFzssuHI5c6RE9EEgHefrkTvXrx40ecLxrQ/f+BYMiqRqYJIyICNnUpjzFH3XtQLlGWTBUwEIYaqZ31mJ27looUUVypfjRa0nsiHCOclrZ1UVW85WXd3vnr4mKuCjcPUZIevbJ2/ojUXPPG1MkJAQCgOi9pb0VUoVIkoaTTK5BHINWcEgAbL1d988eBhVIQogUEc+7Oa2ec4DfmhMU+wd6G1jzTVwpn3aABi361FgKiDaAxDCSgqI6xX3Mr2ltoPPPyQWdXb/ld3Luv8wd27d4dpa6u7Rq9f5cTASHWkWueIDYQZjjQjZ5w+PY2mYGHa49zrdr5cscJzBk29voA0AUniPS2XwIkggeF9h4+iGif/Q1ULl+NAJd/55gDoTtVgUUv4ZHfJbth41+31b7n/Tru8rYBWSRC4CNm0QKb5cKHrSNI0CRP5v9t5oHQEwDACZrRaSu5efYuGTj++iOjUtn7YnMbkkoyJyI05vMMVzHsPnDiT1EEmcgkkdRTVTUkjzxZT+rmwC3tkbf4hFJ1hgGXdXehsK5j5+GPyCOQyWEqLHPUfHfzE8YlKfGRknGMTGJuSIzaoENOKWeZpkM6W15xOqE5pKkebKNgbHiV55t3AEmxSRxDXcN/NN5lvf+BB00ny10s6gh/frmrXAvE1eRB4rhYdquPWoUrVDpcrKEcxXGhBKS/QHA5hnD1P82Y+HHM2rZ9O/yt5xUZJfHJLCPU4ojPj4xgcG/ngbX3t9ct9SdI0mSWiF/cPDLz/PXfc/Jekye27j56W188M0kQSEQUhDBk/zzKXa2TYzwc58dExk49ISAFXT96x9vZCC8nj7X1tn/383r2Fj66her7DLzr6ICJKVHXZgUr9D7/6wh43HrlCQr4Gle1oUJpAmKdCE0EAicGSuDWrbgySqLpzYWvHv92+fbtdd4mdlnkEchnSDuvWUfTGmdrqsjHv7D9yjIcqNXJkYa1N0/YCUYWDNjxeeZOI42yvmZV894zz3qMIwUEhKgisQYmAFhe5d665We6/aeUT7RT/tyUd4Y8C0A2X0Hp6uW172pded/Gnq+KC4XLFOdXGYNvFvuksrXM+Lz3lzW8kEyiTDlYDiG9QMOmI9lilqmN1Vx0ol7+7KTVx+cJZomSrqrm5r++5PkNrb1269Gc+/MD9fEtfr2tn1UASqKtCJL7g7pwsShPnYBQoGAPjKfthohr6QkMrutsnF3a0/fUiosnS8eMu3+HzYkOj1XrXsaFhLkcxBGaOyj6YW7emZ/ZBQRXLexdQX3d7FxGVsWHDpYdT+b2c3/zmtm3bUKvpbR0LgseOjo3dcvjMGThrWNLDj8kz7VKqMy7MUGIQ85Ts5FmP5gNw+qGSDsCRARFDmEGGEAKw9Qg39fTVH/nAe3jtikV/sayj9KsHD2oxS49c69ey7pLJ4fIkYvUswcw+pXShxcRGGmuWazjTdVYiL7LFWQohu7YGSgwFw3iiO4oikbDU0honXlt3165d5nJfk01ETqG0XdXe1tvx8TaNf+qj77rPruldoO0Sa1EcDGHWNTTTSdRoe1bfSh7XKuB6hE6Be+ctt5ilrYXJFR2Fj0OVNm7cmNO4X6IfoKrmZDX+/eODIzpcrWtMBpLOCTeK5Xrh6/pCHkyEwDB62tq4wwT1UhD+S0Bpg9crywHkWrFt20CbNm1yRJEti6x67vXXoipgTFCAU/EKg6l8rBCgzL5gSXxxbRaa1j1gPAEe+W6aQBXLOjvd9z38cEtQl7+aKJf/VlVLN91ItWv+Iu5IAaQe82S1BoGCmQHnPIEVmulZZt9ks0Ugs4Fxw7WjqdKl5x6zUFgo26Zd7mOUWlRDFNXPXNETCKQbiZLtqsXbe7v/fFlb6ae/f+ND/K5bV0c9YTEOXTNAXsgaIkAZkqb7QmPQWyzKu2+/3dx348qx7o72j+5UDR5taNLndrG22d8XNzQy8tGTA0M0Uq5ACHDQOapOzt0sGfR0dtHKZUsLi0rhPwGk8+FI5jWQebT+/s2qqvbwSPl7dx47LicmqzYi4zOboo3JcUXGz6TTT70Lup1TtM6G1IOGei4Lq4LQ1bCgEMhDt93OLUn0l0s6ij/xVryWUeSQxArAeA2PJC32Xoiffz5wadDlz3xtG8JvQBO1vq87OVAq7mXgnCJJFJJRI19h20hU260aLiH6+GCi+L4H7/qzHmvw2Et7ZExACYQcNylaAiA2DXZiP3OQDqKSwEJg4xjthpIHbrmZ333HTYOdAb51aWv4gqqa9Vu25PxXl5id2Azg+Hjlva+fHNT9J85IJXJEocAQQRqMIjxtPV7IoeAolWoAYMhPlWlWRIfCIEEBdVmxsJss6edFpBVAZT4AJI9A5tG2+E3myglteeXQKZ5MDIsNEDufWuD0sM+EnFjU89w0ZEtnnk+gJo0QTaeFVQVKqTYh+3bdgtbQjTruXNol77ljJd3SXfg36YSzectdTCGQBiAO0xSfhWE7vbvkrGuUPdD0aDw37frNfJ1Z0eAcEgISFgg7EJJUzIvgwICxEAHUedLBq2Xr0gn2Xksfl/Hx77hvWc8f/dgHN/DdSxdTj6HE1soJR2W1UkcgsW+qSOoIkxg2iRGog4nr4GrFlVw9Wd5a0A/edat9923LJ9zkmQ8tbQ13pXxkee3jEm3fPgRbiGR0vPovxiIsPT4ykcCExOzZoI1aEKznNyM01urMs0rZwKef9xJSX4RXAauARUGacmipoIgYCwqS3H3rSioQfiuVnZ6Xsz+PQObPw7BElByfrG47OjIUDU+WDTGbRKdSJtk8h765o3whqQyoS1v0GDAuQTuJ3tjbG3343Q8Ukkrtl06Nj06+tngxvxV1rNlYMKknDzRBAzjnNq0/D/e1+RNqxID+ukPBxlzVa0tEslM1WEj0OQCfG6yrLFzU9V0Hjg4tOzp4Cq8fPqiTlWqUiMKJNni+2AYwxlIxKOiqxSvDm5YtRLshuW3V0mMuqnz78htueDmdQ8nrHpdoO3dq8OKL25LBqn7wxHjlQ0+89ETdMYVkCGDj78s8LGslIIkdnApMEPrWfolhRXXlwiVYUCoOl6xt13mkoskBZH5BhF45NbDi+PBQOFIedxK2NsQV5ocAcFoiqyEso7FD6CKsWtTlPvKedxYCl/zSotbS72/dutVs2rTpLek9lgIjhcCA07BAldJ25iuEGrMIkTsSGAgMAW2lIsIgWOi/eP9Vu1aNNl/A9RL9oqr+anFZz192F1TuWNrzQ2FLazg6PpaqNAJMBmGhAGaD5X0LMHpm7Ikbl3ceqUX48qIC/QUAbD2PDnxuc7P774esX7/J7R+pf/9rJ052nhybSFyxSC5daBmB4kU7EdK0XinVETJ+HiwQRQBE71n/jkJUiz6+pD34xt69ewtr1qyZl3bsHEDmyXYA2EikX3n19fLA5CQqTpAkDmzMtOhjXs858my7gUvQVwjc++6+07ZBf3FZqfSHGQvwW+5CbvAfWsKwtbutBcXAogqBy4ghQfPSG3++DdtgSCFPnQ0oDBEcISW/jLWtpcQsSTUM+bfSQ+KqXussUkhnDWoAfhAAxjT+X4BdeELqEJeSeRtGGASwJpQVBfDK5Z1biWgy+/n09XLwmCenEoCerkR/Nujop3bu3SuuWLRiA0icQFVhmIGLAJCsTscpf5sSwNaARKBMkCRBwJBbly4NTL12qGNhz6e2qprVwLwJwuUAMh8hqmqwHkgGy8kv7x8de9fR51+JhTRIXIKwQdWuTaJG0xfLXNTGzh6LC6FoYYk+9OADYXfB/ubNC7r+cPvBg8X0EHnL2ca0tTCAeYST5JX2UhiM1iKACDpP4PFmaYCzS4sEz1UGSaAaw8ChvVigkKm8oFj8XJZKuhauny+MKqnCbuvvp04KPnchP7dbNVx7jZBpXmfGROReOTnw/U8eOOqGo5hdECBRn0YUAImIny+6GHXRs55oOKokUE3QXijqrcuXm1biXd1Ez6ep9nm7xzmAzIMV+0FYRxqN1RdXo7g0Wq5FakJwQ2oV50QhlxCwZicFWAGK67JyYSfd0Nl2qK9gv7Zd1WLHjrdu3jrtDOl9HvvbO6xrsRQYdUjIAGSuIguTgOA73Yw4tIaMJT0LelX1GgRrUiLvZaqq3QUQdp3NG3x/ll4BvExxlO/k+bWtW7caInJ7Tk3cebw6Vt9/eqB9Ik4gtggVwBjPuisiFz113pxtzTrrFAQWh0AFPW1F025o8pa+7h9K38+8ng05gMyL9QMAxsvV6tDYJCqiMKUQLNaz5aYE2NSUOpm5jPXmoUiWBWMQWB1K5JIH77wtbDe6Y3Fn69N7VQtrNm5869NNbEBp5anFxfZjx1AgRaICIQNNRXcAzHtKsJG+OutuKHklQMOKwDIKdZUbFy2kQmj+A7xMLV2rw5l5Efyqpa4MAB0rRw+MW/PZ/YcO9Bwfm9CYDYn6IVUIwAwYw6ki5Iyvc17wEJreTsVsICLgxKHEjO7AyorenjYAZtOmTfF8/515G+882Kv+Rgd1J+2TsQNxASrcoF2f6abPBB2sF/6AOHBSl3U3Lg/6SoWRrlL4b7er2tVAdB1sPgZQdup+dPXKFS5MEhcywbI5J6K7Mm/IA3fIhNAJFhSKsm71zVwIin+Tpq7yIbvcptmuXeB9QDBajx4+NjjW+/ze/VFiQha203Y9N+hzLikf4dt2wTBsERqDAIwW1WT92juYWX8EQH3r1q3z3s6fRyDz4GkQUTRR1Q0dXV2/9sazz8fG2NBhdtbrWbmJLvQcIoIRh84AuHXJIlqyoOtzPcXgaFo4vx6YUomI3HBFDxY7e8z2516My1FsYKfqSRcafczKvDvbPZjldUUFSAQURbJ82WIuEPZ0FGAezenNc5vZAXIAuvcx/fsvPfVsPBFLISkwEtes35KCR0rDP8ffMTUZolNg4kRgVRGqysqePuoqFF/v6Gz7JgA88sgj875O8whknmysVjODk5MYr9ehbN5kGpounK9olsUTkOKGzjZe2dONpQX7c1m3x3VyOWWrqimWcDiaGP/irStWMsfOuSSZ87WaC2dQpv42JeBDDa1wVQdKHDqCQnz/rbdzbXj8/ysSvfYIcnrz3GZcd7J7YPi3Xj50lE9OTpqIGIn6qVZlhjI8y3Nj2HVuZ8J0/jZqyDk45wDnUGQbv3PtXQa1+h8sIDr8hX37wsvR6JEDyDxZPamPj0c1TEQJKNX4OPs4l3lQFsvMALihp9P1tLaUK0DP9XSIEZG27YNtITpasOE333XPfaa11JpYvrLOPk0FfLDGwhJj9Q0rzdqbF9GS3kUFVeW1efSR23TnzhKRnBof/W0utvzSM3teT8YSx7DWdxGSTTnrshZxueQ1qo0BV2TaD+hoaaXlvZ21G5cuDFWVVkTRZVmnOYBcom32yoOmrvrQ4NgEIlXyXDTpyaMzECWeVaidXaWCzvkxJiDQBCUXR++/5y4TIvq5VqJj6cK9bg6zj6yG27p1q1nc03qirzUcWt3XziWNFJJMa+bNUlFMPBXaZ1Qvev7EQAMg0gZh8i/kU4meXgwBgJCAIhQ9pUJ85+ob4+ok/nN3C34PvkUzzndBbunao10AVVRXjkb0wSdf6o9PjI9TnclrzsNTjXjhBaSrLvBknee+Gpq52YAp/R9fMKVpx4pCQCQwpLDOJXesWh5qNXq1w+B3dwF23bp1l6U2mgPIJdoWHxa2Bi1t/+31w8eQqLEKgnPqwaOJmImVUv4aND5nJd9RlRIsEgEGBKMmlb/1XwMUDg7GKgpJ3a1b2meC6uQzXW3Bc2lx7LoiuyOi5I477jCdRH/RytGBjXesChaaJCmxIoDAGkUQGM/Uq+mhL4A6B3EJvNqKzKz5oX4zkwrYU881uLWEvaojEoEmAiQOQT1Gp4vlQ/etC27sKAQr2uk3iEjyDqfcmq0fCNYTxcdGKt89blrveWbfGxIHgdHQoh7XoXEdgcYIRMCqEGI4hBAEnpE7Y4FGM0eeIGvWVSI4GDg2EMtwkFR108EhBiiBkRhL2ku8vKOlvri75XeISO7H5RtyzQFknpyPodGReiIK58TrSPCFXdrMR866s7KJ0uawlMhL4LIKJE5gmWTV0sWmPF7eUaTi3jvuuMNcK4Ns82lr166Nt6qaFsM/u6BYnHjnHWuD7iCUgiSgJIKxDBNYCBNi5yDiCQ/ZGLBlGMuwDc0UAjOnqnvsCcRSLRZl8qEdAxoliF0CDQliHIzEaNMk+tD99/LCYuG/dxRa3r091VXJLbfm6KMG6ES9fufIxOS/+OoTzyZ1x2HdAU4J1oSwNvBxhDZnHzKwOCs2Jr9GPbBwUwzitQSSOIGKJ/M0mmqoqyIEdGVfD3cX7XBPgT6ZOmOX7WzIAWQebBBAvV431XrNd+swgd+E9O/cLqApZcJMndCppDlNr8gHBcQ5hIHF0sVLsXjRwuWqjzLWrr0urysRaf9maHeh8GLf4kXvuX/NbQMPrb6F+0IrYRxBqhU4SUCGQIEFGR+1AV4+JCOpI0zR9Cp7oBaiqZRAmsBiGBTCANYADK833luy8sBtt+DB2250t/Qu+GJfKz23YRXyyCO3c5breqL42NDw1/YeO3HTGydOmJoSqbGpN+gjZRWv/+GjYwFp7KNldVNp1/QMcDN0ChJJmgojWLAXp9OUGdoJWplkzbLFblFv73eoqr3cSpk5gMyDGYAr9Trqcez5ki5gPuHclt2p7owsAvFnoSKLYhkEo9C+ji6GyBkbhp8ENuta4Lqln9iyhWT37t3hAqJXWjX4lofvWjP48J2384r2FgnjqqBWBpKoSRTU150sDCwsFN6LEzJImFMVSJ8OkDQSYWXfQ68KSjz1eSmqy8JA9e5li3nj3evCIMYjPW3BF1O9+xxAcmt2Bg0RyRtnRn/w8Gi5Y9cbh1xFmSQogm0JojZ1aFIusqbCJ0HTNKo/E7I2kay7yqXic0K+9ZcUMAoEMH4AEYAKwGLQYgIsbC/puhuXmsUW7kqs03wOZB6sG5iMogSJ+JkyFWl0WsxkAgU3URdMfZ625ClSvizyHrU4iCgMEyyM9rS3m3qldmLB0q7PbVU1m65z/qJ169ZFW1XNDUQvHD8+8N57Vi55si203QdGxvDC/sNuIo5NpEAChtO0yJhuNlVKRQQVapCWL9GIEFOJep9WcAkKUkOrtckdN91oV3S14Z4bb0xKwCO9rfQPj25Xu25dTvmR25Tt3KkBEcUnRyuPTLD95PP7jyenKxHXgxYoGyQp/SelxW+ZpoyZJbI8iMBLzqXPmBRIJBXJ1KY0Vqpln+mFEKMUGLRbij/4jvUB1ap/FHaU3tiuanGZncscQC4x70lEerJSudcB5FMm5MNTnJ/zSs/6fOb2XpmW7mIiGCaEbNBeKgaqara9Ta71JiK3VdUsI3rt+PHjN9xx06rvvUndLy9sbV3/ysEj8YnRcdSUbSV2FEO9xK8xYA7gQD70V0wVzUEgEbAIAgIsMQpGkxULunXtDcuCmxYv3d0dmn+8sbvwX4hoItN7yVd9bs37HwCGVTvHJ6rfuufoCX399IDWbYHiLOWsAkueuiQbF5SmOSNBGlk09ntal9OpzETziUHZmQBAxCuSMgEhqS7ratebFi0YCqXyBSKavBKdmTmAXILt2LHDAEiSWD6hxKYuTtQErG8yUT5bgV0bkQcaI6aqHjiQalyrS1AMDArWKqWH6tvlem8icum0fQXA3wD4myNDlf/3oTtv+eX+AwN49eAhHB4cwlClouUk0sgBiUZpFxt5/458G7AlQgCgo1Dg7rY2dLW14eYbltp337octYnql27qbP3WDLgfffRRzsEjt5m2MhHFE6orpFT6yW/s7o+rCAMJAhD8nIdNo4XMY9Q0feqDCkolhn39wye00jZ0ZNLXabI7/UgwgDovYc0Wifi24BCUPLju1jCQ+vOLW1s/o6rhlSDIzAFkPjwRwqiknoU0d1jMMjU4I2WJ+u9XzgbKmzszpjg3/YyCl6p8O1rWUbJ1q5q+R0AriP5lLdYvLWtvkcV33fY/R2q1hcdHRmi0VqXRcgXlSHzRMmU8NVAUAoOejg50FosoWYu+jg7tbGnFRL3yyGJgEkOnH1dVyhT5tuR64LnN7ECSqhZePD70e08fOiJDsdiYDBInYOvb9bOZJU0n/kQBVU7Tqj6i4DSJhUYlJK2BZnkMOjdboSIoGgMmhdYTvXnxIttlqdZqC//m0UcfZcyj5kcOIJfZRNU4AJJVv7kZLGYLNc4205hRUO+WQNRPnGfBLRGglOVL395n2qZNvu6TRiRfSD+/A2jH0oWdv1oM7LcfOjPsJip1owpoEoPYpwCLgUV3eztKQeAWmOJ3trSg4sGpZfis9GQedeQ2W/oqIKL4jcHy/x6Fef/z+w+70RgsKPo+Dk38jEYjWW38wZ/V6LLIpJGcmp6VYFUPOqJTLf2NY4NBBnAuAScx2g3hjhuWyuLOtp3dBXoeALZs2XJFrkMOIPOxmIQyWrRz6JUv2LNWBSulGXqdRXtvivogb5/LIhLo9u1qgR0gogwAfjN9zMm2bt1q+h55hDZ4YaWcoiS32cDDElG859TEnScr9bsff7k/Gk9gEzAAgZkmUesLHArxejbwQ6wZfTtp9vWznU5NvycrmChcGo4QM6xhuFqEIgQ3dLbJu9etMouAj2Vtu1dqLiwHkHmwJJ3h8G0/mCLlmxPjKzX3a4ApAxHvekwNF6ZhbZ5UaUDvxo1oyLk27UE6X4PBI00BZNN9ydX4crugyOPw0NDaMZEvvXLo4JIDpwcFpshGxE+Hs5/9YAikkY4irw0kfj/7U14b9ZGs+5Ky6of6niwwpws0JU/UKTqTILRoNxxvuOeegCL8EUKM7gB4wxVs688BZD4uYlq/gHDahYWLoNjzwS6n7bugc3mcMkAS78/kdi4wN7l9ueU2v5Y2U8THxsbWTNT0yV37D3Y8v/+wJKbIjhkQafJJsoO/6f+pf9OABEG6zxmq7KsgKg0SaE0beps1P8DG8165BO2G9Za+Hr5tWS+Kis8Q0fhOD3BXbP3nmZB5sEJoNWQDSbz3ISA4dWCiJrrmqccU2d/UQ+Ag7JrAwhOwCcRPVItC4gSkQN0liPM7l1tuVzLy4A0bNvCY6gNBR8cTewbHOp5+7YibkIAjYiTioOzpcvx2VYj6ErkKg4RAoqmD6B9KzW29mVyzn1pPyCJhgziNNggK5yLPcgGgpDFWtJbkwZtvqtYmyj/RWaQv7Ny5M1h/hck98wjkkmyDR2FGGBgDy5y279GcNeqmN2xNdWIRAGLP36QKiAgEioSI3k4tvLnldjVt14kTxY0bN1b2l2s/MRzFvV9/4ZWorBo6GyBJU8w+bY1G221jL9ObRs5+dqyp5Yp8/z4MG6hLGvUQlQRGHVoM9JYli9DbVhy9pbftL9NmkivODJ37sZdgGzdyAgDUUvqeqF5LiqHlLH9JSg1Oq3MYYedgkorNZESAokDkBJVaPdmU5+xzy+2y2+f3amH9smWV/aOVHz41NrnpH7/6jXioWg7rJHBwjRpHBgaguXmPpJ7f6pyTQcW3YirBWINCGKJgDFqZ0GUZd6+52fT2tj6S6a9fjWuTA8ilBbYAgEXA8ZAJoTWeWbPhdehFvd7ZN4iavRkwDU+URRQ9J8vRux7xeiT5fcwtt8uxw1XNR9dQ/eRo/QcrkfvE9mef7zowNBTUQgsXmgY1znT1jjkCCNLiOQkkfTA8SwJShmlVBlwMrlfQxiL3r75Z21m/0QO8unnz5qtW88tTWPNjhYK1CCjt3zZeC4TmqMc95ZFgis+JfC+WOOefM5bODI/FXCjeEEfxP6fW8Jm9qgUA9fw25Jbb/IIHEbnhiv6zsbr81deeey7ed2rQTiIgaFoKJwWLTpNEbh78vfAoROHI87ZR2tFJPviAQKGJg4kjtBjCis7O+kfvvb1UHq/8NlFhfPfu3Vdk6jyPQC7jWgsMISBqdFjMfQHN5pmkLDmq8MNIhLo4Pnr6jETinKqWxnflTVm55TbfNjg42KKqy44OjXzvzkOH9YUDh1HmkLjUhhgMkbP1RJvVfeaaeZCpnyNtPMcpMwVJjCISLG1vST78rvWlehz/SbGj5Rs7VYN169ZdNVXMPAKZJ2srhCgFFkHdwQngxMESYSZR1eYIJEtPebkKarB2Zh8VCnExiAyYDZI4gWNrX3xtX7Rh7c0/ORnhi+vX07ac7C+33OYt8kiR4YQbiHHs+QMH9KVjp1ArhkFVvXwypVPinO7fqfpmkwbNXL159dFGczVe4aCSwMKhMzByz4pl3BJHf9wXtv78tXCt8ghknqwUBmgtBAgYINKMFm1uL0JneSUpYU6WxlJRX0hni7Iqjg5PYrBam8ivfm65zZ9t3gwiIjlcXvofntqzX3cePoLTSUx1awATwKkiYIuArJ/9mraFFZcyhUFNYkCiChdFCNWhRRKsXtTL77z9Vr5jcdcvp1xtdLWvVQ4g82SB4aSlEHqmTBF/4M+hC8uzcE5XJdMmLp3GSiGGY4tyIsHzr+0FQvtnZdWlBLhrYUHllttbOfL4/N69hS1bSEZi/e8TDr/yxN797lS5RuNxgoRsQ7yH1XdG6rw1PzWnw7woGsMgIEJJEixuK8UP3HnHRGsY/Aw8ywJfC3Q7OYDM091f2NNTDAyDZCqMxXwuLfKAJGA4IlRV6NjICEar9WUtwBBy7qbccrsU9KAdO2A+umZNfbSq//3keP1fbHvsa/Xj4xWL1g4EYUtaGldYAhwEsWjKb5XtU7noHT7VwcVQGAgMAIJ1glbV6EPvekewoGD+fnGJ/qy/v1+ulRb+HEAu3WthALVavfL/3bBsKQwblxW/G50ZZz1mXkLnfh8TgZUAJhCTJ+slL4lUd4qB8Ul9/cBBPTA0urkJa3LLLbc52tZt4I0bKRmanPz9URf9i7/fsd0dGR0pVMVAEYLJesJT+BS1QCGkTeJQClKa6qCcyxmCVMK2ASTpLIkDCsp6x8pVtLS99XRPW/tfqKp5de3aa2b+KweQeQgQiCjqaW/9+NKFfa6lYGVKQIamRRGNBZNqHE97EQVIeZZe8lQonbRB0pgoYbha1yMDI1Suu58bUG3fkd/P3HKbsz2qyps2kdu6dWt4Ymzsp7/8/M7kRLXKFWOAIESSOERR7KewUinkhvAPppp2Gwlk1ZToytOVCHuwmU3iOvv5rAWYVMBwCDVBdzHU995zZ9BTDF5f2BI+DnhhtRxArrdIBLhhVVfRdBiAkxgQgjqGOgWJA0mS6hh7XWQlQFlSidUUb1Kmzqz+IQrPpaMEp+LpTOBrLMwBpNjBe44PxCcn6+1jA+P/eSNRsnfv3kJ+N3LL7cIzCJu3baNhHe687yPf9pUXjw/RU3uP0EAkFFsLRwlgBGwIIJNyW/lIw6jX5mHVxiChNs+CkEAbDwdh/xEkDakGSSfXGUBACqMJkFRhXRVtqOsdSxagA8lzi9tavkO9xvk11bKfA8ilm6iqEWD3eKX+1eWLFxkGnAHBSBqUqvOdWWlU0ogylBphL71J/bu5AK+qcCqInKBGxrx44CCVid53uq53j4+Py9atW3OOrNxye7O0VUoB8tQDD4SnB83n+o+ceu9Tr+4zo7GaOHXtRKVJyamRr2poeZw9LOzVPkyTjsdUiqo52wA0634InAhEFRaKIgQdpLihqzX66MPvZlL5FSIa/5M/+RO61nRqcgC59PyV9vfDtBAdmazUv3jD4oVE4pzRGEzODxamg0FCclbA2qiWzMVjaoTJsSSIGLz7yDF3uhavGypXHlq/fn18wwMPhPmdyS232W23ariJyG3evNl0FTp37Dk18NAXn33RjSRqxFqYwPpJcElrj3PitFNPPQIGi4ER9l1bwiAwWP2/dYY0BotDmwIrujpr3/WBDYUi48+KxQWv7VQNfvZnf/aam/PKBwnnw9b6FsDhBMuraohdHQqCMQEEkuY+ZxaRylr2pqZPZweNsxctMRAzIQoL4Reeejb5vofe+bvHxmpHbugsfjaVZM07s3LL7SzbuXNnsI4oUtXO14bK/7RvcPid2195LRrjMKwzUu1y9q4e+1b6ue2k1DFUpJQklCaq0VQbzcIQr//BqjAKFFXRWyzIdzz4QLGvEH58EdHPXMvXMo9A5sFe9QpgFFr876g8eWRRV6chTUTJeQCZBg0KVmksyDQ2gWJKJ+DcB6amXOH1REAKNoSECHVrMVCt2117D9oam88MVZJHAGC7z5nmlltuTbZ+/fr4ZCX5jeeODn7uxeOn3vOPTzwTn5ishpNKiBEgFkISqx/cZcypmzLDj0xR0AilQlGEtGICB4IQTUtbB0woGUVPIXAPrb2dW5LoT1e2BD/96DVOlJoDyDzYJiK3A+B2oh21iYnXbujtMiGpOhUoExwzHKUh7VkJK0mFDM/n4qjKdPBIU1gegAiREMrK2HPyjDs0PqGuYH42jz5yy21aFE9/vFMDABhy+gdaMv9x16EjD31p54taDlqCmi1A2MIYC4bxdUpKSUxFMKfeXG3ez1PRix8y9+AhAIT9F1gFRgUl53RFZ5s8cPtNuGNZ9+9uVTWbr/HW/BxA5sk2+EVqVi3uXb5qYS9aQwtiAhlOZzcYbCwCG/j5DuZU48NnsMAXNjfSeI48tQkDgFMkApSd2seeeT45MVF76HRd//26QZS2q9p8OCS3tzt47NuH8OfWUzxUd39wYrzyC3/22a9Vn9l3yNXCEpXhHTwVQJIETAAbfzRyykFHhAuOQBTqhd9EIJogUYckZZggG0CNQT1JfNHcGCCOYWpVvbmvR77r4fcGAfDzh4CDN/lp82ta8ycHkPkzISLXEprf7y6GSWepQKQOIuI1j4mQJAmccyAQWH0UIaxQdlDKvJzzP/zC9UOGxgQI2SJg39lVE8Jw3QWPPf1SmFj8VksvOjYSJZIrF+b29gUP3gzQmjVU7z898MevDZz+hb/64peTvaeHS2OipiZALALLAQwTfJespFPl6gd5L/Z3Q9JX8elnp/7ViYAwDFBgAxvHaGdgaXurrF9zo6BW/emeEv3xKiBafxUUBnMAuUpGRAIAS7s6/nBRR1vlhq4uLcEAsQMrQMQp31WWjmpi5PVtHrNyZ033erKPPhnGRLDMYCJECoxHCd4YGMDXnn/NHR6a/NP0veXKhbm97Wz7drVEJFuI5LXBiT8aJ/uz2775ZHJ4smbHlKFB4HdhnEDiJB0O9A4d4DA1Fzg3ZdHGzxFDOJ31gAcnz3fnEDBgJALXqug2LPfevMKs6Omq3dzb9vFUnvYtIdGQA8g82tatW42q2t7ujk3vv2+9WRAWkxIAKwpLDMsGRDy1zMi39rHSnD0dRaqPntKbWLYwafdI2YFf3H8Ew8IfOR7pFyZVF6tqkJMt5vZ2so0bKRmp6727z1T+x+m6/tzf7niidiZSG4UlaBBCUyesYA2soVQRENMcvIsqJPrBj0zRozH3xSBYBdQ5aBzBRFUUk0jWLV/C96++caTV0Ad2q4abN29+y1zjHEDm0fofeUS3bdumbcXi7rZC4Zv337qGWzlwVgGjaQk9pUIQoibuA/ZaIHN6ACBFImmaLI1UACAWYLBWM//0jSeqVYNvHapMfA/5cDifD8nt7ZC2MgAwNB79bGLw/P6B4Z//xyeelsOjlWJVArAJYNkACaBJkg4DOkAdqJFK5iw9MPcurJQQ0aURSLbNWQE45weLJUbJsLzjttV497q1o60F/ujSrtbnBnbskC1btrxlBOJyAJlH20Ik99xzj20lOt4V8qfuW32LthlKrCrUCVzaQdWYRCff3kfCIJnbrSACjPWiU4kKRMVTwYvAESMJCjg2Pln4x68+mZRj/sWRanUVEdU1b+3N7ToGju1eWM0REU6OlH/rq8+/4R7b9Xxyup6wtnQCKCCJnaciMenEOBTGeOfOj2Oxr1uC4OgioxBMsUxkYQmrgiRBIAmKLtaFrSW3duUNZdQqG5a3tj6tqmbjxo1vKVG4HEDm2dasWVPfrRr2FvE/bW3klXWrlhQ4rjjLisTFUENwKTeOpkOGmnJj4byzIGc9FJA4pc9iQmIUMRQJAxERJqFIiq285/SIefaNM2sPjcrTg4PlZUSU5FQnuV2H4MFE5DYSJW8MjP7sU4cHBv7u2We7n9i/34zA2KoALkGq+mkg6oe3lA2UDUQJKllL5FR0wUoz1ichPqPA4BQo/IOVoCJQOFhOf94J4BxUYpCLURKH5W1tyQ998P3B0lL4bXcuX/TSTtXgrVirzAHkMtirgCOiyY5S8OdLuzvqvW0tVDBAMbQQcaApKqxLlKOhJu7ejLxNIeQQO4eaCMZjR0+9+nryyuETiyZC89Sr+/ev2bRpk9u+fbvNayK5XQfAQWnUIYPl6F2nVX9j78nBP/6np5/rPVFP2oYdUCMLp5RqefjGk0z4z+9BSseqztY4n7IsEpmdL6KJkZfhi+XODwwzM9j6Fv4WVvSEJvnog+uD5Z1tO9cs7XtNVYP7gbekHHV+gFxme/HYwOj2V/e2v3xqiCZBFImXq2zEG5S29GL2zo6Z863Zok+pFsil4bJCxC/kwFhQHKOkQCfBvfPWlead61YfXtrZ+oEuov3ZBsyHDnN7K9pO1SBrdR1SfXCyjn969cjx7seefi4ZrDsT2RJFZBCrpzgMiBAwIxLBhbr6PqM1pTuY7RQ+iwCVMlDy/4BCPCEv+6FEhqLg6lhALvrud78jvPfGZTuTysRHlnV0DKV7UN6K9yCPQC5jSK2qtq+ra9P77r2HWyUWjiNY8iU2Vn/x6ZJikHQmJF3QWeaW2S9YVQcyFrExGGcy39x3QJ54/cDKg8Pl50ZUv3TkiJYA0LVOl5Bbbmfb1q1q1hPFqtp9KtHn3xgY+/I/PbOz+9PbH49OJbC1YhtVjUXM1GDCFRHELjmvozaTqBswFbE0lyqV/H4zmaAUCGrI98TAp5aVAIkdbJKgJUnchrvXhbf0db/04ldf2rCso2PwrQweOYBcZgzZDEhnq325uxA+fdeNK9HKJEE6nERneTmYo4Jh9pOkGbX01GsZQ2BiqCicKiIVjGuCIQU/3r9XPvPkc92HRisfbluOfwAQbgBY82HD3N46jhn9wCZyY6o/8fqZka/2Hx+89zPfeKb16b0HJG7pCuthEZOiPu1ECrDvpBIiJNPkYy/CZdOzuqrQFHWkjBJKgkRi32bvHAJJ0AVxH773brNu2aJd7fWWh77lW+4pb9261byVwSMHkMtoRKSPALaN6FSLSz7+LQ/eb3oKQRLESYNMMXtoc0fvhW8lZBOzmZ6IVx9hJImAiWHJgi2DAgtnLCK2qAdFfmN4HP/rsSeS1wYmP3y47L60wddsHNJ8cn73crsW7dF0wI6I9Eg1/sQk8OdPvn7w3v/99af08EQdkyjwRKJIFBBJfL1RxUfoTIDhtGjeSE5d0CPbXw0djyZuqywP4PNV/jkmRmAsDAgFFbTBRe+4eaW7Y3Hvszf0tn/4DxeisnWrmk2bNr3lB3zzGshlvriiGowBbZOV5PdfOHTiez/71HPBGFmDsIB6kgCGkCjBJQkCNsgq7OePPJo8AJ26iZIV+tSrpHlmaoIw4FRBQggCC4ljBEmMG9rb3btuWWUeXLfyaGcQfKrL0L9OvTxLREl+B3O7RqIO0w+YlIJ95Utnxv7DuNMf+fzXn6ieHJssVG2JEw7gFHDZQQ4Fc1OsoQQh4w94ePr0uezkKQlqnbbvVMQz9gYWTgQJKQIyCBKFxHW0uVjfe+cddO+SvvKBZ/sXb9q0cfKtNGn+ZpZ7m5dz4XsgiAGMAPjYswdPRquXLeL+0wNaTmp+iEOML6RbAxVMo094s/QVsqGnVEtdQL7gJ5wOR2Vth0jbCwkuUShbxNbgVL1uvvZyvzs5OLx8w/13/fqRSTWFpPYYEX1pq6rZlFOg5HYNpKzS9lZ3cKz2r14vu//61Gv7sfvgUTcaxaUkKKJOxuspEIHTuQ6vFuj5qLIaRspEdVF+s9HGgDlYp2Q9iAlOHBDHqcfoQAyECrSQyl03rcCtvR1PLOto27l+08bJNG113eyrPAK5QqH3ZkCPjFZ/Zf/w6H/9zFPPulPlmtFCCY4DlOMYbEwjp0oXEoWQ59XxFCgGqilNdPoiRrxADSBwDEB9v7oogxgwDN+bHtfRYUhv6GrXDffezXeu6EXo3A/3FOwns2gEPsWVd2rldqVAgwCYLAo+NlH9gLYUP/bS3qM/sfONA7r35GktJ2BTKELYwKUAwZIpfHr5JiJtHPp+3sqXurPvu+BDskmCVpu3QVqA1DTat5Y9n1atji7DuGlBR/Unv+PhUimuf1tnsfh59bMe8fV0r3IAuUJeVBqQLDheiY9tf2VP8fGXXtWqLVJsA0xGCSild58JQGbsGiGBkqSbwfgQnZu8JPEdIlN9XgQRXxsheCoUJvbxvItQgqC7YOK7Vy7RDXevM52F8Ef6DL5KRAPZps5BJLcreC6pqvYdqSZfPXh64KbhhFofe3ZnMp7A1gRQY0EA4noEsEklDnxBUdNPpz/XpAB41rDgXIEEDSDxglMGCkMEFi9JW4xquKWno/YDH/1wsdPiT4LKxL95o1yuv2PZssr1toHyIvqV2A0+38m7du0ab+XgIw/ccfuR21euTAKoxnEEYwjWmjePOqahEgNkG5snC9/9nhEoC4Q0I6X2QKIOZAAOPLRESeIp5olRNYQhFwVPv7432Pq1r5vdh45/8vDI6G5V/d6RkZEuItKcBiW3yxVxpA/76KOPsqramur37jp26ut7Tg3c+eWX+lv/dscT8WBdbZ0sHFvEiUO9XodQk6MFQFgg5Ne+Nib7pritVHmOnHNT+jtna/YwM1QVTtRPn0cxSmyxqrfbff/D7yl2WvnTvtD8XFdX18j66xA88gjkCtvevXsLa9asqR8fjz41jOAH/vxzX6wfLZcLzlooBb7Q3bQZMm6eWamj06/7phLymwaAZCnWbPOo5/yxlEABOM5CFYYFwCxIJIJhB45jFJyirxDqukUd9OGHHoA19sklhcIHiagKgJry0rnldknAsQMwG89q2Nh55MhnSj193/GlbzyFvaeGZNwxxaZIUaIg6x2mOIngVGCNAekU8aFraJhTqv/pU7dZDURI0+cbuwyNT886EXXal6a33ysEykASR7BQtLJB0QmWLuiNN214Z7DY1v50UXvnz25XtRuu4xRwDiBXeMMA4BFgWa2SfLn/+MCazzz5tDvtnKlzAFELaywE6nUE1HPoBMRg8QNRrimWni1amRK7pWm3mdNEmqRcWgT2eWJViCTp4JSABLAqaEEd3cUwemDd2nDt8lX7e0vhlxYX6RcBYK9q4UUgyQvtuV3kXmjUA1S1YyDBQ9XI/ZdnX30NJ6rxujeOn44mq9Wg7IQcW7ANEIt43jgGxK9iz211VlVBKQUQ5uYsQONzYZcCgicxJXBDhlahjXqJ77wiqBNYBkgU6hystWBmRBIhTmKE4tATGNzU2V773o3vLy5qLfzRgoD++V7Vwmogup5TvzmAXAUQISIdG9OeYY2eePHYiVu/sGuXjDjmqgYwxqRRhI+6WRXsxHdRYarOMad0VyNgOaumopla2gwLQxXWKEKNUVJ1qxctNBvvuw8t5P5gSXv7P/SW6Cvpa5k8GsltLrZd1W4kSlS1BODhfcPl3xupJzf2HziEfScHcGQiSsRaK+JhQtJV6qC+Vb1RHE/XfzI11Ddtvc8KIEkKIAaU6vH4jklNo5R0gpwUAIMVsAS4OIZLHIKA/ddEEDLQSoKVHS3xD33g4aCH5Y9721p+Ph3Mleu9bpgDyNXYQNu3240bN7gzisVnJtxndjz/4t3PHzzGE6ZkkkZEIL6wTgTnHNg36U51WxHP2ss+G7AwUQM8mtNiM6XICF4rwRrAwMEksS5sb9H7b7mFb1u8ELfe0PPfghifbg3p2abXycEkt9kcJ07XpgDAUBT9nyPV5GEthB/+wjd34tCZIQxOlqWcCCQoMgUhKAUA5xwSl8BY62t6TWSkaS0bMx3Tzfug+XOlTELaTDHpAoAKWFOG7Kz1VxnMvkPSifNMDwSI1BGoQ6dld/uiHnrkg+/jQuT+ZFFL8HNZ08zboekkB5CrZHtVC2uI6kfH679dM8Gv/a8vb68emIhLky6GIx+FqFMQM0QFBJfqNFP6dcJs3COzAQjNABjnk+a01oKJ4SSGxHWEpGiBur5iIN/y7geCLksji7s6+m9oLXw3EQ0BwG7VcG022Z5bbumaWEcUpeuta9/o+K8Xujr+r6889TL6jxyPBirVsJwIslSVEDeUOzNnyqmAjWnQ9jTmMM5TI5wNQJAuTWnqISIoSMWDSIpO0iQd3fgVDBjx9CTFpBq9/+7bw5t7Ove/75YbH2GmFz796a3mkUcekbdLx2IOIFfXK7MA9Nh47X8NxLrpk1/5hjtVrZoJVQgHECUYYoj6CCRbkZLy+lhizGWZ+hErINsN2eezRizMcKJwzlPQGwZCUnBSRxtRdPPi3vCmhb1Ye9NyFyr/VUcL/npJqX17c5oiv8tv64iDN2/eLFu2bJEzY2OrpdjxzpMjo3/Zf+SY3X30uDs2MqGRDWzNAQkMYIyPklNHidBEcMgEl7hpvG9zOujoLPY5Uh/TN+hIBKTaYHDwAOIHdIm4ofrJ6tDKQJeBe88dt5h1Nyx5eWl78Wt9LaVfeTuu+RxArv5GIyLSo5PRp49O1Ddt++qO+EwcB2UTIHZpIdApDFLxKFI4FgA8ZwBpjjiavbbZACROYlhiGLZp8V0auWKjCUIk2qqqizs7+N5b1+CuVYuwqq3ldxzw2Rair2evs1XVPOJDesnv+PW7jgHwtm3b0MzxpKqlUeD/3nt04EcqbJfv2Pm8HhkZw3A9Ig6KSNj4SIAISgYgwLnYz1Ww9/6hKT1Pelw1tNf8tMgF8cjNtMaFcBaA+G5dEmqksFQ9eCkcTCwoSozeUhB95J33h7cvXfjNG1vMtxJR+e3qMOUAcg1svH4gWAskJ+v4671nhn74b3d8vTYQSzEOioiEQKIwyn7+yTASJBDnEHJwUeBxwYtDCZx1omjGB+Q7VRiKgBUsDoESAsAtX9DqHl5/Txg4Gl/Y0bp7dWf4fUx8KivUp+mtJAeS68e2qpo7ALMOiNMqNFS1OOjwiDX4hZcPniwkxbZ7X3xtH/adOJmMJ4mtiCLRbJ7Cg4ekqVm/7mLPokDk00ekIJmKlHnaQJ9P7M5pH3AKRDr9AHTioCJgE4CMrxcyGzApKK6jmCS6pKOl/pF33F+8ubfzyaHXj330s5+9aeKRR/rtunXrorfj/c8B5BoBkc0AbSGSPQNjnzw4NPaDn3v2uWQExlYcoGobOViyDIVCRGGZ5/p75vT9DM/T1dwi71MInrSLaEoTUaEIxaGFKV61sDe4eWEPbl2+KCpB/m55b8cfClDrItrZlLpLs3E5mLxVbefOncH69evjpvX10N6RKjnRfzhdrS04OTaCg6eGcOD0aFRNnK0mCScECPsaB4vnqwKpr/ClyGAFabydprDOcWyaAWR6LWMuAHJu5xbDOZd2WCnUJSgUQt+JmMR6y+KF9D0b3o22OH525YvPvIc2bkyuJ2LEHEDe6iCyeTNt2bJFXjp6+tNHxic3/eNTzyaTJrQJh0jUT4+LakpFQnO/e3MAEEXGXjo1OsUqMKKNdmBC1u7o0UQUMCrgqK5FOF3W1co3LurB+nW3gWvl+uolC/9jO/A/iejwWX87bwMonym5ttfnNoAfOas1NVJ9kIEP7T0ztmJhX+dPvXJkEC8eOITDIyM4Xa64ioBs0MZx4iAqEPbrl5VALmMacZ45gR2gCivcUPublnpSnZZ2yhAkY1o4N201G4D4j6Y5AlHy2uji30PIAJIYlETaYTV515pbgjWLe0++65blf1oEfoeIJt7u4JEDyDVmjz76KD/yyCP2zjvvjF45NfjXe08P/8hXXnylNlpPihU1oLAAJUaS6iyTylxPgTkBiCOGEjXyw6yepM7zaSGti3BKKAcIk6+PiEKSCFYSGI2kuxTKDQu6eMM77+d4ZOxgX1vr/tuXLAhrdfx2awFfzEjzHlXlRwCbp7muKeCw/f393JyiUdUAQNu+kcrfnSmP321LLQteP3wSrx86kozVI4zVY1MFk5gAjglOPKtC1sahoiDx/G2sDoDzHFUU+UWlATLqEW5iZtDm5o9pR9jcjjFPhZWqgkrqCIHgVMEEhEwIXIySOizubMc7b7sZN/Z2Di8otT54Q2dxb74qcgC5tj29bdt406ZN7sWTg584Ojrxw59/amc8GEsQmRAaFCEEGCbAXU4AmQr1zwn3aYrjgZTTqXZFrInv1jImpZFXQBJYdQggCCWJVvX1hmuWLsGKvl50FY10tITHjDXfv7ylBUT0XCM9ohrc773dPCq5CqCxKz0bMs3xgXJ5aW9Ly7LDQ5PvCluC//TigVNuOKp17jlyFAfOnIlqjjgoFG2iDDEMUADldPhPFMZaECFV6fPyAtB0UDZlbAO5NHHFDdXAZgChc8Dj/MfYTClbhUKNd4pYAeN8nUWI4EQRGEIRDrZe0RWdbe6+1bcMve+eNUfCuP5jHcXiHlUt4DqfLp+L5eR41xqie9JCSbuzPvb80VP8kYce+MHPPrkzGVVjYygS79J5LebLtIwJgBFJE87UEKvy5HUpOaPADzimIBIwQ+EgSdTorIGxqCsjVkWNOHx1YESOjJa1s+UoegowK3raV9x2y5pnW1pasG948ndv6W49BeDzRLR7hgOBm65THqHMD1gwAGzevBlbtmyR9No2uokGkuTnANM5OHDqYxH0rj0njqH/1DgGypM4PjziJkUoQiFUayBUAFLAADkwGIYFYN+MoaqQRKAqnlYdkjXrAgBEg3TCfCq35JpnOdDUgTXPi50AWAsYiVEypCuX9iU/9C0bg7BSe67X0HekJI9MRPV81eQA8lYAEfr85z9fuG/54h96fbhMpfe/+wf+8etPJiOxs9YWkAjDIQIUMIYB8fURJp4WaMxV/3mmdkdNWymnJwum9NhBGUmdpn3zptHD3/g3AcQWYoUnRFEuRzg9UcOB4XF94eiw9HV06J2rV/9KEhQwOTryf5ys6x6p1/qXthd/Fak2RDNo7PRpFNzv/5lHKhcOGMGu9PPPbt7smq9pNkE9VMPfSIDe48MVPTxa+5aqKnbvP44jJ44nQ7WExyLmmBhKgZHAwKTpJlFtUtRMA17n05oiCUDp8GuWAs0YckFnBbc0pT2uZ8cPaZYra79VRUr+499D9ppp84dma1p9qpUBwDkPamnhXtXBQhE6hzYkesfCxfSB++4KegL8WNhZfHnnzp3BgQP352ssT2G9tWz37t3hunXrosHJ6o9za/FfffabL6zaffRUy2BdTEWBuvGzGUFa/HOJ+JCfbGODNQ9LXYiM51z5td4sZXC+1ySCz4G7GAVitFiTlAzJ0s6OcFlfN1qI0F4Ih25asdyExu4xkJ+/oS20AEaJ6EDza2WAMrFjh27cuDEfYDwLNABgB6Bnzyqo6j3HJiMRTW4shsFfvHHkpNTI9IxU6jg1NoEDJ0654WrV1RU2VuFIATXFOa2jWYvZs60XbaYdmfn7pQlArAqyZl5NW4JBgNO0VRBTE+VEBI3qvuphDFQjWAjaCOgpFeJ7Vi7X99291rSRfGxhS+HT+erJAeStvvkbQk7HItW9J4axY+fzemyigkkKKFJBYBlEgEs8XbsKQdknCIQAR97HM/rmU7xXEkCybISKA6mDVec9VBeLVZGOQmAWdndRX2cXFnR1YcWCbqxauACVsYmJWoLfam0N9ZbOIlWBXS1ET8x2/TYDtDk7j66z3HU6wEebAWz2h/V57/JwVX8hkjgYK1c1iaJV3Yt6f+Xg6RGMVCo4fOIkhsbHcWp83JWTRGuJQyxshRgwAZCmLt0FHBtXDkAAo5oqc2bDgT71KqkCoWZdMZqyMAAAHS9JREFUiyCQWmhcR8AEUgeKK1hQKuiNPQvw8H330K1LOsEOm7osbcvnlnIAuS7sUVX+qaNHC53Ll28cnEweGa3Vf/xLTz2H18+Mu4o445hgCmGqi85TQJJuKMnaFmVupHPzeMjNAh6+y8uzzHseIjgHJs9+SprAqKg1BkYJLcZIexCgu6PN3HzTTehoKWFpTxvGBofGW6z52splfYFU6zsWtRR/ZzYFxZ07d/rpy/t98uutlALbvl3thg2gXQCwaxeA+7F+/fklUlW1dLIcf7KSOBouV21be/tHx+t1jExO4PTQMF47eMRNRIJakqCeJByrg5qAEmYkopBM/pUYYPaDpfrm9/lCAGTW9+x0RgBpNml6njVTQk+1QNIJdWqkVDltCvEAyC5BAYLAxdJXCtx9N64INty1Bq2l4v+jldoX+tpLO/IW3RxArsd7papKxyZrf3F8ZHLjs/uOrXj18BE37hJTNxYxW79JJKtHZCpt2Ua7vBHInA4JAkQaiYdG3w2JphrTBMP+/QgcVNI5FGUwnCo0LlhDraHRvrbWcPmiXvS1t8FGMYqWz3S1tiWrlyywlVr8exK7bct6OwIAbxBRbab3s3X37vCm2lo9UOwnALhjtje+di3WesBJfJpRQ6wF0H8Bf/RaYB1RlNYaLADt7wf5H575RV4FkL2vTTNMO6evtWbYxwhurBL/etHi248PjicTtZodLVeZ///tnWuMXdd13/9r7X3ue94zfIkUqdKiFJFyYltx4saO6Rr9ELSG0RZUmrZJGwSIA9RoExRtgRaFqA9FWiBIWqBAgKIJ2g9JWrqAkQRuASWNaSdpHEBxVIvUm3pYfAxnyOG87uucs/fqh73PvefeuUNxJIp6rR8wmOFw7r3nnnvOWnuvx39VKosbvRS3Oj288uab2WY/lb4T9F1GDpQ4sjFPFbvDEXSgEPt7xEk440xAnBdD76IDKbeWv9UOJPwHD/+WipJzwMQCXcQdiI8TO6uSo5ancuLgfvqJz/wIGq771InF1k8T0Up8HUuq46YO5MNG1NtxAGRtTWbeSLf+6IU3r33y289eyLcosVtkkKNIFgpIRlPodxK7uWcOBAA4Jjp9FLEjgmGGOB+S9oNxonEehC8ZEMkg3qNqCORyYZ+5pq2gbqyZaTZottXCYr2O/a0GWvU6Hjx2CCurt/5XL89/t26NXZqdyy3glqaMAfAdIvre3l3gvQ2HdTP5Ys3i+GrP+a1+P9ns9Jwl/vz++em/9/3ra8gBLG9t48rGOja229ju99Hup7ixvpH3nEDYwjNb7zksNIgBwxDioDXlEWdfhFGt4gUmMfAC5N5BOOhC+V36j3ZzIGavZqasFo3bOxAplfmGkBaHtkIJ+nEEwMSSXQEgWSqLCbnPnnrEHpufe+3Y4sIf3DfD/5jCfJLQ5qTJcnUgH2ZExJ49e9b//a98ZaFnm0+9fG31h7594fneSi+vpGzYGYvcBzkGjnOhRUI5ZfkGv2fOYpcQFnPYHYkMjUYhZkeDqYkYCFXkCPkcAx7oIxnEWLZ4GGKI9wC8WGNRESBxTurVKmrVqhxYWjCL87NoVCwWZ2ZhIdg/38K1q9eXM6I/ricJV8l5w4TEGlSSCirGwBBg2IAJbqGWmO3M/cVsxf57EamuZ/ivzDDjLTluZ4+OtGpMLWMe7zr3qQT4lzf7PheBFXEABdn+PMvhnEOapsjEowug48G9fuqrRF9eOrCvst5Nsb7Vxnanj7XNLVxZvu56aZ/S1MumZLTtcnLOwwkgxAin04A4mlRPA0l0z0AUngpVdXFEsogAImHudxG2CqV1cLssRXZzICx4Fx1I+OIoLJpnHgZAkiQQH1SsE8mQOIe6TbID01PJZz52FA8e2PfmzFTrr+2v0yvnzok5cwZeezvUgXxkKOarL69v/0epN//Oi9eW7zv/F8/ihavLma83k8xU4cBw4kAgGDZRJnvnTc971NS6Ww6EYh1w0WMyflEOO4XDlyMgN8HBMMo5HYH30Wgx4JgKoVawD4O4WAAR5yBwBg7kBRVDVLFW5memKvNzc6gag9laBYYBaw2qxsCwgTWM6UYzSFwYRntzC+1O9zKY7YF9+w5MjtHI6JxtAcgQriyvXDXE0/uXFlppHgN44tFP0zA4STxcliPLc3gRrKUZ2s4hzx2uXl/GVqefOhFkXiDCEGYma6yPyeJUJI49HlpfERlJTI8MUSJAjOwIC4WNH8VcwvDz8BM+r7fi3XQgAOBk2E/CPjTZWssw4pBIjpp3bqFedZ/9xA9W7l9Y6E8nfCa79vqfPfzwwzeK+0gtijqQjxznRMzjRE5kfW49n/kPf/n8i39j21QW/uDpZ/KNnO2mA7wx4MQO6/LjjVgM6gFC5/h740Bi5cxtgkSF8SFgMI2OhMDRsFHUUYn7lzgKOEa+iwY2L/DewTsPyXMQgMSG98zhxHjxzoMINkpuGApyMSEXI0iIg6SLEzCzqVer5EWQpr1cJixcJ55TIdhqw2a5Q6/Xywlh7r3IsL/BiYd4H45ZAG9CdiicQzJCRI4AE0NQPu4wfWzUK6qNIDIIsJEP2bBBaTcV/o3ALGCEXUa58KJsHljGGvj2bDX26EH2kgOJITcnLkqRECwExqdokmCxauWTJz5Gjxw+hCMH5n7L5vgf8wn9fnw+TZSrA/nIh7MoGmJZbbc/1UHyuUtXV37tz5+/hOevXs/7xlqfWPTFgygZRCLKq+Y9y7zTnUtH3OllSLLT4AxWujFMQZ5go+UoG7zw/8FwCg0va4KHIB8ux2Wo7FrsumhQqzNYL8fpdDK4QUg84H1wVD6Ex8U5AQSGk2JkxbD5DTGkMvZ7AuAEEuP2JD4WOogHs4kd0RSdZByryiWhwGJnNfIZeMRoU3Qgw1U8CUYcSdmBDH0BxXeMCat7meDQac+f/91KomPCMZIAyHKwAdgA5B2sS6XmcvfQgX3285/8BKYMff3gbOtr+xrV3yndMxquUgeilG7eCsWxode6+c91nP8v3710Gd957sXsZj9NOgBSMXBEA32hwogWO5H3YgdCt7EUAycRHYjxQepbCIMwTaHOKgPTyjFkEwwgkSt1NcfdSlzpExGYh5VH4buA3KDneWBImQxIggxHYaBlpFHtDsM5hgd/HvIMiEOU/KgjK3ZnxIP9VzHmtQh7iQzzQ1TqACfsPra4cItCIaxFRINBTaMfzlC4MJTAFjkpGgmH3csdyEQHgjBiliUD+xwNiBzft0iffvhBHJ2fX90/1fyT+Qp+kogyEalAxy3fVVTK5MOyEgjloeZlwB4k+o1bueDHP/7Al5dmZ7/0rb/8nn9zs003MwdjzWAZ650bLg9LIQG5ZyuLgdgEUHIWgx1ErO8vkrsCB2fy0tFRHDoUQ1G+WJFLEfKBgQnhm8LuI4Y5jC2W8hBygI/GW8Ko09EzEPYyoSJsNDQVnK/sYdktY1IzwdkJFxPwxld4Mhg7XNaNCgnxCU5aJCjbls5wPiL9T4P3TbLz4x95L2ELEz+D0lDw98G6cxhS87DWS4MN5m3NPXrksH1wcb79gw/e941p4J8R0WUg9P8UCyxFdyDK7Vf8g9jum9v9X3egX/j2d5/BiysbWN7q+J7LOTcWji1SDzBbOOcACCrWQJjgXD7IP3gejY1LNGXsqTSjmkIH8I5dBE3cgQzyF2PuajSZTmOLWA9hh6EYEg8fQTSwm1J6jJRyKLHDLKyimUoO08enlDhfYpL9p13Cd7LHW6tk6OMxybgTKJ+WuEsZvi7teP4d877HjsljmPcoZ9cHORImTFRAk9LxDs7N6BwakrdjUGRwHU3adTrnwMSh2i7mh4gZee5C5TERLEn4nqfu2LQ1DyzN4tETJ3B4bt5xmn7x0HTjW+MhXrUM6kCUO3ciFoAwkfMiD7+xsvKflzvuE5dWbraeeelS/2YvrXY4gbc15GBkuYP3HswhAUzkwZ7gSeA5lM8OBew4NiUWuYtgyCc5EH+bAPj4SNE7MTxvZyzvbuGzSXeDlLdidxiGuxvhnLefP7qz45Hb+DmZ8JjRXcdOI49dPju6zTseuL7YJe5jh3jhTGQwLCrkm8gzLBgEhjDBi0PCALkMFZdjrtFMf+ivHK480PArnzpx3IuhXyEjX5+l+qsXRCqnCNm97tVRB6J8GD9jAYA1kUcd8NT1jc6Bb5z/s+yNm5tmS4i6bCljE+r7vYCZYIlC3hgEzz4uiMONHya5hVCGj/kIoWFl1MRdyAfBgWD3mLs6kDszGpMekVNQz2IZfoVlR8jJ+TiW1jNHV+LgnYMRhuEQunN5DkMOzQSYMtYfmWrSlz73V6kueO74bPI5IlorXu+b3/ymVUFNdSDK3dmK0BNBbI+IyK1tycenW/jrr6xu/8pLV5bxzGtv4M1bW26TQH0hdmRAHBPRUcFUSrHwYWijLJnNQc6dJtf875IleBsO5O1EImhvT0N7NcxyV45/r45o769Lux6NTN6M3bEDKctjTXqEZwyGjpXLsoslSShBDmXJwZllYKKwy3U5KgRURNy0JTq2NMePPXwCCxW7ffLg3L8ywP8komvnzp0zZ86c8eFUammuOhDl3QhrDcoX+yKnLq9u/UzfmJ/77kuX5i/duImXrq34PhtOycKJwJhkl1BPOcnMJdOxi8TFe7gD2e0V7lUX/jt3gHdnR7TXHUgo/5W3dDhUmhMz/tpF9ZuTSU5qvFSDBmXWzmVImGDFoeJzma/XskePHak8sDiPk4cX1hrV2r+ZM3iKiF4Zv64VdSDKu+tEDILeTxb/nVy8uvrfV7q9H7660Tny9MuvZBuZS9q5l9yDpJDwjiWkJBTLf3lgFEKCXeLM9HIx6qh0q99hYGTPF+C7Her5AH2O74kD8TTmQOIFwDIcPwsUzYdh4ZDGCYQAxXJgGkwBJJKB+KEgXEPsc5myhmaTxB1dnDFf/PQnkaT5s4vTzT9ZquKrxQ5D5dbVgSjvnQFiIsgTT5ylJ5980m+IPLSV4Q+vbbcPf+eZi7i2voUra7d83xMcE+dk4MlAhGDIhPkLFByHY8AzgX0+aIArjJCXYb9JubTJ4+0VhN69XMS9M/Dvh2PbzYHsNYRVHg9Q7DKKxQB8qOgysXNeiv4iZrhYAVYsMYLOFoVhUOJhvEPChATeH5xu8uH5Ofzox0+hlvXXTh6Y/XcG+E0iugnIoMdTHYc6EOV9QKhYofRKp3P/bL3+6bV++huvXVuTzdTNfH91Dc+//v10rdeljDjxSEBkwXE+hCNBBg8nHhwFDkMvQri8iE2Ykb3DEJE6kA+oAynrEI/8HHXVigbRoqFTvAexgZiQ83DiQc4jgcDkfViXYyqx6cGFBTx09FDlYKO+8ciRfdSoVX5pGvhjIno5Pr/KrKsDUd6PnDsn5vHHQ4du7NjF9RS/tb7VfqxHOPbspdfxvVdezzed504OzsCxgobhot4UxWR7UKKVkuIvT86B7LGL+3Y5kN2N9N25xN9J6Gxnn8a9D23dzST6yONLUUo2PDqnI+5QjAvnICgGCBgeVjwSn0mLxO1v1fhHHvkB/viJB9DfbP/58bnm6bDGCI1/MVSVaZ5DHYjyPg9rRYPn47Uh3W73gaRW+wfPvH6l1Zxd/BcvfP8K/t+l13Cj08Vau+v6IENJAjIWuQS9Xxo0DxZd17xLZ/beS2D34kDkdq+x26/fBRP1bjiQu1mF5SF7ciDl4odxqXcyDMMmqCL7kEepgeHSDC7rwoq42XoVC626OX5wCT9w9AgWaglcr/evHzq0ZAyWf5XoYDu+R9JQlToQ5YPrUEZCBh2RH7u1mf7TrTz90nOvX+aN3Feee+MNv7bdzdtZhjZsItYSE4FiKEMGORG65zuQsLreW/ktf0AcyHu5A+EJ1XMSX9sYDjkvCaEq5JnUvcuqzJipWnPi/vvM0aUF3L8wmzWt+VazVT87lUAaRP9X77gPHqqFpdzO8OUiwhcBu3r+vG8Q/amIfAeoVGYqx37U1Cr/9pFD+z7TMVR5+doynn79Gm5289w7Z7MsAwiw1oa06Zgjmdy69v6NUNwtxeL36liJ7ny9SGW5ExqTg4l9QcWmYzAmuejizxxAHhVrQWTcdMOaHz5+uHLf4gJmqhVwnv7pg/cv8SzwMwBeHVRUXbhQOXnyJKChKt2BKB/aHYkZVzLdFPlKz+PYM6++mrdT+UVpzLSeufAs1jsdbPR6vueFHDE5tgAn8MJwLlToWBNmVIv3oYKHGEwUku4EkLEQCHwxj9vHyp6BEOBAMCoa7DhZrzwPnnjiBV/oXw2tqwyFJIOo77BUzJeMMgOhtCxIbezuJybNBJcR43y7W7FwtX48TCS397XBUctYKG6narBQUNUV9rGUtlDYFMBHpd/CeXB4vIsKwJbNsKnUO7A4GPGgLJWqMTLfqPFcq4VTDz+CatbzNeN/+fh993GrWrmxr0a/Wj6yc6GsHI+rQq46EOUj5UwIgCmHuLb68uhGnv14mvV/7aXLV/y689VLyyu4fGsz7TjhvoPtOYEXA2Ns7BJwQSlXJDgQMHLv4UVgKlV4EWR5HgxetMYMDKXXR2ZXlFbO8SfHBAiXSoWiPS1NDOSo3FsMZdoZnBn7fSkkT9jbMC4zYXE91BMbuzFldCZK+S3uyFvQaLfejo7vqKYoXDR1cphvjhwCDxuHZ5GXwUz6gbO2BkSEzDn43MFSOP9GHBLyqBLyhiF/cLZROX7oIGYM908cu99UYJ5oVZtPLTXp6eK4viliT4cfne401IEoH3GeFklqFy/ScwAeP3UqjcZ2GgC/sdH53Y1eepJrtYWXr63gmZdezm5ub2M7y5A5cAo2DjFXUhg2Yvi47GZjoghvNPYs8HBxfkVhIe3AgPriko4xeqHhBMOhCm6oOy3nOsp98uKpZIff2r75Pd5BZjebKTz55hQa+r1S6MjvEIgpq5UROO6wjAzPSXEOB3kPDk0dOSSUZZfmlBDCvHkfx8UyPOAF3qVIJEPV2ny2WpX5ZgMnHziafOzgPvhOZ3uu1Xjh0ML0lxvANhFthvCUVICLOHnypBQNrMqHA82BKO+Ix0oG4dy5c+bixTNSGA4An2+LPNYAfspkc3OffeiLP3v5xhZWtzdw+eoyXnxzGW0h9NLM912GPjzAlh0YDgTvfQz6cJzRLbDledyEsIMBID5Gl2jU6IqMxnsoGlY/sniXkR0FjcnH3s6N8EDKPoyOlSgTP+ln9jEPtKOJglCKwI3pSoVwlB9MKRy02Iyt/2QQmpPSOHZfDNYq/3mcD0JCECGwNwiCA2HIvIm+xcLD55knl6NqgHqlwq1GDYuNaTz0wFF7aHEJxw/M4ebK5rkHl6Yv5/n0/64n9IelbSqdA/iUzuHQHYii7CW8RUQynjMRkZ9YbfdNu9933V73C7ZR/+cvX77h+t6b6zfXsLyxjss3b2ZdARzY5sxBx5VsWFWTgeEkhpN81FnyQ6NYvqJD8D7Ip4zkD3bOyxjKjFNMGJdzBcPMCiaEkqiQ/CDcpsOOBiGm8eS6lFb9Mpy8O3jIpNdlKVej0Ygj9Cxxrsnow7g0EIqijggRw4iJA19yEDwMPFhyYXF5lQQHZmeThakalmZn0apWMVer+BOHFnh7u/1PpqamXz7YrBkm+kbx7AMlXBGChqjUgSjKO3QmDMCeBfInx+r5RWShB8xttrOvX15dxbW1taQ5P/fQ6nYbL7z2Btba3Ww7z9HLM+TOJxkqEFMdMcIuBqCGsf3hKp4lKLqO6PaNDS8vjC3FncHO8a9FhKk0vKpstOOM9B2zsSb9PMGB+AkOBCUHwlETeXxQoIxMCCzlTFjgYxuPxF9KaTCVFQLHsb2AwBKhEmZwZHVrMGUNZmqJ+diRw3x4fg7bazcu7ZtutY/dd8jk6P/Dg43Gawi5r9XRTZwk0HGx6kAU5d3alQAw58+fBwBMmtdAAK52er++1un6LMt/vrkwb99cXcXNjU289NolbHQc2hkjzTOkWS6ZQHKJsijWUg4iIcDLMBdA44YcKHXIlzYriDsJ9iNDA/2gnJVCIj9WMxEVmk75SH5+0o01+lo8mMY42GkA8EXj5djOBD5GluJOiqh0zBSGew1zPgJGqKyKriM4GnKAc2IAsSKoiKBqEtSThOcaVSw0azh63xEszk7j4PwMsnYHWT/9T0f2z5o5i18iov74Z/XEE0/w6dOn+fTp04AmxNWBKMp75FTwNYDxNeDxM/BF2KMj8mN1YN/rnY5sbmzYaqX6OykZu7bVxeZ2F+1eH50sw3avj+1uitX1dXScz1Lv0c8cMucANokklZGpd4N+CIrjUgVwMSRkxMOUQkACHph0YoIQo6j+FQ5G3IxEzaT83iY6EIoZbGIaaeDz3o26oGLMrBgMciSEQQGBiAfERwdJoJgE4iwP4SrmzBhGYkPV2lytmsxPt9CsJJiu1TA/NYWpegP7WjXMVyvYXG//o9Z0fWPfbIMNsJ4Q/VFxKOfOicEZ4EwpdaQOQ1EHorzvuHDhQgU4iVOnRhOvIrIPAN8ErAPyrJP9rZkq/+Kr1zfcZrttepk7MT0/hxsbW9hst7Hd6eLS5evpepYjByHLc6R5Du9dAiaSOLxICINkt4CC/EbsHfFU7DQYzCHhHHY4MSzkBZZ4ZAh7WPFTqVwYKCfJScbnYIQHO5eXnI0fPM4aMxAmFPEg78GSA+Jh4IUJmTUWVWvADLRMgqla1Rw5fNhMN+to1WuYqdewub7WqVWTy1O1Gs+2mr5RSRwq9m+2gE4zyIVc2/E5nDwJ1aBS1IEoH8TdiQFA5wHg/Hm81YjSbZGfrQKffePWttvc2jJZ7hr7Dx3+uyvrXfS9R6fTxXavi8vXrmKr3ZZe1kcuQD/PkXmHzOXIhJCRhfeC3Hs475BLyJcklQqKuYw+zrcgIhKOUxtjjkFiQn1k11EkrQWA84VsFKTYghW7HIkilEWPinhUCEiIUbEW1cSimhhUiNCsVTHdqtPhgwfRrNfQqldRMRYLU024tI+VtbXfnKrV0Kw18mPTVdsDfrtO9H92O3/nRMwSQKfD6cYXvqCqt4o6EOVDFu4qOHv2LJ09exbF1yTBvY7IT213gSx1yLKUN7a7vjVd/eXpqcbRW50+MufR7fXQ6ffQSzN0cof1force+RZhjRzSF0O5zxyJ8icD44my7HdbqObpVkmIGGK2pFFL8YwGV84EoqaIAkBBkTEJK1GI6nYBASgVqvAMiNhwFgDaywMATOVKppJgka1hqlmDa1GHVVrMT/TQG+7v9budL7arNepnhip1StSD1XI7RrR742fjydEGPF8jWx/NCSlqANRPuIOxgLgixcvAgC+trrqn5ywaxGRBQDNaDypC2CjB/YC7/LsWKPO/22z3fW5c5w5D+c9vBe0211k3qOf9jlNc8+QI3NLS+ZWtw8w7ch/jDiOGMIiASoEGAYqSQUrK9eXrTU9A6ZWvS6JMbCGYK2BtRZG4JcWZznLsuc7PfmFRr1uZmpwAFAPL9Unouu3CwUCQJCY0gopRR2IouzVqQAAzsfvX7hLA4m2cvnJlsGXrnT6DuCoZ+JHnEhpdT8UH3Q5BCTzUw2qAV8lovV3chwlaZDRG1sHLynqQBTlrjuVd3TNF+q0dyvk886PR0NPijoQRfmgOSIDwISQ2ck9PDKE2LTCSVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEURVEU5YMOfRTftIgwAD7/Fn93GgAR5XqZKIqiKIqiKIruQPbO0yLJY0TZVZGf3wf89DKQZUCSARAfToZlwAJgQJoAGeBvTxOtiggRkegloyiKEvj/4jxJ5xfScgcAAAAASUVORK5CYII=" alt="Little Army bear logo" style="width:100%;max-width:340px;object-fit:contain">
      </div>
      <span class="float-pill fp1"><i></i> Newborn – 14Y</span>
      <span class="float-pill fp2"><i></i> Soft Fabrics</span>
      <span class="float-pill fp3"><i></i> Cash on Delivery</span>
      <span class="float-pill fp4"><i></i> Toys &amp; Gifts</span>
    </div>
  </div>
</section>

<div class="prl-marquee" aria-hidden="true">
  <div class="prl-marquee-track">
    <span class="marquee-pill"><b>&#10022;</b> Kids Wear (Newborn–14Y)</span>
    <span class="marquee-pill"><b>&#10022;</b> Ladies Fashion</span>
    <span class="marquee-pill"><b>&#10022;</b> Soft Toys &amp; Gifts</span>
    <span class="marquee-pill"><b>&#10022;</b> Cash on Delivery</span>
    <span class="marquee-pill"><b>&#10022;</b> Easy Size Exchange</span>
    <span class="marquee-pill"><b>&#10022;</b> Nationwide Pakistan Delivery</span>
    <span class="marquee-pill"><b>&#10022;</b> Kids Wear (Newborn–14Y)</span>
    <span class="marquee-pill"><b>&#10022;</b> Ladies Fashion</span>
    <span class="marquee-pill"><b>&#10022;</b> Soft Toys &amp; Gifts</span>
    <span class="marquee-pill"><b>&#10022;</b> Cash on Delivery</span>
    <span class="marquee-pill"><b>&#10022;</b> Easy Size Exchange</span>
    <span class="marquee-pill"><b>&#10022;</b> Nationwide Pakistan Delivery</span>
  </div>
</div>

<section class="cat-strip" id="catStrip">
  <div class="cat-grid" id="catGrid"></div>
</section>

<div id="shopSections"></div>

<section class="promo-banner-wrap">
  <div class="promo-banner">
    <div>
      <span class="eyebrow-pill">Combo &amp; Gift Deals</span>
      <h2>Mix any 3.<br><em>Save 10% instantly.</em></h2>
      <p>Build a complete kids' wardrobe or birthday gift box — combine Kids Wear, Ladies Wear, and Toys in one parcel with easy Cash on Delivery across Pakistan.</p>
      <button type="button" class="btn btn-gold" onclick="openBundleModal()">Start Building &rarr;</button>
    </div>
    <div class="bundle-orbs" aria-hidden="true">
      <div class="bundle-orb"><svg><use href="#ic-tshirt"/></svg></div>
      <div class="bundle-orb"><svg><use href="#ic-dress"/></svg></div>
      <div class="bundle-orb"><svg><use href="#ic-toy"/></svg></div>
      <div class="bundle-orb plus">+</div>
    </div>
  </div>
</section>

<section class="quiz-section" id="outfitQuiz">
  <div class="quiz-wrap">
    <div class="quiz-head">
      <span class="eyebrow-pill" style="background:#fff;color:var(--gold-ink);">Style Finder</span>
      <h2>Find your <em>perfect pick.</em></h2>
      <p>3 quick questions — hum aapke liye best Little Army items aur sizes suggest kar denge.</p>
    </div>
    <div class="quiz-card" id="quizCard"></div>
  </div>
</section>



<section class="about-section" id="about">
  <div class="about-card">
    <span class="eyebrow-pill about-pill">Our story</span>
    <h2>About Little Army</h2>
    <p id="aboutText"></p>
    <div class="about-actions">
      <a class="btn btn-teal" id="aboutLocationBtn" href="https://share.google/TpCA3x2Mi9t0YDbNF" target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        Our Location
      </a>
    </div>
  </div>
</section>

<section class="track-section" id="track">
  <div class="track-card">
    <h2>Track your order</h2>
    <p class="hint">Enter the Order ID you received on WhatsApp after checkout.</p>
    <div class="track-form">
      <input type="text" id="trackInput" placeholder="e.g. LA-48213">
      <button class="btn btn-teal" onclick="trackOrder()">Track</button>
    </div>
    <div class="track-result" id="trackResult"></div>
  </div>
</section>

<section class="faq-section" id="faq">
  <div class="faq-grid">
    <div class="faq-intro">
      <span class="eyebrow-pill" style="background:var(--sand);color:var(--gold-ink);">Questions</span>
      <h2>Frequently asked <em>questions.</em></h2>
      <p>Everything you need to know about Little Army sizing, fabrics, Cash on Delivery, and easy exchange.</p>
      <a class="faq-wa-pill" id="faqWhatsapp" href="https://wa.me/923124488456" target="_blank" rel="noopener noreferrer">Still unsure? Ask us on WhatsApp &rarr;</a>
    </div>
    <div class="faq-list">
      <div class="faq-item open"><button type="button" class="faq-q" onclick="toggleFaq(this)"><span class="fn">01</span><span>Kaun se kids sizes available hain?</span><span class="fp">+</span></button><div class="faq-a">Newborn se lekar 14 saal tak (Newborn, 0-3M, 3-6M, 6-12M, 1-2Y ... 13-14Y) aur Ladies wear mein XS se XXL aur Free Size. Har product par wahi exact sizes show hote hain jo available hain.</div></div>
      <div class="faq-item"><button type="button" class="faq-q" onclick="toggleFaq(this)"><span class="fn">02</span><span>Delivery kitne din mein hoti hai aur COD hai?</span><span class="fp">+</span></button><div class="faq-a">Poore Pakistan mein Cash on Delivery (COD) available hai. Order confirm hone ke baad aam taur par 2 se 4 working days mein parcel pohanch jata hai.</div></div>
      <div class="faq-item"><button type="button" class="faq-q" onclick="toggleFaq(this)"><span class="fn">03</span><span>Agar size chota ya bara ho jaye to exchange hoga?</span><span class="fp">+</span></button><div class="faq-a">Ji bilkul! Unused item tags aur packing ke sath easy size exchange ho jata hai. Bas Order ID aur photo WhatsApp par share kar dein.</div></div>
      <div class="faq-item"><button type="button" class="faq-q" onclick="toggleFaq(this)"><span class="fn">04</span><span>Promo code kaise lagta hai?</span><span class="fp">+</span></button><div class="faq-a">Apna bag khol kar "Checkout on WhatsApp" par click karein, Promo Code box mein apna code likhein aur "Apply" daba dein — discount foran total mein minus ho jayega.</div></div>
      <div class="faq-item"><button type="button" class="faq-q" onclick="toggleFaq(this)"><span class="fn">05</span><span>Aapki shop kahan hai?</span><span class="fp">+</span></button><div class="faq-a">Hamara store Dak Khana Road, Mandi Bahauddin 50400, Pakistan par hai. Upar "Our Location" button par click kar ke seedha Google Maps par rasta dekh sakte hain.</div></div>
    </div>
  </div>
</section>

<footer>
  <div class="newsletter-card">
    <div>
      <h4>The Little Army <em>Letter</em></h4>
      <p>New arrivals, seasonal drops, aur exclusive promo codes sab se pehle apne Email ya WhatsApp par payein.</p>
    </div>
    <form class="newsletter-form" onsubmit="submitNewsletter(event)">
      <input type="text" id="nlContact" placeholder="Email ya WhatsApp number (e.g. 03XX...)" required>
      <button type="submit" class="btn btn-gold btn-sm">Subscribe &rarr;</button>
      <div class="newsletter-msg" id="nlMsg"></div>
    </form>
  </div>
  <div class="footer-inner">
    <div>
      <span class="brand-word"><span class="t1">Little</span> <span class="t2">Army</span></span>
      <p>Kids wear, ladies fashion &amp; adorable toys — curated in Mandi Bahauddin and shipped across Pakistan with Cash on Delivery.</p><div class="pay-badges"><span class="pay-badge">Cash on Delivery</span><span class="pay-badge">JazzCash</span><span class="pay-badge">Bank Transfer</span></div>
    </div>
    <div>
      <h5>Shop</h5>
      <ul id="footerCats"></ul>
    </div>
    <div>
      <h5>Get in touch</h5>
      <ul>
        <li><a id="footerWhatsapp" href="#" target="_blank" rel="noopener">WhatsApp us</a></li>
        <li id="footerAddress">Dak Khana Road, Mandi Bahauddin 50400, Pakistan</li>
      </ul>
    </div>
  </div>
  <div class="footer-bottom">
    <span>© 2026 Little Army. All rights reserved.</span>
    <span>Made with 🧸 for kids &amp; their moms</span>
  </div>
</footer>

<button class="bot-fab" id="botFab" type="button" onclick="toggleBot()" aria-label="Open Little Army AI Assistant">
  <img id="botFabLogo" alt="Little Army">
</button>

<section class="bot-panel" id="botPanel" aria-label="Little Army AI Assistant">
  <div class="bot-head">
    <div class="bot-head-avatar"><img id="botHeadLogo" alt="Little Army"></div>
    <div class="bot-head-info">
      <strong>Little Army AI</strong>
      <span><i class="bot-dot"></i> Online &middot; Ask anything</span>
    </div>
    <button class="bot-close" type="button" onclick="toggleBot(false)" aria-label="Close chat">
      <svg width="16" height="16"><use href="#ic-close"/></svg>
    </button>
  </div>
  <div class="bot-messages" id="botMessages"></div>
  <div class="bot-chips" id="botChips"></div>
  <form class="bot-form" onsubmit="submitBotMessage(event)">
    <input type="text" id="botInput" placeholder="Ask about sizes, prices, location..." autocomplete="off">
    <button class="bot-send" type="submit">Send</button>
  </form>
</section>

<a class="whatsapp-fab" id="fabWhatsapp" href="#" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">
  <svg viewBox="0 0 32 32" fill="currentColor"><path d="M16 2C8.3 2 2 8.3 2 16c0 2.6.7 5.1 2 7.3L2 30l6.9-1.8c2.1 1.2 4.6 1.8 7.1 1.8 7.7 0 14-6.3 14-14S23.7 2 16 2zm0 25.5c-2.3 0-4.5-.6-6.4-1.8l-.5-.3-4.1 1.1 1.1-4-.3-.5C4.6 20.1 4 18.1 4 16 4 9.4 9.4 4 16 4s12 5.4 12 12-5.4 11.5-12 11.5zm6.6-8.9c-.4-.2-2.1-1-2.4-1.2-.3-.1-.6-.2-.8.2-.2.4-.9 1.2-1.2 1.4-.2.2-.4.3-.8.1-.4-.2-1.6-.6-3-1.9-1.1-1-1.9-2.2-2.1-2.6-.2-.4 0-.6.2-.8.2-.2.4-.4.5-.7.2-.2.2-.4.4-.7.1-.2 0-.5 0-.7-.1-.2-.8-2-1.1-2.7-.3-.7-.6-.6-.8-.6h-.7c-.2 0-.6.1-.9.4-.3.4-1.2 1.2-1.2 2.8s1.2 3.3 1.4 3.5c.2.2 2.4 3.6 5.7 5.1.8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 2.1-.9 2.4-1.7.3-.8.3-1.5.2-1.7-.1-.2-.3-.3-.7-.5z"/></svg>
</a>

<div class="overlay" id="overlay" onclick="closeAllOverlays()"></div>
<aside class="drawer" id="cartDrawer">
  <div class="drawer-head">
    <h3>Your bag</h3>
    <button class="drawer-close" onclick="closeCart()"><svg width="22" height="22"><use href="#ic-close"/></svg></button>
  </div>
  <div class="drawer-body" id="drawerBody"></div>
  <div class="drawer-foot" id="drawerFoot" style="display:none">
    <div class="subtotal-row"><span>Subtotal</span><span id="cartSubtotal">Rs. 0</span></div>
    <button class="btn btn-coral btn-block" onclick="openCheckout()">Checkout on WhatsApp</button>
  </div>
</aside>

<div class="modal" id="checkoutModal">
  <div class="modal-card">
    <h3>Almost there 🎉</h3>
    <p class="sub">Share your details — we'll confirm your order on WhatsApp and generate your tracking ID.</p>
    <div class="field"><label>Full name</label><input type="text" id="custName" placeholder="Your name"></div>
    <div class="field-row">
      <div class="field"><label>WhatsApp number</label><input type="tel" id="custPhone" placeholder="03XX XXXXXXX"></div>
      <div class="field"><label>City</label><input type="text" id="custCity" placeholder="e.g. Lahore"></div>
    </div>
    <div class="field"><label>Delivery address</label><textarea id="custAddress" placeholder="House #, street, area"></textarea></div>
    <div class="field"><label><input type="checkbox" id="offersOk" style="width:auto"> Mujhe WhatsApp par offers bhejein</label></div>
    <div class="field">
      <label>Promo code (optional)</label>
      <div style="display:flex;gap:8px;">
        <input type="text" id="promoInput" placeholder="e.g. EID20" style="flex:1;text-transform:uppercase;">
        <button type="button" class="btn btn-teal btn-sm" id="promoApplyBtn" onclick="applyPromoCode()" style="white-space:nowrap;">Apply</button>
      </div>
      <div id="promoMsg" style="font-size:0.8rem;font-weight:700;margin-top:6px;"></div>
    </div>
    <div id="checkoutSummary" style="background:var(--card-bg);border:1px solid var(--border-soft);border-radius:12px;padding:10px 14px;margin-bottom:14px;font-size:0.88rem;font-weight:700;"></div>
    <button class="btn btn-coral btn-block" onclick="submitCheckout()">Place order &amp; open WhatsApp</button>
    <button class="btn btn-outline btn-block" style="margin-top:10px" onclick="closeCheckout()">Cancel</button>
  </div>
</div>


<div class="modal" id="searchModal" onclick="if(event.target===this) closeSearch()">
  <div class="modal-card search-modal-card">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <h3 style="margin:0;">Search Little Army</h3>
      <button type="button" class="drawer-close" onclick="closeSearch()" aria-label="Close"><svg width="22" height="22"><use href="#ic-close"/></svg></button>
    </div>
    <div class="search-box-wrap">
      <input type="text" id="searchInput" placeholder="Search hoodie, frock, romper, toys, ladies..." oninput="renderSearchResults()" autocomplete="off">
    </div>
    <div class="search-results" id="searchResults"></div>
  </div>
</div>

<div class="modal" id="bundleModal" onclick="if(event.target===this) closeBundleModal()">
  <div class="modal-card bundle-modal-card">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
      <h3 style="margin:0;">Build Your Own Bundle</h3>
      <button type="button" class="drawer-close" onclick="closeBundleModal()" aria-label="Close"><svg width="22" height="22"><use href="#ic-close"/></svg></button>
    </div>
    <p class="sub" style="margin-bottom:10px;">Koi bhi 3 items select karein aur extra <strong>10% bundle discount</strong> payein!</p>
    <div class="bundle-slots" id="bundleSlots"></div>
    <div class="bundle-tabs" id="bundleTabs"></div>
    <div class="bundle-pick-grid" id="bundlePickGrid"></div>
    <div class="bundle-foot">
      <div id="bundleTotalText" style="font-weight:700;color:var(--dark);font-size:0.95rem;">Select 3 items</div>
      <button type="button" class="btn btn-gold btn-sm" id="bundleAddBtn" onclick="addBundleToCart()" disabled>Add Bundle to Bag &rarr;</button>
    </div>
  </div>
</div>

<button type="button" class="scroll-top-btn" id="scrollTopBtn" onclick="window.scrollTo({top:0,behavior:'smooth'})" aria-label="Scroll to top">&uarr;</button>

<div class="proof-toast" id="proofToast" role="status" aria-live="polite">
  <i class="proof-dot"></i>
  <div class="proof-text" id="proofText"></div>
  <button type="button" class="proof-close" onclick="dismissProofToast()" aria-label="Dismiss">&times;</button>
</div>

<div class="toast" id="toast"></div>

<script>
let SETTINGS = { whatsapp:'', shopName:'Little Army' };
let CATEGORIES = [];
let NAV_DROPDOWNS = [];
let PRODUCTS = [];
let cart = JSON.parse(localStorage.getItem('la_cart') || '[]');
let selectedSize = {};
let appliedPromo = null;
const TINTS = [
  {bg:'#F5E6D3', fg:'#8D6B42', section:'var(--cream)'},
  {bg:'#FFE9E2', fg:'#8A5A3C', section:'var(--paper)'},
  {bg:'#ECEEE7', fg:'#5F7257', section:'var(--cream)'},
];

async function loadData(){
  const [settings, navDropdowns, categories, products] = await Promise.all([
    fetch('/api/settings').then(r=>r.json()),
    fetch('/api/nav-dropdowns').then(r=>r.json()).catch(()=>[]),
    fetch('/api/categories').then(r=>r.json()),
    fetch('/api/products').then(r=>r.json()),
  ]);
  SETTINGS = settings;
  NAV_DROPDOWNS = Array.isArray(navDropdowns) ? navDropdowns : [];
  CATEGORIES = categories;
  PRODUCTS = products;

  document.getElementById('footerWhatsapp').href = 'https://wa.me/' + settings.whatsapp;
  document.getElementById('footerWhatsapp').textContent = 'WhatsApp: ' + settings.whatsapp;
  document.getElementById('fabWhatsapp').href = 'https://wa.me/' + settings.whatsapp;
  const fwa = document.getElementById('faqWhatsapp');
  if (fwa && settings.whatsapp) fwa.href = 'https://wa.me/' + settings.whatsapp;
  document.getElementById('footerAddress').textContent = settings.address || '';
  document.getElementById('aboutText').textContent = settings.aboutText || '';
  const locBtn = document.getElementById('aboutLocationBtn');
  const locUrl = (settings.locationUrl || '').trim();
  if (locUrl && (locUrl.startsWith('https://') || locUrl.startsWith('http://'))) {
    locBtn.href = locUrl;
    locBtn.style.display = 'inline-flex';
  } else {
    locBtn.style.display = 'none';
  }

  renderNav();
  renderHeroCtas();
  renderCatGrid();
  renderShopSections();
  renderFooterCats();
  renderQuiz();
  renderCart();
}

function renderNav(){
  const nav = document.getElementById('navCategories');
  const parts = [];
  const validIds = new Set(NAV_DROPDOWNS.map(d => d.id));
  NAV_DROPDOWNS.forEach(dd => {
    const items = CATEGORIES.filter(c => c.dropdown === dd.id);
    if(!items.length) return;
    const links = items.map(c => {
      const disc = Number(c.discount) || 0;
      const badge = disc > 0 ? '<span class="nav-dd-disc">-' + disc + '%</span>' : '';
      return '<a href="#cat-' + escHtml(c.id) + '" onclick="closeAllNavMenus()"><span>' + escHtml(c.name) + '</span>' + badge + '</a>';
    }).join('');
    parts.push(
      '<div class="nav-dd">' +
        '<button type="button" class="nav-dd-btn" onclick="toggleNavDropdown(this, event)">' +
          '<span>' + escHtml(dd.name) + '</span>' +
          '<svg class="nav-dd-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' +
        '</button>' +
        '<div class="nav-dd-menu">' + links + '</div>' +
      '</div>'
    );
  });
  CATEGORIES.filter(c => !c.dropdown || !validIds.has(c.dropdown)).forEach(c => {
    parts.push('<a href="#cat-' + escHtml(c.id) + '" onclick="closeAllNavMenus()">' + escHtml(c.name) + '</a>');
  });
  nav.innerHTML = parts.join('');
}
function toggleNavDropdown(btn, e){
  if(e){ e.preventDefault(); e.stopPropagation(); }
  const dd = btn.closest('.nav-dd');
  const willOpen = !dd.classList.contains('open');
  document.querySelectorAll('.nav-dd.open').forEach(el => el.classList.remove('open'));
  if(willOpen) dd.classList.add('open');
}
function closeAllNavMenus(){
  document.querySelectorAll('.nav-dd.open').forEach(el => el.classList.remove('open'));
  closeNav();
}
document.addEventListener('click', (e) => {
  if(!e.target.closest('.nav-dd')){
    document.querySelectorAll('.nav-dd.open').forEach(el => el.classList.remove('open'));
  }
});
function toggleFaq(btn){
  const item = btn.closest('.faq-item');
  if(!item) return;
  item.classList.toggle('open');
}
function renderHeroCtas(){
  const el = document.getElementById('heroCtas');
  el.innerHTML = CATEGORIES.slice(0,2).map((c,i) =>
    '<a href="#cat-' + c.id + '" class="btn ' + (i===0?'btn-gold':'btn-link') + '">Shop ' + escHtml(c.name) + (i===0?' &rarr;':' &darr;') + '</a>'
  ).join('');
}
function renderCatGrid(){
  const el = document.getElementById('catGrid');
  el.innerHTML = CATEGORIES.map((c,i) => {
    const t = TINTS[i % TINTS.length];
    const count = PRODUCTS.filter(p=>p.category===c.id).length;
    const disc = Number(c.discount) || 0;
    const discBadge = disc > 0 ? '<span class="cat-disc-badge">' + disc + '% OFF</span>' : '';
    const catIcon = /toy/i.test(c.id + ' ' + c.name) ? 'ic-toy' : 'ic-tshirt';
    return '<a href="#cat-' + c.id + '" class="cat-card" style="background:linear-gradient(135deg,' + t.bg + ',var(--cream-2))">' +
      '<svg style="color:' + t.fg + '"><use href="#' + catIcon + '"/></svg>' +
      discBadge +
      '<h3>' + escHtml(c.name) + '</h3><p>' + count + ' item' + (count===1?'':'s') + '</p></a>';
  }).join('');
}
function renderFooterCats(){
  const el = document.getElementById('footerCats');
  el.innerHTML = CATEGORIES.map(c => '<li><a href="#cat-' + c.id + '">' + c.name + '</a></li>').join('') +
    '<li><a href="#track">Track Order</a></li>';
}

function renderShopSections(){
  const wrap = document.getElementById('shopSections');
  wrap.innerHTML = '';
  CATEGORIES.forEach((cat, i) => {
    const t = TINTS[i % TINTS.length];
    const items = PRODUCTS.filter(p => p.category === cat.id);
    const section = document.createElement('section');
    section.className = 'shop-section';
    section.id = 'cat-' + cat.id;
    section.style.background = t.section;

    let gridHtml = '';
    if(items.length === 0){
      gridHtml = '<p class="empty-note">No products in this category yet.</p>';
    } else {
      gridHtml = '<div class="product-grid">' + items.map(p => productCardHtml(p, t)).join('') + '</div>';
    }

    const catDisc = Number(cat.discount) || 0;
    const catDiscPill = catDisc > 0 ? '<span class="eyebrow-pill eyebrow-disc">' + catDisc + '% OFF</span>' : '';
    const secNum = (i < 9 ? '0' : '') + (i + 1);
    section.innerHTML =
      '<div class="section-head"><div class="section-head-left">' +
      '<span class="section-num">' + secNum + '</span><div>' +
      '<span class="eyebrow-pill" style="background:' + t.bg + ';color:' + t.fg + '">' + escHtml(cat.name) + '</span>' + catDiscPill +
      '<h2>' + escHtml(cat.name) + '</h2>' +
      '<p>' + items.length + ' piece' + (items.length===1?'':'s') + ' available</p>' +
      '</div></div></div>' + gridHtml;
    wrap.appendChild(section);
  });
}

function escHtml(v){
  return String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function productCardHtml(p, t){
  const sizes = Array.isArray(p.sizes) ? p.sizes.map(s => String(s).trim()).filter(Boolean) : [];
  selectedSize[p.id] = sizes[0] || '';
  const sizeChips = sizes.map((s,i) =>
    '<button class="size-chip ' + (i===0?'active':'') + '" data-size="' + escHtml(s) + '" onclick="pickSize(this)">' + escHtml(s) + '</button>'
  ).join('');
  const sizeRowHtml = sizes.length
    ? '<div class="size-row" id="sizes-' + p.id + '" data-pid="' + p.id + '">' + sizeChips + '</div>'
    : '';
  const basePrice = Number(p.price) || 0;
  const effDisc = Number(p.effectiveDiscount) || 0;
  const finalPrice = effDisc > 0 ? (Number(p.finalPrice) || Math.round(basePrice * (1 - effDisc / 100))) : basePrice;
  const discBadge = effDisc > 0 ? '<span class="disc-badge">-' + effDisc + '%</span>' : '';
  const priceHtml = effDisc > 0
    ? '<div class="price"><span class="price-sale">Rs. ' + finalPrice.toLocaleString() + '</span><span class="price-old">Rs. ' + basePrice.toLocaleString() + '</span></div>'
    : '<div class="price">Rs. ' + basePrice.toLocaleString() + '</div>';
  return '<div class="product-card">' +
    '<div class="product-art" style="background:' + t.bg + ';color:' + t.fg + '">' + discBadge + (p.image ? '<img src="' + escHtml(p.image) + '" alt="' + escHtml(p.name) + '" style="width:100%;height:100%;object-fit:contain">' : '<svg><use href="#' + p.icon + '"/></svg>') + '</div>' +
    '<h4>' + escHtml(p.name) + '</h4>' +
    priceHtml +
    sizeRowHtml +
    '<div style="font-size:13px;text-align:left;margin:8px 0">' + (p.reviews || []).map(function(r){ return '<p style="margin:4px 0;overflow-wrap:anywhere"><b>' + escHtml(r.name) + '</b> <span style="color:#b7791f">' + '★'.repeat(r.rating) + '</span><br>' + escHtml(r.text.slice(0, 120)) + '</p>'; }).join('') + '</div>' +
    '<button class="btn btn-teal btn-sm" onclick="addToCart(\\'' + p.id + '\\')">Add to bag &rarr;</button>' +
    '</div>';
}

function pickSize(btn){
  const row = btn.closest('.size-row');
  if(!row) return;
  const id = row.dataset.pid;
  selectedSize[id] = btn.dataset.size;
  row.querySelectorAll('.size-chip').forEach(c=>c.classList.remove('active'));
  btn.classList.add('active');
}

function addToCart(id){
  const p = PRODUCTS.find(x=>x.id===id);
  if(p && window.LAtrack) window.LAtrack('add_to_cart',{label:p.name,productId:id});
  if(!p) return;
  const size = selectedSize[id];
  const basePrice = Number(p.price) || 0;
  const effDisc = Number(p.effectiveDiscount) || 0;
  const finalPrice = effDisc > 0 ? (Number(p.finalPrice) || Math.round(basePrice * (1 - effDisc / 100))) : basePrice;
  const existing = cart.find(c=>c.id===id && c.size===size && !c.deal);
  if(existing){
    existing.qty += 1;
    existing.price = finalPrice;
    existing.originalPrice = basePrice;
    existing.discount = effDisc;
  } else {
    cart.push({id:p.id, name:p.name, price:finalPrice, originalPrice:basePrice, discount:effDisc, icon:p.icon, category:p.category, size, qty:1});
  }
  saveCart();
  renderCart();
  showToast(p.name + ' added to bag');
}

function tintForCategory(catId){
  const idx = CATEGORIES.findIndex(c=>c.id===catId);
  return TINTS[(idx<0?0:idx) % TINTS.length];
}

function changeQty(idx, delta){
  if(cart[idx].deal && delta > 0){ showToast('Deal sirf 1 piece par hai'); return; }
  cart[idx].qty += delta;
  if(cart[idx].qty <= 0) cart.splice(idx,1);
  saveCart();
  renderCart();
}
function removeItem(idx){ cart.splice(idx,1); saveCart(); renderCart(); }
function saveCart(){ localStorage.setItem('la_cart', JSON.stringify(cart)); }
function cartSubtotal(){ return cart.reduce((s,c)=>s + c.price*c.qty, 0); }

function renderCart(){
  const body = document.getElementById('drawerBody');
  const foot = document.getElementById('drawerFoot');
  const count = cart.reduce((s,c)=>s+c.qty,0);
  document.getElementById('cartCount').textContent = count;

  if(cart.length === 0){
    body.innerHTML = '<div class="drawer-empty"><svg><use href="#ic-cart"/></svg><p>Your bag is empty.<br>Add something cute!</p></div>';
    foot.style.display = 'none';
    return;
  }
  foot.style.display = 'block';
  body.innerHTML = cart.map((c,idx) => {
    const t = tintForCategory(c.category);
    const hasDisc = Number(c.discount) > 0 && Number(c.originalPrice) > Number(c.price);
    const priceHtml = hasDisc
      ? '<div class="ci-price"><span class="price-sale">Rs. ' + (c.price*c.qty).toLocaleString() + '</span><br><span class="price-old">Rs. ' + (c.originalPrice*c.qty).toLocaleString() + '</span></div>'
      : '<div class="ci-price">Rs. ' + (c.price*c.qty).toLocaleString() + '</div>';
    return '<div class="cart-item">' +
      '<div class="ci-art" style="background:' + t.bg + ';color:' + t.fg + '"><svg><use href="#' + c.icon + '"/></svg></div>' +
      '<div class="ci-info"><h5>' + escHtml(c.name) + '</h5>' +
      (c.size ? '<div class="ci-meta">Size: ' + escHtml(c.size) + '</div>' : '') +
      (c.deal ? '<div class="ci-meta" style="color:var(--gold-ink);">Bundle &middot; ' + c.discount + '% OFF</div>' : (hasDisc ? '<div class="ci-meta" style="color:var(--coral-700);">' + c.discount + '% OFF</div>' : '')) +
      '<div class="qty-row"><button class="qty-btn" onclick="changeQty(' + idx + ',-1)">-</button>' +
      '<span>' + c.qty + '</span><button class="qty-btn" onclick="changeQty(' + idx + ',1)">+</button></div>' +
      '<button class="ci-remove" onclick="removeItem(' + idx + ')">Remove</button></div>' +
      priceHtml + '</div>';
  }).join('');
  document.getElementById('cartSubtotal').textContent = 'Rs. ' + cartSubtotal().toLocaleString();
}

function openCart(){ document.getElementById('cartDrawer').classList.add('open'); document.getElementById('overlay').classList.add('open'); }
function closeCart(){ document.getElementById('cartDrawer').classList.remove('open'); document.getElementById('overlay').classList.remove('open'); }
function openCheckout(){
  if(cart.length === 0) return;
  closeCart();
  renderCheckoutSummary();
  document.getElementById('checkoutModal').classList.add('open');
}
function closeCheckout(){ document.getElementById('checkoutModal').classList.remove('open'); }
function renderCheckoutSummary(){
  const box = document.getElementById('checkoutSummary');
  if(!box) return;
  const sub = cartSubtotal();
  if(appliedPromo && sub < (appliedPromo.minOrder || 0)){
    appliedPromo = null;
    const pm = document.getElementById('promoMsg');
    if(pm){ pm.textContent = 'Cart amount min order se kam hai — promo code hat gaya.'; pm.style.color = 'var(--coral-700)'; }
  }
  const disc = appliedPromo ? Math.min(sub, Number(appliedPromo.discountAmount) || 0) : 0;
  const total = Math.max(0, sub - disc);
  let html = '<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Subtotal</span><span>Rs. ' + sub.toLocaleString() + '</span></div>';
  if(appliedPromo && disc > 0){
    html += '<div style="display:flex;justify-content:space-between;margin-bottom:4px;color:var(--coral-700);"><span>Promo (' + escHtml(appliedPromo.code) + ') <a href="#" onclick="clearPromoCode(event)" style="font-size:0.74rem;color:var(--ink-soft);margin-left:4px;">Remove</a></span><span>-Rs. ' + disc.toLocaleString() + '</span></div>';
  }
  html += '<div style="display:flex;justify-content:space-between;font-size:1rem;font-weight:800;border-top:1px dashed var(--border-soft);padding-top:6px;margin-top:4px;"><span>Total</span><span>Rs. ' + total.toLocaleString() + '</span></div>';
  box.innerHTML = html;
}
async function applyPromoCode(){
  const inp = document.getElementById('promoInput');
  const msg = document.getElementById('promoMsg');
  const code = (inp.value || '').trim().toUpperCase();
  if(!code){ msg.textContent = 'Promo code enter karein.'; msg.style.color = 'var(--coral-700)'; return; }
  try{
    const res = await fetch('/api/promo/validate', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ code, subtotal: cartSubtotal() })
    });
    const data = await res.json();
    if(!res.ok){
      appliedPromo = null;
      msg.textContent = data.error || 'Invalid promo code.';
      msg.style.color = 'var(--coral-700)';
      renderCheckoutSummary();
      return;
    }
    appliedPromo = data;
    inp.value = data.code;
    msg.textContent = 'Applied! ' + data.label + ' (-Rs. ' + Number(data.discountAmount).toLocaleString() + ')';
    msg.style.color = 'var(--teal-700)';
    renderCheckoutSummary();
  }catch(err){
    msg.textContent = 'Promo verify nahi ho saka.';
    msg.style.color = 'var(--coral-700)';
  }
}
function clearPromoCode(e){
  if(e) e.preventDefault();
  appliedPromo = null;
  document.getElementById('promoInput').value = '';
  document.getElementById('promoMsg').textContent = '';
  renderCheckoutSummary();
}
function closeAllOverlays(){ closeCart(); }
function toggleNav(){ document.getElementById('mainNav').classList.toggle('open'); }
function closeNav(){ document.getElementById('mainNav').classList.remove('open'); }

function genOrderId(){ return 'LA-' + Math.floor(10000 + Math.random()*89999); }

async function submitCheckout(){
  const name = document.getElementById('custName').value.trim();
  const phone = document.getElementById('custPhone').value.trim();
  const city = document.getElementById('custCity').value.trim();
  const address = document.getElementById('custAddress').value.trim();

  if(!name || !phone || !address){ showToast('Please fill in name, phone and address'); return; }

  const payload = {
    name, phone, city, address, sessionId: (function(){try{return localStorage.getItem('la_visitor_session')||'';}catch(e){return '';}})(), offersOk: document.getElementById('offersOk').checked,
    items: cart.map(c=>({id:c.id, name:c.name, size:c.size, qty:c.qty, price:c.price, deal:c.deal})),
    promoCode: appliedPromo ? appliedPromo.code : '',
    total: cartSubtotal(),
  };

  let order;
  try{
    const res = await fetch('/api/orders', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
    if(res.status === 409){ cart = cart.filter(c=>!c.deal); saveCart(); renderCart(); closeCheckout(); showToast('Deal expire ho gayi, bot se dobara baat karein'); return; }
    if(!res.ok) throw new Error('Server error');
    order = await res.json();
  }catch(err){
    const pDisc = appliedPromo ? Math.min(payload.total, Number(appliedPromo.discountAmount) || 0) : 0;
    order = Object.assign({ id: genOrderId(), createdAt:new Date().toISOString(), status:'Order placed', promoCode: appliedPromo ? appliedPromo.code : '', promoDiscount: pDisc, savings: pDisc, total: Math.max(0, payload.total - pDisc) }, payload);
    const orders = JSON.parse(localStorage.getItem('la_orders') || '{}');
    orders[order.id] = order;
    localStorage.setItem('la_orders', JSON.stringify(orders));
  }

  const orderItems = order.items || payload.items;
  const lines = [
    'New order from Little Army website',
    'Order ID: ' + order.id,
    'Name: ' + name,
    'Phone: ' + phone,
    'City: ' + city,
    'Address: ' + address,
    '',
    'Items:',
  ].concat(orderItems.map(i => '- ' + i.name + (i.size ? ' (' + i.size + ')' : '') + ' x' + i.qty + ' \\u2014 Rs. ' + (i.price*i.qty).toLocaleString() + (i.discount > 0 ? ' (' + i.discount + '% OFF)' : '')))
   .concat(order.promoCode && order.promoDiscount > 0 ? ['', 'Promo Code (' + order.promoCode + '): -Rs. ' + Number(order.promoDiscount).toLocaleString()] : [])
   .concat(order.savings > 0 ? ['Total Saved: Rs. ' + Number(order.savings).toLocaleString()] : [])
   .concat(['', 'Total: Rs. ' + Number(order.total).toLocaleString()]);

  const msg = encodeURIComponent(lines.join('\\n'));
  window.open('https://wa.me/' + SETTINGS.whatsapp + '?text=' + msg, '_blank');

  cart = [];
  appliedPromo = null;
  document.getElementById('promoInput').value = '';
  document.getElementById('promoMsg').textContent = '';
  saveCart();
  renderCart();
  closeCheckout();
  showToast('Order ' + order.id + ' placed! Check WhatsApp to confirm.');
}

async function trackOrder(){
  const id = document.getElementById('trackInput').value.trim().toUpperCase();
  const resultBox = document.getElementById('trackResult');
  if(!id){ resultBox.innerHTML = '<p class="track-empty">Please enter an Order ID.</p>'; return; }
  resultBox.innerHTML = '<p class="track-empty">Checking...</p>';

  let order = null;
  try{
    const res = await fetch('/api/orders/' + id);
    if(res.ok) order = await res.json();
  }catch(err){}

  if(!order){
    const orders = JSON.parse(localStorage.getItem('la_orders') || '{}');
    order = orders[id] || null;
  }
  if(!order){
    resultBox.innerHTML = '<p class="track-empty">We could not find order <strong>' + id + '</strong>. Please double-check the ID, or message it to us on WhatsApp and we will confirm the status right away.</p>';
    return;
  }
  const placedOn = order.createdAt ? new Date(order.createdAt).toLocaleString() : (order.date || '');
  resultBox.innerHTML =
    '<span class="status-badge">' + order.status + '</span>' +
    '<div class="track-order-row"><span>Order ID</span><span>' + order.id + '</span></div>' +
    '<div class="track-order-row"><span>Placed on</span><span>' + placedOn + '</span></div>' +
    '<div class="track-order-row"><span>Items</span><span>' + order.items.reduce((s,i)=>s+i.qty,0) + ' pcs</span></div>' +
    '<div class="track-order-row"><span>Total</span><span>Rs. ' + Number(order.total).toLocaleString() + '</span></div>' +
    '<p class="track-empty" style="margin-top:10px">For anything urgent, message this Order ID to us on WhatsApp.</p>';
}

let toastTimer;
function showToast(text){
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>t.classList.remove('show'), 2600);
}

/* ---------- LITTLE ARMY AI BOT ---------- */
let botInitialized = false;
function initBot(){
  if(botInitialized) return;
  botInitialized = true;
  const headerLogo = document.querySelector('.brand img');
  if(headerLogo && headerLogo.src){
    document.getElementById('botFabLogo').src = headerLogo.src;
    document.getElementById('botHeadLogo').src = headerLogo.src;
  }
  appendBotMsg('bot', 'Assalam-o-Alaikum ji! Little Army mein khush amdeed.\\nBataiye aaj kis ke liye shopping kar rahe hain — Kids Wear, Ladies Wear ya Toys? Size, budget ya best deals ke liye main hazir hoon!', []);
  renderBotChips(['Best Sellers', 'Discounts & Sale', 'Size Guide', 'Fabric & Care', 'Shop Location']);
}

function toggleBot(force){
  const panel = document.getElementById('botPanel');
  const open = typeof force === 'boolean' ? force : !panel.classList.contains('open');
  panel.classList.toggle('open', open);
  if(open){
    setTimeout(()=>{ const inp = document.getElementById('botInput'); if(inp) inp.focus(); }, 180);
  }
}

function appendBotMsg(role, text, links){
  const box = document.getElementById('botMessages');
  const div = document.createElement('div');
  div.className = 'bot-msg ' + role;
  const p = document.createElement('div');
  p.textContent = text;
  div.appendChild(p);
  if(role === 'bot' && Array.isArray(links) && links.length){
    const lwrap = document.createElement('div');
    lwrap.className = 'bot-links';
    links.forEach(l => {
      if(!l || !l.url || !(l.url.startsWith('https://') || l.url.startsWith('http://'))) return;
      const a = document.createElement('a');
      a.className = 'bot-link';
      a.href = l.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = l.label || 'Open link';
      lwrap.appendChild(a);
    });
    if(lwrap.children.length) div.appendChild(lwrap);
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

function renderBotChips(list){
  const wrap = document.getElementById('botChips');
  wrap.innerHTML = '';
  (list || []).forEach(text => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bot-chip';
    b.textContent = text;
    b.onclick = () => sendBotText(text);
    wrap.appendChild(b);
  });
}

function submitBotMessage(e){
  e.preventDefault();
  const inp = document.getElementById('botInput');
  const msg = inp.value.trim();
  if(!msg) return;
  inp.value = '';
  sendBotText(msg);
}

async function sendBotText(text){
  appendBotMsg('user', text);
  const box = document.getElementById('botMessages');
  const typing = document.createElement('div');
  typing.className = 'bot-msg bot';
  typing.innerHTML = '<span class="bot-typing"><i></i><i></i><i></i></span>';
  box.appendChild(typing);
  box.scrollTop = box.scrollHeight;

  try{
    const res = await fetch('/api/chat', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ message: text }),
    });
    if(!res.ok) throw new Error('Chat error');
    const data = await res.json();
    typing.remove();
    appendBotMsg('bot', data.reply || 'Sorry, kuch masla aa gaya.', data.links || []);
    if(Array.isArray(data.suggestions) && data.suggestions.length) renderBotChips(data.suggestions);
  }catch(err){
    typing.remove();
    const wa = SETTINGS.whatsapp ? [{ label: 'Chat on WhatsApp', url: 'https://wa.me/' + SETTINGS.whatsapp }] : [];
    appendBotMsg('bot', 'Abhi AI bot connect nahi ho raha — baraye meharbani seedha WhatsApp par rabta karein.', wa);
  }
}


/* ---------- AUTO-HIDE HEADER & SCROLL-TO-TOP ---------- */
(function(){
  let lastY = window.scrollY || 0;
  const header = document.querySelector('header.site-header');
  const topBtn = document.getElementById('scrollTopBtn');
  window.addEventListener('scroll', () => {
    const y = window.scrollY || 0;
    if(topBtn) topBtn.classList.toggle('show', y > 420);
    if(header && !document.getElementById('mainNav').classList.contains('open')){
      if(y > 140 && y > lastY + 6) header.classList.add('nav-hidden');
      else if(y < lastY - 6 || y < 120) header.classList.remove('nav-hidden');
    }
    lastY = y;
  }, { passive: true });
})();

/* ---------- LIVE SEARCH MODAL ---------- */
function openSearch(){
  document.getElementById('searchModal').classList.add('open');
  renderSearchResults();
  setTimeout(()=>{ const inp = document.getElementById('searchInput'); if(inp) inp.focus(); }, 100);
}
function closeSearch(){
  document.getElementById('searchModal').classList.remove('open');
}
async function renderSearchResults(){
  const wrap = document.getElementById('searchResults');
  if(!wrap) return;
  const q = (document.getElementById('searchInput').value || '').trim();
  let list = [];
  try {
    const response = await fetch('/api/search?q=' + encodeURIComponent(q) + '&limit=12');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Search failed');
    list = result.products || [];
  } catch (err) {
    wrap.innerHTML = '<p style="text-align:center;padding:18px 0;">Search abhi available nahi. Dobara try karein.</p>';
    return;
  }
  if(!list.length){
    wrap.innerHTML = '<p style="text-align:center;color:var(--ink-muted);padding:18px 0;">Koi product nahi mila — koi aur keyword try karein.</p>';
    return;
  }
  wrap.innerHTML = list.map(p => {
    const basePrice = Number(p.price) || 0;
    const effDisc = Number(p.effectiveDiscount) || 0;
    const finalPrice = effDisc > 0 ? (Number(p.finalPrice) || Math.round(basePrice * (1 - effDisc / 100))) : basePrice;
    const cat = CATEGORIES.find(c => c.id === p.category);
    const art = p.image ? '<img src="' + escHtml(p.image) + '" alt="' + escHtml(p.name) + '">' : '<svg><use href="#' + p.icon + '"/></svg>';
    const priceTxt = effDisc > 0 ? 'Rs. ' + finalPrice.toLocaleString() + ' (' + effDisc + '% OFF)' : 'Rs. ' + basePrice.toLocaleString();
    return '<div class="sr-row">' +
      '<div class="sr-art">' + art + '</div>' +
      '<div class="sr-info"><strong>' + escHtml(p.name) + '</strong><span>' + escHtml(cat ? cat.name : '') + ' &middot; ' + priceTxt + '</span></div>' +
      '<button type="button" class="btn btn-teal btn-sm" onclick="addToCart(\\'' + p.id + '\\');closeSearch();">Add &rarr;</button>' +
    '</div>';
  }).join('');
}

/* ---------- BUILD YOUR OWN BUNDLE (MIX ANY 3 · 10% OFF) ---------- */
let bundleSelection = [];
let bundleFilterCat = 'all';
function openBundleModal(){
  bundleFilterCat = 'all';
  renderBundleUI();
  document.getElementById('bundleModal').classList.add('open');
}
function closeBundleModal(){
  document.getElementById('bundleModal').classList.remove('open');
}
function pickBundleItem(id){
  if(bundleSelection.length >= 3){ showToast('Bundle complete! Pehle ek item remove karein.'); return; }
  const p = PRODUCTS.find(x => x.id === id);
  if(!p) return;
  bundleSelection.push(p);
  renderBundleUI();
}
function removeBundleSlot(idx){
  bundleSelection.splice(idx, 1);
  renderBundleUI();
}
function setBundleFilter(catId){
  bundleFilterCat = catId;
  renderBundleUI();
}
function renderBundleUI(){
  const slots = document.getElementById('bundleSlots');
  const tabs = document.getElementById('bundleTabs');
  const grid = document.getElementById('bundlePickGrid');
  const totalTxt = document.getElementById('bundleTotalText');
  const addBtn = document.getElementById('bundleAddBtn');
  if(!slots) return;

  let slotHtml = '';
  for(let i = 0; i < 3; i++){
    const p = bundleSelection[i];
    if(p){
      const fp = Number(p.finalPrice) || Number(p.price) || 0;
      slotHtml += '<div class="bundle-slot filled"><button type="button" onclick="removeBundleSlot(' + i + ')">&times;</button><strong>' + escHtml(p.name) + '</strong><span>Rs. ' + fp.toLocaleString() + '</span></div>';
    } else {
      slotHtml += '<div class="bundle-slot">Slot ' + (i+1) + '<br><span style="font-size:0.7rem;">Pick an item</span></div>';
    }
  }
  slots.innerHTML = slotHtml;

  tabs.innerHTML = '<button type="button" class="bundle-tab ' + (bundleFilterCat==='all'?'active':'') + '" onclick="setBundleFilter(\\'all\\')">All</button>' +
    CATEGORIES.map(c => '<button type="button" class="bundle-tab ' + (bundleFilterCat===c.id?'active':'') + '" onclick="setBundleFilter(\\'' + c.id + '\\')">' + escHtml(c.name) + '</button>').join('');

  const items = bundleFilterCat === 'all' ? PRODUCTS : PRODUCTS.filter(p => p.category === bundleFilterCat);
  grid.innerHTML = items.map(p => {
    const fp = Number(p.finalPrice) || Number(p.price) || 0;
    return '<div class="bundle-pick"><strong>' + escHtml(p.name) + '</strong><span>Rs. ' + fp.toLocaleString() + '</span>' +
      '<button type="button" class="btn btn-teal btn-sm" onclick="pickBundleItem(\\'' + p.id + '\\')">+ Add</button></div>';
  }).join('');

  const rawSum = bundleSelection.reduce((s, p) => s + (Number(p.finalPrice) || Number(p.price) || 0), 0);
  if(bundleSelection.length === 3){
    const disc = Math.round(rawSum * 0.10);
    const finalTotal = rawSum - disc;
    totalTxt.innerHTML = 'Bundle Total: <span style="color:var(--nude-ink);">Rs. ' + finalTotal.toLocaleString() + '</span> <span style="text-decoration:line-through;color:var(--price-old);font-size:0.82rem;">Rs. ' + rawSum.toLocaleString() + '</span> (Save Rs. ' + disc.toLocaleString() + ')';
    addBtn.disabled = false;
  } else {
    totalTxt.textContent = bundleSelection.length + ' / 3 selected — ' + (3 - bundleSelection.length) + ' more for 10% OFF';
    addBtn.disabled = true;
  }
}
async function addBundleToCart(){
  if(bundleSelection.length !== 3) return;
  const addBtn = document.getElementById('bundleAddBtn');
  addBtn.disabled = true;
  try {
    const response = await fetch('/api/bundle/quote', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ productIds: bundleSelection.map(p => p.id) })
    });
    const quote = await response.json();
    if(!response.ok) throw new Error(quote.error || 'Bundle offer unavailable.');
    quote.items.forEach(item => {
      const p = PRODUCTS.find(x => x.id === item.id);
      cart.push({ id:item.id, name:item.name, price:item.price, originalPrice:item.originalPrice, discount:10, deal:item.token, icon:p ? p.icon : '', category:p ? p.category : '', size:item.size, qty:1 });
    });
    bundleSelection = [];
    saveCart();
    renderCart();
    closeBundleModal();
    openCart();
    showToast('3-Item Bundle added with backend-verified offer!');
  } catch(err) {
    showToast(err.message || 'Bundle add nahi ho saka.');
  } finally {
    addBtn.disabled = false;
  }
}

/* ---------- INTERACTIVE 3-QUESTION OUTFIT FINDER QUIZ ---------- */
const QUIZ_STEPS = [
  { key: 'who', q: 'Aaj aap kis ke liye shopping kar rahe hain?', opts: [
    { k:'A', label:'Kids Wear (1–14Y)', val:'kids' },
    { k:'B', label:'Baby / Newborn (0–12M)', val:'baby' },
    { k:'C', label:'Ladies Wear', val:'ladies' },
    { k:'D', label:'Toys & Birthday Gifts', val:'toys' },
  ]},
  { key: 'vibe', q: 'Kaunsa style ya occasion chahiye?', opts: [
    { k:'A', label:'Daily / Casual Comfort', val:'casual' },
    { k:'B', label:'Party / Eid / Festive', val:'party' },
    { k:'C', label:'Winter / Cozy Layers', val:'winter' },
    { k:'D', label:'Gift / Surprise Box', val:'gift' },
  ]},
  { key: 'budget', q: 'Aapka budget range kya hai?', opts: [
    { k:'A', label:'Under Rs. 1,500', val:'1500' },
    { k:'B', label:'Under Rs. 2,500', val:'2500' },
    { k:'C', label:'Any Budget (Best Quality)', val:'999999' },
  ]},
];
let quizStep = 0;
let quizAnswers = {};
async function renderQuiz(){
  const card = document.getElementById('quizCard');
  if(!card) return;
  if(quizStep < QUIZ_STEPS.length){
    const st = QUIZ_STEPS[quizStep];
    const pct = Math.round(((quizStep + 1) / QUIZ_STEPS.length) * 100);
    card.innerHTML =
      '<div class="quiz-left">' +
        '<div><div class="quiz-step-num">0' + (quizStep + 1) + '</div><h3>' + escHtml(st.q) + '</h3></div>' +
        '<div><div style="font-size:0.74rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--gold-light);margin-bottom:8px;">Question ' + (quizStep + 1) + ' of ' + QUIZ_STEPS.length + '</div>' +
        '<div class="quiz-progress"><div class="quiz-progress-bar" style="width:' + pct + '%;"></div></div></div>' +
      '</div>' +
      '<div class="quiz-right">' +
        st.opts.map(o => '<button type="button" class="quiz-opt" onclick="answerQuiz(\\'' + st.key + '\\',\\'' + o.val + '\\')"><b>' + o.k + '</b><span>' + escHtml(o.label) + '</span></button>').join('') +
        (quizStep > 0 ? '<button type="button" class="btn btn-outline btn-sm" style="align-self:flex-start;margin-top:6px;" onclick="quizStep--;renderQuiz();">&larr; Back</button>' : '') +
      '</div>';
    return;
  }
  let picks = [];
  try {
    const response = await fetch('/api/quiz/recommendations', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(quizAnswers) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Recommendations unavailable');
    picks = result.recommendations || [];
  } catch (err) {
    card.innerHTML = '<p class="quiz-error">Recommendations load nahi ho sakin. Dobara try karein.</p>';
    return;
  }
  card.innerHTML =
    '<div class="quiz-left">' +
      '<div><div class="quiz-step-num">&#10022;</div><h3>Aapke liye best picks ready hain!</h3></div>' +
      '<div><button type="button" class="btn btn-gold btn-sm" onclick="quizStep=0;quizAnswers={};renderQuiz();">Retake Quiz</button></div>' +
    '</div>' +
    '<div class="quiz-right"><div class="quiz-results-grid">' +
      picks.slice(0, 4).map(p => {
        const fp = Number(p.finalPrice) || Number(p.price) || 0;
        return '<div class="quiz-res-item"><strong>' + escHtml(p.name) + '</strong><span>Rs. ' + fp.toLocaleString() + '</span>' +
          '<button type="button" class="btn btn-teal btn-sm" onclick="addToCart(\\'' + p.id + '\\')">Add &rarr;</button></div>';
      }).join('') +
    '</div></div>';
}
function answerQuiz(key, val){
  quizAnswers[key] = val;
  quizStep += 1;
  renderQuiz();
}

/* ---------- NEWSLETTER / WHATSAPP ALERTS ---------- */
async function submitNewsletter(e){
  e.preventDefault();
  const inp = document.getElementById('nlContact');
  const msg = document.getElementById('nlMsg');
  const contact = (inp.value || '').trim();
  if(!contact){ return; }
  try{
    const res = await fetch('/api/newsletter', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ contact })
    });
    const data = await res.json();
    if(!res.ok){ msg.textContent = data.error || 'Could not subscribe.'; return; }
    msg.textContent = data.message || 'Subscribed!';
    inp.value = '';
  }catch(err){
    msg.textContent = 'Connection error — please try again.';
  }
}

/* ---------- LIVE ORDER SOCIAL-PROOF TOAST ---------- */
let proofDismissed = false;
let proofIdx = 0;
const PROOF_BUYERS = [
  { name:'Ayesha K.', city:'Lahore' },
  { name:'Sana R.', city:'Mandi Bahauddin' },
  { name:'Hina F.', city:'Islamabad' },
  { name:'Maryam A.', city:'Gujrat' },
  { name:'Zainab M.', city:'Rawalpindi' },
  { name:'Fatima S.', city:'Faisalabad' },
];
function dismissProofToast(){
  proofDismissed = true;
  const el = document.getElementById('proofToast');
  if(el) el.classList.remove('show');
}
function cycleProofToast(){
  if(proofDismissed || !PRODUCTS.length) return;
  const el = document.getElementById('proofToast');
  const txt = document.getElementById('proofText');
  if(!el || !txt) return;
  const b = PROOF_BUYERS[proofIdx % PROOF_BUYERS.length];
  const p = PRODUCTS[(proofIdx * 3) % PRODUCTS.length];
  proofIdx++;
  txt.innerHTML = '<strong>' + escHtml(b.name) + ' · ' + escHtml(b.city) + '</strong>just ordered ' + escHtml(p.name);
  el.classList.add('show');
  setTimeout(()=>{ el.classList.remove('show'); }, 5000);
}
setTimeout(()=>{ cycleProofToast(); setInterval(cycleProofToast, 15000); }, 7000);
renderQuiz();

initBot();
loadData();
</script>

<script src="/bot.js"></script>
</body>
</html>
`;
const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Little Army — Admin</title>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
  :root{
    --teal-900:#0f4e5c; --teal-700:#1f8a9e; --teal-100:#e3f4f4;
    --coral-700:#e8402f; --coral-500:#f14536; --coral-100:#ffe4de;
    --cream:#fff8f1; --ink:#2a2420; --ink-soft:#6b625c;
    --border:#f0e2d4; --card:#ffffff;
  }
  *{box-sizing:border-box;}
  body{margin:0;background:var(--cream);color:var(--ink);font-family:'Nunito',sans-serif;padding:24px;}
  h1{font-family:'Baloo 2',sans-serif;color:var(--teal-900);margin:0 0 4px;}
  h2{font-family:'Baloo 2',sans-serif;color:var(--teal-900);font-size:1.3rem;margin:0 0 14px;}
  p.sub{color:var(--ink-soft);margin:0 0 24px;font-weight:600;}
  .login-box{max-width:360px;margin:60px auto;background:var(--card);padding:30px;border-radius:20px;box-shadow:0 10px 30px rgba(0,0,0,0.08);text-align:center;}
  .login-box input{width:100%;padding:12px;border-radius:10px;border:1.5px solid var(--border);margin:14px 0;font-size:1rem;}
  input,select,textarea{font-family:'Nunito',sans-serif;}
  button{background:var(--teal-700);color:#fff;border:none;padding:11px 20px;border-radius:999px;font-weight:800;cursor:pointer;font-family:'Nunito',sans-serif;}
  button:hover{background:var(--teal-900);}
  button.danger{background:var(--coral-500);}
  button.danger:hover{background:var(--coral-700);}
  table{width:100%;border-collapse:collapse;background:var(--card);border-radius:16px;overflow:hidden;box-shadow:0 6px 20px rgba(0,0,0,0.06);}
  th,td{padding:12px 14px;text-align:left;border-bottom:1px solid var(--border);font-size:0.9rem;vertical-align:top;}
  th{background:var(--teal-100);color:var(--teal-900);font-weight:800;}
  select{padding:7px 10px;border-radius:8px;border:1.5px solid var(--border);font-weight:700;}
  .refresh-row{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;}
  .empty{color:var(--ink-soft);padding:30px;text-align:center;}
  .items-list{font-size:0.82rem;color:var(--ink-soft);}
  #app{display:none;max-width:1100px;margin:0 auto;}

  .tabs{display:flex;gap:8px;margin-bottom:24px;flex-wrap:wrap;}
  .tab-btn{background:var(--card);color:var(--ink-soft);box-shadow:none;border:1.5px solid var(--border);}
  .tab-btn.active{background:var(--teal-700);color:#fff;border-color:var(--teal-700);}
  .tab-panel{display:none;}
  .tab-panel.active{display:block;}

  .panel-card{background:var(--card);border-radius:18px;padding:24px;box-shadow:0 6px 20px rgba(0,0,0,0.06);margin-bottom:24px;}
  .form-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px;}
  .form-grid label{display:block;font-weight:800;font-size:0.8rem;margin-bottom:6px;}
  .form-grid input,.form-grid select{width:100%;padding:10px 12px;border-radius:10px;border:1.5px solid var(--border);}
  .full{grid-column:1/-1;}
  .cat-pill-row{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:10px;}
  .cat-pill{display:flex;align-items:center;gap:8px;background:var(--teal-100);color:var(--teal-900);padding:8px 14px;border-radius:999px;font-weight:800;font-size:0.85rem;}
  .cat-pill button{background:none;color:var(--coral-500);padding:0;font-size:1rem;line-height:1;}
  .settings-form{max-width:420px;}
  .settings-form label{display:block;font-weight:800;font-size:0.85rem;margin:14px 0 6px;}
  .settings-form input{width:100%;padding:11px 14px;border-radius:10px;border:1.5px solid var(--border);}
  .msg{font-weight:700;font-size:0.85rem;margin-top:10px;}
  .msg.ok{color:var(--teal-700);}
  .msg.err{color:var(--coral-500);}

  .size-picker{border:1.5px solid var(--border);border-radius:14px;padding:14px;background:var(--cream);}
  .sp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;}
  .sp-actions{display:flex;gap:6px;flex-wrap:wrap;}
  .sp-mini{padding:5px 10px;border-radius:999px;font-size:0.74rem;font-weight:800;border:1.5px solid var(--border);background:var(--card);color:var(--teal-900);cursor:pointer;}
  .sp-mini:hover{border-color:var(--teal-700);background:var(--teal-100);}
  .sp-group-title{font-size:0.74rem;font-weight:800;color:var(--ink-soft);margin:10px 0 6px;text-transform:uppercase;letter-spacing:0.4px;}
  .sp-grid{display:flex;flex-wrap:wrap;gap:6px;}
  .sp-chip{padding:6px 11px;border-radius:9px;font-size:0.78rem;font-weight:800;border:1.5px solid var(--border);background:var(--card);color:var(--ink-soft);cursor:pointer;transition:all .12s ease;}
  .sp-chip:hover{border-color:var(--teal-700);color:var(--teal-900);}
  .sp-chip.selected{background:var(--teal-700);border-color:var(--teal-700);color:#fff;}
  .sp-custom{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;}
  .sp-custom input{flex:1;min-width:160px;padding:8px 12px;border-radius:9px;border:1.5px solid var(--border);background:var(--card);font-family:'Nunito',sans-serif;font-size:0.84rem;}
  .sp-custom button{padding:8px 14px;background:var(--teal-900);font-size:0.8rem;}
  .sp-selected{margin-top:10px;font-size:0.8rem;color:var(--teal-900);font-weight:700;}
  .sz-tags{display:flex;flex-wrap:wrap;gap:4px;}
  .sz-tag{background:var(--teal-100);color:var(--teal-900);font-size:0.72rem;font-weight:800;padding:3px 7px;border-radius:6px;}
  .sz-none{font-size:0.78rem;color:var(--ink-soft);font-style:italic;}
  .admin-modal{position:fixed;inset:0;background:rgba(0,0,0,0.45);display:none;align-items:center;justify-content:center;padding:18px;z-index:100;}
  .admin-modal.open{display:flex;}
  .admin-modal-card{background:var(--card);border-radius:18px;padding:24px;width:100%;max-width:580px;max-height:90vh;overflow-y:auto;box-shadow:0 20px 50px rgba(0,0,0,0.28);}
  .admin-modal-foot{display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap;}
</style>
</head>
<body>

<div class="login-box" id="loginBox">
  <h1>Little Army</h1>
  <p class="sub">Admin dashboard</p>
  <input type="password" id="pwInput" placeholder="Admin password">
  <br>
  <button onclick="login()">Log in</button>
  <p id="loginError" style="color:var(--coral-500);font-weight:700;font-size:0.85rem;"></p>
</div>

<div id="app">
  <h1>Little Army — Admin</h1>
  <p class="sub">Manage orders, products, categories &amp; your WhatsApp number.</p>

  <div class="tabs">
    <button class="tab-btn active" data-tab="orders" onclick="showTab('orders')">Orders</button>
    <button class="tab-btn" data-tab="tracking" onclick="showTab('tracking');loadTracking()">Customer Tracking</button>
    <button class="tab-btn" data-tab="products" onclick="showTab('products')">Products</button>
    <button class="tab-btn" data-tab="sizes" onclick="showTab('sizes')">Sizes</button>
    <button class="tab-btn" data-tab="categories" onclick="showTab('categories')">Categories</button>
    <button class="tab-btn" data-tab="promos" onclick="showTab('promos')">Promo Codes</button>
    <button class="tab-btn" data-tab="settings" onclick="showTab('settings')">Settings</button>
  </div>

  <!-- CUSTOMER TRACKING -->
  <div class="tab-panel" id="tab-tracking">
    <div class="panel-card"><div class="refresh-row"><div><h2>Customer activity — last 30 days</h2><p class="sub">Visitors, viewed pages/products, cart and checkout activity. Visitor IDs are anonymous until an order is placed.</p></div><button onclick="loadTracking()">Refresh</button></div><div id="trackingSummary"></div></div>
    <div class="panel-card"><h2>Popular pages</h2><div id="trackingPages"></div></div>
    <div class="panel-card"><h2>Popular products</h2><div id="trackingProducts"></div></div>
    <div class="panel-card"><h2>Customer profiles &amp; purchase history</h2><div id="trackingCustomers"></div></div>
    <div class="panel-card"><h2>Recent visitor sessions</h2><div id="trackingSessions"></div></div>
    <div class="panel-card"><h2>Recent activity</h2><div id="trackingEvents"></div></div>
  </div>

  <!-- ORDERS -->
  <div class="tab-panel active" id="tab-orders">
    <div class="refresh-row">
      <span id="orderCount"></span>
      <button onclick="loadOrders()">Refresh</button>
    </div>
    <div id="ordersWrap"></div>
  </div>

  <!-- PRODUCTS -->
  <div class="tab-panel" id="tab-products">
    <div class="panel-card">
      <h2>Add a product</h2>
      <div class="form-grid">
        <div><label>Product name</label><input id="pName" placeholder="e.g. Girls Party Frock"></div>
        <div><label>Price (Rs.)</label><input id="pPrice" type="number" placeholder="2200"></div>
        <div><label>Item Discount % (optional, 0–90)</label><input id="pDiscount" type="number" min="0" max="90" placeholder="0 (leave 0 to use category discount)"></div>
        <div><label>Category</label><select id="pCategory"></select></div>
        <div><label>Icon</label>
          <select id="pIcon">
            <option value="ic-tshirt">T-Shirt</option>
            <option value="ic-dress">Dress / Frock</option>
            <option value="ic-jacket">Jacket / Hoodie / Cardigan</option>
            <option value="ic-robe">Kurti / Abaya / Suit</option>
            <option value="ic-trouser">Trousers</option>
            <option value="ic-scarf">Shawl / Scarf</option>
            <option value="ic-pajama">Nightwear / Romper</option>
            <option value="ic-toy">Toy / Teddy / Game</option>
          </select>
        </div>
        <div class="full">
          <label>Select sizes (sirf selected sizes website par show honge)</label>
          <div id="addSizePicker"></div>
        </div>
      </div>
      <label>Product picture</label>
      <input type="file" id="pImage" accept="image/*">
      <button onclick="addProduct()">Add product</button>
      <p class="msg" id="productMsg"></p>
    </div>
    <div class="panel-card">
      <h2>All products</h2>
      <p class="msg" id="productsListMsg" style="margin:0 0 12px;"></p>
      <div id="productsWrap"></div>
    </div>
  </div>

  <!-- SIZES -->
  <div class="tab-panel" id="tab-sizes">
    <div class="panel-card">
      <h2>Master Sizes List</h2>
      <p style="font-size:0.84rem;color:var(--ink-soft);margin:-6px 0 14px;font-weight:600;">Yahan jo sizes save karenge woh permanently save rahenge aur har product par select kar ke laga sakte hain.</p>
      <div class="cat-pill-row" id="masterSizesRow"></div>
      <div class="form-grid" style="grid-template-columns:2fr 1fr;margin-top:12px;">
        <input id="newMasterSize" placeholder="Naya size add karein (e.g. 14-15Y, 36, XXS)" onkeydown="if(event.key==='Enter'){event.preventDefault();addMasterSize();}">
        <button type="button" onclick="addMasterSize()">+ Add size</button>
      </div>
      <p class="msg" id="masterSizeMsg"></p>
    </div>

    <div class="panel-card">
      <h2>Quick Apply Sizes (Products par ek sath lagayein)</h2>
      <p style="font-size:0.84rem;color:var(--ink-soft);margin:-6px 0 14px;font-weight:600;">1) Jo sizes lagane hain select karein &nbsp;&rarr;&nbsp; 2) Category ya products select karein &nbsp;&rarr;&nbsp; 3) Apply daba dein.</p>
      <div id="bulkSizePicker" style="margin-bottom:16px;"></div>

      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:12px;">
        <label style="display:inline-flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;cursor:pointer;">
          <input type="radio" name="bulkTarget" value="category" checked onchange="toggleBulkTarget()"> Poori Category par
        </label>
        <label style="display:inline-flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;cursor:pointer;">
          <input type="radio" name="bulkTarget" value="products" onchange="toggleBulkTarget()"> Selected Products par
        </label>
      </div>

      <div id="bulkCatWrap" style="margin-bottom:14px;">
        <label style="display:block;font-weight:800;font-size:0.8rem;margin-bottom:6px;">Category select karein</label>
        <select id="bulkCategory" style="min-width:220px;padding:10px 12px;border-radius:10px;border:1.5px solid var(--border);"></select>
      </div>

      <div id="bulkProdWrap" style="display:none;margin-bottom:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
          <label style="font-weight:800;font-size:0.8rem;">Products select karein</label>
          <div style="display:flex;gap:6px;">
            <button type="button" class="sp-mini" onclick="bulkSelectAllProducts(true)">Select All</button>
            <button type="button" class="sp-mini" onclick="bulkSelectAllProducts(false)">Clear</button>
          </div>
        </div>
        <div id="bulkProductsList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;"></div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" onclick="applyBulkSizes('replace')" style="background:var(--teal-700);">Replace Sizes (sirf selected lagayein)</button>
        <button type="button" onclick="applyBulkSizes('add')" style="background:var(--coral-500);">Add to Existing Sizes</button>
      </div>
      <p class="msg" id="bulkSizeMsg"></p>
    </div>
  </div>

  <!-- CATEGORIES -->
  <div class="tab-panel" id="tab-categories">
    <div class="panel-card">
      <h2>Navbar Dropdowns</h2>
      <p style="font-size:0.84rem;color:var(--ink-soft);margin:-6px 0 14px;font-weight:600;">Yahan apne navbar dropdown menus banayein (jaise <strong>Kids</strong>, <strong>Ladies</strong>, <strong>Summer</strong>, <strong>Shop</strong>), phir neeche har category ko jis dropdown mein chahein daal dein.</p>
      <div class="cat-pill-row" id="navDdPillRow"></div>
      <div class="form-grid" style="grid-template-columns:2fr 1fr;margin-top:10px;">
        <input id="newNavDdName" placeholder="New dropdown name, e.g. Boys, Girls, Shop" onkeydown="if(event.key==='Enter'){event.preventDefault();addNavDropdown();}">
        <button type="button" onclick="addNavDropdown()" style="background:var(--teal-700);">+ Add dropdown</button>
      </div>
      <p class="msg" id="navDdMsg"></p>
    </div>

    <div class="panel-card">
      <h2>Categories &amp; Category Discount</h2>
      <p style="font-size:0.84rem;color:var(--ink-soft);margin:-6px 0 14px;font-weight:600;">Har category ko kisi bhi navbar dropdown mein rakhein aur % discount set karein. Agar kisi item par apna discount set ho to item discount apply hoga, warna category discount lagega.</p>
      <div id="catTableWrap" style="margin-bottom:16px;"></div>
      <div class="form-grid" style="grid-template-columns:1.6fr 1.2fr 0.8fr 0.9fr;">
        <input id="newCatName" placeholder="New category name, e.g. Boys Wear">
        <select id="newCatDropdown"></select>
        <input id="newCatDiscount" type="number" min="0" max="90" placeholder="Discount % (0)">
        <button onclick="addCategory()">Add category</button>
      </div>
      <p class="msg" id="catMsg"></p>
    </div>
  </div>

  <!-- PROMO CODES -->
  <div class="tab-panel" id="tab-promos">
    <div class="panel-card">
      <h2>Create Promo Code</h2>
      <div class="form-grid" style="grid-template-columns:1.2fr 1fr 1fr 1fr;">
        <div><label>Code</label><input id="promoCode" placeholder="e.g. EID20" style="text-transform:uppercase;"></div>
        <div><label>Type</label>
          <select id="promoType">
            <option value="percent">Percent (%)</option>
            <option value="fixed">Fixed (Rs.)</option>
          </select>
        </div>
        <div><label>Discount Value</label><input id="promoValue" type="number" min="1" placeholder="e.g. 20 or 500"></div>
        <div><label>Min Order (Rs.)</label><input id="promoMinOrder" type="number" min="0" placeholder="0 (optional)"></div>
      </div>
      <button type="button" onclick="addPromo()">Add promo code</button>
      <p class="msg" id="promoAdminMsg"></p>
    </div>
    <div class="panel-card">
      <h2>All Promo Codes</h2>
      <div id="promosWrap"></div>
    </div>
  </div>

  <!-- SETTINGS -->
  <div class="tab-panel" id="tab-settings">
    <div class="panel-card settings-form">
      <h2>Shop settings</h2>
      <label>Shop name</label>
      <input id="setShopName" placeholder="Little Army">
      <label>WhatsApp number (with country code, no + or spaces)</label>
      <input id="setWhatsapp" placeholder="923001234567">
      <label>Address (shown in the footer)</label>
      <input id="setAddress" placeholder="e.g. Shop #12, Main Market, Lahore">
      <label>Location link (Google Maps button in About section)</label>
      <input id="setLocationUrl" placeholder="https://share.google/...">
      <label>About Us text</label>
      <textarea id="setAbout" rows="4" style="width:100%;padding:11px 14px;border-radius:10px;border:1.5px solid var(--border);font-family:'Nunito',sans-serif;" placeholder="Tell customers about your shop..."></textarea>
      <br><br>
      <button onclick="saveSettings()">Save settings</button>
      <p class="msg" id="settingsMsg"></p>
    </div>
  </div>
</div>

<div class="admin-modal" id="sizeModal" onclick="if(event.target===this) closeSizeModal()">
  <div class="admin-modal-card">
    <h2 id="sizeModalTitle" style="margin-bottom:12px;">Edit sizes</h2>
    <div id="editSizePicker"></div>
    <div style="margin:12px 0"><label>Product picture</label>
      <img id="editImagePreview" alt="" style="display:none;max-height:120px;margin:6px 0">
      <input type="file" id="editImage" accept="image/*" onchange="changePicture()">
      <div id="editImageMsg"></div>
</div>
    <div class="admin-modal-foot">
      <button type="button" onclick="closeSizeModal()" style="background:var(--card);color:var(--ink);border:1.5px solid var(--border);">Cancel</button>
      <button type="button" onclick="saveModalSizes()" style="background:var(--teal-700);">Save sizes</button>
    </div>
  </div>
</div>

<script>
let PASSWORD = '';
let STATUSES = [];
let CATEGORIES = [];
let NAV_DROPDOWNS = [];
let PRODUCTS = [];
let SIZES_MASTER = [];
let PROMOS = [];

function login(){
  PASSWORD = document.getElementById('pwInput').value;
  init(true);
}

async function init(isLogin){
  const res = await fetch('/api/admin/orders?password=' + encodeURIComponent(PASSWORD));
  if(!res.ok){
    if(isLogin) document.getElementById('loginError').textContent = 'Wrong password.';
    return;
  }
  document.getElementById('loginBox').style.display = 'none';
  document.getElementById('app').style.display = 'block';

  STATUSES = await (await fetch('/api/statuses')).json();
  NAV_DROPDOWNS = await (await fetch('/api/nav-dropdowns')).json();
  CATEGORIES = await (await fetch('/api/categories')).json();
  PRODUCTS = await (await fetch('/api/products')).json();
  SIZES_MASTER = await (await fetch('/api/sizes')).json();
  const prRes = await fetch('/api/admin/promos?password=' + encodeURIComponent(PASSWORD));
  PROMOS = prRes.ok ? await prRes.json() : [];
  const settings = await (await fetch('/api/settings')).json();

  document.getElementById('setShopName').value = settings.shopName || '';
  document.getElementById('setWhatsapp').value = settings.whatsapp || '';
  document.getElementById('setAddress').value = settings.address || '';
  document.getElementById('setLocationUrl').value = settings.locationUrl || '';
  document.getElementById('setAbout').value = settings.aboutText || '';

  renderOrders(await res.json());
  renderNavDropdowns();
  renderCategoryOptions();
  renderCategoryPills();
  renderMasterSizes();
  renderAllSizePickers();
  renderBulkProductsList();
  renderProductsTable();
  renderPromosTable();
}

function showTab(tab){
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  document.querySelectorAll('.tab-panel').forEach(p=>p.classList.toggle('active', p.id==='tab-'+tab));
}

/* ---------- CUSTOMER TRACKING ---------- */
async function loadTracking(){
  const r=await fetch('/api/admin/analytics?password='+encodeURIComponent(PASSWORD));if(!r.ok)return;const d=await r.json();
  const cards=Object.entries(d.summary||{}).map(([k,v])=>'<div style="background:var(--teal-100);padding:14px;border-radius:12px;min-width:130px"><b style="font-size:1.5rem">'+Number(v).toLocaleString()+'</b><div>'+k.replace(/[A-Z]/g,' $&')+'</div></div>').join('');
  document.getElementById('trackingSummary').innerHTML='<div style="display:flex;gap:10px;flex-wrap:wrap">'+cards+'</div>';
  function table(rows,heads){return rows.length?'<div style="overflow:auto"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>':'<p class="empty">Abhi data available nahi.</p>';}
  document.getElementById('trackingPages').innerHTML=table((d.popularPages||[]).map(x=>'<tr><td>'+escAttr(x.page)+'</td><td>'+x.views+'</td></tr>'),['Page','Views']);
  document.getElementById('trackingProducts').innerHTML=table((d.popularProducts||[]).map(x=>'<tr><td>'+escAttr(x.productName)+'</td><td>'+x.views+'</td></tr>'),['Product','Views']);
  const cr=await fetch('/api/admin/customers?password='+encodeURIComponent(PASSWORD));const customers=cr.ok?await cr.json():[];
  document.getElementById('trackingCustomers').innerHTML=table(customers.map(x=>'<tr><td>'+escAttr(x.name||'—')+'</td><td>'+escAttr(x.phone||'—')+'<br>'+escAttr(x.email||'')+'</td><td>'+escAttr(x.city||'—')+'<br>'+escAttr(x.address||'')+'</td><td>'+Number(x.orderCount||0)+'</td><td>Rs. '+Number(x.totalSpent||0).toLocaleString()+'</td><td>'+escAttr(x.lastSessionId||'—')+'</td><td>'+escAttr(x.lastOrderAt||'—')+'</td></tr>'),['Customer','Contact','Address','Orders','Total spent','Visitor ID','Last order']);
  document.getElementById('trackingSessions').innerHTML=table((d.sessions||[]).map(x=>'<tr><td>'+escAttr(x.customerName||'Guest visitor')+(x.orderId?'<br>Order: '+escAttr(x.orderId):'')+'</td><td>'+escAttr(x.sessionId)+'</td><td>'+Number(x.pageViews||0)+'</td><td>'+escAttr((x.pages||[]).map(p=>p.page).join(' → ')||x.currentPage||'—')+'</td><td>'+new Date(x.startedAt).toLocaleString()+'</td><td>'+new Date(x.lastSeenAt).toLocaleString()+'</td><td>'+escAttr(x.device||'—')+'</td></tr>'),['Customer','Visitor ID','Page views','Pages visited','First visit','Last seen','Device']);
  document.getElementById('trackingEvents').innerHTML=table((d.events||[]).map(x=>'<tr><td>'+new Date(x.at).toLocaleString()+'</td><td>'+escAttr(x.type)+'</td><td>'+escAttr(x.page||'')+'</td><td>'+escAttr(x.label||x.productId||x.term||'')+'</td><td>'+escAttr(x.sessionId)+'</td></tr>'),['Time','Activity','Page','Details','Visitor ID']);
}

/* ---------- ORDERS ---------- */
async function loadOrders(){
  const res = await fetch('/api/admin/orders?password=' + encodeURIComponent(PASSWORD));
  if(res.ok) renderOrders(await res.json());
}
function renderOrders(orders){
  document.getElementById('orderCount').textContent = orders.length + ' order' + (orders.length===1?'':'s');
  const wrap = document.getElementById('ordersWrap');
  if(orders.length === 0){ wrap.innerHTML = '<div class="empty">No orders yet.</div>'; return; }
  wrap.innerHTML = '<table><thead><tr><th>Order ID</th><th>Customer</th><th>Items</th><th>Total</th><th>Placed</th><th>Status</th></tr></thead><tbody>' +
    orders.map(o =>
      '<tr><td><strong>' + o.id + '</strong></td>' +
      '<td>' + o.name + '<br><span class="items-list">' + o.phone + (o.city?' · '+o.city:'') + '</span></td>' +
      '<td class="items-list">' + o.items.map(i => i.name + (i.size ? ' (' + i.size + ')' : '') + ' x' + i.qty).join('<br>') + '</td>' +
      '<td>Rs. ' + Number(o.total).toLocaleString() + (o.promoCode ? '<br><span class="items-list" style="color:var(--coral-700);font-weight:700;">' + escAttr(o.promoCode) + ' (-Rs. ' + Number(o.promoDiscount||0).toLocaleString() + ')</span>' : '') + '</td>' +
      '<td>' + new Date(o.createdAt).toLocaleString() + '</td>' +
      '<td><select onchange="updateStatus(\\'' + o.id + '\\', this.value)">' +
        STATUSES.map(s => '<option value="' + s + '" ' + (s===o.status?'selected':'') + '>' + s + '</option>').join('') +
      '</select></td></tr>'
    ).join('') + '</tbody></table>';
}
async function updateStatus(id, status){
  await fetch('/api/admin/orders/' + id, { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password: PASSWORD, status }) });
  loadOrders();
}

/* ---------- NAVBAR DROPDOWNS & CATEGORIES ---------- */
function renderNavDropdowns(){
  const row = document.getElementById('navDdPillRow');
  if(row){
    row.innerHTML = NAV_DROPDOWNS.length
      ? NAV_DROPDOWNS.map(d => {
          const count = CATEGORIES.filter(c => c.dropdown === d.id).length;
          return '<span class="cat-pill">' + escAttr(d.name) + ' <span style="font-size:0.72rem;opacity:0.7;">(' + count + ')</span> <button type="button" data-id="' + escAttr(d.id) + '" onclick="removeNavDropdown(this.dataset.id)">×</button></span>';
        }).join('')
      : '<span class="sz-none">Abhi koi dropdown nahi hai. Upar se create karein (categories abhi direct navbar mein show hongi).</span>';
  }
  const addSel = document.getElementById('newCatDropdown');
  if(addSel){
    const prev = addSel.value;
    addSel.innerHTML = '<option value="">— Direct in Navbar —</option>' +
      NAV_DROPDOWNS.map(d => '<option value="' + escAttr(d.id) + '">Dropdown: ' + escAttr(d.name) + '</option>').join('');
    if(prev && NAV_DROPDOWNS.some(d => d.id === prev)) addSel.value = prev;
  }
}
async function addNavDropdown(){
  const inp = document.getElementById('newNavDdName');
  const msg = document.getElementById('navDdMsg');
  const name = inp.value.trim();
  if(!name){ msg.textContent = 'Dropdown ka naam likhein.'; msg.className='msg err'; return; }
  const res = await fetch('/api/admin/nav-dropdowns', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, name })
  });
  const data = await res.json();
  if(!res.ok){ msg.textContent = data.error || 'Could not add dropdown.'; msg.className='msg err'; return; }
  inp.value = '';
  msg.textContent = 'Dropdown "' + data.name + '" added!'; msg.className='msg ok';
  NAV_DROPDOWNS = await (await fetch('/api/nav-dropdowns')).json();
  renderNavDropdowns(); renderCategoryPills();
}
async function removeNavDropdown(id){
  if(!confirm('Is dropdown ko delete karein? Is ke andar ki categories direct navbar mein wapas aa jayengi.')) return;
  const res = await fetch('/api/admin/nav-dropdowns/' + encodeURIComponent(id) + '?password=' + encodeURIComponent(PASSWORD), { method:'DELETE' });
  if(res.ok){
    NAV_DROPDOWNS = await (await fetch('/api/nav-dropdowns')).json();
    CATEGORIES = await (await fetch('/api/categories')).json();
    renderNavDropdowns(); renderCategoryPills();
  }
}
async function saveCategoryDropdown(catId, dropdown){
  const msg = document.getElementById('catMsg');
  const res = await fetch('/api/admin/categories/' + encodeURIComponent(catId), {
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, dropdown })
  });
  if(!res.ok){ msg.textContent = (await res.json()).error || 'Could not update dropdown.'; msg.className='msg err'; return; }
  CATEGORIES = await (await fetch('/api/categories')).json();
  const dd = NAV_DROPDOWNS.find(d => d.id === dropdown);
  msg.textContent = dd ? 'Moved to "' + dd.name + '" dropdown!' : 'Set to direct navbar link!';
  msg.className='msg ok';
  renderNavDropdowns(); renderCategoryPills();
}
function renderCategoryOptions(){
  const opts = CATEGORIES.map(c => '<option value="' + c.id + '">' + escAttr(c.name) + (Number(c.discount)>0 ? ' (' + c.discount + '% OFF)' : '') + '</option>').join('');
  document.getElementById('pCategory').innerHTML = opts;
  const bulkCat = document.getElementById('bulkCategory');
  if(bulkCat) bulkCat.innerHTML = opts;
}
function renderCategoryPills(){
  const wrap = document.getElementById('catTableWrap');
  if(!wrap) return;
  if(CATEGORIES.length === 0){ wrap.innerHTML = '<div class="empty">No categories yet.</div>'; return; }
  wrap.innerHTML = '<table><thead><tr><th>Category</th><th>Navbar Dropdown</th><th>Discount (%)</th><th></th></tr></thead><tbody>' +
    CATEGORIES.map(c => {
      const disc = Number(c.discount) || 0;
      const curDd = c.dropdown || '';
      const ddOpts = '<option value=""' + (!curDd ? ' selected' : '') + '>— Direct in Navbar —</option>' +
        NAV_DROPDOWNS.map(d => '<option value="' + escAttr(d.id) + '"' + (curDd === d.id ? ' selected' : '') + '>' + escAttr(d.name) + '</option>').join('');
      return '<tr><td><strong>' + escAttr(c.name) + '</strong>' + (disc > 0 ? ' <span class="sz-tag" style="background:var(--coral-100);color:var(--coral-700);">' + disc + '% OFF</span>' : '') + '</td>' +
        '<td><select onchange="saveCategoryDropdown(\\'' + escAttr(c.id) + '\\', this.value)" style="min-width:165px;padding:7px 10px;border-radius:8px;border:1.5px solid var(--border);font-weight:700;">' + ddOpts + '</select></td>' +
        '<td><div style="display:flex;gap:6px;align-items:center;">' +
          '<input id="cdisc-' + c.id + '" type="number" min="0" max="90" value="' + disc + '" style="width:90px;padding:7px 10px;border-radius:8px;border:1.5px solid var(--border);font-weight:700;">' +
          '<span style="font-weight:800;color:var(--ink-soft);">%</span>' +
          '<button type="button" onclick="saveCategoryDiscount(\\'' + c.id + '\\')" style="background:var(--teal-700);padding:6px 12px;font-size:0.78rem;">Save</button>' +
        '</div></td>' +
        '<td style="text-align:right;"><button class="danger" onclick="removeCategory(\\'' + c.id + '\\')">Remove</button></td></tr>';
    }).join('') + '</tbody></table>';
}
async function saveCategoryDiscount(id){
  const input = document.getElementById('cdisc-' + id);
  const msg = document.getElementById('catMsg');
  const discount = Number(input.value) || 0;
  const res = await fetch('/api/admin/categories/' + id, {
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, discount })
  });
  if(!res.ok){ msg.textContent = (await res.json()).error || 'Could not update discount.'; msg.className='msg err'; return; }
  msg.textContent = 'Category discount updated!'; msg.className='msg ok';
  CATEGORIES = await (await fetch('/api/categories')).json();
  PRODUCTS = await (await fetch('/api/products')).json();
  renderCategoryOptions(); renderCategoryPills(); renderProductsTable();
}
async function addCategory(){
  const name = document.getElementById('newCatName').value.trim();
  const discount = Number(document.getElementById('newCatDiscount').value) || 0;
  const dropdown = (document.getElementById('newCatDropdown') || {}).value || '';
  const msg = document.getElementById('catMsg');
  if(!name){ msg.textContent = 'Enter a category name.'; msg.className='msg err'; return; }
  const res = await fetch('/api/admin/categories', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password: PASSWORD, name, discount, dropdown }) });
  if(!res.ok){ msg.textContent = (await res.json()).error || 'Could not add category.'; msg.className='msg err'; return; }
  document.getElementById('newCatName').value = '';
  document.getElementById('newCatDiscount').value = '';
  msg.textContent = 'Category added.'; msg.className='msg ok';
  CATEGORIES = await (await fetch('/api/categories')).json();
  PRODUCTS = await (await fetch('/api/products')).json();
  renderNavDropdowns(); renderCategoryOptions(); renderCategoryPills(); renderProductsTable();
}
async function removeCategory(id){
  if(!confirm('Remove this category? Products in it will stay but will need a new category.')) return;
  const res = await fetch('/api/admin/categories/' + id + '?password=' + encodeURIComponent(PASSWORD), { method:'DELETE' });
  if(res.ok){
    CATEGORIES = await (await fetch('/api/categories')).json();
    PRODUCTS = await (await fetch('/api/products')).json();
    renderNavDropdowns(); renderCategoryOptions(); renderCategoryPills(); renderProductsTable();
  }
}

/* ---------- PRODUCTS & PERSISTENT SIZE SYSTEM ---------- */
const KIDS_SIZE_LIST = ['Newborn','0-3M','3-6M','6-12M','1-2Y','2-3Y','3-4Y','4-5Y','5-6Y','6-7Y','7-8Y','8-9Y','9-10Y','10-11Y','11-12Y','12-13Y','13-14Y'];
const LADIES_SIZE_LIST = ['XS','S','M','L','XL','XXL','Free Size'];
const pickerState = {
  add: new Set(),
  edit: new Set(),
  bulk: new Set(),
};
let editingProductId = null;

function escAttr(v){
  return String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function getPickerContainerId(mode){
  if(mode === 'add') return 'addSizePicker';
  if(mode === 'edit') return 'editSizePicker';
  return 'bulkSizePicker';
}
function getOrderedSizes(set){
  const ordered = [];
  SIZES_MASTER.forEach(s => { if(set.has(s) && !ordered.includes(s)) ordered.push(s); });
  set.forEach(s => { if(!ordered.includes(s)) ordered.push(s); });
  return ordered;
}
function renderAllSizePickers(){
  renderSizePicker('add', 'addSizePicker');
  renderSizePicker('bulk', 'bulkSizePicker');
  if(editingProductId) renderSizePicker('edit', 'editSizePicker');
}
function renderMasterSizes(){
  const row = document.getElementById('masterSizesRow');
  if(!row) return;
  if(!SIZES_MASTER.length){
    row.innerHTML = '<span class="sz-none">Abhi koi size saved nahi hai. Neeche se add karein.</span>';
    return;
  }
  row.innerHTML = SIZES_MASTER.map(s =>
    '<span class="cat-pill">' + escAttr(s) + ' <button type="button" data-size="' + escAttr(s) + '" onclick="removeMasterSize(this.dataset.size)">×</button></span>'
  ).join('');
}
async function addMasterSize(valueFromPicker, targetMode){
  const inp = valueFromPicker !== undefined ? null : document.getElementById('newMasterSize');
  const msg = document.getElementById('masterSizeMsg');
  const size = (valueFromPicker !== undefined ? String(valueFromPicker) : (inp ? inp.value : '')).trim();
  if(!size) return false;
  if(!SIZES_MASTER.some(s => s.toLowerCase() === size.toLowerCase())){
    const res = await fetch('/api/admin/sizes', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ password: PASSWORD, size })
    });
    if(!res.ok){
      if(msg){ msg.textContent = (await res.json()).error || 'Could not add size.'; msg.className='msg err'; }
      return false;
    }
    SIZES_MASTER = await res.json();
    if(msg){ msg.textContent = 'Size "' + size + '" saved!'; msg.className='msg ok'; }
  }
  if(inp) inp.value = '';
  if(targetMode && pickerState[targetMode]) pickerState[targetMode].add(size);
  renderMasterSizes();
  renderAllSizePickers();
  return true;
}
async function removeMasterSize(size){
  const msg = document.getElementById('masterSizeMsg');
  if(!confirm('Master list se "' + size + '" remove karein? (Existing products par laga hua size nahi hatega)')) return;
  const res = await fetch('/api/admin/sizes/' + encodeURIComponent(size) + '?password=' + encodeURIComponent(PASSWORD), { method:'DELETE' });
  if(!res.ok){ msg.textContent = 'Could not remove size.'; msg.className='msg err'; return; }
  SIZES_MASTER = await res.json();
  pickerState.add.delete(size);
  pickerState.edit.delete(size);
  pickerState.bulk.delete(size);
  msg.textContent = 'Size removed from master list.'; msg.className='msg ok';
  renderMasterSizes();
  renderAllSizePickers();
}
function renderSizePicker(mode, containerId){
  const wrap = document.getElementById(containerId);
  if(!wrap) return;
  const set = pickerState[mode];
  const makeChips = (list) => list.map(s => {
    const cls = set.has(s) ? 'sp-chip selected' : 'sp-chip';
    return '<button type="button" class="' + cls + '" data-mode="' + mode + '" data-size="' + escAttr(s) + '" onclick="togglePickerSize(this)">' + (set.has(s) ? '&#10003; ' : '') + escAttr(s) + '</button>';
  }).join('');
  const kidsSaved = SIZES_MASTER.filter(s => KIDS_SIZE_LIST.includes(s));
  const ladiesSaved = SIZES_MASTER.filter(s => LADIES_SIZE_LIST.includes(s));
  const customSaved = SIZES_MASTER.filter(s => !KIDS_SIZE_LIST.includes(s) && !LADIES_SIZE_LIST.includes(s));
  const extraSelected = [];
  set.forEach(s => { if(!SIZES_MASTER.includes(s)) extraSelected.push(s); });

  const kidsBlock = kidsSaved.length ? '<div class="sp-group-title">Kids (Newborn–14Y)</div><div class="sp-grid">' + makeChips(kidsSaved) + '</div>' : '';
  const ladiesBlock = ladiesSaved.length ? '<div class="sp-group-title">Ladies / General</div><div class="sp-grid">' + makeChips(ladiesSaved) + '</div>' : '';
  const customList = customSaved.concat(extraSelected);
  const customBlock = customList.length ? '<div class="sp-group-title">Custom sizes</div><div class="sp-grid">' + makeChips(customList) + '</div>' : '';

  const selected = getOrderedSizes(set);
  const selectedText = selected.length
    ? 'Selected (' + selected.length + '): ' + selected.join(', ')
    : 'Selected: None (product par koi size show nahi hoga)';
  wrap.innerHTML =
    '<div class="size-picker">' +
      '<div class="sp-head">' +
        '<span style="font-size:0.78rem;font-weight:800;color:var(--ink-soft);">Click kar ke alag alag size select karein</span>' +
        '<div class="sp-actions">' +
          '<button type="button" class="sp-mini" onclick="pickerSelectGroup(\\'' + mode + '\\',\\'kids\\')">All Kids</button>' +
          '<button type="button" class="sp-mini" onclick="pickerSelectGroup(\\'' + mode + '\\',\\'ladies\\')">All Ladies</button>' +
          '<button type="button" class="sp-mini" onclick="pickerSelectGroup(\\'' + mode + '\\',\\'all\\')">All</button>' +
          '<button type="button" class="sp-mini" onclick="pickerSelectGroup(\\'' + mode + '\\',\\'clear\\')">Clear</button>' +
        '</div>' +
      '</div>' +
      kidsBlock + ladiesBlock + customBlock +
      '<div class="sp-custom">' +
        '<input id="customSize-' + mode + '" placeholder="Naya size permanently add karein (e.g. 14-15Y, 36)" onkeydown="if(event.key===\\'Enter\\'){event.preventDefault();addCustomSize(\\'' + mode + '\\');}">' +
        '<button type="button" onclick="addCustomSize(\\'' + mode + '\\')">+ Add size</button>' +
      '</div>' +
      '<div class="sp-selected">' + escAttr(selectedText) + '</div>' +
    '</div>';
}
function togglePickerSize(btn){
  const mode = btn.dataset.mode;
  const size = btn.dataset.size;
  const set = pickerState[mode];
  if(set.has(size)) set.delete(size); else set.add(size);
  renderSizePicker(mode, getPickerContainerId(mode));
}
function pickerSelectGroup(mode, group){
  const set = pickerState[mode];
  if(group === 'kids') SIZES_MASTER.filter(s => KIDS_SIZE_LIST.includes(s)).forEach(s => set.add(s));
  else if(group === 'ladies') SIZES_MASTER.filter(s => LADIES_SIZE_LIST.includes(s)).forEach(s => set.add(s));
  else if(group === 'all') SIZES_MASTER.forEach(s => set.add(s));
  else set.clear();
  renderSizePicker(mode, getPickerContainerId(mode));
}
async function addCustomSize(mode){
  const inp = document.getElementById('customSize-' + mode);
  if(!inp) return;
  const val = inp.value.trim();
  if(!val) return;
  inp.value = '';
  await addMasterSize(val, mode);
}
function renderBulkProductsList(){
  const wrap = document.getElementById('bulkProductsList');
  if(!wrap) return;
  if(!PRODUCTS.length){ wrap.innerHTML = '<div class="sz-none">No products yet.</div>'; return; }
  wrap.innerHTML = PRODUCTS.map(p => {
    const cat = CATEGORIES.find(c => c.id === p.category);
    return '<label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1.5px solid var(--border);border-radius:10px;background:var(--cream);font-size:0.84rem;font-weight:700;cursor:pointer;">' +
      '<input type="checkbox" class="bulk-prod-cb" value="' + escAttr(p.id) + '">' +
      '<span>' + escAttr(p.name) + ' <span style="color:var(--ink-soft);font-size:0.74rem;">(' + escAttr(cat ? cat.name : p.category) + ')</span></span>' +
    '</label>';
  }).join('');
}
function toggleBulkTarget(){
  const val = (document.querySelector('input[name="bulkTarget"]:checked') || {}).value || 'category';
  document.getElementById('bulkCatWrap').style.display = val === 'category' ? 'block' : 'none';
  document.getElementById('bulkProdWrap').style.display = val === 'products' ? 'block' : 'none';
}
function bulkSelectAllProducts(checked){
  document.querySelectorAll('.bulk-prod-cb').forEach(cb => { cb.checked = checked; });
}
async function applyBulkSizes(mode){
  const msg = document.getElementById('bulkSizeMsg');
  const sizes = getOrderedSizes(pickerState.bulk);
  const targetType = (document.querySelector('input[name="bulkTarget"]:checked') || {}).value || 'category';
  const categoryId = document.getElementById('bulkCategory').value;
  const productIds = Array.from(document.querySelectorAll('.bulk-prod-cb:checked')).map(cb => cb.value);

  if(mode === 'replace' && sizes.length === 0 && !confirm('Koi size select nahi kiya — selected products ke saare sizes CLEAR ho jayenge. Continue?')) return;
  if(mode === 'add' && sizes.length === 0){ msg.textContent = 'Pehle kam az kam ek size select karein.'; msg.className='msg err'; return; }
  if(targetType === 'products' && productIds.length === 0){ msg.textContent = 'Kam az kam ek product select karein.'; msg.className='msg err'; return; }

  const res = await fetch('/api/admin/sizes/apply', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, sizes, targetType, categoryId, productIds, mode })
  });
  const data = await res.json();
  if(!res.ok){ msg.textContent = data.error || 'Could not apply sizes.'; msg.className='msg err'; return; }
  PRODUCTS = data.products || PRODUCTS;
  renderProductsTable();
  msg.textContent = data.updated + ' product' + (data.updated===1?'':'s') + ' par sizes apply ho gaye!';
  msg.className='msg ok';
}
function renderProductsTable(){
  const wrap = document.getElementById('productsWrap');
  if(PRODUCTS.length === 0){ wrap.innerHTML = '<div class="empty">No products yet.</div>'; return; }
  wrap.innerHTML = '<table><thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Item Discount (%)</th><th>Sizes</th><th></th></tr></thead><tbody>' +
    PRODUCTS.map(p => {
      const cat = CATEGORIES.find(c=>c.id===p.category);
      const list = Array.isArray(p.sizes) ? p.sizes.filter(Boolean) : [];
      const tags = list.length
        ? '<div class="sz-tags">' + list.map(s => '<span class="sz-tag">' + escAttr(s) + '</span>').join('') + '</div>'
        : '<span class="sz-none">No sizes</span>';
      const itemDisc = Number(p.discount) || 0;
      const effDisc = Number(p.effectiveDiscount) || 0;
      const basePrice = Number(p.price) || 0;
      const finalPrice = effDisc > 0 ? (Number(p.finalPrice) || Math.round(basePrice * (1 - effDisc / 100))) : basePrice;
      const priceCell = effDisc > 0
        ? '<strong style="color:var(--coral-700);">Rs. ' + finalPrice.toLocaleString() + '</strong><br><span style="text-decoration:line-through;color:var(--ink-soft);font-size:0.78rem;">Rs. ' + basePrice.toLocaleString() + '</span>'
        : 'Rs. ' + basePrice.toLocaleString();
      const discHint = p.discountSource === 'category'
        ? '<div style="font-size:0.72rem;color:var(--coral-700);font-weight:700;margin-top:3px;">Active: ' + effDisc + '% (category)</div>'
        : (p.discountSource === 'item'
          ? '<div style="font-size:0.72rem;color:var(--teal-700);font-weight:700;margin-top:3px;">Active: ' + effDisc + '% (item)</div>'
          : '<div style="font-size:0.72rem;color:var(--ink-soft);margin-top:3px;">No discount</div>');
      return '<tr><td>' + escAttr(p.name) + '</td><td>' + escAttr(cat?cat.name:p.category) + '</td><td>' + priceCell + '</td>' +
        '<td><div style="display:flex;gap:5px;align-items:center;">' +
          '<input id="pdisc-' + p.id + '" type="number" min="0" max="90" value="' + itemDisc + '" style="width:68px;padding:6px 8px;border-radius:8px;border:1.5px solid var(--border);font-weight:700;font-size:0.82rem;">' +
          '<span style="font-weight:800;color:var(--ink-soft);font-size:0.8rem;">%</span>' +
          '<button type="button" onclick="saveProductDiscount(\\'' + p.id + '\\')" style="background:var(--coral-500);padding:6px 10px;font-size:0.75rem;">Save</button>' +
        '</div>' + discHint + '</td>' +
        '<td>' + tags + '</td>' +
        '<td style="white-space:nowrap;">' +
          '<button type="button" onclick="openSizeModal(\\'' + p.id + '\\')" style="background:var(--teal-700);padding:6px 12px;font-size:0.78rem;margin-right:6px;">Sizes / Picture</button>' +
          '<button class="danger" onclick="removeProduct(\\'' + p.id + '\\')">Remove</button>' +
        '</td></tr>';
    }).join('') + '</tbody></table>';
}
async function saveProductDiscount(id){
  const input = document.getElementById('pdisc-' + id);
  const msg = document.getElementById('productsListMsg');
  const discount = Number(input.value) || 0;
  const res = await fetch('/api/admin/products/' + id, {
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, discount })
  });
  if(!res.ok){
    msg.textContent = (await res.json()).error || 'Could not update discount.';
    msg.className = 'msg err';
    return;
  }
  PRODUCTS = await (await fetch('/api/products')).json();
  renderProductsTable();
  msg.textContent = 'Item discount updated!';
  msg.className = 'msg ok';
}
async function changePicture(){
  const input = document.getElementById('editImage');
  const msg = document.getElementById('editImageMsg');
  const id = editingProductId;
  if(!id || !input.files[0]) return;
  msg.textContent = 'Picture lag rahi hai...';
  msg.textContent = await window.uploadPicture(id, input.files[0]);
  PRODUCTS = await (await fetch('/api/products')).json();
  renderProductsTable();
  if(editingProductId === id) showPicture(id);
}
function showPicture(id){
  const p = PRODUCTS.find(x=>x.id===id);
  const img = document.getElementById('editImagePreview');
  img.style.display = p && p.image ? 'block' : 'none';
  if(p && p.image) img.src = p.image;
}
function openSizeModal(id){
  document.getElementById('editImage').value = '';
  document.getElementById('editImageMsg').textContent = '';
  showPicture(id);

  const p = PRODUCTS.find(x => x.id === id);
  if(!p) return;
  editingProductId = id;
  pickerState.edit = new Set();
  (Array.isArray(p.sizes) ? p.sizes : []).forEach(s => {
    const clean = String(s).trim();
    if(clean) pickerState.edit.add(clean);
  });
  document.getElementById('sizeModalTitle').textContent = 'Sizes: ' + p.name;
  renderSizePicker('edit', 'editSizePicker');
  document.getElementById('sizeModal').classList.add('open');
}
function closeSizeModal(){
  editingProductId = null;
  document.getElementById('sizeModal').classList.remove('open');
}
async function saveModalSizes(){
  if(!editingProductId) return;
  const msg = document.getElementById('productsListMsg');
  const sizes = getOrderedSizes(pickerState.edit);
  const res = await fetch('/api/admin/products/' + editingProductId, {
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, sizes })
  });
  if(!res.ok){
    msg.textContent = (await res.json()).error || 'Could not update sizes.';
    msg.className = 'msg err';
    closeSizeModal();
    return;
  }
  PRODUCTS = await (await fetch('/api/products')).json();
  closeSizeModal();
  renderProductsTable();
  msg.textContent = 'Sizes updated!';
  msg.className = 'msg ok';
}
async function addProduct(){
  const name = document.getElementById('pName').value.trim();
  const price = Number(document.getElementById('pPrice').value);
  const discount = Number(document.getElementById('pDiscount').value) || 0;
  const category = document.getElementById('pCategory').value;
  const icon = document.getElementById('pIcon').value;
  const sizes = getOrderedSizes(pickerState.add);
  const msg = document.getElementById('productMsg');

  if(!name || !price || !category){ msg.textContent = 'Please fill in name, price and category.'; msg.className='msg err'; return; }

  const res = await fetch('/api/admin/products', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password: PASSWORD, name, price, category, icon, sizes, discount }) });
  if(!res.ok){ msg.textContent = (await res.json()).error || 'Could not add product.'; msg.className='msg err'; return; }

  const picture = document.getElementById('pImage');
  let note = 'Product added.';
  if(picture.files[0]){ note += ' ' + await window.uploadPicture((await res.json()).id, picture.files[0]); picture.value = ''; }

  document.getElementById('pName').value = '';
  document.getElementById('pPrice').value = '';
  document.getElementById('pDiscount').value = '';
  pickerState.add.clear();
  renderSizePicker('add', 'addSizePicker');
  msg.textContent = note; msg.className='msg ok';
  PRODUCTS = await (await fetch('/api/products')).json();
  renderProductsTable();
  renderBulkProductsList();
}
async function removeProduct(id){
  if(!confirm('Remove this product?')) return;
  const res = await fetch('/api/admin/products/' + id + '?password=' + encodeURIComponent(PASSWORD), { method:'DELETE' });
  if(res.ok){
    PRODUCTS = await (await fetch('/api/products')).json();
    renderProductsTable();
    renderBulkProductsList();
  }
}

/* ---------- PROMO CODES ---------- */
function renderPromosTable(){
  const wrap = document.getElementById('promosWrap');
  if(!wrap) return;
  if(!PROMOS.length){ wrap.innerHTML = '<div class="empty">Abhi koi promo code nahi hai. Upar se create karein.</div>'; return; }
  wrap.innerHTML = '<table><thead><tr><th>Code</th><th>Discount</th><th>Min Order</th><th>Used</th><th>Status</th><th></th></tr></thead><tbody>' +
    PROMOS.map(p => {
      const discLabel = p.type === 'fixed' ? 'Rs. ' + Number(p.value).toLocaleString() + ' OFF' : p.value + '% OFF';
      const minLabel = Number(p.minOrder) > 0 ? 'Rs. ' + Number(p.minOrder).toLocaleString() : 'None';
      const active = p.active !== false;
      const statusBtn = '<button type="button" onclick="togglePromo(\\'' + escAttr(p.code) + '\\',' + (active ? 'false' : 'true') + ')" style="background:' + (active ? 'var(--teal-700)' : 'var(--ink-soft)') + ';padding:5px 11px;font-size:0.76rem;">' + (active ? 'Active' : 'Paused') + '</button>';
      return '<tr><td><strong>' + escAttr(p.code) + '</strong></td>' +
        '<td>' + escAttr(discLabel) + '</td>' +
        '<td>' + escAttr(minLabel) + '</td>' +
        '<td>' + (Number(p.usedCount) || 0) + '</td>' +
        '<td>' + statusBtn + '</td>' +
        '<td style="text-align:right;"><button class="danger" onclick="removePromo(\\'' + escAttr(p.code) + '\\')">Delete</button></td></tr>';
    }).join('') + '</tbody></table>';
}
async function addPromo(){
  const code = document.getElementById('promoCode').value.trim().toUpperCase();
  const type = document.getElementById('promoType').value;
  const value = Number(document.getElementById('promoValue').value);
  const minOrder = Number(document.getElementById('promoMinOrder').value) || 0;
  const msg = document.getElementById('promoAdminMsg');
  const res = await fetch('/api/admin/promos', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, code, type, value, minOrder })
  });
  const data = await res.json();
  if(!res.ok){ msg.textContent = data.error || 'Could not add promo code.'; msg.className='msg err'; return; }
  document.getElementById('promoCode').value = '';
  document.getElementById('promoValue').value = '';
  document.getElementById('promoMinOrder').value = '';
  msg.textContent = 'Promo code "' + data.code + '" added!'; msg.className='msg ok';
  PROMOS = await (await fetch('/api/admin/promos?password=' + encodeURIComponent(PASSWORD))).json();
  renderPromosTable();
}
async function togglePromo(code, active){
  const res = await fetch('/api/admin/promos/' + encodeURIComponent(code), {
    method:'PATCH',
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ password: PASSWORD, active })
  });
  if(res.ok){
    PROMOS = await (await fetch('/api/admin/promos?password=' + encodeURIComponent(PASSWORD))).json();
    renderPromosTable();
  }
}
async function removePromo(code){
  if(!confirm('Promo code "' + code + '" delete karein?')) return;
  const res = await fetch('/api/admin/promos/' + encodeURIComponent(code) + '?password=' + encodeURIComponent(PASSWORD), { method:'DELETE' });
  if(res.ok){
    PROMOS = await (await fetch('/api/admin/promos?password=' + encodeURIComponent(PASSWORD))).json();
    renderPromosTable();
  }
}

/* ---------- SETTINGS ---------- */
async function saveSettings(){
  const shopName = document.getElementById('setShopName').value.trim();
  const whatsapp = document.getElementById('setWhatsapp').value.trim().replace(/[^0-9]/g,'');
  const address = document.getElementById('setAddress').value.trim();
  const locationUrl = document.getElementById('setLocationUrl').value.trim();
  const aboutText = document.getElementById('setAbout').value.trim();
  const msg = document.getElementById('settingsMsg');
  const res = await fetch('/api/admin/settings', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password: PASSWORD, shopName, whatsapp, address, locationUrl, aboutText }) });
  if(!res.ok){ msg.textContent = 'Could not save settings.'; msg.className='msg err'; return; }
  msg.textContent = 'Saved!'; msg.className='msg ok';
}
</script>
<script src="/admin-bot.js"></script>
</body>
</html>
`;

// ---------------- SEO ----------------
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const siteUrl = req => (process.env.SITE_URL || req.protocol + '://' + req.get('host')).replace(/\/+$/, '');
const ld = obj => '<script type="application/ld+json">' + JSON.stringify(obj).replace(/</g, '\\u003c') + '</script>';
const AREA = 'Mandi Bahauddin';
function seoHead(req, path, title, desc, image, keywords) {
  const url = siteUrl(req) + path;
  const imageUrl = image ? (/^https?:\/\//i.test(image) ? image : siteUrl(req) + (image.startsWith('/') ? image : '/' + image)) : '';
  const cleanDesc = String(desc || '').slice(0, 160);
  return '<title>' + esc(title) + '</title>' +
    '<meta name="description" content="' + esc(cleanDesc) + '">' +
    '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">' +
    (keywords ? '<meta name="keywords" content="' + esc(keywords) + '">' : '') +
    '<link rel="canonical" href="' + esc(url) + '">' +
    '<meta name="theme-color" content="#176f78">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Little Army">' +
    '<meta property="og:locale" content="en_PK"><meta property="og:title" content="' + esc(title) + '">' +
    '<meta property="og:description" content="' + esc(cleanDesc) + '"><meta property="og:url" content="' + esc(url) + '">' +
    (imageUrl ? '<meta property="og:image" content="' + esc(imageUrl) + '"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="' + esc(imageUrl) + '">' : '<meta name="twitter:card" content="summary">') +
    '<meta name="twitter:title" content="' + esc(title) + '"><meta name="twitter:description" content="' + esc(cleanDesc) + '">' +
    (process.env.GOOGLE_SITE_VERIFICATION ? '<meta name="google-site-verification" content="' + esc(process.env.GOOGLE_SITE_VERIFICATION) + '">' : '');
}
// home page wala hi header, doosre pages ke liye
function siteHeader() {
  let css = STORE_HTML.slice(STORE_HTML.indexOf('<style>') + 7, STORE_HTML.indexOf('</style>'));
  const dark = css.indexOf('@media (prefers-color-scheme: dark)');
  if (dark > -1) {
    let i = css.indexOf('{', dark), depth = 0;
    for (; i < css.length; i++) { if (css[i] === '{') depth++; if (css[i] === '}' && --depth === 0) break; }
    css = css.slice(0, dark) + css.slice(i + 1);
  }
  const at = STORE_HTML.indexOf('<symbol id="ic-cart"');
  const sprite = STORE_HTML.slice(STORE_HTML.lastIndexOf('<svg', at), STORE_HTML.indexOf('</svg>', STORE_HTML.lastIndexOf('</symbol>')) + 6);
  const fonts = (STORE_HTML.match(/<link[^>]*fonts\.g[^>]*>/g) || []).join('');
  const cats = (readData().categories || []).map(c => '<a href="/#cat-' + esc(c.id) + '">' + esc(c.name) + '</a>').join('');
  const header = STORE_HTML.slice(STORE_HTML.indexOf('<header class="site-header"'), STORE_HTML.indexOf('</header>') + 9)
    .replace(/<a href="#/g, '<a href="/#')
    .replace('<span id="navCategories"></span>', () => '<span id="navCategories">' + cats + '</span>')
    .replace('onclick="openCart()"', 'onclick="location.href=\'/#bag\'"');
  return fonts + '<style>' + css + '</style>' + sprite + header +
    '<script>function toggleNav(){document.getElementById("mainNav").classList.toggle("open")}function closeNav(){document.getElementById("mainNav").classList.remove("open")}' +
    'try{document.getElementById("cartCount").textContent=JSON.parse(localStorage.getItem("la_cart")||"[]").reduce(function(t,c){return t+c.qty},0)}catch(e){}</script>';
}
function siteFooter() {
  const data = readData(), st = data.settings || {};
  const cats = (data.categories || []).map(c => '<li><a href="/#cat-' + esc(c.id) + '">' + esc(c.name) + '</a></li>').join('');
  return STORE_HTML.slice(STORE_HTML.indexOf('<footer'), STORE_HTML.indexOf('</footer>') + 9)
    .replace('<ul id="footerCats"></ul>', () => '<ul id="footerCats">' + cats + '</ul>')
    .replace('id="footerWhatsapp" href="#"', () => 'id="footerWhatsapp" href="https://wa.me/' + esc(st.whatsapp) + '"')
    .replace('>WhatsApp us</a>', () => '>WhatsApp: ' + esc(st.whatsapp) + '</a>')
    .replace(/(<li id="footerAddress">)[^<]*/, (m, open) => open + esc(st.address));
}
const page = (head, body) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + head +
  '<style>a{color:#6b1f45}h1,h2{color:#22303a}.wrapper{max-width:1000px;margin:auto;padding:16px}body{background:#faf7f2;margin:0;padding:0;line-height:1.5}.wrapper img{max-width:100%;max-height:60vh}.wrapper input,.wrapper select,.wrapper textarea{display:block;width:100%;margin:6px 0;padding:8px;font:inherit}</style></head><body>' +
  siteHeader() + '<main class="wrapper">' + body + '</main>' + siteFooter() + '<script src="/visitor-tracking.js" defer></script>' + '</body></html>';

app.get('/', (req, res) => {
  const data = readData(), s = data.settings || {};
  const title = 'Little Army | Kids & Ladies Wear in ' + AREA + ', Pakistan';
  const desc = 'Shop kids clothes and ladies fashion at Little Army, ' + AREA + '. Cash on delivery across Pakistan and easy WhatsApp ordering.';
  const baseUrl = siteUrl(req);
  const store = { '@type': 'ClothingStore', '@id': baseUrl + '/#store', name: s.shopName || 'Little Army', url: baseUrl + '/', telephone: '+' + s.whatsapp,
    description: desc, priceRange: 'PKR', image: baseUrl + '/images/maroon-velvet-suit.webp',
    address: { '@type': 'PostalAddress', streetAddress: 'Dak Khana Road', addressLocality: AREA, postalCode: '50400', addressRegion: 'Punjab', addressCountry: 'PK' }, hasMap: s.locationUrl, areaServed: { '@type': 'Country', name: 'Pakistan' }, sameAs: s.tiktok ? [s.tiktok] : undefined };
  const graph = { '@context': 'https://schema.org', '@graph': [store, { '@type': 'WebSite', '@id': baseUrl + '/#website', url: baseUrl + '/', name: s.shopName || 'Little Army', inLanguage: 'en-PK', publisher: { '@id': baseUrl + '/#store' } }] };
  res.type('html').send(STORE_HTML.replace(/<title>[\s\S]*?<\/title>/, () => seoHead(req, '/', title, desc, '/images/maroon-velvet-suit.webp', 'kids wear Pakistan, ladies wear Pakistan, baby clothes, kids clothing online, ladies fashion, Mandi Bahauddin, cash on delivery Pakistan') + ld(graph)).replace('</body>', () => (s.tiktok ? '<a href="' + esc(s.tiktok) + '" target="_blank" rel="noopener" style="position:fixed;left:16px;bottom:16px;z-index:40;background:#111;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:700">TikTok</a>' : '') + '<script src="/visitor-tracking.js" defer></script></body>'));
});

// ---------------- TIKTOK ----------------
app.get('/api/admin/tiktok', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  res.json({ url: (readData().settings || {}).tiktok || '' });
});
app.post('/api/admin/tiktok', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  let v = String(req.body.url || '').trim().split('?')[0];
  if (v && !v.includes('tiktok.com')) v = 'https://www.tiktok.com/@' + v.replace(/^@/, '');
  if (v && !v.startsWith('http')) v = 'https://' + v;
  if (v && !/^https:\/\/(www\.)?tiktok\.com\/@[\w.]+\/?$/.test(v)) return res.status(400).json({ error: 'TikTok username ya profile link likhein.' });
  const data = readData();
  data.settings = data.settings || {};
  data.settings.tiktok = v;
  writeData(data);
  res.json({ url: v });
});

app.get('/robots.txt', (req, res) => res.type('text').send(
  ['OAI-SearchBot', '*'].map(bot => 'User-agent: ' + bot + '\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nDisallow: /api/orders\n').join('\n') + '\nSitemap: ' + siteUrl(req) + '/sitemap.xml\n'));

app.get('/sitemap.xml', (req, res) => {
  const data = readData();
  const entries = [
    { url: '/', changefreq: 'daily', priority: '1.0' },
    { url: '/products', changefreq: 'daily', priority: '0.9' },
    ...data.products.map(p => ({ url: '/product/' + encodeURIComponent(p.id), changefreq: 'weekly', priority: '0.8', lastmod: p.updatedAt || p.createdAt }))
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    entries.map(e => '<url><loc>' + esc(siteUrl(req) + e.url) + '</loc>' + (e.lastmod && !isNaN(Date.parse(e.lastmod)) ? '<lastmod>' + new Date(e.lastmod).toISOString() + '</lastmod>' : '') + '<changefreq>' + e.changefreq + '</changefreq><priority>' + e.priority + '</priority></url>').join('') + '</urlset>';
  res.type('application/xml').send(xml);
});

app.get('/products', (req, res) => {
  const data = readData();
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: 'Little Army Kids and Ladies Wear', itemListElement: data.products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: siteUrl(req) + '/product/' + encodeURIComponent(p.id), name: p.name })) };
  res.send(page(seoHead(req, '/products', 'Kids & Ladies Clothes Online Pakistan | Little Army', 'Explore kids clothing, baby outfits, ladies suits and toys at Little Army in Mandi Bahauddin. Shop online with cash on delivery across Pakistan.', '', 'kids clothes online Pakistan, ladies suits Pakistan, baby clothes, toys, Mandi Bahauddin') + ld(itemList),
    '<style>.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px}.card{background:#fff;border:1px solid #e5ded3;border-radius:12px;padding:10px;text-decoration:none;color:#222;text-align:center}.pic{height:200px;display:flex;align-items:center;justify-content:center;background:#f4f1ec;border-radius:8px;color:#777}.pic img{max-width:100%;max-height:100%}</style>' +
    '<h1>Little Army products</h1><div class="grid">' + data.products.map(p => '<a class="card" href="/product/' + encodeURIComponent(p.id) + '"><div class="pic">' +
      (p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" loading="lazy">' : 'Picture jald aa rahi hai') +
      '</div><p><b>' + esc(p.name) + '</b><br>Rs. ' + enrichProduct(p, data.categories).finalPrice.toLocaleString('en-PK') + '</p>' +
      '</a>').join('') + '</div>'));
});

app.get('/product/:id', (req, res) => {
  const data = readData();
  const p = data.products.find(x => x.id === req.params.id);
  if (!p) return res.status(404).send(page('<title>Not found</title>', '<h1>Product nahi mila</h1>'));
  const price = enrichProduct(p, data.categories).finalPrice;
  const reviews = (data.reviews || []).filter(r => r.ok && r.productId === p.id);
  const desc = p.name + ' for Rs. ' + price + ' at Little Army, ' + AREA + '. Cash on delivery in Pakistan.';
  const info = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: desc, sku: String(p.id), brand: { '@type': 'Brand', name: 'Little Army' },
    offers: { '@type': 'Offer', price, priceCurrency: 'PKR', availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', url: siteUrl(req) + '/product/' + encodeURIComponent(p.id), seller: { '@type': 'Organization', name: 'Little Army' } } };
  if (p.image) info.image = siteUrl(req) + p.image;
  if (reviews.length) info.aggregateRating = { '@type': 'AggregateRating', ratingValue: (reviews.reduce((t, r) => t + r.rating, 0) / reviews.length).toFixed(1), reviewCount: reviews.length };
  res.send(page(seoHead(req, '/product/' + encodeURIComponent(p.id), p.name + ' Price in Pakistan | Little Army', desc, p.image) + ld(info),
    '<style>.wrapper a{color:#6b1f45}.pd{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px}.pd>*{min-width:0}.photo{background:#fff;border-radius:16px;min-height:320px;display:flex;align-items:center;justify-content:center;padding:12px}.photo img{max-height:70vh;border-radius:10px}h1{margin:0 0 8px}.price{font-size:1.8rem;font-weight:700;color:#6b1f45;margin:0}.size{display:inline-block;background:#fff;border:1px solid #ccc;border-radius:8px;padding:4px 12px;margin:0 6px 6px 0}.wa,.wrapper form button{display:inline-block;background:#1f7a4d;color:#fff;border:0;border-radius:999px;padding:12px 24px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}a.wa{color:#fff}.wrapper button{background:#6b1f45}.box,form{background:#fff;border:1px solid #e5ded3;border-radius:12px;padding:14px;margin-bottom:12px}input,select,textarea{box-sizing:border-box;border:1px solid #ccc;border-radius:8px}</style><div class="pd"><div class="photo">' +
      (p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' : 'Picture jald aa rahi hai') + '</div><div>' +
    '<h1>' + esc(p.name) + '</h1><p class="price">Rs. ' + price.toLocaleString('en-PK') + '</p>' +
    (p.sizes && p.sizes.length ? '<p>Sizes:<br>' + p.sizes.map(z => '<button type="button" class="size" aria-pressed="false">' + esc(z) + '</button>').join('') + '</p>' : '') +
    '<p><a class="wa" id="wa" href="https://wa.me/' + esc((data.settings || {}).whatsapp) + '?text=' + encodeURIComponent('Mujhe ' + p.name + ' chahiye') + '">WhatsApp par order karein</a></p><ul class="trust"><li>Cash on delivery</li><li>Poore Pakistan mein delivery</li><li>Mandi Bahauddin ki dukaan</li></ul></div></div>' +
    '<style>.wrapper .size{background:#fff;color:#22303a;border:2px solid #ddd;border-radius:10px;padding:8px 16px;margin:0 6px 6px 0;font-weight:600}.wrapper .size[aria-pressed="true"]{border-color:#6b1f45;background:#6b1f45;color:#fff}.trust{list-style:none;padding:0}.trust li:before{content:"✓ ";color:#1f7a4d;font-weight:700}.photo{background:linear-gradient(135deg,#fff,#f3e6ec);box-shadow:0 8px 28px rgba(107,31,69,.08)}label{font-weight:600}' +
    '.more{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}.more a{background:#fff;border:1px solid #e5ded3;border-radius:12px;padding:10px;text-decoration:none;color:#22303a;text-align:center}.more img{height:140px;object-fit:contain}</style>' +
    '<h2>Customer reviews</h2>' + (reviews.map(r => '<div class="box"><b>' + esc(r.name) + '</b> ' + '★'.repeat(r.rating) + '<br>' + esc(r.text) + '</div>').join('') || '<p>Abhi koi review nahi.</p>') +
    (req.query.thanks ? '<p><b>Shukriya! Review check hone ke baad nazar aayega.</b></p>' : '') +
    '<form id="review" method="post" action="/product/' + encodeURIComponent(p.id) + '/review"><input name="name" placeholder="Aap ka naam" maxlength="60" required><label>Rating<select name="rating"><option value="5">★★★★★ Bohat achha</option><option value="4">★★★★ Achha</option><option value="3">★★★ Theek</option><option value="2">★★ Kamzor</option><option value="1">★ Bura</option></select></label><textarea name="text" placeholder="Review" maxlength="500" required></textarea><button>Review bhejein</button></form>' +
    (() => {
      const more = data.products.filter(x => x.id !== p.id && x.category === p.category).slice(0, 4);
      return more.length ? '<h2>Aur bhi dekhein</h2><div class="more">' + more.map(x => '<a href="/product/' + encodeURIComponent(x.id) + '">' + (x.image ? '<img src="' + esc(x.image) + '" alt="' + esc(x.name) + '">' : '') + '<p><b>' + esc(x.name) + '</b><br>Rs. ' + enrichProduct(x, data.categories).finalPrice.toLocaleString('en-PK') + '</p></a>').join('') + '</div>' : '';
    })() +
    '<script>var wa=document.getElementById("wa"),base=wa.href;document.querySelectorAll(".size").forEach(function(b){b.onclick=function(){document.querySelectorAll(".size").forEach(function(o){o.setAttribute("aria-pressed",o===b)});wa.href=base+encodeURIComponent(" (Size: "+b.textContent+")")}})</script>'));
});

app.post('/product/:id/review', express.urlencoded({ extended: false, limit: '10kb' }), (req, res) => {
  const data = readData(), b = req.body || {};
  const p = data.products.find(x => x.id === req.params.id);
  if (!p) return res.status(404).send('Not found');
  data.reviews = data.reviews || [];
  const name = String(b.name || '').trim().slice(0, 60), text = String(b.text || '').trim().slice(0, 500);
  if (name && text && data.reviews.filter(r => !r.ok).length < 200) {
    data.reviews.push({ id: require('crypto').randomBytes(6).toString('hex'), productId: p.id, name, text, rating: Math.min(5, Math.max(1, parseInt(b.rating, 10) || 5)), ok: false });
    writeData(data);
  }
  res.redirect('/product/' + encodeURIComponent(p.id) + '?thanks=1');
});

app.get('/api/admin/reviews', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  res.json((readData().reviews || []).filter(r => !r.ok));
});
app.post('/api/admin/reviews/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const data = readData();
  data.reviews = (data.reviews || []).filter(r => r.id !== req.params.id || req.body.approve === true);
  data.reviews.forEach(r => { if (r.id === req.params.id) r.ok = true; });
  writeData(data);
  res.json({ done: true });
});
app.get('/admin.html', (req, res) => res.type('html').send(ADMIN_HTML));
app.get('/admin', (req, res) => res.type('html').send(ADMIN_HTML));

app.listen(PORT, () => {
  if (ADMIN_PASSWORD === 'littlearmy2026') console.warn('SECURITY WARNING: Set a strong ADMIN_PASSWORD environment variable before deploying publicly.');
  console.log('Little Army running on port ' + PORT);
  console.log('Shop:  http://localhost:' + PORT + '/');
  console.log('Admin: http://localhost:' + PORT + '/admin.html');
});
