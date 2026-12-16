import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import nodemailer from 'nodemailer';
import Razorpay from 'razorpay';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import { calculateOrderTotals, roundCurrency } from './src/utils/commerce.ts';
import { checkoutCalculateSchema, ID_PATTERN } from './src/utils/validation.ts';
import type { OrderItemSnapshot, ShippingSettings } from './src/types/store.ts';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const OWNER_EMAILS = new Set(
  (process.env.OWNER_EMAIL || 'khanrehanmd.123@gmail.com,khanrehanmd.780@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);
const ORDER_SIGNING_KEY = process.env.ORDER_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  flatShippingFee: 99,
  freeShippingThreshold: 2999,
  taxRatePercent: 18,
  estimatedDeliveryText: 'Dispatches within 24–48 hours',
  codEnabled: true,
};

// Track processed payment IDs in memory to prevent duplicate verification in the same instance
const processedPayments = new Set<string>();

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
    idToken: string;
  };
  rawBody?: Buffer;
}

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  return {
    keyId,
    keySecret,
    webhookSecret,
    configured: Boolean(keyId && keySecret && webhookSecret),
  };
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim() || '';
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const from = process.env.EMAIL_FROM?.trim() || '';
  return {
    host,
    port,
    user,
    pass,
    from,
    configured: Boolean(host && user && pass && from),
  };
}

// Parse Firestore REST field value into plain JS value
function parseFirestoreValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = (val.arrayValue as { values?: Record<string, unknown>[] })?.values || [];
    return arr.map((item) => parseFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = (val.mapValue as { fields?: Record<string, Record<string, unknown>> })?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = parseFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

async function fetchFirestoreDocument(
  collection: string,
  docId: string,
  idToken?: string,
): Promise<Record<string, unknown> | null> {
  if (!ID_PATTERN.test(collection) || !ID_PATTERN.test(docId)) {
    throw new Error('Invalid Firestore path identifier');
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(DATABASE_ID)}/documents/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`;
  const headers: Record<string, string> = {};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  const res = await fetch(url, { headers });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore read failed (${res.status})`);
  }
  const data = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
  if (!data.fields) return null;
  const parsed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data.fields)) {
    parsed[k] = parseFirestoreValue(v);
  }
  return parsed;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = {
      uid: decoded.uid,
      email: (decoded.email || '').toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      idToken: token,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

async function isVerifiedAdminCaller(authUser: NonNullable<AuthenticatedRequest['authUser']>): Promise<boolean> {
  if (!authUser.emailVerified) return false;
  if (OWNER_EMAILS.has(authUser.email)) return true;
  try {
    const adminDoc = await fetchFirestoreDocument('admins', authUser.uid, authUser.idToken);
    return Boolean(adminDoc && (adminDoc.role === 'owner' || adminDoc.role === 'admin'));
  } catch {
    return false;
  }
}

async function computeAuthoritativeCheckout(
  items: { productId: string; quantity: number; selectedVariations?: Record<string, string> }[],
  idToken: string,
) {
  let shippingSettings = DEFAULT_SHIPPING_SETTINGS;
  try {
    const settingsDoc = await fetchFirestoreDocument('storeSettings', 'main');
    if (settingsDoc && typeof settingsDoc.shippingSettings === 'object' && settingsDoc.shippingSettings !== null) {
      const s = settingsDoc.shippingSettings as Partial<ShippingSettings>;
      shippingSettings = {
        flatShippingFee: typeof s.flatShippingFee === 'number' ? s.flatShippingFee : DEFAULT_SHIPPING_SETTINGS.flatShippingFee,
        freeShippingThreshold:
          typeof s.freeShippingThreshold === 'number'
            ? s.freeShippingThreshold
            : DEFAULT_SHIPPING_SETTINGS.freeShippingThreshold,
        taxRatePercent: typeof s.taxRatePercent === 'number' ? s.taxRatePercent : DEFAULT_SHIPPING_SETTINGS.taxRatePercent,
        estimatedDeliveryText:
          typeof s.estimatedDeliveryText === 'string'
            ? s.estimatedDeliveryText
            : DEFAULT_SHIPPING_SETTINGS.estimatedDeliveryText,
        codEnabled: typeof s.codEnabled === 'boolean' ? s.codEnabled : true,
      };
    }
  } catch {
    // Fallback to default shipping settings if storeSettings/main has not been created yet
  }

  const itemsSnapshot: OrderItemSnapshot[] = [];
  for (const item of items) {
    const product = await fetchFirestoreDocument('products', item.productId, idToken);
    if (!product) {
      throw new Error(`Product ${item.productId} could not be found.`);
    }
    if (product.isActive !== true) {
      throw new Error(`${String(product.name || item.productId)} is currently unavailable.`);
    }
    const availableStock = Number(product.stock ?? 0);
    if (availableStock < item.quantity) {
      throw new Error(
        `Insufficient stock for ${String(product.name || item.productId)} (available: ${availableStock}).`,
      );
    }
    const unitPrice = Number(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Invalid price configuration for ${String(product.name || item.productId)}.`);
    }
    const images = Array.isArray(product.images) ? (product.images as string[]) : [];
    itemsSnapshot.push({
      productId: item.productId,
      name: String(product.name),
      slug: String(product.slug || item.productId),
      image: images[0] || '',
      unitPrice: roundCurrency(unitPrice),
      quantity: item.quantity,
      lineTotal: roundCurrency(unitPrice * item.quantity),
      ...(item.selectedVariations ? { selectedVariations: item.selectedVariations } : {}),
    });
  }

  const totals = calculateOrderTotals(itemsSnapshot, shippingSettings);
  return {
    itemsSnapshot,
    shippingSettings,
    ...totals,
  };
}

function signOrderVerificationPayload(payload: { uid: string; total: number; orderId: string; razorpayPaymentId?: string }) {
  return crypto
    .createHmac('sha256', ORDER_SIGNING_KEY)
    .update(JSON.stringify(payload))
    .digest('hex');
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      frameguard: false,
    }),
  );

  // Capture raw body for Razorpay webhook verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req: AuthenticatedRequest, _res, buf) => {
        if (req.originalUrl === '/api/payments/razorpay/webhook') {
          req.rawBody = buf;
        }
      },
    }),
  );

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const sensitiveLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes before trying again.' },
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/payments/config-status', (_req, res) => {
    const rzp = getRazorpayCredentials();
    const smtp = getSmtpConfig();
    res.json({
      razorpayConfigured: rzp.configured,
      webhookConfigured: Boolean(rzp.webhookSecret),
      emailConfigured: smtp.configured,
      keyId: rzp.configured ? rzp.keyId : null,
      bootstrapSecretConfigured: Boolean(process.env.ADMIN_BOOTSTRAP_SECRET?.trim()),
    });
  });

  app.post('/api/checkout/calculate', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address before proceeding to checkout.' });
      return;
    }

    const parsed = checkoutCalculateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cart items.' });
      return;
    }

    try {
      const calculated = await computeAuthoritativeCheckout(parsed.data.items, req.authUser.idToken);
      const orderId = `NX-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const serverVerificationToken = signOrderVerificationPayload({
        uid: req.authUser.uid,
        total: calculated.total,
        orderId,
      });

      res.json({
        orderId,
        ...calculated,
        serverVerificationToken,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to calculate order totals.' });
    }
  });

  app.post('/api/payments/razorpay/create-order', sensitiveLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address before making online payments.' });
      return;
    }

    const rzpCreds = getRazorpayCredentials();
    if (!rzpCreds.configured) {
      res.status(503).json({
        error: 'Online Razorpay payments are not yet configured. Please use Cash on Delivery or configure Razorpay credentials and webhook secret on the server.',
      });
      return;
    }

    const schema = checkoutCalculateSchema.extend({
      orderId: z.string().min(4).max(128).regex(ID_PATTERN),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment order request.' });
      return;
    }

    try {
      const calculated = await computeAuthoritativeCheckout(parsed.data.items, req.authUser.idToken);
      const amountPaise = Math.round(calculated.total * 100);
      if (amountPaise < 100) {
        res.status(400).json({ error: 'Order total must be at least ₹1.00 for online payment.' });
        return;
      }

      const razorpay = new Razorpay({
        key_id: rzpCreds.keyId,
        key_secret: rzpCreds.keySecret,
      });

      const rzpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: parsed.data.orderId.slice(0, 40),
        notes: {
          nexaOrderId: parsed.data.orderId,
          uid: req.authUser.uid,
        },
      });

      res.json({
        razorpayOrderId: rzpOrder.id,
        amountPaise: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: rzpCreds.keyId,
        calculated,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create payment order.' });
    }
  });

  app.post('/api/payments/razorpay/verify', sensitiveLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.emailVerified) {
      res.status(403).json({ error: 'Email verification is required.' });
      return;
    }

    const rzpCreds = getRazorpayCredentials();
    if (!rzpCreds.configured) {
      res.status(503).json({ error: 'Razorpay payment gateway is not configured.' });
      return;
    }

    const verifySchema = z.object({
      orderId: z.string().min(4).max(128).regex(ID_PATTERN),
      razorpay_order_id: z.string().min(4).max(128),
      razorpay_payment_id: z.string().min(4).max(128),
      razorpay_signature: z.string().min(10).max(256),
      expectedTotal: z.number().positive(),
    });
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment verification payload.' });
      return;
    }

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature, expectedTotal } = parsed.data;
    if (processedPayments.has(razorpay_payment_id)) {
      res.status(409).json({ error: 'This payment has already been processed.' });
      return;
    }

    const expectedSignature = crypto
      .createHmac('sha256', rzpCreds.keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(razorpay_signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    try {
      const razorpay = new Razorpay({
        key_id: rzpCreds.keyId,
        key_secret: rzpCreds.keySecret,
      });
      const payment = await razorpay.payments.fetch(razorpay_payment_id);
      const validStatus = payment.status === 'captured' || payment.status === 'authorized';
      const paidAmountRupees = roundCurrency(Number(payment.amount) / 100);
      if (!validStatus || Math.abs(paidAmountRupees - roundCurrency(expectedTotal)) > 0.05) {
        res.status(400).json({ error: 'Verified payment amount or capture status did not match.' });
        return;
      }

      processedPayments.add(razorpay_payment_id);
      const serverVerificationToken = signOrderVerificationPayload({
        uid: req.authUser.uid,
        total: paidAmountRupees,
        orderId,
        razorpayPaymentId: razorpay_payment_id,
      });

      res.json({
        verified: true,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        paymentGatewayStatus: payment.status,
        serverVerificationToken,
      });
    } catch {
      res.status(502).json({ error: 'Could not confirm payment status with Razorpay.' });
    }
  });

  app.post('/api/payments/razorpay/webhook', (req: AuthenticatedRequest, res) => {
    const rzpCreds = getRazorpayCredentials();
    if (!rzpCreds.webhookSecret) {
      res.status(503).json({ error: 'Webhook secret not configured.' });
      return;
    }

    const signature = req.headers['x-razorpay-signature'];
    if (typeof signature !== 'string' || !req.rawBody) {
      res.status(400).json({ error: 'Missing webhook signature.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', rzpCreds.webhookSecret)
      .update(req.rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const event = req.body as { event?: string; payload?: { payment?: { entity?: { id?: string } } } };
    const paymentId = event?.payload?.payment?.entity?.id;
    if (paymentId) {
      processedPayments.add(paymentId);
    }

    res.json({ received: true, event: event?.event || 'unknown' });
  });

  app.post('/api/payments/razorpay/refund', sensitiveLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser || !(await isVerifiedAdminCaller(req.authUser))) {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }

    const rzpCreds = getRazorpayCredentials();
    if (!rzpCreds.configured) {
      res.status(503).json({
        error: 'Razorpay credentials are not configured on the server. Update order status manually after processing in Razorpay.',
      });
      return;
    }

    const refundSchema = z.object({
      razorpayPaymentId: z.string().min(4).max(128),
      amountRupees: z.number().positive().optional(),
      notes: z.string().max(300).optional(),
    });
    const parsed = refundSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid refund payload.' });
      return;
    }

    try {
      const razorpay = new Razorpay({
        key_id: rzpCreds.keyId,
        key_secret: rzpCreds.keySecret,
      });
      const refund = await razorpay.payments.refund(parsed.data.razorpayPaymentId, {
        ...(parsed.data.amountRupees ? { amount: Math.round(parsed.data.amountRupees * 100) } : {}),
        notes: parsed.data.notes ? { reason: parsed.data.notes } : undefined,
      });
      res.json({ ok: true, refundId: refund.id, status: refund.status });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Refund initiation failed.' });
    }
  });

  app.post('/api/admin/bootstrap-verify', sensitiveLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!req.authUser.emailVerified) {
      res.status(403).json({ error: 'You must verify your email address before claiming owner access.' });
      return;
    }

    if (!OWNER_EMAILS.has(req.authUser.email)) {
      res.status(403).json({ error: 'Only a designated store owner email can complete initial admin setup.' });
      return;
    }

    const expectedSecret = process.env.ADMIN_BOOTSTRAP_SECRET?.trim() || '';
    if (expectedSecret) {
      const provided = typeof req.body?.bootstrapSecret === 'string' ? req.body.bootstrapSecret.trim() : '';
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(expectedSecret, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid owner setup verification secret.' });
        return;
      }
    }

    res.json({
      authorized: true,
      role: 'owner',
      ownerEmail: req.authUser.email,
      secretEnforced: Boolean(expectedSecret),
    });
  });

  app.post('/api/notifications/order-event', sensitiveLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    const smtp = getSmtpConfig();
    if (!smtp.configured) {
      res.json({
        sent: false,
        configured: false,
        message: 'Email service is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM to server secrets.',
      });
      return;
    }

    const mailSchema = z.object({
      to: z.string().email().max(200),
      orderId: z.string().min(2).max(128).regex(ID_PATTERN),
      eventType: z.enum(['order_placed', 'payment_confirmed', 'status_updated', 'order_cancelled']),
      statusLabel: z.string().min(2).max(80),
      total: z.number().nonnegative(),
    });
    const parsed = mailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid notification payload.' });
      return;
    }

    const isAdmin = req.authUser ? await isVerifiedAdminCaller(req.authUser) : false;
    if (!isAdmin && parsed.data.to.toLowerCase() !== req.authUser?.email) {
      res.status(403).json({ error: 'Not authorized to send email to this recipient.' });
      return;
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: { user: smtp.user, pass: smtp.pass },
      });

      const subjectMap: Record<string, string> = {
        order_placed: `NEXA Store — Order ${parsed.data.orderId} Received`,
        payment_confirmed: `NEXA Store — Payment Confirmed for ${parsed.data.orderId}`,
        status_updated: `NEXA Store — Order ${parsed.data.orderId} Status: ${parsed.data.statusLabel}`,
        order_cancelled: `NEXA Store — Order ${parsed.data.orderId} Cancelled`,
      };

      await transporter.sendMail({
        from: smtp.from,
        to: parsed.data.to,
        subject: subjectMap[parsed.data.eventType],
        text: `Hello,\n\nYour NEXA Store order ${parsed.data.orderId} status is now: ${parsed.data.statusLabel}.\nOrder total: INR ${parsed.data.total.toFixed(2)}.\n\nThank you for shopping with NEXA Store.`,
      });

      res.json({ sent: true, configured: true });
    } catch {
      res.status(502).json({ sent: false, configured: true, error: 'Email delivery failed.' });
    }
  });

  // Mount Vite dev middleware in development, or serve static dist in production
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`NEXA Store server listening on port ${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start NEXA Store server:', err);
  process.exit(1);
});
