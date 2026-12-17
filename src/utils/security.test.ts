import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSafeErrorMessage,
  isDisposableOrFakeEmail,
  isPlausiblePhone,
  isPlausibleTextField,
  isValidIndianPinCode,
  isValidRealEmail,
  validatePaymentReference,
} from './security';

test('Email security rejects disposable, burner, reserved, and malformed emails', () => {
  const blocked = [
    'user@mailinator.com',
    'alias@sub.mailinator.com',
    'anon@yopmail.com',
    'quick@10minutemail.com',
    'burn@guerrillamail.com',
    'temp@temp-mail.org',
    'throw@getnada.com',
    'fake@maildrop.cc',
    'test@example.com',
    'nobody@fake.com',
    'dev@company.test',
    'admin@internal.local',
    'spammer@tempmailbox123.com',
    '..bad@gmail.com',
    'not-an-email',
  ];

  for (const addr of blocked) {
    assert.equal(isValidRealEmail(addr), false, `Expected email to be rejected: ${addr}`);
  }

  assert.equal(isDisposableOrFakeEmail('user@yopmail.fr'), true);

  const allowed = [
    'khanrehanmd.123@gmail.com',
    'khanrehanmd.780@gmail.com',
    'priya.sharma@outlook.com',
    'support@nexastore.in',
  ];

  for (const addr of allowed) {
    assert.equal(isValidRealEmail(addr), true, `Expected email to be accepted: ${addr}`);
  }
});

test('Address, phone, and Indian PIN code validators reject fake and placeholder inputs', () => {
  assert.equal(isPlausiblePhone('0000000000'), false);
  assert.equal(isPlausiblePhone('9999999999'), false);
  assert.equal(isPlausiblePhone('1234567890'), false);
  assert.equal(isPlausiblePhone('9876543210'), false);
  assert.equal(isPlausiblePhone('5123456789'), false);
  assert.equal(isPlausiblePhone('9811223344'), true);
  assert.equal(isPlausiblePhone('+91 9811223344'), true);

  assert.equal(isValidIndianPinCode('000000'), false);
  assert.equal(isValidIndianPinCode('111111'), false);
  assert.equal(isValidIndianPinCode('123456'), false);
  assert.equal(isValidIndianPinCode('900001'), false);
  assert.equal(isValidIndianPinCode('ABC123'), false);
  assert.equal(isValidIndianPinCode('560038'), true);
  assert.equal(isValidIndianPinCode('110001'), true);

  assert.equal(isPlausibleTextField('test', { minLength: 2 }), false);
  assert.equal(isPlausibleTextField('fake address', { minLength: 8 }), true);
  assert.equal(isPlausibleTextField('asdf', { minLength: 2 }), false);
  assert.equal(isPlausibleTextField('aaaaaaaaaa', { minLength: 8 }), false);
  assert.equal(isPlausibleTextField('1234567890', { minLength: 8, requireLetter: true }), false);
  assert.equal(isPlausibleTextField('Flat 402, Lotus Residency, MG Road', { minLength: 8 }), true);
});

test('Payment UTR reference validation rejects dummy and fake confirmation values', () => {
  const invalidRefs = [
    '',
    '1234',
    'paid',
    'done123456',
    'test12345678',
    'fake99887766',
    '000000000000',
    '123456789012',
    'UTR_WITHOUT_DIGITS',
    'BAD REF WITH SPACES 123456',
  ];

  for (const ref of invalidRefs) {
    const res = validatePaymentReference(ref);
    assert.equal(res.valid, false, `Expected payment reference to be rejected: ${ref}`);
  }

  const validRefs = ['412398765432', 'UPI202612170091', 'HDFC-20261217-884920'];
  for (const ref of validRefs) {
    const res = validatePaymentReference(ref);
    assert.equal(res.valid, true, `Expected payment reference to be valid: ${ref}`);
  }
});

test('getSafeErrorMessage strips internal Firestore authInfo and path JSON from user-facing messages', () => {
  const rawFirestoreJson = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    authInfo: {
      userId: 'uid_secret_123',
      email: 'private.user@gmail.com',
      emailVerified: true,
    },
    operationType: 'list',
    path: 'admins',
  });

  const safe = getSafeErrorMessage(new Error(rawFirestoreJson));
  assert.equal(safe.includes('uid_secret_123'), false);
  assert.equal(safe.includes('private.user@gmail.com'), false);
  assert.equal(safe.includes('authInfo'), false);
  assert.match(safe, /permission/i);

  const safePlain = getSafeErrorMessage(new Error('FirebaseError: Missing or insufficient permissions.'));
  assert.equal(safePlain.includes('FirebaseError'), false);

  const normalErr = getSafeErrorMessage(new Error('Enter a valid delivery PIN code.'));
  assert.equal(normalErr, 'Enter a valid delivery PIN code.');
});
