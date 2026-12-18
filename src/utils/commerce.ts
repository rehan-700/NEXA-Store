import type { OnlineDiscountType, OrderStatus, ShippingSettings } from '../types/store';

export const ORDER_STATUS_SEQUENCE: OrderStatus[] = [
  'Order Placed',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Order Placed',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Refund Initiated',
  'Refunded',
];

export interface PricedLineItem {
  unitPrice: number;
  quantity: number;
}

export interface OnlineDiscountConfig {
  onlineDiscountType?: OnlineDiscountType;
  onlineDiscountValue?: number;
  onlineDiscountMax?: number;
}

export interface OrderTotalsBreakdown {
  subtotal: number;
  onlineDiscount: number;
  shipping: number;
  tax: number;
  total: number;
  freeShippingRemaining: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateOnlineDiscount(
  subtotal: number,
  paymentMethod: 'cod' | 'upi_qr' | string,
  config?: OnlineDiscountConfig,
): number {
  if (paymentMethod !== 'upi_qr' || subtotal <= 1 || !config) {
    return 0;
  }
  const type = config.onlineDiscountType || 'none';
  const rawValue = Number(config.onlineDiscountValue ?? 0);
  if (type === 'none' || !Number.isFinite(rawValue) || rawValue <= 0) {
    return 0;
  }

  let discount = 0;
  if (type === 'percent') {
    const pct = Math.max(0, Math.min(90, rawValue));
    discount = roundCurrency((subtotal * pct) / 100);
    const maxCap = Number(config.onlineDiscountMax ?? 0);
    if (Number.isFinite(maxCap) && maxCap > 0) {
      discount = Math.min(discount, roundCurrency(maxCap));
    }
  } else if (type === 'flat') {
    discount = roundCurrency(Math.max(0, rawValue));
  }

  const maxAllowed = Math.max(0, roundCurrency(subtotal - 1));
  return roundCurrency(Math.min(discount, maxAllowed));
}

export function formatOnlineDiscountLabel(config?: OnlineDiscountConfig): string {
  if (!config || !config.onlineDiscountType || config.onlineDiscountType === 'none') {
    return '';
  }
  const val = Number(config.onlineDiscountValue ?? 0);
  if (!Number.isFinite(val) || val <= 0) return '';
  if (config.onlineDiscountType === 'percent') {
    const pct = Math.min(90, Math.round(val * 100) / 100);
    const cap = Number(config.onlineDiscountMax ?? 0);
    return cap > 0 ? `${pct}% off (up to ₹${Math.round(cap)})` : `${pct}% extra off`;
  }
  return `₹${Math.round(val)} extra off`;
}

export function calculateOrderTotals(
  items: PricedLineItem[],
  shippingSettings: Pick<ShippingSettings, 'flatShippingFee' | 'freeShippingThreshold' | 'taxRatePercent'>,
  options?: {
    paymentMethod?: 'cod' | 'upi_qr' | string;
    onlineDiscountConfig?: OnlineDiscountConfig;
  },
): OrderTotalsBreakdown {
  const subtotal = roundCurrency(
    items.reduce((sum, item) => {
      const qty = Math.max(0, Math.floor(item.quantity));
      const price = Math.max(0, item.unitPrice);
      return sum + price * qty;
    }, 0),
  );

  if (subtotal <= 0) {
    return {
      subtotal: 0,
      onlineDiscount: 0,
      shipping: 0,
      tax: 0,
      total: 0,
      freeShippingRemaining: Math.max(0, shippingSettings.freeShippingThreshold),
    };
  }

  const threshold = Math.max(0, shippingSettings.freeShippingThreshold);
  const flatFee = Math.max(0, shippingSettings.flatShippingFee);
  const shipping = threshold > 0 && subtotal >= threshold ? 0 : roundCurrency(flatFee);
  const freeShippingRemaining = threshold > 0 ? roundCurrency(Math.max(0, threshold - subtotal)) : 0;

  const taxRate = Math.max(0, Math.min(100, shippingSettings.taxRatePercent));
  const tax = roundCurrency((subtotal * taxRate) / 100);
  const onlineDiscount = calculateOnlineDiscount(
    subtotal,
    options?.paymentMethod || 'cod',
    options?.onlineDiscountConfig,
  );
  const total = roundCurrency(Math.max(1, subtotal - onlineDiscount + shipping + tax));

  return {
    subtotal,
    onlineDiscount,
    shipping,
    tax,
    total,
    freeShippingRemaining,
  };
}

export function getDiscountPercentage(price: number, originalPrice?: number): number {
  if (!originalPrice || originalPrice <= price || price <= 0) {
    return 0;
  }
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  'Order Placed': ['Confirmed', 'Processing', 'Cancelled'],
  Confirmed: ['Processing', 'Shipped', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: ['Refund Initiated'],
  Cancelled: ['Refund Initiated'],
  'Refund Initiated': ['Refunded'],
  Refunded: [],
};

export function canTransitionOrderStatus(current: OrderStatus, next: OrderStatus): boolean {
  if (current === next) return true;
  return (ALLOWED_TRANSITIONS[current] || []).includes(next);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function sanitizeImageUrl(url: string | undefined | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (/^data:image\/(webp|png|jpeg|jpg|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizePaymentLinkUrl(url: string | undefined | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function parseUpiQrUri(
  rawText: string,
): { upiId?: string; accountName?: string; rawUri: string } | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const trimmed = rawText.trim();
  if (!/^upi:\/\/pay\?/i.test(trimmed)) return null;
  try {
    const queryStr = trimmed.slice(trimmed.indexOf('?') + 1);
    const params = new URLSearchParams(queryStr);
    const pa = (params.get('pa') || '').trim();
    const pn = (params.get('pn') || '').trim().slice(0, 120);
    const validUpi = /^[a-zA-Z0-9._\-]{2,}@[a-zA-Z0-9]{2,}$/.test(pa) ? pa : undefined;
    if (!validUpi) return null;
    return {
      upiId: validUpi,
      ...(pn ? { accountName: pn } : {}),
      rawUri: trimmed,
    };
  } catch {
    return null;
  }
}

export function buildUpiPaymentLinks(params: {
  upiId: string;
  accountName: string;
  amount: number;
  note?: string;
  transactionRef?: string;
}): {
  generic: string;
  gpay: string;
  phonepe: string;
  paytm: string;
  transactionRef: string;
} {
  const cleanUpi = params.upiId.trim();
  const cleanName = (params.accountName || 'NEXA Store').trim().slice(0, 80);
  const formattedAmt = Math.max(1, params.amount).toFixed(2);
  const rawTxRef =
    params.transactionRef ||
    `NXA${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const txRef = rawTxRef.replace(/[^A-Za-z0-9]/g, '').slice(0, 35) || `NXA${Date.now()}`;
  const queryParts = [
    `pa=${encodeURIComponent(cleanUpi)}`,
    `pn=${encodeURIComponent(cleanName)}`,
    `am=${encodeURIComponent(formattedAmt)}`,
    'cu=INR',
    `mam=${encodeURIComponent(formattedAmt)}`,
    'mode=02',
    `tr=${encodeURIComponent(txRef)}`,
  ];
  if (params.note?.trim()) {
    queryParts.push(`tn=${encodeURIComponent(params.note.trim().slice(0, 60))}`);
  }
  const qs = queryParts.join('&');
  return {
    generic: `upi://pay?${qs}`,
    gpay: `tez://upi/pay?${qs}`,
    phonepe: `phonepe://pay?${qs}`,
    paytm: `paytmmp://pay?${qs}`,
    transactionRef: txRef,
  };
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  let passed = 0;
  if (checks.minLength) passed += 1;
  if (checks.hasUpper && checks.hasLower) passed += 1;
  if (checks.hasNumber) passed += 1;
  if (checks.hasSpecial) passed += 1;

  if (password.length < 6) {
    passed = Math.min(passed, 1);
  }

  const score = Math.min(4, Math.max(0, passed)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthResult['label']> = {
    0: 'Very weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  return {
    score,
    label: labels[score],
    checks,
  };
}

export function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}
