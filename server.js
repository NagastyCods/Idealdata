require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY || '';

const adminTokens = new Map();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const bundlesPath = path.join(__dirname, 'data', 'bundles.json');
const ordersPath = path.join(__dirname, 'data', 'orders.json');

function getBundles() {
  const raw = fs.readFileSync(bundlesPath, 'utf8');
  return JSON.parse(raw);
}

function getOrders() {
  try {
    const raw = fs.readFileSync(ordersPath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveOrders(orders) {
  fs.writeFileSync(ordersPath, JSON.stringify(orders, null, 2), 'utf8');
}

function generateToken() {
  return 'tk_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || !adminTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/api/bundles', (req, res) => {
  try {
    let bundles = getBundles();
    const { carrier, validity } = req.query;
    if (carrier) bundles = bundles.filter(b => b.carrier === carrier);
    if (validity) bundles = bundles.filter(b => b.validity.toLowerCase().includes(validity.toLowerCase()));
    res.json(bundles);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load bundles' });
  }
});

app.get('/api/carriers', (_req, res) => {
  res.json(['MTN', 'AirtelTigo', 'Telecel']);
});

app.post('/api/order', (req, res) => {
  const { items, phone, email, name } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty' });
  }
  const phoneClean = (phone || '').replace(/\s/g, '');
  if (!phoneClean || !/^0\d{9}$/.test(phoneClean)) {
    return res.status(400).json({ error: 'Valid Ghana phone number (0XXXXXXXXX) required' });
  }

  const bundles = getBundles();
  const byId = Object.fromEntries(bundles.map(b => [b.id, b]));
  let total = 0;
  const orderItems = [];

  for (const { id, quantity = 1 } of items) {
    const b = byId[id];
    if (!b) continue;
    const q = Math.max(1, Math.floor(quantity));
    orderItems.push({ ...b, quantity: q });
    total += b.price * q;
  }

  if (orderItems.length === 0) {
    return res.status(400).json({ error: 'No valid bundles in cart' });
  }

  const orderId = 'ORD-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  const order = {
    orderId,
    items: orderItems,
    total: Math.round(total * 100) / 100,
    currency: 'GHS',
    phone: phoneClean,
    email: email || null,
    name: name || null,
    status: 'pending_payment',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const orders = getOrders();
  orders.push(order);
  saveOrders(orders);

  res.status(201).json({
    success: true,
    message: 'Order created. Proceed to payment.',
    order,
  });
});

app.get('/api/orders', (req, res) => {
  const { phone } = req.query;
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const isAdmin = token && adminTokens.has(token);

  const orders = getOrders();

  if (isAdmin) {
    return res.json(orders.slice().reverse());
  }

  if (!phone || !/^0\d{9}$/.test(String(phone).replace(/\s/g, ''))) {
    return res.status(400).json({ error: 'Phone number required to view orders' });
  }
  const phoneClean = String(phone).replace(/\s/g, '');
  const userOrders = orders.filter(o => o.phone === phoneClean);
  res.json(userOrders.slice().reverse());
});

app.get('/api/orders/:id', (req, res) => {
  const orders = getOrders();
  const order = orders.find(o => o.orderId === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

app.patch('/api/orders/:id', requireAdmin, (req, res) => {
  const { status } = req.body;
  const valid = ['pending_payment', 'pending', 'paid', 'completed', 'failed'];
  if (!status || !valid.includes(status)) {
    return res.status(400).json({ error: 'Invalid status. Use: ' + valid.join(', ') });
  }
  const orders = getOrders();
  const idx = orders.findIndex(o => o.orderId === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Order not found' });
  orders[idx].status = status;
  orders[idx].updatedAt = new Date().toISOString();
  saveOrders(orders);
  res.json(orders[idx]);
});

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Invalid password' });
  }
  const token = generateToken();
  adminTokens.set(token, Date.now());
  res.json({ token });
});

app.post('/api/payment/initialize', (req, res) => {
  const { orderId, email, amount } = req.body;
  if (!orderId || !amount || amount <= 0) {
    return res.status(400).json({ error: 'orderId and amount required' });
  }
  if (!PAYSTACK_SECRET) {
    return res.status(503).json({ error: 'Payment not configured. Set PAYSTACK_SECRET_KEY.' });
  }

  const orders = getOrders();
  const order = orders.find(o => o.orderId === orderId);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (order.status !== 'pending_payment') {
    return res.status(400).json({ error: 'Order already processed' });
  }

  let baseUrl = req.headers.origin || req.headers.referer;
  try { baseUrl = baseUrl ? new URL(baseUrl).origin : null; } catch (_) { baseUrl = null; }
  if (!baseUrl) baseUrl = `http://localhost:${PORT}`;
  const callbackUrl = `${baseUrl}/payment/callback?reference=${orderId}`;

  const payload = {
    email: email || order.email || `customer-${order.phone}@idealdata.gh`,
    amount: Math.round(Number(amount) * 100),
    currency: 'GHS',
    reference: orderId,
    callback_url: callbackUrl,
    channels: ['card', 'mobile_money', 'bank'],
    metadata: { orderId, phone: order.phone },
  };

  fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${PAYSTACK_SECRET}`,
    },
    body: JSON.stringify(payload),
  })
    .then(r => r.json())
    .then(data => {
      if (!data.status) {
        return res.status(400).json({ error: data.message || 'Paystack error' });
      }
      res.json({ authorization_url: data.data.authorization_url, access_code: data.data.access_code });
    })
    .catch(err => {
      console.error('Paystack init error', err);
      res.status(502).json({ error: 'Payment service error' });
    });
});

app.get('/payment/callback', (req, res) => {
  const ref = req.query.reference;
  if (!ref) {
    return res.redirect('/orders?payment=error');
  }
  if (!PAYSTACK_SECRET) {
    return res.redirect('/orders?payment=error');
  }

  fetch(`https://api.paystack.co/transaction/verify/${ref}`, {
    headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
  })
    .then(r => r.json())
    .then(data => {
      const ok = data.data && data.data.status === 'success';
      const orders = getOrders();
      const idx = orders.findIndex(o => o.orderId === ref);
      if (idx !== -1) {
        orders[idx].status = ok ? 'paid' : 'failed';
        orders[idx].updatedAt = new Date().toISOString();
        if (ok && data.data.reference) orders[idx].paymentReference = data.data.reference;
        saveOrders(orders);
      }
      if (ok) res.redirect('/orders?payment=success&order=' + ref);
      else res.redirect('/orders?payment=failed&order=' + ref);
    })
    .catch(() => res.redirect('/orders?payment=error'));
});

app.get('/orders', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'orders.html'));
});
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`IdealData server at http://localhost:${PORT}`);
  if (!PAYSTACK_SECRET) console.log('Set PAYSTACK_SECRET_KEY for payments.');
});
