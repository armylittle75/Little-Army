from pathlib import Path
p=Path('server.js')
s=p.read_text()
# atomic persistence
s=s.replace("function writeData(data) {\n  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));\n}","""function writeData(data) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
function ensureCommerceData(data) {
  for (const key of ['customers','carts','returns','auditLog','inventoryMovements','idempotency','shippingZones','paymentMethods']) {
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
});""")
# ensure default data object new fields
s=s.replace("  orders: {},\n};", "  orders: {}, customers: [], carts: [], returns: [], auditLog: [], inventoryMovements: [], idempotency: [], shippingZones: [], paymentMethods: [{ id:'cod', name:'Cash on Delivery', enabled:true, type:'cod' }],\n};")
# ensure migration in readData
s=s.replace("try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }", "try { return ensureCommerceData(JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); }")
# insert full commerce API before embedded frontend marker
marker='// ---------------- FRONTEND (embedded) ----------------'
block=r'''// ---------------- FULL COMMERCE BACKEND ----------------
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
app.post('/api/admin/shipping', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData()),b=req.body||{};const fee=Math.max(0,Math.round(Number(b.defaultFee)||0)),free=Math.max(0,Math.round(Number(b.freeShippingMinimum)||0));const zones=Array.isArray(b.zones)?b.zones.slice(0,100).map(z=>({name:String(z.name||'').slice(0,80),cities:Array.isArray(z.cities)?z.cities.map(c=>String(c).trim().slice(0,80)).filter(Boolean).slice(0,100):[],fee:Math.max(0,Math.round(Number(z.fee)||0)),freeShippingMinimum:Math.max(0,Math.round(Number(z.freeShippingMinimum)||0))})):[];d.settings.shipping={defaultFee:fee,freeShippingMinimum:free,zones};audit(d,'shipping.settings.updated',d.settings.shipping);writeData(d);res.json(d.settings.shipping);});
app.post('/api/admin/payment-methods', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=ensureCommerceData(readData()),list=Array.isArray(req.body.methods)?req.body.methods:[];if(!list.length||list.length>10)return res.status(400).json({error:'1 se 10 payment methods dein.'});d.settings.paymentMethods=list.map((m,i)=>({id:String(m.id||('pay'+i)).replace(/[^a-z0-9_-]/gi,'').slice(0,40),name:String(m.name||'').slice(0,80),type:['cod','bank','wallet','manual'].includes(m.type)?m.type:'manual',enabled:m.enabled!==false,instructions:String(m.instructions||'').slice(0,500)})).filter(m=>m.name);if(!d.settings.paymentMethods.some(m=>m.enabled))return res.status(400).json({error:'Kam az kam aik payment method active rakhein.'});audit(d,'payment.methods.updated',{count:d.settings.paymentMethods.length});writeData(d);res.json(d.settings.paymentMethods);});
app.get('/api/admin/reports/sales', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=readData(),from=String(req.query.from||'').slice(0,10),to=String(req.query.to||'9999-12-31').slice(0,10),orders=Object.values(d.orders).filter(o=>String(o.createdAt||'').slice(0,10)>=from&&String(o.createdAt||'').slice(0,10)<=to);const byDay={};orders.forEach(o=>{const day=String(o.createdAt||'').slice(0,10);byDay[day]=byDay[day]||{orders:0,revenue:0};byDay[day].orders++;if(o.status!=='Cancelled')byDay[day].revenue+=Number(o.total)||0;});res.json({from,to,orders:orders.length,revenue:orders.reduce((n,o)=>n+(o.status==='Cancelled'?0:Number(o.total)||0),0),daily:Object.entries(byDay).sort((a,b)=>a[0].localeCompare(b[0])).map(([date,v])=>({date,...v}))});});
app.get('/api/admin/export/orders.csv', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const rows=Object.values(readData().orders);const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv=['Order ID,Date,Customer,Phone,City,Status,Items,Subtotal,Shipping,Discount,Total',...rows.map(o=>[o.id,o.createdAt,o.name,o.phone,o.city,o.status,(o.items||[]).map(i=>i.name+' x'+i.qty).join('; '),o.subtotal,o.shippingFee||0,o.promoDiscount||0,o.total].map(q).join(','))].join('\r\n');res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="little-army-orders.csv"');res.send('\uFEFF'+csv);});
app.get('/api/admin/audit-log', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});res.json(ensureCommerceData(readData()).auditLog.slice(0,300));});
app.get('/api/admin/backup', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const d=readData();audit(d,'backup.exported',{});writeData(d);res.setHeader('Content-Type','application/json');res.setHeader('Content-Disposition','attachment; filename="little-army-backup.json"');res.send(JSON.stringify(d,null,2));});
app.post('/api/admin/restore', (req,res)=>{if(!checkPassword(req))return res.status(401).json({error:'Wrong password.'});const b=req.body&&req.body.backup;if(!b||!Array.isArray(b.products)||!b.orders||typeof b.orders!=='object')return res.status(400).json({error:'Invalid backup file.'});const d=ensureCommerceData(b);writeData(d);res.json({ok:true,products:d.products.length,orders:Object.keys(d.orders).length});});

'''
if marker not in s: raise SystemExit('marker missing')
s=s.replace(marker,block+marker)
# Include email, shipping fee and method in checkout; authoritative server quote
s=s.replace("const { name, phone, city, address, items, promoCode } = req.body || {};", "const { name, phone, city, address, items, promoCode } = req.body || {};")
s=s.replace("  const computedTotal = Math.max(0, subtotal - promoDiscount);\n  const savings = itemSavings + promoDiscount;", "  const shippingCfg = (data.settings || {}).shipping || {};\n  const cityKey = String(city || '').trim().toLowerCase();\n  const zone = (Array.isArray(shippingCfg.zones) ? shippingCfg.zones : []).find(z => (z.cities || []).some(c => String(c).toLowerCase() === cityKey));\n  const freeAt = Math.max(0, Number(zone?.freeShippingMinimum ?? shippingCfg.freeShippingMinimum) || 0);\n  const shippingFee = subtotal >= freeAt && freeAt > 0 ? 0 : Math.max(0, Number(zone?.fee ?? shippingCfg.defaultFee) || 0);\n  const computedTotal = Math.max(0, subtotal - promoDiscount) + shippingFee;\n  const savings = itemSavings + promoDiscount;")
s=s.replace("id, name, phone, city: city || '', address, offersOk: req.body.offersOk === true,", "id, name:String(name).slice(0,100), phone:safeCustomerPhone(phone), email:String(req.body.email||'').slice(0,160), city:String(city||'').slice(0,80), address:String(address).slice(0,500), paymentMethod:String(req.body.paymentMethod||'cod').slice(0,40), paymentStatus:'Pending', shippingFee, offersOk: req.body.offersOk === true,")
s=s.replace("    total: computedTotal,\n    itemSavings,", "    total: computedTotal,\n    shippingFee,\n    itemSavings,")
s=s.replace("  data.orders[id] = order;\n  writeData(data);", "  data.orders[id] = order;\n  upsertCustomer(data, order);\n  audit(data,'order.created',{orderId:id,total:order.total},'customer');\n  writeData(data);")
# order status change audit
s=s.replace("  order.history.push({ status, at: new Date().toISOString() });\n  writeData(data);", "  order.history.push({ status, at: new Date().toISOString() });\n  audit(data,'order.status.updated',{orderId:order.id,status});\n  writeData(data);")
# product enrich inventory public safe fields
s=s.replace("  return { ...pub, discount: itemDiscount, effectiveDiscount, discountSource, finalPrice };", "  return { ...pub, stock: pub.stock || undefined, trackInventory: pub.trackInventory === true, discount: itemDiscount, effectiveDiscount, discountSource, finalPrice };")
# prevent review output/render? Existing user asked reviews removed previously; keep old functionality? no user request current. no.
p.write_text(s)
