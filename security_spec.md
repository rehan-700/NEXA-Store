# NEXA Store Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Zero Public PII**: Customer `users`, `addresses`, `orders`, `newsletterSubscribers`, and `contactMessages` must never be readable by unauthenticated callers or other non-admin users.
2. **Trusted Admin Isolation**: No customer can create, escalate, or modify `admins/{uid}` documents or inject `role`/`isAdmin` fields on `users/{uid}`. Only the verified store owner (`email == 'khanrehanmd.123@gmail.com' && email_verified == true`) or an existing `owner` admin may bootstrap/manage `admins`.
3. **Active Catalog Integrity**: Public visitors can only read `products` and `categories` where `isActive == true`. Unpublished or archived items are invisible to non-admins.
4. **Order & Payment Integrity**: Customers cannot create orders with `paymentStatus: 'paid'` or `orderStatus != 'Order Placed'`, cannot update `orderStatus`, `paymentStatus`, `total`, or `itemsSnapshot` after creation, and cannot read or list another user's orders.
5. **Stock Protection**: Arbitrary client writes to `products/{productId}` are forbidden. Only admins can edit product details, or a verified customer can decrement `stock` strictly within an atomic `writeBatch` that simultaneously creates a valid `orders/{lastOrderId}` owned by `request.auth.uid` at `request.time`.
6. **Immutable Audit Trail**: `adminAuditLogs` are append-only for admins (`update` and `delete` permanently denied).
7. **Temporal & ID Hardening**: Document IDs must match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), and all `createdAt`/`updatedAt`/`timestamp` fields must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Privilege Escalation via User Profile Shadow Field**: Customer creates `users/{uid}` with `{ uid, fullName: "Attacker", email: "a@b.com", role: "admin", isAdmin: true, createdAt, updatedAt }` -> **MUST DENY**.
2. **Self-Promotion in Admins Collection**: Non-owner customer writes `admins/{uid}` with `{ uid, email: "attacker@b.com", fullName: "Attacker", role: "owner", createdAt, updatedAt }` -> **MUST DENY**.
3. **Unverified Email Spoof**: User with `email: "khanrehanmd.123@gmail.com"` and `email_verified: false` attempts admin read/write -> **MUST DENY**.
4. **IDOR Order Read**: Authenticated customer `userA` attempts `get` or `list` on `orders` owned by `userB` -> **MUST DENY**.
5. **Pre-Paid Order Forgery**: Authenticated verified customer attempts `create` on `orders/{id}` with `paymentStatus: "paid"` or `orderStatus: "Delivered"` -> **MUST DENY**.
6. **Customer Order Status Tampering**: Customer attempts `update` on their own `orders/{id}` to change `orderStatus: "Confirmed"` or `total: 0` -> **MUST DENY**.
7. **Unpublished Product Exposure**: Public/customer attempts `get` on `products/{id}` where `isActive: false` -> **MUST DENY**.
8. **Arbitrary Stock Manipulation**: Customer attempts `update` on `products/{id}` (`{ stock: 0 }`) without a simultaneous atomic order creation (`lastOrderId`) -> **MUST DENY**.
9. **Path ID Poisoning**: Attacker attempts `create` on `addresses/{1500_char_id}` -> **MUST DENY**.
10. **Blanket User List Scraping**: Non-admin user attempts `list` on `users` or `newsletterSubscribers` -> **MUST DENY**.
11. **Timestamp Forgery**: Client attempts `create` on `orders/{id}` with backdated `createdAt` instead of `request.time` -> **MUST DENY**.
12. **Audit Log Tampering**: Even an admin attempts `update` or `delete` on `adminAuditLogs/{logId}` -> **MUST DENY**.
