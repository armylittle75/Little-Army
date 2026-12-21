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
  orders: {},
};

function readData() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { writeData(DEFAULT_DATA); return JSON.parse(JSON.stringify(DEFAULT_DATA)); }
}
function writeData(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}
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
  return { ...p, discount: itemDiscount, effectiveDiscount, discountSource, finalPrice };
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

app.post('/api/orders', (req, res) => {
  const { name, phone, city, address, items, promoCode } = req.body || {};
  if (!name || !phone || !address || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Missing required order details.' });
  }
  const data = readData();
  const safeItems = items.map(i => {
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
  const subtotal = safeItems.reduce((s, i) => s + i.price * i.qty, 0);
  const originalTotal = safeItems.reduce((s, i) => s + i.originalPrice * i.qty, 0);
  const itemSavings = Math.max(0, originalTotal - subtotal);

  let appliedPromo = '';
  let promoDiscount = 0;
  if (promoCode && String(promoCode).trim()) {
    const pr = evaluatePromo(promoCode, subtotal, getPromoCodes(data));
    if (pr.ok) {
      appliedPromo = pr.code;
      promoDiscount = pr.discountAmount;
      pr.promo.usedCount = (Number(pr.promo.usedCount) || 0) + 1;
    }
  }
  const computedTotal = Math.max(0, subtotal - promoDiscount);
  const savings = itemSavings + promoDiscount;

  let id;
  do { id = genOrderId(); } while (data.orders[id]);
  const order = {
    id, name, phone, city: city || '', address,
    items: safeItems,
    subtotal,
    promoCode: appliedPromo,
    promoDiscount,
    total: computedTotal,
    itemSavings,
    savings,
    status: STATUSES[0],
    history: [{ status: STATUSES[0], at: new Date().toISOString() }],
    createdAt: new Date().toISOString(),
  };
  data.orders[id] = order;
  writeData(data);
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

// ---------------- ADMIN API (password protected) ----------------
app.get('/api/admin/orders', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const list = Object.values(readData().orders).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  res.json(list);
});

app.patch('/api/admin/orders/:id', (req, res) => {
  if (!checkPassword(req)) return res.status(401).json({ error: 'Wrong password.' });
  const status = req.body.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  const data = readData();
  const order = data.orders[req.params.id.toUpperCase()];
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  order.status = status;
  order.history.push({ status, at: new Date().toISOString() });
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
  if (sizes !== undefined) {
    product.sizes = Array.isArray(sizes) ? sizes.map(s => String(s).trim()).filter(Boolean) : [];
  }
  if (discount !== undefined) {
    product.discount = normalizeDiscount(discount);
  }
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

// ---------------- FRONTEND (embedded) ----------------
const STORE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Little Army — Kids &amp; Ladies Wear</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
  :root{
    --teal-900:#0f4e5c; --teal-700:#1f8a9e; --teal-500:#3aa6b8; --teal-100:#e3f4f4;
    --coral-700:#e8402f; --coral-500:#f14536; --coral-100:#ffe4de;
    --cream:#fff8f1; --cream-2:#fff1e4; --ink:#2a2420; --ink-soft:#6b625c;
    --card-bg:#ffffff; --border-soft:#f0e2d4;
    --shadow-soft: 0 10px 30px rgba(42,36,32,0.08);
    --radius-lg:26px; --radius-md:18px; --radius-sm:12px;
    --font-display:'Baloo 2', 'Nunito', sans-serif; --font-body:'Nunito', sans-serif;
  }
  @media (prefers-color-scheme: dark){
    :root:not([data-theme="light"]){
      --cream:#191411; --cream-2:#211a15; --ink:#f4ece3; --ink-soft:#c8bbaf;
      --card-bg:#241d18; --border-soft:#3a2f27; --teal-100:#123039; --coral-100:#3a1d17;
      --shadow-soft: 0 10px 30px rgba(0,0,0,0.35);
    }
  }
  :root[data-theme="dark"]{
    --cream:#191411; --cream-2:#211a15; --ink:#f4ece3; --ink-soft:#c8bbaf;
    --card-bg:#241d18; --border-soft:#3a2f27; --teal-100:#123039; --coral-100:#3a1d17;
    --shadow-soft: 0 10px 30px rgba(0,0,0,0.35);
  }
  *{box-sizing:border-box;}
  html{scroll-behavior:smooth;}
  body{margin:0;background:var(--cream);color:var(--ink);font-family:var(--font-body);line-height:1.5;overflow-x:hidden;}
  img,svg{max-width:100%;}
  a{color:inherit;}
  .wrap{max-width:1180px;margin:0 auto;padding:0 24px;}

  header.site-header{position:sticky;top:0;z-index:60;background:color-mix(in srgb, var(--cream) 92%, transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--border-soft);}
  .header-inner{display:flex;align-items:center;justify-content:space-between;padding:14px 24px;max-width:1180px;margin:0 auto;gap:16px;}
  .brand{display:flex;align-items:center;gap:10px;text-decoration:none;}
  .brand svg{width:44px;height:44px;flex-shrink:0;}
  .brand-word{font-family:var(--font-display);font-weight:800;font-size:1.5rem;letter-spacing:0.2px;}
  .brand-word .t1{color:var(--teal-700);}
  .brand-word .t2{color:var(--coral-500);}
  .brand-tag{display:block;font-family:var(--font-body);font-weight:700;font-size:0.58rem;color:var(--coral-500);letter-spacing:1.5px;margin-top:-4px;}

  nav.main-nav{display:flex;align-items:center;gap:38px;}
  #navCategories{display:flex;align-items:center;gap:38px;}
  nav.main-nav a{font-weight:700;font-size:0.95rem;text-decoration:none;color:var(--ink);position:relative;padding:6px 0;white-space:nowrap;}
  nav.main-nav a::after{content:"";position:absolute;left:0;bottom:0;height:3px;width:0;background:var(--coral-500);border-radius:3px;transition:width .2s ease;}
  nav.main-nav a:hover::after{width:100%;}

  .nav-dd{position:relative;display:inline-flex;align-items:center;}
  .nav-dd-btn{display:inline-flex;align-items:center;gap:5px;border:none;background:none;padding:6px 0;font-family:var(--font-body);font-weight:700;font-size:0.95rem;color:var(--ink);cursor:pointer;white-space:nowrap;position:relative;}
  .nav-dd-btn::after{content:"";position:absolute;left:0;bottom:0;height:3px;width:0;background:var(--coral-500);border-radius:3px;transition:width .2s ease;}
  .nav-dd:hover > .nav-dd-btn::after,.nav-dd.open > .nav-dd-btn::after{width:100%;}
  .nav-dd-arrow{width:14px;height:14px;transition:transform .2s ease;opacity:0.75;}
  .nav-dd:hover .nav-dd-arrow,.nav-dd.open .nav-dd-arrow{transform:rotate(180deg);}
  .nav-dd-menu{position:absolute;top:calc(100% + 10px);left:0;min-width:200px;background:var(--card-bg);border:1px solid var(--border-soft);border-radius:14px;box-shadow:0 14px 32px rgba(42,36,32,0.14);padding:8px;display:none;flex-direction:column;gap:2px;z-index:90;}
  .nav-dd:hover > .nav-dd-menu,.nav-dd.open > .nav-dd-menu{display:flex;}
  .nav-dd-menu a{padding:9px 12px;border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:0.9rem;}
  .nav-dd-menu a::after{display:none;}
  .nav-dd-menu a:hover{background:var(--teal-100);color:var(--teal-900);}
  .nav-dd-disc{font-size:0.68rem;font-weight:800;padding:2px 7px;border-radius:999px;background:var(--coral-500);color:#fff;}

  .header-actions{display:flex;align-items:center;gap:10px;}
  .icon-btn{position:relative;border:none;background:var(--card-bg);width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:var(--shadow-soft);color:var(--teal-900);}
  .icon-btn svg{width:20px;height:20px;}
  .cart-count{position:absolute;top:-4px;right:-4px;background:var(--coral-500);color:#fff;font-size:0.65rem;font-weight:800;min-width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;padding:0 4px;}
  .burger{display:none;border:none;background:none;cursor:pointer;color:var(--ink);}

  .hero{position:relative;padding:64px 24px 40px;overflow:hidden;}
  .hero-inner{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:1.1fr 0.9fr;gap:40px;align-items:center;}
  .hero h1{font-family:var(--font-display);font-size:clamp(2.1rem,4.2vw,3.4rem);line-height:1.08;margin:0 0 18px;font-weight:800;color:var(--teal-900);}
  .hero h1 span{color:var(--coral-500);}
  .hero p.lede{font-size:1.08rem;color:var(--ink-soft);max-width:46ch;margin:0 0 28px;}
  .hero-ctas{display:flex;gap:24px;flex-wrap:wrap;}
  .btn{font-family:var(--font-body);font-weight:800;font-size:0.95rem;border:none;cursor:pointer;border-radius:999px;padding:14px 26px;display:inline-flex;align-items:center;gap:8px;text-decoration:none;transition:transform .15s ease, box-shadow .15s ease;}
  .btn:active{transform:scale(0.97);}
  .btn-teal{background:var(--teal-700);color:#fff;box-shadow:0 8px 20px rgba(31,138,158,0.35);}
  .btn-teal:hover{background:var(--teal-900);}
  .btn-coral{background:var(--coral-500);color:#fff;box-shadow:0 8px 20px rgba(241,69,54,0.32);}
  .btn-coral:hover{background:var(--coral-700);}
  .btn-outline{background:transparent;border:2px solid var(--border-soft);color:var(--ink);}
  .btn-sm{padding:9px 16px;font-size:0.82rem;}
  .btn-block{width:100%;justify-content:center;}

  .hero-art{position:relative;display:flex;align-items:center;justify-content:center;}
  .hero-art svg{width:100%;max-width:360px;color:var(--teal-700);}
  .hero-art .star{position:absolute;color:var(--coral-500);}
  .hero-art .star.s1{top:6%;left:2%;width:34px;transform:rotate(-12deg);}
  .hero-art .star.s2{bottom:10%;right:0%;width:24px;transform:rotate(18deg);}
  .hero-art .star.s3{top:46%;right:8%;width:16px;transform:rotate(6deg);}

  .trust-strip{display:flex;gap:28px;flex-wrap:wrap;margin-top:38px;padding-top:22px;border-top:1px dashed var(--border-soft);color:var(--ink-soft);font-weight:700;font-size:0.85rem;}
  .trust-strip span{display:flex;align-items:center;gap:8px;}
  .trust-strip svg{width:18px;height:18px;color:var(--teal-700);}

  .cat-strip{padding:10px 24px 50px;}
  .cat-grid{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px;}
  .cat-card{border-radius:var(--radius-lg);padding:30px;position:relative;overflow:hidden;text-decoration:none;color:var(--ink);min-height:150px;display:flex;flex-direction:column;justify-content:flex-end;box-shadow:var(--shadow-soft);}
  .cat-card h3{font-family:var(--font-display);font-size:1.5rem;margin:0 0 4px;}
  .cat-card p{margin:0;color:var(--ink-soft);font-weight:700;font-size:0.9rem;}
  .cat-card svg{position:absolute;top:14px;right:14px;width:60px;height:60px;opacity:0.5;}
  .cat-disc-badge{display:inline-flex;align-self:flex-start;margin-bottom:8px;padding:4px 10px;border-radius:999px;background:var(--coral-500);color:#fff;font-size:0.72rem;font-weight:800;letter-spacing:0.3px;}

  .shop-section{padding:56px 24px;}
  .section-head{max-width:1180px;margin:0 auto 30px;display:flex;align-items:flex-end;justify-content:space-between;gap:20px;flex-wrap:wrap;}
  .section-head h2{font-family:var(--font-display);font-size:2rem;margin:0 0 6px;}
  .section-head p{margin:0;color:var(--ink-soft);font-weight:600;}
  .eyebrow-pill{display:inline-flex;align-items:center;gap:6px;font-weight:800;font-size:0.78rem;padding:6px 14px;border-radius:999px;margin-bottom:10px;}
  .eyebrow-disc{background:var(--coral-500);color:#fff;margin-left:8px;}

  .product-grid{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:20px;}
  .product-card{background:var(--card-bg);border-radius:var(--radius-md);padding:18px;box-shadow:var(--shadow-soft);display:flex;flex-direction:column;border:1px solid var(--border-soft);}
  .product-art{position:relative;border-radius:var(--radius-sm);aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;margin-bottom:14px;}
  .product-art svg{width:56%;height:56%;}
  .disc-badge{position:absolute;top:10px;right:10px;background:var(--coral-500);color:#fff;font-size:0.72rem;font-weight:800;padding:4px 9px;border-radius:999px;box-shadow:0 4px 10px rgba(241,69,54,0.28);}
  .product-card h4{margin:0 0 4px;font-size:1rem;font-weight:800;font-family:var(--font-body);}
  .product-card .price{font-family:var(--font-display);font-weight:700;color:var(--teal-900);font-size:1.15rem;margin-bottom:10px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;}
  .price-old{font-family:var(--font-body);font-size:0.86rem;font-weight:700;color:var(--ink-soft);text-decoration:line-through;}
  .price-sale{color:var(--coral-700);}
  .size-row{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:14px;}
  .size-chip{border:1.5px solid var(--border-soft);background:transparent;border-radius:8px;padding:4px 8px;font-size:0.72rem;font-weight:800;cursor:pointer;color:var(--ink-soft);}
  .size-chip.active{border-color:var(--teal-700);color:var(--teal-700);background:var(--teal-100);}
  .product-card .btn{margin-top:auto;}
  .empty-note{max-width:1180px;margin:0 auto;color:var(--ink-soft);font-weight:600;}

  .about-section{padding:56px 24px;}
  .about-card{max-width:760px;margin:0 auto;text-align:center;}
  .about-pill{background:var(--coral-100);color:var(--coral-700);}
  .about-card h2{font-family:var(--font-display);font-size:2rem;margin:0 0 14px;}
  .about-card p{color:var(--ink-soft);font-size:1.05rem;font-weight:600;margin:0;}
  .about-actions{margin-top:22px;display:flex;justify-content:center;}
  .about-actions svg{width:18px;height:18px;flex-shrink:0;}
  .track-section{padding:64px 24px;background:var(--cream-2);}
  .track-card{max-width:640px;margin:0 auto;background:var(--card-bg);border-radius:var(--radius-lg);padding:36px;box-shadow:var(--shadow-soft);text-align:center;border:1px solid var(--border-soft);}
  .track-card h2{font-family:var(--font-display);font-size:1.7rem;margin:0 0 8px;}
  .track-card p.hint{color:var(--ink-soft);margin:0 0 22px;font-weight:600;font-size:0.92rem;}
  .track-form{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;}
  .track-form input{flex:1 1 220px;padding:13px 16px;border-radius:12px;border:1.5px solid var(--border-soft);font-family:var(--font-body);font-size:0.95rem;background:var(--cream);color:var(--ink);}
  .track-result{margin-top:24px;text-align:left;}
  .track-result .status-badge{display:inline-flex;align-items:center;gap:6px;background:var(--teal-100);color:var(--teal-900);padding:6px 14px;border-radius:999px;font-weight:800;font-size:0.8rem;margin-bottom:12px;}
  .track-order-row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed var(--border-soft);font-size:0.9rem;}
  .track-order-row:last-child{border-bottom:none;}
  .track-empty{color:var(--ink-soft);font-weight:600;font-size:0.9rem;}

  footer{padding:48px 24px 30px;border-top:1px solid var(--border-soft);}
  .footer-inner{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:32px;}
  .footer-inner .brand-word{font-size:1.3rem;}
  footer p{color:var(--ink-soft);font-size:0.9rem;}
  footer h5{font-family:var(--font-display);font-size:1rem;margin:0 0 12px;}
  footer ul{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:8px;}
  footer a{text-decoration:none;color:var(--ink-soft);font-weight:700;font-size:0.9rem;}
  footer a:hover{color:var(--teal-700);}
  .footer-bottom{max-width:1180px;margin:30px auto 0;padding-top:20px;border-top:1px dashed var(--border-soft);display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;color:var(--ink-soft);font-size:0.8rem;}

  .overlay{position:fixed;inset:0;background:rgba(20,15,10,0.45);opacity:0;pointer-events:none;transition:opacity .25s ease;z-index:80;}
  .overlay.open{opacity:1;pointer-events:auto;}
  .drawer{position:fixed;top:0;right:0;height:100%;width:min(420px,92vw);background:var(--cream);z-index:90;transform:translateX(100%);transition:transform .3s ease;display:flex;flex-direction:column;box-shadow:-10px 0 40px rgba(0,0,0,0.2);}
  .drawer.open{transform:translateX(0);}
  .drawer-head{display:flex;align-items:center;justify-content:space-between;padding:20px 22px;border-bottom:1px solid var(--border-soft);}
  .drawer-head h3{font-family:var(--font-display);margin:0;font-size:1.3rem;}
  .drawer-close{background:none;border:none;cursor:pointer;color:var(--ink);}
  .drawer-body{flex:1;overflow-y:auto;padding:16px 22px;}
  .cart-item{display:flex;gap:12px;padding:14px 0;border-bottom:1px solid var(--border-soft);align-items:center;}
  .cart-item .ci-art{width:56px;height:56px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
  .cart-item .ci-art svg{width:60%;height:60%;}
  .cart-item .ci-info{flex:1;}
  .cart-item .ci-info h5{margin:0 0 2px;font-size:0.92rem;}
  .cart-item .ci-info .ci-meta{font-size:0.78rem;color:var(--ink-soft);font-weight:700;}
  .qty-row{display:flex;align-items:center;gap:8px;margin-top:6px;}
  .qty-btn{width:24px;height:24px;border-radius:6px;border:1.5px solid var(--border-soft);background:transparent;cursor:pointer;font-weight:800;color:var(--ink);}
  .ci-remove{background:none;border:none;color:var(--ink-soft);cursor:pointer;font-size:0.78rem;text-decoration:underline;margin-top:6px;}
  .ci-price{font-weight:800;color:var(--teal-900);white-space:nowrap;}
  .drawer-empty{text-align:center;padding:60px 10px;color:var(--ink-soft);}
  .drawer-empty svg{width:60px;height:60px;color:var(--border-soft);margin-bottom:14px;}
  .drawer-foot{padding:18px 22px 24px;border-top:1px solid var(--border-soft);}
  .subtotal-row{display:flex;justify-content:space-between;font-weight:800;margin-bottom:14px;font-size:1.05rem;}

  .modal{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:20px;opacity:0;pointer-events:none;transition:opacity .2s ease;}
  .modal.open{opacity:1;pointer-events:auto;}
  .modal-card{background:var(--cream);border-radius:var(--radius-lg);max-width:480px;width:100%;padding:30px;max-height:88vh;overflow-y:auto;box-shadow:0 30px 60px rgba(0,0,0,0.3);}
  .modal-card h3{font-family:var(--font-display);margin:0 0 6px;font-size:1.5rem;}
  .modal-card p.sub{color:var(--ink-soft);margin:0 0 20px;font-size:0.9rem;font-weight:600;}
  .field{margin-bottom:14px;}
  .field label{display:block;font-weight:800;font-size:0.82rem;margin-bottom:6px;}
  .field input,.field textarea{width:100%;padding:12px 14px;border-radius:10px;border:1.5px solid var(--border-soft);font-family:var(--font-body);font-size:0.92rem;background:var(--card-bg);color:var(--ink);}
  .field textarea{resize:vertical;min-height:70px;}
  .field-row{display:flex;gap:10px;}
  .field-row .field{flex:1;}

  .toast{position:fixed;bottom:26px;left:50%;transform:translate(-50%,120%);background:var(--teal-900);color:#fff;padding:14px 22px;border-radius:999px;font-weight:800;font-size:0.88rem;z-index:120;transition:transform .3s ease;display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px rgba(0,0,0,0.25);}
  .toast.show{transform:translate(-50%,0);}

  .whatsapp-fab{position:fixed;bottom:22px;right:22px;z-index:70;background:#25D366;color:#fff;width:58px;height:58px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 26px rgba(0,0,0,0.28);text-decoration:none;transition:transform .15s ease;}
  .whatsapp-fab:hover{transform:scale(1.06);}
  .whatsapp-fab svg{width:28px;height:28px;}

  .bot-fab{position:fixed;bottom:92px;right:22px;z-index:72;width:58px;height:58px;border-radius:50%;padding:5px;border:2.5px solid var(--teal-700);background:var(--card-bg);cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 26px rgba(15,78,92,0.28);transition:transform .15s ease, box-shadow .15s ease;}
  .bot-fab:hover{transform:scale(1.06);box-shadow:0 12px 30px rgba(15,78,92,0.36);}
  .bot-fab img{width:100%;height:100%;object-fit:contain;border-radius:50%;pointer-events:none;}

  .bot-panel{position:fixed;bottom:162px;right:22px;z-index:80;width:360px;max-width:calc(100vw - 24px);height:480px;max-height:calc(100vh - 190px);background:var(--card-bg);border:1px solid var(--border-soft);border-radius:22px;box-shadow:0 20px 50px rgba(0,0,0,0.26);display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(14px) scale(0.97);pointer-events:none;transition:opacity .2s ease, transform .2s ease;}
  .bot-panel.open{opacity:1;transform:translateY(0) scale(1);pointer-events:auto;}
  .bot-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--teal-900);color:#fff;}
  .bot-head-avatar{width:38px;height:38px;border-radius:50%;background:#fff;padding:3px;flex-shrink:0;display:flex;align-items:center;justify-content:center;border:2px solid var(--teal-500);}
  .bot-head-avatar img{width:100%;height:100%;object-fit:contain;border-radius:50%;}
  .bot-head-info{flex:1;min-width:0;}
  .bot-head-info strong{display:block;font-family:var(--font-display);font-size:1.02rem;line-height:1.1;}
  .bot-head-info span{font-size:0.72rem;opacity:0.88;font-weight:700;display:inline-flex;align-items:center;gap:5px;}
  .bot-dot{width:7px;height:7px;border-radius:50%;background:#4ade80;display:inline-block;}
  .bot-close{border:none;background:rgba(255,255,255,0.16);color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;}
  .bot-close:hover{background:rgba(255,255,255,0.28);}
  .bot-messages{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--cream);}
  .bot-msg{max-width:86%;padding:10px 13px;border-radius:16px;font-size:0.86rem;line-height:1.45;font-weight:600;white-space:pre-line;word-wrap:break-word;}
  .bot-msg.bot{align-self:flex-start;background:var(--card-bg);color:var(--ink);border:1px solid var(--border-soft);border-bottom-left-radius:5px;}
  .bot-msg.user{align-self:flex-end;background:var(--teal-700);color:#fff;border-bottom-right-radius:5px;}
  .bot-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
  .bot-link{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:999px;background:var(--teal-100);color:var(--teal-900);font-size:0.76rem;font-weight:800;text-decoration:none;border:1px solid var(--border-soft);}
  .bot-link:hover{background:var(--teal-700);color:#fff;}
  .bot-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-top:1px solid var(--border-soft);background:var(--card-bg);}
  .bot-chip{border:1.5px solid var(--border-soft);background:var(--cream);color:var(--ink);font-family:var(--font-body);font-size:0.74rem;font-weight:800;padding:5px 10px;border-radius:999px;cursor:pointer;}
  .bot-chip:hover{border-color:var(--teal-700);color:var(--teal-700);background:var(--teal-100);}
  .bot-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--border-soft);background:var(--card-bg);}
  .bot-form input{flex:1;min-width:0;padding:10px 13px;border-radius:999px;border:1.5px solid var(--border-soft);background:var(--cream);color:var(--ink);font-family:var(--font-body);font-size:0.86rem;outline:none;}
  .bot-form input:focus{border-color:var(--teal-700);}
  .bot-send{border:none;background:var(--coral-500);color:#fff;font-family:var(--font-body);font-weight:800;font-size:0.84rem;padding:0 16px;border-radius:999px;cursor:pointer;flex-shrink:0;}
  .bot-send:hover{background:var(--coral-700);}
  .bot-typing{display:inline-flex;gap:4px;padding:4px 2px;}
  .bot-typing i{width:6px;height:6px;border-radius:50%;background:var(--ink-soft);opacity:0.45;animation:botPulse 1s infinite ease-in-out;}
  .bot-typing i:nth-child(2){animation-delay:0.15s;}
  .bot-typing i:nth-child(3){animation-delay:0.3s;}
  @keyframes botPulse{0%,100%{opacity:0.35;transform:translateY(0);}50%{opacity:1;transform:translateY(-3px);}}
  @media (max-width:480px){
    .bot-panel{left:12px;right:12px;bottom:88px;width:auto;height:68vh;max-height:500px;}
    .bot-fab{right:16px;bottom:86px;width:54px;height:54px;}
    .whatsapp-fab{right:16px;bottom:18px;width:54px;height:54px;}
  }

  @media (max-width: 860px){
    nav.main-nav{position:fixed;top:0;right:0;height:100%;width:min(300px,80vw);background:var(--cream);flex-direction:column;align-items:flex-start;padding:90px 26px;gap:22px;transform:translateX(100%);transition:transform .25s ease;box-shadow:-10px 0 30px rgba(0,0,0,0.15);z-index:99;overflow-y:auto;}
    #navCategories{flex-direction:column;align-items:flex-start;gap:18px;width:100%;}
    .nav-dd{flex-direction:column;align-items:flex-start;width:100%;}
    .nav-dd-menu{position:static;box-shadow:none;border:none;background:transparent;padding:6px 0 0 14px;min-width:0;width:100%;display:none;}
    .nav-dd:hover > .nav-dd-menu{display:none;}
    .nav-dd.open > .nav-dd-menu{display:flex;}
    nav.main-nav.open{transform:translateX(0);}
    .burger{display:block;}
    .hero-inner{grid-template-columns:1fr;text-align:center;}
    .hero p.lede{margin-left:auto;margin-right:auto;}
    .hero-ctas{justify-content:center;}
    .hero-art{order:-1;max-width:260px;margin:0 auto;}
    .trust-strip{justify-content:center;}
    .product-grid{grid-template-columns:repeat(2,1fr);}
    .footer-inner{grid-template-columns:1fr 1fr;}
    .footer-inner > div:first-child{grid-column:1/-1;}
  }
  @media (max-width: 480px){
    .product-grid{grid-template-columns:repeat(2,1fr);gap:12px;}
    .product-card{padding:12px;}
    .field-row{flex-direction:column;}
  }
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
      <button class="icon-btn" onclick="openCart()" aria-label="Open cart">
        <svg><use href="#ic-cart"/></svg>
        <span class="cart-count" id="cartCount">0</span>
      </button>
      <button class="burger" onclick="toggleNav()" aria-label="Menu">
        <svg width="26" height="26"><use href="#ic-menu"/></svg>
      </button>
    </div>
  </div>
</header>

<section class="hero" id="home">
  <div class="hero-inner">
    <div>
      <h1>Clothes little ones love,<br>styles moms <span>adore</span>.</h1>
      <p class="lede">Little Army brings comfy, everyday kidswear and elegant ladies' fashion under one roof — handpicked pieces at honest prices, shipped anywhere in Pakistan.</p>
      <div class="hero-ctas" id="heroCtas"></div>
      <div class="trust-strip">
        <span><svg><use href="#ic-truck"/></svg> Nationwide delivery</span>
        <span><svg><use href="#ic-cash"/></svg> Cash on delivery</span>
        <span><svg><use href="#ic-shield"/></svg> Easy WhatsApp ordering</span>
      </div>
    </div>
    <div class="hero-art">
      <img src="data:image/png;base64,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" alt="Little Army bear logo" style="width:100%;max-width:340px;object-fit:contain">
      <svg class="star s1"><use href="#ic-star"/></svg>
      <svg class="star s2"><use href="#ic-star"/></svg>
      <svg class="star s3"><use href="#ic-star"/></svg>
    </div>
  </div>
</section>

<section class="cat-strip">
  <div class="cat-grid" id="catGrid"></div>
</section>

<div id="shopSections"></div>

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

<footer>
  <div class="footer-inner">
    <div>
      <span class="brand-word"><span class="t1">Little</span> <span class="t2">Army</span></span>
      <p>Kids &amp; Ladies clothing, ordered easy — chat with us on WhatsApp and we'll take it from there.</p>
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
  {bg:'var(--teal-100)', fg:'var(--teal-700)', section:'var(--cream)'},
  {bg:'var(--coral-100)', fg:'var(--coral-500)', section:'var(--cream-2)'},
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
function renderHeroCtas(){
  const el = document.getElementById('heroCtas');
  el.innerHTML = CATEGORIES.slice(0,2).map((c,i) =>
    '<a href="#cat-' + c.id + '" class="btn ' + (i===0?'btn-teal':'btn-coral') + '">Shop ' + c.name + '</a>'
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
    section.innerHTML =
      '<div class="section-head"><div>' +
      '<span class="eyebrow-pill" style="background:' + t.bg + ';color:' + t.fg + '">' + escHtml(cat.name) + '</span>' + catDiscPill +
      '<h2>' + escHtml(cat.name) + '</h2>' +
      '<p>' + items.length + ' piece' + (items.length===1?'':'s') + ' available</p>' +
      '</div></div>' + gridHtml;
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
    '<div class="product-art" style="background:' + t.bg + ';color:' + t.fg + '">' + discBadge + '<svg><use href="#' + p.icon + '"/></svg></div>' +
    '<h4>' + escHtml(p.name) + '</h4>' +
    priceHtml +
    sizeRowHtml +
    '<button class="btn btn-teal btn-sm" onclick="addToCart(\\'' + p.id + '\\')">Add to bag</button>' +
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
  if(!p) return;
  const size = selectedSize[id];
  const basePrice = Number(p.price) || 0;
  const effDisc = Number(p.effectiveDiscount) || 0;
  const finalPrice = effDisc > 0 ? (Number(p.finalPrice) || Math.round(basePrice * (1 - effDisc / 100))) : basePrice;
  const existing = cart.find(c=>c.id===id && c.size===size);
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
      (hasDisc ? '<div class="ci-meta" style="color:var(--coral-700);">' + c.discount + '% OFF</div>' : '') +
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
    name, phone, city, address,
    items: cart.map(c=>({id:c.id, name:c.name, size:c.size, qty:c.qty, price:c.price})),
    promoCode: appliedPromo ? appliedPromo.code : '',
    total: cartSubtotal(),
  };

  let order;
  try{
    const res = await fetch('/api/orders', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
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

initBot();
loadData();
</script>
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
    <button class="tab-btn" data-tab="products" onclick="showTab('products')">Products</button>
    <button class="tab-btn" data-tab="sizes" onclick="showTab('sizes')">Sizes</button>
    <button class="tab-btn" data-tab="categories" onclick="showTab('categories')">Categories</button>
    <button class="tab-btn" data-tab="promos" onclick="showTab('promos')">Promo Codes</button>
    <button class="tab-btn" data-tab="settings" onclick="showTab('settings')">Settings</button>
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
          '<button type="button" onclick="openSizeModal(\\'' + p.id + '\\')" style="background:var(--teal-700);padding:6px 12px;font-size:0.78rem;margin-right:6px;">Edit sizes</button>' +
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
function openSizeModal(id){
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

  document.getElementById('pName').value = '';
  document.getElementById('pPrice').value = '';
  document.getElementById('pDiscount').value = '';
  pickerState.add.clear();
  renderSizePicker('add', 'addSizePicker');
  msg.textContent = 'Product added.'; msg.className='msg ok';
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
</body>
</html>
`;

app.get('/', (req, res) => res.type('html').send(STORE_HTML));
app.get('/admin.html', (req, res) => res.type('html').send(ADMIN_HTML));
app.get('/admin', (req, res) => res.type('html').send(ADMIN_HTML));

app.listen(PORT, () => {
  console.log('Little Army running on port ' + PORT);
  console.log('Shop:  http://localhost:' + PORT + '/');
  console.log('Admin: http://localhost:' + PORT + '/admin.html');
});
