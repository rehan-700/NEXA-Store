import 'dotenv/config';
import crypto from 'node:crypto';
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

function signOrderVerificationPayload(payload: { uid: string; total: number; orderId: string; paymentReference?: string }) {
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
