import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  adminPaymentProfileSchema,
  categorySchema,
  checkoutCalculateSchema,
  customerAddressSchema,
  paymentReferenceSchema,
  productSchema,
  signUpSchema,
} from './src/utils/validation';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
const storageRulesText = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf-8');

test('Firestore rules enforce default deny safety net and Eight Pillars primitives', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /function isRealEmail\(email\)/);
  assert.match(rulesText, /function isValidIndianPinCode\(pin\)/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isAdmin\(\)/);
  assert.match(rulesText, /function isSuperAdmin\(\)/);
  assert.match(rulesText, /existsAfter\(\/databases\/\$\(database\)\/documents\/orders\//);
  assert.match(rulesText, /paymentStatus in \['cod_pending', 'pending_verification'\]/);
});

test('Firestore rules enforce Owner vs Operations Admin separation, merchant isolation, and block admin customer actions', () => {
  // 1. Users cannot assign admin roles or tamper emailVerified via hasOnly
  assert.match(rulesText, /isValidUserProfile\(data, uid\)/);
  assert.match(rulesText, /hasOnly\(\['uid', 'fullName', 'email', 'phone'/);
  // 2. Owner-only boundaries for admins, invites, storeSettings, and audit log reads
  assert.match(rulesText, /khanrehanmd\.123@gmail\.com/);
  assert.match(rulesText, /khanrehanmd\.780@gmail\.com/);
  assert.match(rulesText, /match \/admins\/\{uid\}[\s\S]*allow list: if isSuperAdmin\(\);/);
  assert.match(rulesText, /match \/adminInvites\/\{inviteId\}[\s\S]*allow list: if isSuperAdmin\(\);/);
  assert.match(rulesText, /match \/storeSettings\/\{settingId\}[\s\S]*isSuperAdmin\(\)/);
  assert.match(rulesText, /match \/adminAuditLogs\/\{logId\}[\s\S]*allow get, list: if isSuperAdmin\(\);/);
  // 3. Per-admin isolation for products, orders, and personal QR payment profiles (with CEL missing-key guards)
  assert.match(rulesText, /match \/categories\/\{categoryId\}[\s\S]*'createdByUid' in existing\(\) && existing\(\)\.createdByUid == request\.auth\.uid/);
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*existing\(\)\.isActive == true \|\|[\s\S]*'sellerUid' in existing\(\) && existing\(\)\.sellerUid == request\.auth\.uid/);
  assert.match(rulesText, /match \/products\/\{productId\}[\s\S]*'sellerUid' in resource\.data && resource\.data\.sellerUid == request\.auth\.uid/);
  assert.match(rulesText, /match \/orders\/\{orderId\}[\s\S]*'sellerUid' in existing\(\) && existing\(\)\.sellerUid == request\.auth\.uid/);
  assert.match(rulesText, /match \/orders\/\{orderId\}[\s\S]*'sellerUid' in resource\.data && resource\.data\.sellerUid == request\.auth\.uid/);
  assert.match(rulesText, /match \/orders\/\{orderId\}[\s\S]*existing\(\)\.sellerUid == 'legacy_store'/);
  assert.match(rulesText, /match \/orders\/\{orderId\}[\s\S]*\(!\('sellerUid' in existing\(\)\) \|\| incoming\(\)\.sellerUid == existing\(\)\.sellerUid\)/);
  assert.match(rulesText, /match \/adminPaymentProfiles\/\{adminUid\}[\s\S]*request\.auth\.uid == adminUid/);
  assert.match(rulesText, /match \/adminPaymentProfiles\/\{adminUid\}[\s\S]*allow list: if false;/);
  // 4. Admins cannot act as customers on carts, addresses, or orders
  assert.match(rulesText, /match \/carts\/\{uid\}[\s\S]*!isAdmin\(\)/);
  assert.match(rulesText, /match \/addresses\/\{addressId\}[\s\S]*!isAdmin\(\)/);
  assert.match(rulesText, /match \/orders\/\{orderId\}[\s\S]*allow create:[\s\S]*!isAdmin\(\)/);
  // 5. Orders lock paymentStatus and orderStatus on customer create (COD & UPI QR) and enforce paymentReference for UPI QR
  assert.match(rulesText, /incoming\(\)\.orderStatus == 'Order Placed'/);
  assert.match(rulesText, /incoming\(\)\.paymentMethod == 'cod' && incoming\(\)\.paymentStatus == 'cod_pending'/);
  assert.match(rulesText, /incoming\(\)\.paymentMethod == 'upi_qr' && incoming\(\)\.paymentStatus == 'pending_verification'/);
  assert.match(rulesText, /isValidPaymentReference\(data\.paymentReference\)/);
  // 6. Orders forbid customer updates to orderStatus/paymentStatus/total
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['cancellationRequested', 'cancellationReason', 'updatedAt'\]\)/);
  // 7. Audit logs are immutable
  assert.match(rulesText, /match \/adminAuditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('Storage rules enforce image contentType, 5MB cap, and admin/owner restrictions', () => {
  assert.match(storageRulesText, /request\.resource\.size <= 5 \* 1024 \* 1024/);
  assert.match(storageRulesText, /image\/\(jpeg\|jpg\|png\|webp\|avif\)/);
  assert.match(storageRulesText, /khanrehanmd\.780@gmail\.com/);
  assert.match(storageRulesText, /match \/products\/\{productId\}\/\{fileName\}/);
  assert.match(storageRulesText, /match \/users\/\{userId\}\/\{allUserFiles=\*\*\}/);
});

test('Zod validation schemas reject fake emails, fake addresses, fake payment references, and invalid UPI IDs', () => {
  const weakSignup = signUpSchema.safeParse({
    fullName: 'A',
    email: 'not-an-email',
    password: 'weak',
    confirmPassword: 'different',
    acceptedTerms: false,
  });
  assert.equal(weakSignup.success, false);

  const disposableSignup = signUpSchema.safeParse({
    fullName: 'Rohan Mehta',
    email: 'rohan@mailinator.com',
    password: 'StrongPassword1',
    confirmPassword: 'StrongPassword1',
    acceptedTerms: true,
  });
  assert.equal(disposableSignup.success, false);

  const badPin = customerAddressSchema.safeParse({
    fullName: 'Aarav Sharma',
    email: 'aarav.sharma@gmail.com',
    phone: '9811223344',
    addressLine1: '12 MG Road, Indiranagar',
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: 'ABC12',
  });
  assert.equal(badPin.success, false);

  const fakeAddressEmail = customerAddressSchema.safeParse({
    fullName: 'Aarav Sharma',
    email: 'aarav@example.com',
    phone: '9811223344',
    addressLine1: '12 MG Road, Indiranagar',
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560038',
  });
  assert.equal(fakeAddressEmail.success, false);

  const validAddress = customerAddressSchema.safeParse({
    fullName: 'Aarav Sharma',
    email: 'aarav.sharma@gmail.com',
    phone: '9811223344',
    addressLine1: 'Flat 402, Lotus Residency, 100 Feet Road',
    area: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560038',
  });
  assert.equal(validAddress.success, true);

  assert.equal(paymentReferenceSchema.safeParse('paid').success, false);
  assert.equal(paymentReferenceSchema.safeParse('000000000000').success, false);
  assert.equal(paymentReferenceSchema.safeParse('412398765432').success, true);

  const invalidUpiProfile = adminPaymentProfileSchema.safeParse({
    enabled: true,
    methodLabel: 'UPI',
    accountName: 'Store One',
    upiId: 'not-a-upi-id',
    qrCodeImage: '',
    instructions: 'Pay here',
  });
  assert.equal(invalidUpiProfile.success, false);

  const validUpiProfile = adminPaymentProfileSchema.safeParse({
    enabled: true,
    methodLabel: 'UPI / Paytm',
    accountName: 'Store One',
    upiId: 'storeone@paytm',
    qrCodeImage: '',
    paymentLink: 'https://rzp.io/i/storeone',
    onlineDiscountType: 'percent',
    onlineDiscountValue: 10,
    onlineDiscountMax: 200,
    instructions: 'Pay and submit UTR',
  });
  assert.equal(validUpiProfile.success, true);

  const excessiveDiscountProfile = adminPaymentProfileSchema.safeParse({
    enabled: true,
    methodLabel: 'UPI',
    accountName: 'Store One',
    upiId: 'storeone@paytm',
    qrCodeImage: '',
    onlineDiscountType: 'percent',
    onlineDiscountValue: 95,
    instructions: 'Pay here',
  });
  assert.equal(excessiveDiscountProfile.success, false);

  const httpPaymentLinkProfile = adminPaymentProfileSchema.safeParse({
    enabled: true,
    methodLabel: 'UPI',
    accountName: 'Store One',
    upiId: 'storeone@paytm',
    qrCodeImage: '',
    paymentLink: 'http://insecure.example/pay',
    instructions: 'Pay here',
  });
  assert.equal(httpPaymentLinkProfile.success, false);

  assert.match(rulesText, /function orderOnlineDiscount\(data\)/);
  assert.match(rulesText, /data\.paymentMethod == 'upi_qr' \|\| orderOnlineDiscount\(data\) == 0/);
  assert.match(rulesText, /data\.total >= \(data\.subtotal - orderOnlineDiscount\(data\) \+ data\.shipping \+ data\.tax - 0\.05\)/);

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
