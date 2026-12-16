# NEXA Store

Full-stack e-commerce storefront and private administration console built with React, TypeScript, Tailwind CSS, Express, Firebase Authentication, Cloud Firestore, Firebase Storage, and Razorpay.

## Project Structure

- `server.ts` — Express server mounting Vite middleware in development, static production assets in `dist/`, rate-limited API routes (`/api/checkout/calculate`, `/api/payments/razorpay/*`, `/api/admin/bootstrap-verify`, `/api/notifications/order-event`).
- `firebase-blueprint.json` — Declarative entity schemas and collection topology.
- `firestore.rules` & `storage.rules` — Hardened zero-trust security rules for Firestore and Firebase Storage.
- `src/lib/firebase.ts` — Firebase client SDK initialization targeting the provisioned named Firestore database.
- `src/lib/storeService.ts` — Firestore queries, atomic `writeBatch` order + stock updates, client-side WebP compression, and Storage uploads.
- `src/utils/commerce.ts` & `src/utils/validation.ts` — Pure pricing/tax/shipping calculations, status transitions, password strength checks, and Zod validation schemas.
- `src/pages/` — Storefront (`HomePage`, `ShopPage`, `ProductDetailsPage`, `CartPage`, `CheckoutPage`, `OrderConfirmationPage`, `OrderTrackingPage`, `AccountPage`, `AuthPage`, `AdminPage`, `PolicyPage`, `ContactPage`, `FaqPage`, `NotFoundPage`).
- `src/components/admin/` — Private Admin Dashboard modules (`AdminGate`, `AdminOverview`, `AdminProducts`, `AdminCategories`, `AdminOrders`, `AdminCustomersAndLogs`, `AdminSettingsAndProfile`).

## Firebase Setup & Authentication Providers

1. Firebase configuration is stored in `firebase-applet-config.json` (including `firestoreDatabaseId`).
2. **Authentication Providers** (Firebase Console -> Authentication -> Sign-in method):
   - **Email/Password**: Enable **Email/Password** so customers and the store owner can register, sign in, verify emails, and reset passwords.
   - **Google**: Optional Google popup sign-in is wired via `GoogleAuthProvider`.
   - **Email Enumeration Protection**: Enable under Authentication -> Settings -> User actions -> Email enumeration protection.

## Firestore & Storage Security Rules

- Firestore rules (`firestore.rules`) enforce default-deny, verified-email gates (`email_verified == true`), PII isolation on `users`, `addresses`, and `orders`, strict `affectedKeys()` allowlists, immutable `adminAuditLogs`, and atomic batch-bound stock decrements via `existsAfter`/`getAfter`.
- Storage rules (`storage.rules`) enforce `<= 5MB` image uploads (`jpeg`, `jpg`, `png`, `webp`, `avif`), admin-only product/category/banner uploads, and owner-isolated user paths.
- Before sharing broadly or upgrading to a user-owned Firebase project, review and deploy `storage.rules` via Firebase CLI (`firebase deploy --only storage`).

## Admin Owner Bootstrap Instructions

No public registration can create an administrator:
1. Configure optional server environment variables:
   - `OWNER_EMAIL` (defaults to the store owner email configured at setup)
   - `ADMIN_BOOTSTRAP_SECRET` (recommended secret passphrase for initial owner claim)
2. Sign up or sign in at `/auth` using the designated owner email and verify the email address.
3. Navigate to `/admin`, enter `ADMIN_BOOTSTRAP_SECRET` (if configured), and click **Verify Store Owner Access**.
4. The server verifies the Firebase ID token and owner secret via `/api/admin/bootstrap-verify`, and Firestore rules permit creating `admins/{uid}` with `role: "owner"` strictly for the verified owner email.
5. Once inside `/admin`, you can add products manually or use **Initialize Starter Catalog** in the Overview tab.

## Razorpay Setup (India)

Online payments stay disabled on `/checkout` until all three server-side secrets are configured:
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

Configure your Razorpay Dashboard webhook endpoint to `https://<your-domain>/api/payments/razorpay/webhook` subscribing to `payment.captured` and `refund.processed`.

## Email Service Setup (SMTP)

Transactional order emails (`order_placed`, `payment_confirmed`, `status_updated`, `order_cancelled`) use Nodemailer when all five server environment variables are configured:
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `EMAIL_FROM`

If unconfigured, the application never simulates sent emails and clearly reports that SMTP configuration is pending.

## Running Tests & Deployment

- Run unit and security specification tests: `npx --yes tsx --test src/utils/commerce.test.ts firestore.rules.test.ts`
- Build production bundle: `npm run build`
- Start production server: `npm start`

## Production Security Checklist

- [ ] Enable Email/Password and Email Enumeration Protection in Firebase Authentication.
- [ ] Set `OWNER_EMAIL` and `ADMIN_BOOTSTRAP_SECRET` in server Secrets before claiming `/admin`.
- [ ] Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` before enabling online checkout.
- [ ] Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` for order emails.
- [ ] Deploy `storage.rules` and verify `firestore.rules` in Firebase Console.
- [ ] Confirm HTTPS-only serving and review Store Policies in `/admin` -> Store Settings.
