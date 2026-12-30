import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  attachOptionalAuth,
  createSessionToken,
  hashPassword,
  requireAdmin,
  requireAuth,
  safeTimingCompare,
  verifyPassword,
  verifyRazorpaySignature,
  type AuthedRequest,
} from './server/auth.js';
import {
  ensureDbSynced,
  loadDb,
  makeId,
  mutateDb,
  publicUser,
  type DatabaseState,
} from './server/store.js';
import { isSupabaseConfigured } from './server/supabase.js';
import { getEmailProviderStatus, sendContactEmailToAdmin } from './server/email.js';
import type {
  CartItem,
  DashboardStats,
  IntegrationStatus,
  NotificationRecord,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  ProductVariant,
} from './src/types.js';
import { ORDER_STATUS_LABELS, ORDER_STATUS_SEQUENCE } from './src/types.js';

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers for iframe compatibility
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Keep in-memory view synced with Supabase on every API request when configured.
// Instant no-op when running in local JSON store mode.
app.use('/api', async (_req, res, next) => {
  if (!isSupabaseConfigured()) {
    next();
    return;
  }
  try {
    await ensureDbSynced();
    next();
  } catch (err) {
    console.error('Database sync failed:', err instanceof Error ? err.message : err);
    res.status(503).json({
      error: 'Database temporarily unavailable. Please verify Supabase setup and try again.',
    });
  }
});

function isSafeUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImage(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed);
  }
  return isSafeUrl(trimmed);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function cleanStr(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  return { keyId, keySecret, configured: Boolean(keyId && keySecret) };
}

function getIntegrationStatus(db: DatabaseState): IntegrationStatus {
  const rzp = getRazorpayConfig();
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const adminPasscodeSource = envPass
    ? 'env'
    : db.adminPasswordHash
      ? 'claimed'
      : 'unconfigured';
  const emailStatus = getEmailProviderStatus();
  const supabaseConfigured = isSupabaseConfigured();
  return {
    razorpayConfigured: rzp.configured,
    razorpayKeyIdPreview: rzp.keyId ? `${rzp.keyId.slice(0, 8)}...` : '',
    adminPasscodeSource,
    notificationWebhookConfigured: Boolean(process.env.NOTIFICATION_WEBHOOK_URL?.trim()),
    emailConfigured: emailStatus.configured,
    emailProvider: emailStatus.provider,
    supabaseConfigured,
    persistenceMode: supabaseConfigured ? 'supabase' : 'express-json-store',
  };
}

async function emitNotification(
  db: DatabaseState,
  payload: Omit<NotificationRecord, 'id' | 'read' | 'dispatched' | 'createdAt'>
): Promise<NotificationRecord> {
  const record: NotificationRecord = {
    ...payload,
    id: makeId('ntf'),
    read: false,
    dispatched: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(record);
  if (db.notifications.length > 250) {
    db.notifications = db.notifications.slice(0, 250);
  }
  const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL?.trim();
  if (webhookUrl && isSafeUrl(webhookUrl)) {
    try {
      const parsed = new URL(webhookUrl);
      const host = parsed.hostname.toLowerCase();
      // Basic SSRF defense: block loopback/private targets for outbound webhook
      if (
        host !== 'localhost' &&
        host !== '127.0.0.1' &&
        host !== '169.254.169.254' &&
        !host.startsWith('10.') &&
        !host.startsWith('192.168.') &&
        !/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(3000),
        });
        record.dispatched = resp.ok;
      }
    } catch {
      record.dispatched = false;
    }
  }
  return record;
}

function calculateCouponDiscount(
  db: DatabaseState,
  code: string | undefined,
  subtotal: number,
  items: { categoryId: string; lineTotal: number }[]
): { discount: number; couponCode?: string; error?: string } {
  if (!code || !code.trim()) return { discount: 0 };
  const normalized = code.trim().toUpperCase();
  const coupon = db.coupons.find((c) => c.code.toUpperCase() === normalized);
  if (!coupon || !coupon.active) {
    return { discount: 0, error: 'Coupon code is invalid or inactive.' };
  }
  const now = Date.now();
  if (new Date(coupon.startDate).getTime() > now) {
    return { discount: 0, error: 'This coupon is not active yet.' };
  }
  if (new Date(coupon.expiryDate).getTime() < now) {
    return { discount: 0, error: 'This coupon has expired.' };
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    return { discount: 0, error: 'This coupon has reached its usage limit.' };
  }
  const eligibleTotal = coupon.categoryId
    ? items.filter((i) => i.categoryId === coupon.categoryId).reduce((acc, i) => acc + i.lineTotal, 0)
    : subtotal;
  if (eligibleTotal < coupon.minOrderAmount) {
    return {
      discount: 0,
      error: `Minimum order of ₹${coupon.minOrderAmount.toLocaleString('en-IN')} required for ${normalized}.`,
    };
  }
  let rawDiscount =
    coupon.type === 'percentage' ? (eligibleTotal * coupon.value) / 100 : coupon.value;
  if (coupon.maxDiscount > 0) {
    rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
  }
  const finalDiscount = Math.round(Math.min(rawDiscount, subtotal));
  return { discount: finalDiscount, couponCode: coupon.code.toUpperCase() };
}

function computeOrderAmounts(
  db: DatabaseState,
  requestedItems: { productId: string; variantId?: string; quantity: number }[],
  couponCode?: string
) {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error('Your cart is empty.');
  }
  const orderItems: OrderItem[] = [];
  const categoryItems: { categoryId: string; lineTotal: number }[] = [];
  let subtotal = 0;

  for (const reqItem of requestedItems) {
    const qty = Math.floor(Number(reqItem.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 25) {
      throw new Error('Invalid item quantity requested.');
    }
    const product = db.products.find((p) => p.id === reqItem.productId && p.active);
    if (!product) {
      throw new Error('One of the items in your cart is no longer available.');
    }
    let variant: ProductVariant | undefined;
    if (reqItem.variantId) {
      variant = product.variants.find((v) => v.id === reqItem.variantId);
      if (!variant) {
        throw new Error(`Selected variant for ${product.name} is unavailable.`);
      }
      if (variant.stock < qty) {
        throw new Error(`Insufficient stock for ${product.name} (${variant.name}). Only ${variant.stock} left.`);
      }
    } else if (product.stock < qty) {
      throw new Error(`Insufficient stock for ${product.name}. Only ${product.stock} left.`);
    }

    const unitPrice = Math.max(1, Math.round(product.sellingPrice + (variant?.priceDelta || 0)));
    const regularPrice = Math.max(unitPrice, Math.round(product.regularPrice + (variant?.priceDelta || 0)));
    const lineTotal = unitPrice * qty;
    subtotal += lineTotal;
    categoryItems.push({ categoryId: product.categoryId, lineTotal });
    orderItems.push({
      productId: product.id,
      variantId: variant?.id,
      variantLabel: variant?.name,
      sku: variant?.sku || product.sku,
      name: product.name,
      image: product.images[0] || '',
      quantity: qty,
      unitPrice,
      regularPrice,
      lineTotal,
    });
  }

  const couponResult = calculateCouponDiscount(db, couponCode, subtotal, categoryItems);
  const discountAmount = couponResult.discount;
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const shippingCharge =
    afterDiscount >= db.settings.freeShippingThreshold ? 0 : db.settings.shippingFee;
  // GST-inclusive breakdown shown on invoice (no surprise tax jump at checkout)
  const gstRate = db.settings.gstRatePercent || 18;
  const taxAmount = Math.round(afterDiscount - afterDiscount / (1 + gstRate / 100));
  const totalAmount = afterDiscount + shippingCharge;

  return {
    orderItems,
    subtotal,
    discountAmount,
    couponCode: couponResult.couponCode,
    couponError: couponResult.error,
    shippingCharge,
    taxAmount,
    totalAmount,
  };
}

function deductOrderInventory(db: DatabaseState, order: Order, actor: string): void {
  if (order.stockDeducted) return;
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.productId);
    if (!product) continue;
    const prev = product.stock;
    if (item.variantId) {
      const variant = product.variants.find((v) => v.id === item.variantId);
      if (variant) {
        if (variant.stock < item.quantity) {
          throw new Error(`Insufficient variant stock for ${product.name} (${variant.name}).`);
        }
        variant.stock -= item.quantity;
        product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
      } else {
        product.stock = Math.max(0, product.stock - item.quantity);
      }
    } else {
      if (product.stock < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name}.`);
      }
      product.stock -= item.quantity;
    }
    product.salesCount += item.quantity;
    product.updatedAt = new Date().toISOString();

    db.inventoryTransactions.unshift({
      id: makeId('inv'),
      productId: product.id,
      productName: product.name,
      sku: item.sku,
      type: 'ORDER_DEDUCTION',
      change: -item.quantity,
      previousStock: prev,
      newStock: product.stock,
      reason: `Order ${order.orderNumber} confirmed`,
      actor,
      orderId: order.id,
      createdAt: new Date().toISOString(),
    });

    if (product.stock <= product.lowStockThreshold) {
      db.notifications.unshift({
        id: makeId('ntf'),
        type: 'LOW_STOCK',
        channel: 'ADMIN',
        recipient: db.settings.supportEmail,
        subject:
          product.stock === 0
            ? `Out of stock: ${product.sku}`
            : `Low stock alert: ${product.sku}`,
        message: `${product.name} now has ${product.stock} unit(s) remaining (threshold: ${product.lowStockThreshold}).`,
        orderId: order.id,
        read: false,
        dispatched: true,
        createdAt: new Date().toISOString(),
      });
    }
  }
  order.stockDeducted = true;
}

function restoreOrderInventory(db: DatabaseState, order: Order, actor: string, reason: string): void {
  if (!order.stockDeducted) return;
  for (const item of order.items) {
    const product = db.products.find((p) => p.id === item.productId);
    if (!product) continue;
    const prev = product.stock;
    if (item.variantId) {
      const variant = product.variants.find((v) => v.id === item.variantId);
      if (variant) {
        variant.stock += item.quantity;
        product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
      } else {
        product.stock += item.quantity;
      }
    } else {
      product.stock += item.quantity;
    }
    product.salesCount = Math.max(0, product.salesCount - item.quantity);
    product.updatedAt = new Date().toISOString();

    db.inventoryTransactions.unshift({
      id: makeId('inv'),
      productId: product.id,
      productName: product.name,
      sku: item.sku,
      type: 'ORDER_RESTORE',
      change: item.quantity,
      previousStock: prev,
      newStock: product.stock,
      reason,
      actor,
      orderId: order.id,
      createdAt: new Date().toISOString(),
    });
  }
  order.stockDeducted = false;
}

// =========================================================================
// 1. PUBLIC STOREFRONT & CATALOG ROUTES
// =========================================================================

app.get('/api/storefront/bootstrap', (_req, res) => {
  const db = loadDb();
  res.json({
    settings: db.settings,
    categories: db.categories.filter((c) => c.active),
    brands: db.brands.filter((b) => b.active),
    banners: db.banners.filter((b) => b.active),
    integrations: getIntegrationStatus(db),
  });
});

app.get('/api/products', (req, res) => {
  const db = loadDb();
  let list = db.products.filter((p) => p.active);

  const search = cleanStr(req.query.search, 120).toLowerCase();
  const category = cleanStr(req.query.category, 80).toLowerCase();
  const subcategory = cleanStr(req.query.subcategory, 80).toLowerCase();
  const brand = cleanStr(req.query.brand, 80).toLowerCase();
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
  const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
  const inStock = req.query.inStock === 'true';
  const featured = req.query.featured === 'true';
  const trending = req.query.trending === 'true';
  const bestSeller = req.query.bestSeller === 'true';
  const newArrival = req.query.newArrival === 'true';
  const sort = cleanStr(req.query.sort, 40);

  if (search) {
    list = list.filter((p) => {
      const catName = db.categories.find((c) => c.id === p.categoryId)?.name.toLowerCase() || '';
      const brandName = db.brands.find((b) => b.id === p.brandId)?.name.toLowerCase() || '';
      return (
        p.name.toLowerCase().includes(search) ||
        p.shortDescription.toLowerCase().includes(search) ||
        p.sku.toLowerCase().includes(search) ||
        catName.includes(search) ||
        brandName.includes(search)
      );
    });
  }
  if (category) {
    const matchedCat = db.categories.find((c) => c.slug === category || c.id === category);
    if (matchedCat) list = list.filter((p) => p.categoryId === matchedCat.id);
    else list = [];
  }
  if (subcategory) {
    list = list.filter((p) => p.subcategory.toLowerCase() === subcategory);
  }
  if (brand) {
    const matchedBrand = db.brands.find((b) => b.slug === brand || b.id === brand);
    if (matchedBrand) list = list.filter((p) => p.brandId === matchedBrand.id);
    else list = [];
  }
  if (minPrice !== undefined && Number.isFinite(minPrice)) {
    list = list.filter((p) => p.sellingPrice >= minPrice);
  }
  if (maxPrice !== undefined && Number.isFinite(maxPrice)) {
    list = list.filter((p) => p.sellingPrice <= maxPrice);
  }
  if (minRating !== undefined && Number.isFinite(minRating)) {
    list = list.filter((p) => p.rating >= minRating);
  }
  if (inStock) list = list.filter((p) => p.stock > 0);
  if (featured) list = list.filter((p) => p.featured);
  if (trending) list = list.filter((p) => p.trending);
  if (bestSeller) list = list.filter((p) => p.bestSeller);
  if (newArrival) list = list.filter((p) => p.newArrival);

  switch (sort) {
    case 'price_asc':
      list.sort((a, b) => a.sellingPrice - b.sellingPrice);
      break;
    case 'price_desc':
      list.sort((a, b) => b.sellingPrice - a.sellingPrice);
      break;
    case 'newest':
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'rating':
      list.sort((a, b) => b.rating - a.rating);
      break;
    case 'popularity':
    default:
      list.sort((a, b) => b.salesCount - a.salesCount);
      break;
  }

  res.json({ products: list, total: list.length });
});

app.get('/api/products/:slugOrId', (req, res) => {
  const db = loadDb();
  const key = req.params.slugOrId;
  const product = db.products.find((p) => p.active && (p.slug === key || p.id === key));
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const reviews = db.reviews
    .filter((r) => r.productId === product.id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const related = db.products
    .filter((p) => p.active && p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 4);
  const frequentlyBought = db.products
    .filter((p) => p.active && p.id !== product.id && p.categoryId !== product.categoryId)
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 2);
  res.json({ product, reviews, related, frequentlyBought });
});

app.post('/api/products/:id/reviews', requireAuth, async (req: AuthedRequest, res) => {
  const rating = Number(req.body.rating);
  const title = cleanStr(req.body.title, 120);
  const comment = cleanStr(req.body.comment, 1000);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5 || !title || !comment) {
    res.status(400).json({ error: 'Please provide a rating (1–5), title, and review comment.' });
    return;
  }
  try {
    const result = await mutateDb((db) => {
      const product = db.products.find((p) => p.id === req.params.id && p.active);
      if (!product) throw new Error('Product not found.');
      const userId = req.auth!.sub;
      const verifiedPurchase = db.orders.some(
        (o) =>
          o.userId === userId &&
          o.status !== 'CANCELLED' &&
          o.items.some((i) => i.productId === product.id)
      );
      const review = {
        id: makeId('rev'),
        productId: product.id,
        userId,
        userName: req.auth!.name || 'Customer',
        rating: Math.round(rating),
        title,
        comment,
        verifiedPurchase,
        createdAt: new Date().toISOString(),
      };
      db.reviews.unshift(review);
      const prodReviews = db.reviews.filter((r) => r.productId === product.id);
      product.reviewCount = prodReviews.length;
      product.rating = Number(
        (prodReviews.reduce((acc, r) => acc + r.rating, 0) / prodReviews.length).toFixed(1)
      );
      return { review, rating: product.rating, reviewCount: product.reviewCount };
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit review.' });
  }
});

app.get('/api/shipping/check-pincode/:pincode', (req, res) => {
  const db = loadDb();
  const pin = cleanStr(req.params.pincode, 10);
  if (!/^[1-9][0-9]{5}$/.test(pin)) {
    res.status(400).json({ serviceable: false, message: 'Enter a valid 6-digit Indian PIN code.' });
    return;
  }
  const prefix = pin.slice(0, 2);
  const allowed =
    db.settings.serviceablePincodesPrefix.length === 0 ||
    db.settings.serviceablePincodesPrefix.includes(prefix);
  const eta = new Date(Date.now() + db.settings.estimatedDeliveryDays * 86400000).toLocaleDateString(
    'en-IN',
    { weekday: 'short', day: 'numeric', month: 'short' }
  );
  res.json({
    serviceable: allowed,
    codAvailable: allowed && db.settings.codEnabled,
    estimatedDelivery: eta,
    message: allowed
      ? `Delivery available by ${eta}. ${db.settings.codEnabled ? 'COD eligible.' : 'Prepaid only.'}`
      : 'Currently unserviceable in this PIN zone. Try a metro PIN code or contact support.',
  });
});

app.post('/api/coupons/validate', (req, res) => {
  const db = loadDb();
  const code = cleanStr(req.body.code, 40);
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  try {
    const amounts = computeOrderAmounts(db, items, code);
    if (amounts.couponError) {
      res.status(400).json({ valid: false, error: amounts.couponError });
      return;
    }
    res.json({
      valid: true,
      code: amounts.couponCode,
      discountAmount: amounts.discountAmount,
      subtotal: amounts.subtotal,
      shippingCharge: amounts.shippingCharge,
      taxAmount: amounts.taxAmount,
      totalAmount: amounts.totalAmount,
    });
  } catch (err) {
    res.status(400).json({ valid: false, error: err instanceof Error ? err.message : 'Invalid cart.' });
  }
});

app.post('/api/newsletter', async (req, res) => {
  const email = cleanStr(req.body.email, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  await mutateDb((db) => {
    if (!db.newsletter.some((n) => n.email === email)) {
      db.newsletter.unshift({ id: makeId('nws'), email, createdAt: new Date().toISOString() });
    }
  });
  res.json({ success: true, message: 'Thank you for subscribing to OSMSKART updates.' });
});

app.post('/api/contact', async (req, res) => {
  const name = cleanStr(req.body.name, 100);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const phone = cleanStr(req.body.phone, 24);
  const subject = cleanStr(req.body.subject, 160);
  const message = cleanStr(req.body.message, 2000);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
    res.status(400).json({ error: 'Please fill in your name, valid email, and message.' });
    return;
  }
  const messageId = makeId('msg');
  const createdAt = new Date().toISOString();
  const cleanSubject = subject || 'Customer Query';

  const saved = await mutateDb(async (db) => {
    const adminRecipient =
      process.env.ADMIN_ALERT_EMAIL?.trim() || db.settings.supportEmail || 'osmskart@gmail.com';
    db.contactMessages.unshift({
      id: messageId,
      name,
      email,
      ...(phone ? { phone } : {}),
      subject: cleanSubject,
      message,
      createdAt,
    });
    const record = await emitNotification(db, {
      type: 'CONTACT_MESSAGE',
      channel: 'EMAIL',
      recipient: adminRecipient,
      subject: `Contact Us: ${subject || name}`,
      message: `${name} (${email}${phone ? `, ${phone}` : ''}): ${message}`,
    });
    return { adminRecipient, notificationId: record.id, webhookDispatched: record.dispatched };
  });

  // Deliver immediately outside the DB mutation lock so email network latency never blocks orders.
  const emailResult = await sendContactEmailToAdmin({
    to: saved.adminRecipient,
    customerName: name,
    customerEmail: email,
    customerPhone: phone || undefined,
    subject: cleanSubject,
    message,
    messageId,
    createdAt,
  });

  if (emailResult.sent) {
    await mutateDb((db) => {
      const target = db.notifications.find((n) => n.id === saved.notificationId);
      if (target) target.dispatched = true;
    });
  }

  const delivered = emailResult.sent || saved.webhookDispatched;
  res.status(201).json({
    success: true,
    emailDelivered: emailResult.sent,
    message: delivered
      ? `Your query was sent immediately to ${saved.adminRecipient}.`
      : 'Your query has been saved in our Admin Inbox. Our team will reply shortly.',
  });
});

// =========================================================================
// 2. CUSTOMER AUTH & ACCOUNT ROUTES
// =========================================================================

app.post('/api/auth/register', async (req, res) => {
  const name = cleanStr(req.body.name, 100);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const phone = cleanStr(req.body.phone, 20);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    res.status(400).json({ error: 'Provide your name, valid email, and a password of at least 8 characters.' });
    return;
  }
  try {
    const result = await mutateDb((db) => {
      if (db.users.some((u) => u.email === email)) {
        throw new Error('An account with this email already exists.');
      }
      const user = {
        id: makeId('usr'),
        name,
        email,
        phone,
        role: 'customer' as const,
        blocked: false,
        addresses: [],
        wishlist: [],
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      const token = createSessionToken({ sub: user.id, role: 'customer', email: user.email, name: user.name });
      return { token, user: publicUser(user) };
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const db = loadDb();
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.blocked) {
    res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    return;
  }
  const token = createSessionToken({ sub: user.id, role: 'customer', email: user.email, name: user.name });
  res.json({ token, user: publicUser(user), cart: db.carts[user.id] || [] });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = cleanStr(req.body.email, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  await mutateDb(async (db) => {
    const user = db.users.find((u) => u.email === email);
    if (user) {
      await emitNotification(db, {
        type: 'PASSWORD_RESET',
        channel: 'EMAIL',
        recipient: email,
        subject: 'OSMSKART Password Reset Request',
        message: 'Password reset requested. Configure an email provider webhook in Admin Settings to send live reset links.',
      });
    }
  });
  // Always return generic response to prevent account enumeration
  res.json({
    success: true,
    message: 'If an account matches this email, a reset request has been logged for delivery.',
  });
});

app.get('/api/account/me', requireAuth, (req: AuthedRequest, res) => {
  if (req.auth!.role === 'admin') {
    res.json({ user: { id: 'admin', name: 'Store Administrator', email: req.auth!.email, role: 'admin' }, cart: [] });
    return;
  }
  const db = loadDb();
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: publicUser(user), cart: db.carts[user.id] || [] });
});

app.put('/api/account/profile', requireAuth, async (req: AuthedRequest, res) => {
  const name = cleanStr(req.body.name, 100);
  const phone = cleanStr(req.body.phone, 20);
  if (!name) {
    res.status(400).json({ error: 'Name is required.' });
    return;
  }
  try {
    const user = await mutateDb((db) => {
      const target = db.users.find((u) => u.id === req.auth!.sub);
      if (!target) throw new Error('Account not found.');
      target.name = name;
      target.phone = phone;
      return publicUser(target);
    });
    res.json({ user });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to update profile.' });
  }
});

app.put('/api/account/password', requireAuth, async (req: AuthedRequest, res) => {
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }
  try {
    await mutateDb((db) => {
      const target = db.users.find((u) => u.id === req.auth!.sub);
      if (!target) throw new Error('Account not found.');
      if (!verifyPassword(currentPassword, target.passwordHash)) {
        throw new Error('Current password is incorrect.');
      }
      target.passwordHash = hashPassword(newPassword);
    });
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update password.' });
  }
});

app.put('/api/account/addresses', requireAuth, async (req: AuthedRequest, res) => {
  const incoming = Array.isArray(req.body.addresses) ? req.body.addresses : null;
  if (!incoming || incoming.length > 10) {
    res.status(400).json({ error: 'Invalid addresses list.' });
    return;
  }
  const sanitized = incoming.map((a: Record<string, unknown>, idx: number) => ({
    id: cleanStr(a.id, 60) || makeId('adr'),
    label: cleanStr(a.label, 40) || 'Home',
    fullName: cleanStr(a.fullName, 100),
    phone: cleanStr(a.phone, 20),
    line1: cleanStr(a.line1, 200),
    line2: cleanStr(a.line2, 200),
    city: cleanStr(a.city, 80),
    district: cleanStr(a.district, 80),
    state: cleanStr(a.state, 80),
    pincode: cleanStr(a.pincode, 10),
    isDefault: Boolean(a.isDefault) || idx === 0,
  }));
  const user = await mutateDb((db) => {
    const target = db.users.find((u) => u.id === req.auth!.sub);
    if (!target) throw new Error('Account not found.');
    target.addresses = sanitized;
    return publicUser(target);
  });
  res.json({ user });
});

app.put('/api/account/wishlist', requireAuth, async (req: AuthedRequest, res) => {
  const raw = Array.isArray(req.body.wishlist) ? req.body.wishlist : [];
  const cleaned = raw.filter((id: unknown): id is string => typeof id === 'string').slice(0, 100);
  const user = await mutateDb((db) => {
    const target = db.users.find((u) => u.id === req.auth!.sub);
    if (!target) throw new Error('Account not found.');
    target.wishlist = Array.from(new Set(cleaned));
    return publicUser(target);
  });
  res.json({ user });
});

app.put('/api/account/cart', requireAuth, async (req: AuthedRequest, res) => {
  const raw = Array.isArray(req.body.items) ? req.body.items : [];
  const items: CartItem[] = raw
    .slice(0, 50)
    .map((item: Record<string, unknown>) => ({
      productId: cleanStr(item.productId, 80),
      variantId: cleanStr(item.variantId, 80) || undefined,
      variantLabel: cleanStr(item.variantLabel, 100) || undefined,
      quantity: Math.max(1, Math.min(25, Math.floor(Number(item.quantity) || 1))),
      name: cleanStr(item.name, 160),
      slug: cleanStr(item.slug, 160),
      image: cleanStr(item.image, 300),
      sku: cleanStr(item.sku, 80),
      unitPrice: Number(item.unitPrice) || 0,
      regularPrice: Number(item.regularPrice) || 0,
    }))
    .filter((i: CartItem) => Boolean(i.productId));

  await mutateDb((db) => {
    db.carts[req.auth!.sub] = items;
  });
  res.json({ items });
});

app.get('/api/account/orders', requireAuth, (req: AuthedRequest, res) => {
  const db = loadDb();
  const orders = db.orders
    .filter((o) => o.userId === req.auth!.sub)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ orders });
});

// =========================================================================
// 3. CHECKOUT, ORDERS, PAYMENTS & TRACKING ROUTES
// =========================================================================

app.post('/api/orders', attachOptionalAuth, async (req: AuthedRequest, res) => {
  const customerName = cleanStr(req.body.customerName, 100);
  const customerEmail = cleanStr(req.body.customerEmail, 160).toLowerCase();
  const customerPhone = cleanStr(req.body.customerPhone, 20);
  const paymentMethod = req.body.paymentMethod === 'RAZORPAY' ? 'RAZORPAY' : 'COD';
  const couponCode = cleanStr(req.body.couponCode, 40);
  const addr = req.body.shippingAddress || {};
  const shippingAddress = {
    label: cleanStr(addr.label, 40) || 'Delivery',
    fullName: cleanStr(addr.fullName, 100) || customerName,
    phone: cleanStr(addr.phone, 20) || customerPhone,
    line1: cleanStr(addr.line1, 200),
    line2: cleanStr(addr.line2, 200),
    city: cleanStr(addr.city, 80),
    district: cleanStr(addr.district, 80),
    state: cleanStr(addr.state, 80),
    pincode: cleanStr(addr.pincode, 10),
    instructions: cleanStr(addr.instructions, 300),
  };

  if (
    !customerName ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ||
    !/^[6-9][0-9]{9}$/.test(customerPhone.replace(/\D/g, '').slice(-10)) ||
    !shippingAddress.line1 ||
    !shippingAddress.city ||
    !shippingAddress.state ||
    !/^[1-9][0-9]{5}$/.test(shippingAddress.pincode)
  ) {
    res.status(400).json({ error: 'Please complete all required contact and delivery address fields (valid 10-digit mobile and 6-digit PIN code).' });
    return;
  }

  try {
    const created = await mutateDb(async (db) => {
      const amounts = computeOrderAmounts(db, req.body.items, couponCode);
      if (amounts.couponError && couponCode) {
        throw new Error(amounts.couponError);
      }

      if (paymentMethod === 'COD') {
        if (!db.settings.codEnabled) throw new Error('Cash on Delivery is currently disabled.');
        if (amounts.totalAmount > db.settings.codMaxAmount) {
          throw new Error(`Cash on Delivery is limited to orders up to ₹${db.settings.codMaxAmount.toLocaleString('en-IN')}.`);
        }
      }

      const orderId = makeId('ord');
      const orderNumber = `OSK-${new Date().getFullYear()}-${String(1001 + db.orders.length).padStart(4, '0')}`;
      const eta = new Date(Date.now() + db.settings.estimatedDeliveryDays * 86400000).toISOString();
      const now = new Date().toISOString();

      const order: Order = {
        id: orderId,
        orderNumber,
        userId: req.auth?.role === 'customer' ? req.auth.sub : null,
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        items: amounts.orderItems,
        subtotal: amounts.subtotal,
        discountAmount: amounts.discountAmount,
        couponCode: amounts.couponCode,
        shippingCharge: amounts.shippingCharge,
        taxAmount: amounts.taxAmount,
        totalAmount: amounts.totalAmount,
        paymentMethod,
        paymentStatus: 'PENDING',
        status: paymentMethod === 'COD' ? 'CONFIRMED' : 'PLACED',
        estimatedDelivery: eta,
        stockDeducted: false,
        timeline: [
          {
            status: 'PLACED',
            note: paymentMethod === 'COD' ? 'Order placed with Cash on Delivery.' : 'Order placed awaiting online payment verification.',
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      if (paymentMethod === 'COD') {
        deductOrderInventory(db, order, customerName);
        order.timeline.push({
          status: 'CONFIRMED',
          note: 'Order confirmed automatically under Cash on Delivery.',
          timestamp: now,
        });
      }

      if (amounts.couponCode) {
        const cpn = db.coupons.find((c) => c.code.toUpperCase() === amounts.couponCode);
        if (cpn) cpn.usedCount += 1;
      }

      db.orders.unshift(order);
      db.payments.unshift({
        id: makeId('pay'),
        orderId: order.id,
        orderNumber: order.orderNumber,
        method: paymentMethod,
        status: 'PENDING',
        amount: order.totalAmount,
        createdAt: now,
      });

      if (order.userId) {
        db.carts[order.userId] = [];
      }

      await emitNotification(db, {
        type: 'ORDER_CONFIRMED',
        channel: 'EMAIL',
        recipient: customerEmail,
        subject: `Order ${orderNumber} ${paymentMethod === 'COD' ? 'Confirmed' : 'Received'}`,
        message: `Thank you ${customerName}! Your order total is ₹${order.totalAmount.toLocaleString('en-IN')}.`,
        orderId: order.id,
      });

      return order;
    });

    res.status(201).json({ order: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
  }
});

app.post('/api/payments/razorpay/order', async (req, res) => {
  const orderId = cleanStr(req.body.orderId, 80);
  const rzp = getRazorpayConfig();
  if (!rzp.configured) {
    res.status(503).json({
      configured: false,
      error:
        'Razorpay credentials are not configured on the server yet. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings → Secrets to enable live online payments, or choose Cash on Delivery.',
    });
    return;
  }
  const db = loadDb();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (order.paymentStatus === 'PAID') {
    res.status(409).json({ error: 'This order is already paid.' });
    return;
  }

  try {
    const basicAuth = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
    const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${basicAuth}`,
      },
      body: JSON.stringify({
        amount: order.totalAmount * 100, // paise
        currency: 'INR',
        receipt: order.orderNumber,
      }),
    });
    const rzpData = (await rzpResp.json()) as { id?: string; amount?: number; error?: { description?: string } };
    if (!rzpResp.ok || !rzpData.id) {
      res.status(502).json({ error: rzpData.error?.description || 'Failed to create Razorpay order.' });
      return;
    }

    await mutateDb((mutDb) => {
      const target = mutDb.orders.find((o) => o.id === orderId);
      if (target) target.razorpayOrderId = rzpData.id;
      const payRec = mutDb.payments.find((p) => p.orderId === orderId);
      if (payRec) payRec.razorpayOrderId = rzpData.id;
    });

    res.json({
      configured: true,
      keyId: rzp.keyId,
      razorpayOrderId: rzpData.id,
      amount: rzpData.amount,
      currency: 'INR',
      orderNumber: order.orderNumber,
    });
  } catch {
    res.status(502).json({ error: 'Unable to reach Razorpay payment gateway.' });
  }
});

app.post('/api/payments/razorpay/verify', async (req, res) => {
  const orderId = cleanStr(req.body.orderId, 80);
  const razorpayOrderId = cleanStr(req.body.razorpay_order_id, 120);
  const razorpayPaymentId = cleanStr(req.body.razorpay_payment_id, 120);
  const signature = cleanStr(req.body.razorpay_signature, 256);

  const rzp = getRazorpayConfig();
  if (!rzp.configured) {
    res.status(503).json({ error: 'Razorpay credentials are not configured on the server.' });
    return;
  }
  if (!orderId || !razorpayOrderId || !razorpayPaymentId || !signature) {
    res.status(400).json({ error: 'Incomplete payment verification payload.' });
    return;
  }

  try {
    const verifiedOrder = await mutateDb(async (db) => {
      // Idempotency guard against duplicate payment verification
      if (db.payments.some((p) => p.razorpayPaymentId === razorpayPaymentId && p.status === 'PAID')) {
        const existingOrder = db.orders.find((o) => o.razorpayPaymentId === razorpayPaymentId);
        if (existingOrder) return existingOrder;
        throw new Error('This payment has already been processed.');
      }

      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new Error('Order not found.');
      if (order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId) {
        throw new Error('Razorpay order mismatch.');
      }

      const isValid = verifyRazorpaySignature(
        razorpayOrderId,
        razorpayPaymentId,
        signature,
        rzp.keySecret
      );
      if (!isValid) {
        order.paymentStatus = 'FAILED';
        throw new Error('Payment signature verification failed. Order remains unpaid.');
      }

      const now = new Date().toISOString();
      order.paymentStatus = 'PAID';
      order.razorpayOrderId = razorpayOrderId;
      order.razorpayPaymentId = razorpayPaymentId;
      order.status = 'CONFIRMED';
      order.updatedAt = now;
      deductOrderInventory(db, order, 'Razorpay Verification');
      order.timeline.push({
        status: 'CONFIRMED',
        note: `Online payment verified (${razorpayPaymentId}).`,
        timestamp: now,
      });

      const payRec = db.payments.find((p) => p.orderId === order.id);
      if (payRec) {
        payRec.status = 'PAID';
        payRec.razorpayOrderId = razorpayOrderId;
        payRec.razorpayPaymentId = razorpayPaymentId;
        payRec.verifiedAt = now;
      }

      await emitNotification(db, {
        type: 'PAYMENT_CONFIRMED',
        channel: 'EMAIL',
        recipient: order.customerEmail,
        subject: `Payment verified for ${order.orderNumber}`,
        message: `We received ₹${order.totalAmount.toLocaleString('en-IN')} (${razorpayPaymentId}). Your order is confirmed.`,
        orderId: order.id,
      });

      return order;
    });

    res.json({ verified: true, order: verifiedOrder });
  } catch (err) {
    res.status(400).json({ verified: false, error: err instanceof Error ? err.message : 'Payment verification failed.' });
  }
});

app.get('/api/orders/track', (req, res) => {
  const orderNumber = cleanStr(req.query.orderNumber, 40).toUpperCase();
  const contact = cleanStr(req.query.contact, 160).toLowerCase();
  if (!orderNumber || !contact) {
    res.status(400).json({ error: 'Enter both your order number and the email or mobile number used at checkout.' });
    return;
  }
  const db = loadDb();
  const cleanPhone = contact.replace(/\D/g, '').slice(-10);
  const order = db.orders.find((o) => {
    if (o.orderNumber.toUpperCase() !== orderNumber) return false;
    if (o.customerEmail.toLowerCase() === contact) return true;
    const orderPhone = o.customerPhone.replace(/\D/g, '').slice(-10);
    return Boolean(cleanPhone && cleanPhone.length === 10 && orderPhone === cleanPhone);
  });
  if (!order) {
    res.status(404).json({ error: 'No matching order found. Please verify your order number and contact info.' });
    return;
  }
  res.json({ order });
});

app.post('/api/orders/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const reason = cleanStr(req.body.reason, 240) || 'Cancelled by customer';
  try {
    const updated = await mutateDb(async (db) => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) throw new Error('Order not found.');
      if (req.auth!.role !== 'admin' && order.userId !== req.auth!.sub) {
        throw new Error('You are not authorized to cancel this order.');
      }
      if (['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(order.status)) {
        throw new Error(`Orders in ${ORDER_STATUS_LABELS[order.status]} status cannot be cancelled online.`);
      }
      const now = new Date().toISOString();
      order.status = 'CANCELLED';
      order.updatedAt = now;
      restoreOrderInventory(db, order, req.auth!.name || 'Customer', reason);
      if (order.paymentStatus === 'PAID') {
        order.paymentStatus = 'REFUNDED';
        const payRec = db.payments.find((p) => p.orderId === order.id);
        if (payRec) payRec.status = 'REFUNDED';
      }
      order.timeline.push({ status: 'CANCELLED', note: reason, timestamp: now });
      await emitNotification(db, {
        type: 'ORDER_CANCELLED',
        channel: 'EMAIL',
        recipient: order.customerEmail,
        subject: `Order ${order.orderNumber} Cancelled`,
        message: `Your order has been cancelled (${reason}). Any reserved stock has been released.`,
        orderId: order.id,
      });
      return order;
    });
    res.json({ order: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to cancel order.' });
  }
});

// =========================================================================
// 4. ADMIN AUTH & BOOTSTRAP (ONE-TIME FIRST-RUN CLAIM)
// =========================================================================

app.get('/api/admin/bootstrap-status', (_req, res) => {
  const db = loadDb();
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const claimed = Boolean(db.adminPasswordHash);
  res.json({
    setupRequired: !envConfigured && !claimed,
    source: envConfigured ? 'env' : claimed ? 'claimed' : 'unconfigured',
  });
});

app.post('/api/admin/claim', async (req, res) => {
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const email = cleanStr(req.body.email, 160).toLowerCase() || 'osmskart@gmail.com';
  if (process.env.ADMIN_PASSCODE?.trim()) {
    res.status(403).json({ error: 'Admin passcode is managed by environment secrets.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Choose an admin password of at least 8 characters.' });
    return;
  }
  try {
    const token = await mutateDb((db) => {
      if (db.adminPasswordHash) {
        throw new Error('Admin password has already been set. Please sign in.');
      }
      db.adminPasswordHash = hashPassword(password);
      return createSessionToken({
        sub: 'admin',
        role: 'admin',
        email,
        name: 'Store Administrator',
      });
    });
    res.status(201).json({ token, admin: { email, role: 'admin', name: 'Store Administrator' } });
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Unable to claim admin access.' });
  }
});

app.post('/api/admin/login', (req, res) => {
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const email = cleanStr(req.body.email, 160).toLowerCase() || 'osmskart@gmail.com';
  const db = loadDb();
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  let ok = false;
  if (envPass) {
    // Environment secret always overrides claimed fallback hash
    ok = safeTimingCompare(password, envPass);
  } else if (db.adminPasswordHash) {
    ok = verifyPassword(password, db.adminPasswordHash);
  } else {
    res.status(400).json({ error: 'Admin password is not configured yet. Complete first-time setup.' });
    return;
  }

  if (!ok) {
    res.status(401).json({ error: 'Invalid administrator password.' });
    return;
  }

  const token = createSessionToken({
    sub: 'admin',
    role: 'admin',
    email,
    name: 'Store Administrator',
  });
  res.json({ token, admin: { email, role: 'admin', name: 'Store Administrator' } });
});

// =========================================================================
// 5. PROTECTED ADMIN DASHBOARD ROUTES
// =========================================================================

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const db = loadDb();
  const rangeDays = Number(req.query.days || 30);
  const cutoff = Date.now() - Math.max(1, Math.min(365, rangeDays)) * 86400000;
  const scopedOrders = db.orders.filter((o) => new Date(o.createdAt).getTime() >= cutoff);

  const revenueOrders = scopedOrders.filter((o) => o.status !== 'CANCELLED');
  const totalRevenue = revenueOrders.reduce((sum, o) => sum + o.totalAmount, 0);

  // Build daily sales series for last 14 days
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, {
      date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      revenue: 0,
      orders: 0,
    });
  }
  for (const o of revenueOrders) {
    const key = o.createdAt.slice(0, 10);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.revenue += o.totalAmount;
      bucket.orders += 1;
    }
  }

  // Monthly revenue (last 6 months)
  const monthlyMap = new Map<string, { month: string; revenue: number; orders: number }>();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date();
    d.setMonth(d.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, {
      month: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      revenue: 0,
      orders: 0,
    });
  }
  for (const o of db.orders.filter((x) => x.status !== 'CANCELLED')) {
    const key = o.createdAt.slice(0, 7);
    const bucket = monthlyMap.get(key);
    if (bucket) {
      bucket.revenue += o.totalAmount;
      bucket.orders += 1;
    }
  }

  // Order status breakdown
  const statusCounts = new Map<string, number>();
  for (const o of scopedOrders) {
    const label = ORDER_STATUS_LABELS[o.status];
    statusCounts.set(label, (statusCounts.get(label) || 0) + 1);
  }

  // Best-selling products (from catalog + live orders)
  const bestSellingProducts = [...db.products]
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 6)
    .map((p) => ({
      name: p.name.length > 26 ? `${p.name.slice(0, 24)}…` : p.name,
      sku: p.sku,
      units: p.salesCount,
      revenue: p.salesCount * p.sellingPrice,
    }));

  // Category-wise sales
  const catMap = new Map<string, { category: string; revenue: number; units: number }>();
  for (const cat of db.categories) {
    catMap.set(cat.id, { category: cat.name, revenue: 0, units: 0 });
  }
  for (const p of db.products) {
    const entry = catMap.get(p.categoryId);
    if (entry) {
      entry.units += p.salesCount;
      entry.revenue += p.salesCount * p.sellingPrice;
    }
  }

  const stats: DashboardStats = {
    totalRevenue,
    totalOrders: scopedOrders.length,
    totalProducts: db.products.length,
    totalCustomers: db.users.length,
    pendingOrders: scopedOrders.filter((o) => o.status === 'PLACED' || o.status === 'CONFIRMED').length,
    processingOrders: scopedOrders.filter((o) => o.status === 'PROCESSING' || o.status === 'PACKED').length,
    shippedOrders: scopedOrders.filter((o) => o.status === 'SHIPPED' || o.status === 'OUT_FOR_DELIVERY').length,
    deliveredOrders: scopedOrders.filter((o) => o.status === 'DELIVERED').length,
    cancelledOrders: scopedOrders.filter((o) => o.status === 'CANCELLED').length,
    lowStockProducts: db.products.filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length,
    outOfStockProducts: db.products.filter((p) => p.stock === 0).length,
    dailySales: Array.from(dailyMap.values()),
    monthlyRevenue: Array.from(monthlyMap.values()),
    orderBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({ status, count })),
    bestSellingProducts,
    categorySales: Array.from(catMap.values()),
  };

  res.json({ stats, integrations: getIntegrationStatus(db) });
});

app.get('/api/admin/products', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({ products: db.products, categories: db.categories, brands: db.brands });
});

app.post('/api/admin/products', requireAdmin, async (req, res) => {
  try {
    const product = await mutateDb((db) => {
      const name = cleanStr(req.body.name, 160);
      const sku = cleanStr(req.body.sku, 60).toUpperCase();
      if (!name || !sku) throw new Error('Product name and SKU are required.');
      const regularPrice = Math.max(1, Math.round(Number(req.body.regularPrice) || 0));
      const sellingPrice = Math.max(1, Math.round(Number(req.body.sellingPrice) || regularPrice));
      const images = Array.isArray(req.body.images)
        ? req.body.images.filter((img: unknown) => isSafeImage(img)).slice(0, 8)
        : [];
      const rawVariants = Array.isArray(req.body.variants) ? req.body.variants : [];
      const variants: ProductVariant[] = rawVariants
        .slice(0, 20)
        .map((v: Record<string, unknown>, idx: number) => ({
          id: cleanStr(v.id, 60) || makeId('var'),
          name: cleanStr(v.name, 80) || `Option ${idx + 1}`,
          color: cleanStr(v.color, 40) || undefined,
          size: cleanStr(v.size, 40) || undefined,
          sku: cleanStr(v.sku, 60).toUpperCase() || `${sku}-${idx + 1}`,
          priceDelta: Math.round(Number(v.priceDelta) || 0),
          stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        }));
      const stock =
        variants.length > 0
          ? variants.reduce((acc, v) => acc + v.stock, 0)
          : Math.max(0, Math.floor(Number(req.body.stock) || 0));
      const now = new Date().toISOString();
      const baseSlug = slugify(cleanStr(req.body.slug, 120) || name);
      const slug = db.products.some((p) => p.slug === baseSlug)
        ? `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}`
        : baseSlug;

      const created: Product = {
        id: makeId('prod'),
        name,
        slug,
        sku,
        barcode: cleanStr(req.body.barcode, 60) || String(Date.now()).slice(0, 13),
        categoryId: cleanStr(req.body.categoryId, 80) || db.categories[0]?.id || '',
        subcategory: cleanStr(req.body.subcategory, 80),
        brandId: cleanStr(req.body.brandId, 80) || db.brands[0]?.id || '',
        shortDescription: cleanStr(req.body.shortDescription, 280),
        description: cleanStr(req.body.description, 4000),
        regularPrice,
        sellingPrice,
        stock,
        lowStockThreshold: Math.max(0, Math.floor(Number(req.body.lowStockThreshold) || 5)),
        images,
        variants,
        specs: req.body.specs && typeof req.body.specs === 'object' ? req.body.specs : {},
        featured: Boolean(req.body.featured),
        trending: Boolean(req.body.trending),
        bestSeller: Boolean(req.body.bestSeller),
        newArrival: Boolean(req.body.newArrival),
        active: req.body.active !== false,
        rating: 0,
        reviewCount: 0,
        salesCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.products.unshift(created);
      db.inventoryTransactions.unshift({
        id: makeId('inv'),
        productId: created.id,
        productName: created.name,
        sku: created.sku,
        type: 'RESTOCK',
        change: created.stock,
        previousStock: 0,
        newStock: created.stock,
        reason: 'Product created with opening stock',
        actor: 'Administrator',
        createdAt: now,
      });
      return created;
    });
    res.status(201).json({ product });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create product.' });
  }
});

app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
  try {
    const product = await mutateDb((db) => {
      const target = db.products.find((p) => p.id === req.params.id);
      if (!target) throw new Error('Product not found.');
      const prevStock = target.stock;
      if (req.body.name !== undefined) target.name = cleanStr(req.body.name, 160);
      if (req.body.sku !== undefined) target.sku = cleanStr(req.body.sku, 60).toUpperCase();
      if (req.body.barcode !== undefined) target.barcode = cleanStr(req.body.barcode, 60);
      if (req.body.categoryId !== undefined) target.categoryId = cleanStr(req.body.categoryId, 80);
      if (req.body.subcategory !== undefined) target.subcategory = cleanStr(req.body.subcategory, 80);
      if (req.body.brandId !== undefined) target.brandId = cleanStr(req.body.brandId, 80);
      if (req.body.shortDescription !== undefined) target.shortDescription = cleanStr(req.body.shortDescription, 280);
      if (req.body.description !== undefined) target.description = cleanStr(req.body.description, 4000);
      if (req.body.regularPrice !== undefined) target.regularPrice = Math.max(1, Math.round(Number(req.body.regularPrice) || target.regularPrice));
      if (req.body.sellingPrice !== undefined) target.sellingPrice = Math.max(1, Math.round(Number(req.body.sellingPrice) || target.sellingPrice));
      if (req.body.lowStockThreshold !== undefined) target.lowStockThreshold = Math.max(0, Math.floor(Number(req.body.lowStockThreshold) || 5));
      if (Array.isArray(req.body.images)) {
        target.images = req.body.images.filter((img: unknown) => isSafeImage(img)).slice(0, 8);
      }
      if (Array.isArray(req.body.variants)) {
        target.variants = req.body.variants.slice(0, 20).map((v: Record<string, unknown>, idx: number) => ({
          id: cleanStr(v.id, 60) || makeId('var'),
          name: cleanStr(v.name, 80) || `Option ${idx + 1}`,
          color: cleanStr(v.color, 40) || undefined,
          size: cleanStr(v.size, 40) || undefined,
          sku: cleanStr(v.sku, 60).toUpperCase() || `${target.sku}-${idx + 1}`,
          priceDelta: Math.round(Number(v.priceDelta) || 0),
          stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        }));
        if (target.variants.length > 0) {
          target.stock = target.variants.reduce((acc, v) => acc + v.stock, 0);
        }
      } else if (req.body.stock !== undefined) {
        target.stock = Math.max(0, Math.floor(Number(req.body.stock) || 0));
      }
      if (req.body.specs && typeof req.body.specs === 'object') target.specs = req.body.specs;
      if (req.body.featured !== undefined) target.featured = Boolean(req.body.featured);
      if (req.body.trending !== undefined) target.trending = Boolean(req.body.trending);
      if (req.body.bestSeller !== undefined) target.bestSeller = Boolean(req.body.bestSeller);
      if (req.body.newArrival !== undefined) target.newArrival = Boolean(req.body.newArrival);
      if (req.body.active !== undefined) target.active = Boolean(req.body.active);
      target.updatedAt = new Date().toISOString();

      if (target.stock !== prevStock) {
        db.inventoryTransactions.unshift({
          id: makeId('inv'),
          productId: target.id,
          productName: target.name,
          sku: target.sku,
          type: 'ADJUSTMENT',
          change: target.stock - prevStock,
          previousStock: prevStock,
          newStock: target.stock,
          reason: 'Updated via product editor',
          actor: 'Administrator',
          createdAt: target.updatedAt,
        });
      }
      return target;
    });
    res.json({ product });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update product.' });
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
  await mutateDb((db) => {
    db.products = db.products.filter((p) => p.id !== req.params.id);
  });
  res.json({ success: true });
});

app.post('/api/admin/products/import', requireAdmin, async (req, res) => {
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (rows.length === 0 || rows.length > 200) {
    res.status(400).json({ error: 'Provide between 1 and 200 product rows.' });
    return;
  }
  const importedCount = await mutateDb((db) => {
    let count = 0;
    const now = new Date().toISOString();
    for (const row of rows) {
      const name = cleanStr(row.name, 160);
      const sku = cleanStr(row.sku, 60).toUpperCase();
      if (!name || !sku) continue;
      const category =
        db.categories.find(
          (c) =>
            c.name.toLowerCase() === cleanStr(row.category, 80).toLowerCase() ||
            c.slug === cleanStr(row.category, 80).toLowerCase()
        ) || db.categories[0];
      const brand =
        db.brands.find((b) => b.name.toLowerCase() === cleanStr(row.brand, 80).toLowerCase()) ||
        db.brands[0];
      const regularPrice = Math.max(1, Math.round(Number(row.regularPrice) || 999));
      const sellingPrice = Math.max(1, Math.round(Number(row.sellingPrice) || regularPrice));
      const stock = Math.max(0, Math.floor(Number(row.stock) || 0));

      db.products.unshift({
        id: makeId('prod'),
        name,
        slug: `${slugify(name)}-${Math.floor(Math.random() * 900 + 100)}`,
        sku,
        barcode: cleanStr(row.barcode, 60) || String(Date.now()).slice(0, 13),
        categoryId: category?.id || '',
        subcategory: cleanStr(row.subcategory, 80),
        brandId: brand?.id || '',
        shortDescription: cleanStr(row.shortDescription, 280) || name,
        description: cleanStr(row.description, 4000) || name,
        regularPrice,
        sellingPrice,
        stock,
        lowStockThreshold: Math.max(0, Math.floor(Number(row.lowStockThreshold) || 5)),
        images: isSafeImage(row.image) ? [row.image] : [],
        variants: [],
        specs: {},
        featured: false,
        trending: false,
        bestSeller: false,
        newArrival: true,
        active: true,
        rating: 0,
        reviewCount: 0,
        salesCount: 0,
        createdAt: now,
        updatedAt: now,
      });
      count += 1;
    }
    return count;
  });
  res.json({ importedCount });
});

// Categories & Brands
app.get('/api/admin/catalog-meta', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({ categories: db.categories, brands: db.brands });
});

app.post('/api/admin/categories', requireAdmin, async (req, res) => {
  const name = cleanStr(req.body.name, 80);
  if (!name) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const category = await mutateDb((db) => {
    const item = {
      id: makeId('cat'),
      name,
      slug: slugify(name),
      description: cleanStr(req.body.description, 300),
      image: isSafeImage(req.body.image) ? req.body.image : '',
      subcategories: Array.isArray(req.body.subcategories)
        ? req.body.subcategories.map((s: unknown) => cleanStr(s, 60)).filter(Boolean)
        : [],
      active: req.body.active !== false,
    };
    db.categories.push(item);
    return item;
  });
  res.status(201).json({ category });
});

app.put('/api/admin/categories/:id', requireAdmin, async (req, res) => {
  const category = await mutateDb((db) => {
    const target = db.categories.find((c) => c.id === req.params.id);
    if (!target) throw new Error('Category not found.');
    if (req.body.name !== undefined) {
      target.name = cleanStr(req.body.name, 80);
      target.slug = slugify(target.name);
    }
    if (req.body.description !== undefined) target.description = cleanStr(req.body.description, 300);
    if (req.body.image !== undefined && (req.body.image === '' || isSafeImage(req.body.image))) {
      target.image = req.body.image;
    }
    if (Array.isArray(req.body.subcategories)) {
      target.subcategories = req.body.subcategories.map((s: unknown) => cleanStr(s, 60)).filter(Boolean);
    }
    if (req.body.active !== undefined) target.active = Boolean(req.body.active);
    return target;
  });
  res.json({ category });
});

app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
  await mutateDb((db) => {
    db.categories = db.categories.filter((c) => c.id !== req.params.id);
  });
  res.json({ success: true });
});

app.post('/api/admin/brands', requireAdmin, async (req, res) => {
  const name = cleanStr(req.body.name, 80);
  if (!name) {
    res.status(400).json({ error: 'Brand name is required.' });
    return;
  }
  const brand = await mutateDb((db) => {
    const b = { id: makeId('brd'), name, slug: slugify(name), active: true };
    db.brands.push(b);
    return b;
  });
  res.status(201).json({ brand });
});

app.delete('/api/admin/brands/:id', requireAdmin, async (req, res) => {
  await mutateDb((db) => {
    db.brands = db.brands.filter((b) => b.id !== req.params.id);
  });
  res.json({ success: true });
});

// Inventory
app.get('/api/admin/inventory', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({
    products: db.products,
    transactions: db.inventoryTransactions.slice(0, 200),
  });
});

app.post('/api/admin/inventory/adjust', requireAdmin, async (req, res) => {
  const productId = cleanStr(req.body.productId, 80);
  const delta = Math.floor(Number(req.body.change) || 0);
  const type = req.body.type === 'RESTOCK' || req.body.type === 'RETURN' ? req.body.type : 'ADJUSTMENT';
  const reason = cleanStr(req.body.reason, 200) || 'Manual inventory adjustment';
  if (!productId || delta === 0) {
    res.status(400).json({ error: 'Select a product and enter a non-zero quantity change.' });
    return;
  }
  try {
    const result = await mutateDb((db) => {
      const product = db.products.find((p) => p.id === productId);
      if (!product) throw new Error('Product not found.');
      const prev = product.stock;
      const next = Math.max(0, prev + delta);
      product.stock = next;
      if (product.variants.length === 1) {
        product.variants[0].stock = next;
      }
      product.updatedAt = new Date().toISOString();
      const tx = {
        id: makeId('inv'),
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        type,
        change: next - prev,
        previousStock: prev,
        newStock: next,
        reason,
        actor: 'Administrator',
        createdAt: product.updatedAt,
      } as const;
      db.inventoryTransactions.unshift(tx);
      return { product, transaction: tx };
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Stock adjustment failed.' });
  }
});

// Orders
app.get('/api/admin/orders', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({ orders: db.orders, payments: db.payments });
});

app.put('/api/admin/orders/:id/status', requireAdmin, async (req, res) => {
  const nextStatus = req.body.status as OrderStatus;
  const note = cleanStr(req.body.note, 240);
  const trackingNumber = cleanStr(req.body.trackingNumber, 100);
  const carrier = cleanStr(req.body.carrier, 80);
  const estimatedDelivery = cleanStr(req.body.estimatedDelivery, 40);
  const paymentStatus = req.body.paymentStatus;

  if (!ORDER_STATUS_SEQUENCE.includes(nextStatus) && nextStatus !== 'CANCELLED') {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  try {
    const updated = await mutateDb(async (db) => {
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) throw new Error('Order not found.');
      const now = new Date().toISOString();
      if (trackingNumber) order.trackingNumber = trackingNumber;
      if (carrier) order.carrier = carrier;
      if (estimatedDelivery && !Number.isNaN(new Date(estimatedDelivery).getTime())) {
        order.estimatedDelivery = new Date(estimatedDelivery).toISOString();
      }
      if (nextStatus === 'CANCELLED' && order.status !== 'CANCELLED') {
        restoreOrderInventory(db, order, 'Administrator', note || 'Cancelled by administrator');
        if (order.paymentStatus === 'PAID') order.paymentStatus = 'REFUNDED';
      } else if (nextStatus === 'CONFIRMED' && !order.stockDeducted) {
        deductOrderInventory(db, order, 'Administrator');
      }
      if (['PENDING', 'PAID', 'FAILED', 'REFUNDED'].includes(paymentStatus)) {
        order.paymentStatus = paymentStatus;
        const payRec = db.payments.find((p) => p.orderId === order.id);
        if (payRec) payRec.status = paymentStatus;
      }
      if (nextStatus === 'DELIVERED' && order.paymentMethod === 'COD' && order.paymentStatus === 'PENDING') {
        order.paymentStatus = 'PAID';
        const payRec = db.payments.find((p) => p.orderId === order.id);
        if (payRec) payRec.status = 'PAID';
      }
      if (order.status !== nextStatus || note) {
        order.status = nextStatus;
        order.timeline.push({
          status: nextStatus,
          note: note || `Order status updated to ${ORDER_STATUS_LABELS[nextStatus]}.`,
          timestamp: now,
        });
      }
      order.updatedAt = now;
      await emitNotification(db, {
        type: nextStatus === 'CANCELLED' ? 'ORDER_CANCELLED' : 'ORDER_STATUS',
        channel: 'EMAIL',
        recipient: order.customerEmail,
        subject: `Order ${order.orderNumber}: ${ORDER_STATUS_LABELS[nextStatus]}`,
        message: note || `Your order is now marked as ${ORDER_STATUS_LABELS[nextStatus]}.`,
        orderId: order.id,
      });
      return order;
    });
    res.json({ order: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update order.' });
  }
});

// Customers
app.get('/api/admin/customers', requireAdmin, (_req, res) => {
  const db = loadDb();
  const customers = db.users.map((u) => {
    const userOrders = db.orders.filter((o) => o.userId === u.id || o.customerEmail === u.email);
    const totalSpent = userOrders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    return {
      ...publicUser(u),
      orderCount: userOrders.length,
      totalSpent,
      orders: userOrders,
    };
  });
  res.json({ customers });
});

app.put('/api/admin/customers/:id/block', requireAdmin, async (req, res) => {
  const blocked = Boolean(req.body.blocked);
  const customer = await mutateDb((db) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) throw new Error('Customer not found.');
    target.blocked = blocked;
    return publicUser(target);
  });
  res.json({ customer });
});

// Coupons
app.get('/api/admin/coupons', requireAdmin, (_req, res) => {
  res.json({ coupons: loadDb().coupons });
});

app.post('/api/admin/coupons', requireAdmin, async (req, res) => {
  const code = cleanStr(req.body.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!code) {
    res.status(400).json({ error: 'Valid coupon code is required.' });
    return;
  }
  try {
    const coupon = await mutateDb((db) => {
      if (db.coupons.some((c) => c.code === code)) throw new Error('Coupon code already exists.');
      const created = {
        id: makeId('cpn'),
        code,
        type: req.body.type === 'fixed' ? ('fixed' as const) : ('percentage' as const),
        value: Math.max(1, Number(req.body.value) || 10),
        minOrderAmount: Math.max(0, Number(req.body.minOrderAmount) || 0),
        maxDiscount: Math.max(0, Number(req.body.maxDiscount) || 0),
        categoryId: cleanStr(req.body.categoryId, 80) || undefined,
        startDate: cleanStr(req.body.startDate, 40) || new Date().toISOString(),
        expiryDate: cleanStr(req.body.expiryDate, 40) || new Date(Date.now() + 90 * 86400000).toISOString(),
        usageLimit: Math.max(1, Math.floor(Number(req.body.usageLimit) || 100)),
        usedCount: 0,
        active: req.body.active !== false,
      };
      db.coupons.unshift(created);
      return created;
    });
    res.status(201).json({ coupon });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create coupon.' });
  }
});

app.put('/api/admin/coupons/:id', requireAdmin, async (req, res) => {
  const coupon = await mutateDb((db) => {
    const target = db.coupons.find((c) => c.id === req.params.id);
    if (!target) throw new Error('Coupon not found.');
    if (req.body.active !== undefined) target.active = Boolean(req.body.active);
    if (req.body.value !== undefined) target.value = Math.max(1, Number(req.body.value) || target.value);
    if (req.body.minOrderAmount !== undefined) target.minOrderAmount = Math.max(0, Number(req.body.minOrderAmount) || 0);
    if (req.body.maxDiscount !== undefined) target.maxDiscount = Math.max(0, Number(req.body.maxDiscount) || 0);
    if (req.body.usageLimit !== undefined) target.usageLimit = Math.max(1, Math.floor(Number(req.body.usageLimit) || 1));
    if (req.body.expiryDate) target.expiryDate = cleanStr(req.body.expiryDate, 40);
    return target;
  });
  res.json({ coupon });
});

app.delete('/api/admin/coupons/:id', requireAdmin, async (req, res) => {
  await mutateDb((db) => {
    db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
  });
  res.json({ success: true });
});

// Settings, Banners & Notifications
app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({
    settings: db.settings,
    banners: db.banners,
    integrations: getIntegrationStatus(db),
  });
});

app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  const updated = await mutateDb((db) => {
    const s = req.body || {};
    db.settings = {
      ...db.settings,
      storeName: cleanStr(s.storeName, 80) || db.settings.storeName,
      tagline: cleanStr(s.tagline, 180) || db.settings.tagline,
      supportEmail: cleanStr(s.supportEmail, 160) || db.settings.supportEmail,
      supportPhone: cleanStr(s.supportPhone, 30) || db.settings.supportPhone,
      businessAddress: cleanStr(s.businessAddress, 300) || db.settings.businessAddress,
      gstNumber: cleanStr(s.gstNumber, 30) || db.settings.gstNumber,
      currency: 'INR',
      gstRatePercent: Math.max(0, Math.min(28, Number(s.gstRatePercent ?? db.settings.gstRatePercent))),
      shippingFee: Math.max(0, Math.round(Number(s.shippingFee ?? db.settings.shippingFee))),
      freeShippingThreshold: Math.max(0, Math.round(Number(s.freeShippingThreshold ?? db.settings.freeShippingThreshold))),
      estimatedDeliveryDays: Math.max(1, Math.min(30, Math.round(Number(s.estimatedDeliveryDays ?? db.settings.estimatedDeliveryDays)))),
      serviceablePincodesPrefix: Array.isArray(s.serviceablePincodesPrefix)
        ? s.serviceablePincodesPrefix.map((p: unknown) => cleanStr(p, 6)).filter(Boolean)
        : db.settings.serviceablePincodesPrefix,
      codEnabled: s.codEnabled !== undefined ? Boolean(s.codEnabled) : db.settings.codEnabled,
      codMaxAmount: Math.max(500, Math.round(Number(s.codMaxAmount ?? db.settings.codMaxAmount))),
      razorpayEnabled: s.razorpayEnabled !== undefined ? Boolean(s.razorpayEnabled) : db.settings.razorpayEnabled,
      emailNotificationsEnabled:
        s.emailNotificationsEnabled !== undefined
          ? Boolean(s.emailNotificationsEnabled)
          : db.settings.emailNotificationsEnabled,
      smsNotificationsEnabled:
        s.smsNotificationsEnabled !== undefined
          ? Boolean(s.smsNotificationsEnabled)
          : db.settings.smsNotificationsEnabled,
      whatsappNotificationsEnabled:
        s.whatsappNotificationsEnabled !== undefined
          ? Boolean(s.whatsappNotificationsEnabled)
          : db.settings.whatsappNotificationsEnabled,
      socialLinks: {
        instagram: isSafeUrl(s.socialLinks?.instagram) ? s.socialLinks.instagram : db.settings.socialLinks.instagram,
        twitter: isSafeUrl(s.socialLinks?.twitter) ? s.socialLinks.twitter : db.settings.socialLinks.twitter,
        facebook: isSafeUrl(s.socialLinks?.facebook) ? s.socialLinks.facebook : db.settings.socialLinks.facebook,
        youtube: isSafeUrl(s.socialLinks?.youtube) ? s.socialLinks.youtube : db.settings.socialLinks.youtube,
      },
    };
    return db.settings;
  });
  res.json({ settings: updated });
});

app.put('/api/admin/banners', requireAdmin, async (req, res) => {
  const incoming = Array.isArray(req.body.banners) ? req.body.banners : [];
  const banners = await mutateDb((db) => {
    db.banners = incoming.slice(0, 10).map((b: Record<string, unknown>) => ({
      id: cleanStr(b.id, 60) || makeId('bnr'),
      title: cleanStr(b.title, 180),
      subtitle: cleanStr(b.subtitle, 320),
      ctaLabel: cleanStr(b.ctaLabel, 60) || 'Shop Now',
      ctaLink: isSafeUrl(b.ctaLink) ? String(b.ctaLink) : '/shop',
      image: isSafeImage(b.image) ? String(b.image) : '',
      active: b.active !== false,
      placement: b.placement === 'promo' ? 'promo' : 'hero',
    }));
    return db.banners;
  });
  res.json({ banners });
});

app.get('/api/admin/notifications', requireAdmin, (_req, res) => {
  const db = loadDb();
  res.json({
    notifications: db.notifications,
    contactMessages: db.contactMessages,
    newsletterCount: db.newsletter.length,
    newsletter: db.newsletter.slice(0, 100),
  });
});

app.post('/api/admin/notifications/mark-read', requireAdmin, async (_req, res) => {
  await mutateDb((db) => {
    for (const n of db.notifications) n.read = true;
  });
  res.json({ success: true });
});

app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// =========================================================================
// 6. FRONTEND DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// =========================================================================

async function startServer() {
  loadDb(); // Ensure initial store exists

  if (process.env.NODE_ENV !== 'production') {
    // Vite 8 still injects /@vite/client and connects to ws port 24678 in middlewareMode
    // even with hmr: false / ws: false. Serve a clean WebSocket-free client shim preserving
    // style injection and HMR no-op hooks so the preview console stays error-free.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(
        `class ErrorOverlay extends HTMLElement {}
function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url) { return url; }
function updateStyle(id, content) {
  let style = document.querySelector('style[data-vite-dev-id="' + id.replace(/"/g, '') + '"]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = content;
}
function removeStyle(id) {
  const style = document.querySelector('style[data-vite-dev-id="' + id.replace(/"/g, '') + '"]');
  if (style) style.remove();
}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`
      );
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OSMSKART server running on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start OSMSKART server:', err);
    process.exit(1);
  });
}

export { app };
export default app;

