import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderTotals,
  canTransitionOrderStatus,
  evaluatePasswordStrength,
  getDiscountPercentage,
  sanitizeImageUrl,
  slugify,
} from './commerce';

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
  assert.equal(result.shipping, 0);
  assert.equal(result.tax, 540);
  assert.equal(result.total, 3540);
  assert.equal(result.freeShippingRemaining, 0);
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
