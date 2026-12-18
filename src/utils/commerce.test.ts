import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPaymentLinks,
  calculateOnlineDiscount,
  calculateOrderTotals,
  canTransitionOrderStatus,
  evaluatePasswordStrength,
  formatOnlineDiscountLabel,
  getDiscountPercentage,
  parseUpiQrUri,
  sanitizeImageUrl,
  sanitizePaymentLinkUrl,
  slugify,
} from './commerce';
import { validateDeliveryFields } from './validation';

test('calculateOrderTotals calculates subtotal, shipping below threshold, tax, and total accurately', () => {
  const result = calculateOrderTotals(
    [
      { unitPrice: 1000, quantity: 2 },
      { unitPrice: 499.5, quantity: 1 },
    ],
    {
      flatShippingFee: 99,
      freeShippingThreshold: 2999,
      taxRatePercent: 18,
    },
  );

  assert.equal(result.subtotal, 2499.5);
  assert.equal(result.onlineDiscount, 0);
  assert.equal(result.shipping, 99);
  assert.equal(result.tax, 449.91);
  assert.equal(result.total, 3048.41);
  assert.equal(result.freeShippingRemaining, 499.5);
});

test('calculateOrderTotals applies free shipping when threshold is reached', () => {
  const result = calculateOrderTotals(
    [{ unitPrice: 3000, quantity: 1 }],
    {
      flatShippingFee: 149,
      freeShippingThreshold: 2999,
      taxRatePercent: 18,
    },
  );

  assert.equal(result.subtotal, 3000);
  assert.equal(result.onlineDiscount, 0);
  assert.equal(result.shipping, 0);
  assert.equal(result.tax, 540);
  assert.equal(result.total, 3540);
  assert.equal(result.freeShippingRemaining, 0);
});

test('calculateOnlineDiscount applies percent or flat discount ONLY to upi_qr and never to COD', () => {
  const pctConfig = { onlineDiscountType: 'percent' as const, onlineDiscountValue: 10, onlineDiscountMax: 150 };
  assert.equal(calculateOnlineDiscount(1000, 'cod', pctConfig), 0);
  assert.equal(calculateOnlineDiscount(1000, 'upi_qr', pctConfig), 100);
  assert.equal(calculateOnlineDiscount(5000, 'upi_qr', pctConfig), 150);

  const flatConfig = { onlineDiscountType: 'flat' as const, onlineDiscountValue: 75 };
  assert.equal(calculateOnlineDiscount(500, 'cod', flatConfig), 0);
  assert.equal(calculateOnlineDiscount(500, 'upi_qr', flatConfig), 75);
  // Clamps so subtotal never becomes 0 or negative
  assert.equal(calculateOnlineDiscount(50, 'upi_qr', flatConfig), 49);

  const totalsOnline = calculateOrderTotals(
    [{ unitPrice: 1000, quantity: 1 }],
    { flatShippingFee: 99, freeShippingThreshold: 2999, taxRatePercent: 18 },
    { paymentMethod: 'upi_qr', onlineDiscountConfig: pctConfig },
  );
  assert.equal(totalsOnline.onlineDiscount, 100);
  assert.equal(totalsOnline.total, 1179);

  assert.equal(formatOnlineDiscountLabel(pctConfig), '10% off (up to ₹150)');
  assert.equal(formatOnlineDiscountLabel(flatConfig), '₹75 extra off');
});

test('parseUpiQrUri and buildUpiPaymentLinks handle single-phone UPI payloads safely', () => {
  const parsed = parseUpiQrUri('upi://pay?pa=merchant@paytm&pn=NEXA%20Store&cu=INR');
  assert.deepEqual(parsed, {
    upiId: 'merchant@paytm',
    accountName: 'NEXA Store',
    rawUri: 'upi://pay?pa=merchant@paytm&pn=NEXA%20Store&cu=INR',
  });
  assert.equal(parseUpiQrUri('https://evil.example/pay'), null);
  assert.equal(parseUpiQrUri('upi://pay?pa=invalid'), null);

  const links = buildUpiPaymentLinks({
    upiId: 'merchant@paytm',
    accountName: 'NEXA Store',
    amount: 950,
    note: 'Order 1',
    transactionRef: 'NXATEST12345',
  });
  assert.match(links.generic, /^upi:\/\/pay\?pa=merchant%40paytm&pn=NEXA%20Store&am=950\.00&cu=INR&mam=950\.00&mode=02&tr=NXATEST12345/);
  assert.match(links.gpay, /^tez:\/\/upi\/pay\?.*mam=950\.00/);
  assert.match(links.phonepe, /^phonepe:\/\/pay\?.*mam=950\.00/);
  assert.match(links.paytm, /^paytmmp:\/\/pay\?.*mam=950\.00/);
  assert.equal(links.transactionRef, 'NXATEST12345');

  assert.equal(sanitizePaymentLinkUrl('https://rzp.io/i/abc123'), 'https://rzp.io/i/abc123');
  assert.equal(sanitizePaymentLinkUrl('http://insecure.example/pay'), '');
  assert.equal(sanitizePaymentLinkUrl('javascript:alert(1)'), '');
});

test('validateDeliveryFields blocks incomplete delivery info before UPI redirect', () => {
  const emptyRes = validateDeliveryFields({
    fullName: '',
    email: 'buyer@gmail.com',
    phone: '',
    addressLine1: '',
    area: '',
    city: '',
    state: '',
    pinCode: '',
  });
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.firstErrorField, 'fullName');
  assert.ok(emptyRes.fieldErrors.phone);
  assert.ok(emptyRes.fieldErrors.pinCode);

  const validRes = validateDeliveryFields({
    fullName: 'Aarav Sharma',
    email: 'aarav.sharma@gmail.com',
    phone: '+91 98451 27364',
    addressLine1: 'Flat 402, Green Park Residency, MG Road',
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560038',
  });
  assert.equal(validRes.valid, true, JSON.stringify(validRes.fieldErrors));
  assert.deepEqual(validRes.fieldErrors, {});
});

test('getDiscountPercentage computes valid integer percentage or zero', () => {
  assert.equal(getDiscountPercentage(750, 1000), 25);
  assert.equal(getDiscountPercentage(1000, 1000), 0);
  assert.equal(getDiscountPercentage(1200, 1000), 0);
  assert.equal(getDiscountPercentage(500, undefined), 0);
});

test('canTransitionOrderStatus enforces valid fulfillment lifecycle transitions', () => {
  assert.equal(canTransitionOrderStatus('Order Placed', 'Confirmed'), true);
  assert.equal(canTransitionOrderStatus('Shipped', 'Out for Delivery'), true);
  assert.equal(canTransitionOrderStatus('Delivered', 'Refund Initiated'), true);
  assert.equal(canTransitionOrderStatus('Refunded', 'Order Placed'), false);
  assert.equal(canTransitionOrderStatus('Delivered', 'Cancelled'), false);
});

test('evaluatePasswordStrength scores weak and strong passwords properly', () => {
  assert.equal(evaluatePasswordStrength('abc').score <= 1, true);
  const strong = evaluatePasswordStrength('NexaStore#2026');
  assert.equal(strong.score, 4);
  assert.equal(strong.checks.minLength, true);
  assert.equal(strong.checks.hasUpper, true);
  assert.equal(strong.checks.hasNumber, true);
  assert.equal(strong.checks.hasSpecial, true);
});

test('sanitizeImageUrl blocks javascript: and non-raster data: URIs while permitting raster data URLs, local assets, and https', () => {
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeImageUrl('data:text/html,<script>'), '');
  assert.equal(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
  assert.equal(sanitizeImageUrl('data:image/webp;base64,UklGRh4='), 'data:image/webp;base64,UklGRh4=');
  assert.equal(sanitizeImageUrl('/src/assets/images/hero.jpg'), '/src/assets/images/hero.jpg');
  assert.equal(sanitizeImageUrl('/assets/store/qr.png'), '/assets/store/qr.png');
  assert.equal(sanitizeImageUrl('https://firebasestorage.googleapis.com/item.jpg'), 'https://firebasestorage.googleapis.com/item.jpg');
});

test('slugify produces URL-safe lowercase slugs', () => {
  assert.equal(slugify('NEXA Studio Headphones (Gen 2)'), 'nexa-studio-headphones-gen-2');
});
