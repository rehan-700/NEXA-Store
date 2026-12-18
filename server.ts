import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import { calculateOrderTotals, roundCurrency } from './src/utils/commerce.ts';
import { extractEmailDomain, isValidRealEmail } from './src/utils/security.ts';
import { checkoutCalculateSchema, ID_PATTERN } from './src/utils/validation.ts';
import type { OnlineDiscountType, OrderItemSnapshot, PaymentMethod, ShippingSettings } from './src/types/store.ts';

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

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
    idToken: string;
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
  paymentMethod: PaymentMethod = 'cod',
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
  let orderSellerUid = '';
  let orderSellerEmail = '';
  let orderSellerName = '';

  for (const item of items) {
    const product = await fetchFirestoreDocument('products', item.productId, idToken);
    if (!product) {
      throw new Error(`Product ${item.productId} could not be found.`);
    }
    if (product.isActive !== true) {
      throw new Error(`${String(product.name || item.productId)} is currently unavailable.`);
    }

    const itemSellerUid =
      typeof product.sellerUid === 'string' && product.sellerUid.trim()
        ? product.sellerUid.trim()
        : 'legacy_store';
    const itemSellerEmail =
      typeof product.sellerEmail === 'string' && product.sellerEmail.trim()
        ? product.sellerEmail.trim().toLowerCase()
        : 'khanrehanmd.780@gmail.com';
    const itemSellerName =
      typeof product.sellerName === 'string' && product.sellerName.trim()
        ? product.sellerName.trim()
        : 'NEXA Store';

    if (!orderSellerUid) {
      orderSellerUid = itemSellerUid;
      orderSellerEmail = itemSellerEmail;
      orderSellerName = itemSellerName;
    } else if (orderSellerUid !== itemSellerUid) {
      throw new Error(
        'Products from different sellers must be checked out separately. Remove items from other sellers to continue.',
      );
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
      sellerUid: itemSellerUid,
      name: String(product.name),
      slug: String(product.slug || item.productId),
      image: images[0] || '',
      unitPrice: roundCurrency(unitPrice),
      quantity: item.quantity,
      lineTotal: roundCurrency(unitPrice * item.quantity),
      ...(item.selectedVariations ? { selectedVariations: item.selectedVariations } : {}),
    });
  }

  let onlineDiscountConfig:
    | { onlineDiscountType?: OnlineDiscountType; onlineDiscountValue?: number; onlineDiscountMax?: number }
    | undefined;
  if (paymentMethod === 'upi_qr' && orderSellerUid && orderSellerUid !== 'legacy_store') {
    try {
      const paymentProfile = await fetchFirestoreDocument('adminPaymentProfiles', orderSellerUid, idToken);
      if (paymentProfile && paymentProfile.enabled === true) {
        onlineDiscountConfig = {
          onlineDiscountType:
            paymentProfile.onlineDiscountType === 'percent' || paymentProfile.onlineDiscountType === 'flat'
              ? paymentProfile.onlineDiscountType
              : 'none',
          onlineDiscountValue: Number(paymentProfile.onlineDiscountValue ?? 0),
          onlineDiscountMax: Number(paymentProfile.onlineDiscountMax ?? 0),
        };
      }
    } catch {
      // No seller payment profile discount configured
    }
  }

  const totals = calculateOrderTotals(itemsSnapshot, shippingSettings, {
    paymentMethod,
    onlineDiscountConfig,
  });
  return {
    sellerUid: orderSellerUid,
    sellerEmail: orderSellerEmail,
    sellerName: orderSellerName,
    itemsSnapshot,
    shippingSettings,
    ...totals,
  };
}

function signOrderVerificationPayload(payload: { uid: string; total: number; orderId: string; paymentReference?: string }) {
  return crypto
    .createHmac('sha256', ORDER_SIGNING_KEY)
    .update(JSON.stringify(payload))
    .digest('hex');
}

async function verifyEmailDomainHasMx(domain: string): Promise<boolean> {
  if (!domain) return false;
  const timeoutPromise = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(true), 2500);
  });

  const lookupPromise = (async () => {
    try {
      const mxRecords = await dns.resolveMx(domain);
      if (Array.isArray(mxRecords) && mxRecords.length > 0) {
        // Reject RFC 7505 null MX (exchange === '' or '.')
        return mxRecords.some((r) => Boolean(r.exchange && r.exchange.trim() !== '' && r.exchange.trim() !== '.'));
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'ENOTFOUND' || code === 'NXDOMAIN') {
        return false;
      }
    }

    // Fallback check for A/AAAA records when MX is absent (RFC 5321 fallback)
    try {
      const v4 = await dns.resolve4(domain);
      if (Array.isArray(v4) && v4.length > 0) return true;
    } catch {
      // ignore and test AAAA
    }
    try {
      const v6 = await dns.resolve6(domain);
      if (Array.isArray(v6) && v6.length > 0) return true;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'ENOTFOUND' || code === 'ENODATA') {
        return false;
      }
    }
    return true;
  })();

  return Promise.race([lookupPromise, timeoutPromise]);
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

  app.use(express.json({ limit: '1mb' }));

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
    const smtp = getSmtpConfig();
    res.json({
      emailConfigured: smtp.configured,
    });
  });

  app.post('/api/security/check-email', sensitiveLimiter, async (req, res) => {
    const bodySchema = z.object({
      email: z.string().trim().max(200),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.json({ valid: false, reason: 'Enter a valid email address.' });
      return;
    }

    const normalized = parsed.data.email.toLowerCase();
    if (!isValidRealEmail(normalized)) {
      res.json({
        valid: false,
        reason: 'Temporary, disposable, or fake email addresses are not permitted.',
      });
      return;
    }

    const domain = extractEmailDomain(normalized);
    const hasMx = await verifyEmailDomainHasMx(domain);
    if (!hasMx) {
      res.json({
        valid: false,
        reason: 'Email domain does not appear to accept email. Use a valid personal or work email address.',
      });
      return;
    }

    res.json({ valid: true });
  });

  app.post('/api/checkout/calculate', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address before proceeding to checkout.' });
      return;
    }
    if (!isValidRealEmail(req.authUser.email)) {
      res.status(403).json({ error: 'Temporary or invalid email accounts are not permitted at checkout.' });
      return;
    }
    if (await isVerifiedAdminCaller(req.authUser)) {
      res.status(403).json({
        error: 'Administrator emails cannot place customer orders. Please sign out and use a separate customer email.',
      });
      return;
    }

    const parsed = checkoutCalculateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cart items.' });
      return;
    }

    try {
      const calculated = await computeAuthoritativeCheckout(
        parsed.data.items,
        req.authUser.idToken,
        parsed.data.paymentMethod,
      );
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

  app.post('/api/notifications/order-event', sensitiveLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.emailVerified) {
      res.status(403).json({ error: 'Verified email account is required.' });
      return;
    }
    if (!isValidRealEmail(req.authUser.email)) {
      res.status(403).json({ error: 'Temporary or invalid email accounts are not permitted.' });
      return;
    }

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
      to: z.string().trim().email().max(200),
      orderId: z.string().min(2).max(128).regex(ID_PATTERN),
      eventType: z.enum(['order_placed', 'payment_confirmed', 'status_updated', 'order_cancelled']),
      statusLabel: z.string().min(2).max(80),
      total: z.number().nonnegative(),
    });
    const parsed = mailSchema.safeParse(req.body);
    if (!parsed.success || !isValidRealEmail(parsed.data.to)) {
      res.status(400).json({ error: 'Invalid notification payload or disposable recipient email.' });
      return;
    }

    const isAdmin = await isVerifiedAdminCaller(req.authUser);
    const orderDoc = await fetchFirestoreDocument('orders', parsed.data.orderId, req.authUser.idToken).catch(() => null);
    if (!orderDoc) {
      res.status(404).json({ error: 'Referenced order record was not found.' });
      return;
    }
    if (!isAdmin && (orderDoc.userId !== req.authUser.uid || parsed.data.to.toLowerCase() !== req.authUser.email)) {
      res.status(403).json({ error: 'Not authorized to send notifications for this order.' });
      return;
    }
    if (isAdmin && orderDoc.sellerUid && orderDoc.sellerUid !== req.authUser.uid) {
      res.status(403).json({ error: 'Not authorized to send notifications for another admin’s order.' });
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
