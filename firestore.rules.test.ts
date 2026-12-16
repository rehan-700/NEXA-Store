import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  categorySchema,
  checkoutCalculateSchema,
  customerAddressSchema,
  productSchema,
  signUpSchema,
} from './src/utils/validation';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
const storageRulesText = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf-8');

test('Firestore rules enforce default deny safety net and Eight Pillars primitives', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isAdmin\(\)/);
  assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/orders\//);
});

test('Firestore rules enforce Dirty Dozen security boundaries', () => {
  // 1. Users cannot assign admin roles via hasOnly
  assert.match(rulesText, /isValidUserProfile\(data, uid\)/);
  assert.match(rulesText, /hasOnly\(\['uid', 'fullName', 'email', 'phone'/);
  // 2. Both designated owner emails and email-based adminInvites are guarded by email_verified & isAdmin()
  assert.match(rulesText, /khanrehanmd\.123@gmail\.com/);
  assert.match(rulesText, /khanrehanmd\.780@gmail\.com/);
  assert.match(rulesText, /match \/adminInvites\/\{inviteId\}[\s\S]*isAdmin\(\)/);
  // 3. Orders lock paymentStatus and orderStatus on customer create (COD & UPI QR)
  assert.match(rulesText, /incoming\(\)\.orderStatus == 'Order Placed'/);
  assert.match(rulesText, /incoming\(\)\.paymentMethod == 'cod' && incoming\(\)\.paymentStatus == 'cod_pending'/);
  assert.match(rulesText, /incoming\(\)\.paymentMethod == 'upi_qr' && incoming\(\)\.paymentStatus == 'pending_verification'/);
  // 4. Orders forbid customer updates to orderStatus/paymentStatus/total
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['cancellationRequested', 'cancellationReason', 'updatedAt'\]\)/);
  // 5. Audit logs are immutable
  assert.match(rulesText, /match \/adminAuditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  // 6. Unpublished products hidden from public
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*existing\(\)\.isActive == true \|\| isAdmin\(\)/);
});

test('Storage rules enforce image contentType, 5MB cap, and admin/owner restrictions', () => {
  assert.match(storageRulesText, /request\.resource\.size <= 5 \* 1024 \* 1024/);
  assert.match(storageRulesText, /image\/\(jpeg\|jpg\|png\|webp\|avif\)/);
  assert.match(storageRulesText, /khanrehanmd\.780@gmail\.com/);
  assert.match(storageRulesText, /match \/products\/\{productId\}\/\{fileName\}/);
  assert.match(storageRulesText, /match \/users\/\{userId\}\/\{allUserFiles=\*\*\}/);
});

test('Zod validation schemas reject invalid Dirty Dozen client payloads', () => {
  const weakSignup = signUpSchema.safeParse({
    fullName: 'A',
    email: 'not-an-email',
    password: 'weak',
    confirmPassword: 'different',
    acceptedTerms: false,
  });
  assert.equal(weakSignup.success, false);

  const badPin = customerAddressSchema.safeParse({
    fullName: 'Aarav Sharma',
    email: 'aarav@example.com',
    phone: '9876543210',
    addressLine1: '12 MG Road',
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: 'ABC12',
  });
  assert.equal(badPin.success, false);

  const negativeStock = productSchema.safeParse({
    name: 'Test Item',
    slug: 'test-item',
    description: 'Valid description text',
    price: 1999,
    categoryId: 'cat_1',
    images: [],
    stock: -5,
    isActive: true,
    isFeatured: false,
  });
  assert.equal(negativeStock.success, false);

  const badCategorySlug = categorySchema.safeParse({
    name: 'Audio',
    slug: 'INVALID SLUG!',
    isActive: true,
  });
  assert.equal(badCategorySlug.success, false);

  const badCheckout = checkoutCalculateSchema.safeParse({
    items: [{ productId: '../etc/passwd', quantity: 1 }],
  });
  assert.equal(badCheckout.success, false);
});
