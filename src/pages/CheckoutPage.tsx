import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  QrCode,
  Smartphone,
  Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  computeAuthoritativeOrderFromFirestore,
  fetchAdminPaymentProfile,
  fetchCustomerAddresses,
  getAuthHeader,
  placeVerifiedOrderInFirestore,
  safeFetchJson,
  saveCustomerAddress,
} from '../lib/storeService';
import { calculateOrderTotals, formatCurrencyINR, sanitizeImageUrl } from '../utils/commerce';
import { getSafeErrorMessage } from '../utils/security';
import { customerAddressSchema, paymentReferenceSchema } from '../utils/validation';
import type {
  AdminPaymentProfile,
  CustomerDetails,
  OrderItemSnapshot,
  PaymentMethod,
  SavedAddress,
} from '../types/store';

export function CheckoutPage() {
  const { user, profile, authReady, sendVerification, refreshUserSession } = useAuth();
  const { cart, products, settings, clearCart, refreshCatalog, notify } = useStore();
  const navigate = useNavigate();

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(true);

  const [form, setForm] = useState<CustomerDetails>({
    fullName: '',
    email: '',
    phone: '',
    addressLine1: '',
    apartment: '',
    area: '',
    city: '',
    state: '',
    pinCode: '',
    instructions: '',
  });

  const firstCartProduct = products.find((p) => p.productId === cart[0]?.productId);
  const cartSellerUid = (cart[0]?.sellerUid || firstCartProduct?.sellerUid || '').trim();
  const cartSellerName = (cart[0]?.sellerName || firstCartProduct?.sellerName || '').trim();

  const [sellerPaymentProfile, setSellerPaymentProfile] = useState<AdminPaymentProfile | null>(null);
  const [loadingSellerQr, setLoadingSellerQr] = useState(false);

  const qrImageUrl = sanitizeImageUrl(sellerPaymentProfile?.qrCodeImage);
  const upiId = (sellerPaymentProfile?.upiId || '').trim();
  const onlineQrConfigured = Boolean(sellerPaymentProfile?.enabled && (qrImageUrl || upiId));
  const onlineMethodLabel =
    (sellerPaymentProfile?.methodLabel || '').trim() || 'Online Payment (UPI / QR Code)';

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentReference, setPaymentReference] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrImgError, setQrImgError] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = `Checkout — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    setQrImgError(false);
  }, [qrImageUrl]);

  useEffect(() => {
    let cancelled = false;
    if (!cartSellerUid) {
      setSellerPaymentProfile(null);
      setLoadingSellerQr(false);
      return;
    }
    setLoadingSellerQr(true);
    fetchAdminPaymentProfile(cartSellerUid)
      .then((res) => {
        if (!cancelled) setSellerPaymentProfile(res);
      })
      .catch(() => {
        if (!cancelled) setSellerPaymentProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSellerQr(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cartSellerUid]);

  useEffect(() => {
    if (onlineQrConfigured && !settings.shippingSettings.codEnabled) {
      setPaymentMethod('upi_qr');
    } else if (!onlineQrConfigured && settings.shippingSettings.codEnabled) {
      setPaymentMethod('cod');
    } else if (onlineQrConfigured) {
      setPaymentMethod('upi_qr');
    }
  }, [onlineQrConfigured, settings.shippingSettings.codEnabled]);

  useEffect(() => {
    if (!authReady || !user) return;
    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || profile?.fullName || user.displayName || '',
      email: prev.email || user.email || '',
      phone: prev.phone || profile?.phone || '',
    }));

    fetchCustomerAddresses(user.uid)
      .then((list) => {
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) {
          setSelectedAddressId(def.addressId);
          setForm({
            fullName: def.fullName,
            email: def.email,
            phone: def.phone,
            addressLine1: def.addressLine1,
            apartment: def.apartment || '',
            area: def.area,
            city: def.city,
            state: def.state,
            pinCode: def.pinCode,
            instructions: def.instructions || '',
          });
        }
      })
      .catch(() => {
        // Ignore address fetch failure silently
      });
  }, [authReady, user, profile]);

  const handleSelectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    if (addrId === 'new') {
      setForm({
        fullName: profile?.fullName || user?.displayName || '',
        email: user?.email || '',
        phone: profile?.phone || '',
        addressLine1: '',
        apartment: '',
        area: '',
        city: '',
        state: '',
        pinCode: '',
        instructions: '',
      });
      return;
    }
    const found = savedAddresses.find((a) => a.addressId === addrId);
    if (found) {
      setForm({
        fullName: found.fullName,
        email: found.email,
        phone: found.phone,
        addressLine1: found.addressLine1,
        apartment: found.apartment || '',
        area: found.area,
        city: found.city,
        state: found.state,
        pinCode: found.pinCode,
        instructions: found.instructions || '',
      });
    }
  };

  if (!authReady) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-zinc-500">
        Loading checkout...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 space-y-4">
          <Lock className="w-8 h-8 text-zinc-700 mx-auto" />
          <h1 className="font-display text-xl font-semibold text-zinc-900">
            Sign in to continue checkout
          </h1>
          <p className="text-sm text-zinc-600">
            Authentication is required to verify pricing, protect your order history, and track fulfillment.
          </p>
          <Link
            to="/auth"
            state={{ from: '/checkout' }}
            className="inline-block w-full py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
          >
            Sign In / Create Account
          </Link>
        </div>
      </main>
    );
  }

  if (!user.emailVerified) {
    return (
      <main className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 space-y-4">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
          <h1 className="font-display text-xl font-semibold text-zinc-900">
            Email verification required
          </h1>
          <p className="text-sm text-zinc-600">
            Please verify <span className="font-medium text-zinc-900">{user.email}</span> before placing an order.
          </p>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={() => void refreshUserSession()}
              className="w-full py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
            >
              Check Verification Status
            </button>
            <button
              type="button"
              onClick={async () => {
                await sendVerification();
                notify('info', 'Verification email sent.');
              }}
              className="w-full py-2.5 px-4 text-sm font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (cart.length === 0) {
    return (
      <main className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 space-y-4">
          <h1 className="font-display text-xl font-semibold text-zinc-900">Your cart is empty</h1>
          <p className="text-sm text-zinc-600">Add items from the catalog before checking out.</p>
          <Link
            to="/shop"
            className="inline-block px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
          >
            Browse Catalog
          </Link>
        </div>
      </main>
    );
  }

  const estimate = calculateOrderTotals(
    cart.map((c) => ({ unitPrice: c.price, quantity: c.quantity })),
    settings.shippingSettings,
  );

  const upiDeepLink = upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
        sellerPaymentProfile?.accountName || cartSellerName || settings.storeName || 'NEXA Store',
      )}&am=${estimate.total.toFixed(2)}&cu=INR`
    : '';

  const handleCopyUpi = async () => {
    if (!upiId) return;
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      notify('success', 'UPI ID copied.');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      notify('error', 'Unable to copy automatically. Please copy the UPI ID manually.');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError('');

    const parsedAddr = customerAddressSchema.safeParse(form);
    if (!parsedAddr.success) {
      setFieldError(parsedAddr.error.issues[0]?.message || 'Please complete all required delivery fields.');
      return;
    }

    if (paymentMethod === 'cod' && !settings.shippingSettings.codEnabled) {
      setFieldError('Cash on Delivery is currently disabled.');
      return;
    }

    if (paymentMethod === 'upi_qr' && !onlineQrConfigured) {
      setFieldError('Online payment is not configured yet. Please choose Cash on Delivery.');
      return;
    }

    const trimmedRef = paymentReference.trim();
    if (paymentMethod === 'upi_qr') {
      const parsedRef = paymentReferenceSchema.safeParse(trimmedRef);
      if (!parsedRef.success) {
        setFieldError(
          parsedRef.error.issues[0]?.message ||
            'Enter a valid 10–64 character UPI UTR or bank transaction ID.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(await getAuthHeader()),
      };

      const itemPayload = cart.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        selectedVariations: item.selectedVariations,
      }));

      // Step 1: Try Express API calculation first; fall back cleanly to authoritative Firestore calculation on static hosts (Netlify, etc.)
      const apiCalc = await safeFetchJson<{
        orderId: string;
        sellerUid: string;
        sellerEmail: string;
        sellerName?: string;
        itemsSnapshot: OrderItemSnapshot[];
        subtotal: number;
        shipping: number;
        tax: number;
        total: number;
        serverVerificationToken: string;
      }>('/api/checkout/calculate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: itemPayload }),
      });

      const resolvedOrder =
        apiCalc || (await computeAuthoritativeOrderFromFirestore(itemPayload));

      if (saveAddressToAccount && selectedAddressId === 'new') {
        await saveCustomerAddress(user.uid, { ...parsedAddr.data, label: 'Delivery' });
      }

      await placeVerifiedOrderInFirestore({
        orderId: resolvedOrder.orderId,
        userId: user.uid,
        sellerUid: resolvedOrder.sellerUid,
        sellerEmail: resolvedOrder.sellerEmail,
        sellerName: resolvedOrder.sellerName,
        customerDetails: parsedAddr.data,
        itemsSnapshot: resolvedOrder.itemsSnapshot,
        subtotal: resolvedOrder.subtotal,
        shipping: resolvedOrder.shipping,
        tax: resolvedOrder.tax,
        total: resolvedOrder.total,
        paymentMethod,
        paymentStatus: paymentMethod === 'cod' ? 'cod_pending' : 'pending_verification',
        paymentMethodLabel: paymentMethod === 'cod' ? 'Cash on Delivery' : onlineMethodLabel,
        paymentReference: paymentMethod === 'upi_qr' ? trimmedRef : undefined,
        serverVerificationToken: apiCalc?.serverVerificationToken,
        estimatedDelivery: settings.shippingSettings.estimatedDeliveryText || undefined,
      });

      // Non-blocking notification when backend server is active
      void safeFetchJson('/api/notifications/order-event', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: parsedAddr.data.email,
          orderId: resolvedOrder.orderId,
          eventType: 'order_placed',
          statusLabel: 'Order Placed',
          total: resolvedOrder.total,
        }),
      }).catch(() => null);

      await clearCart();
      await refreshCatalog();
      notify('success', `Order ${resolvedOrder.orderId} submitted.`);
      navigate(`/order-confirmation/${resolvedOrder.orderId}`, { replace: true });
    } catch (err) {
      setFieldError(getSafeErrorMessage(err, 'Unable to place order.'));
      setSubmitting(false);
    }
  };

  const noPaymentMethodsAvailable = !settings.shippingSettings.codEnabled && !onlineQrConfigured;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-semibold text-zinc-900 tracking-tight mb-8">
        Checkout
      </h1>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start" noValidate>
        <div className="lg:col-span-7 space-y-8">
          {/* Saved Addresses */}
          {savedAddresses.length > 0 && (
            <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-zinc-900">
                Saved Delivery Addresses
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.addressId}
                    type="button"
                    onClick={() => handleSelectSavedAddress(addr.addressId)}
                    className={`p-3.5 text-left rounded-lg border transition-colors ${
                      selectedAddressId === addr.addressId
                        ? 'border-blue-600 bg-blue-50/40'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <p className="text-xs font-semibold text-zinc-900">
                      {addr.label || 'Saved'} · {addr.fullName}
                    </p>
                    <p className="mt-1 text-xs text-zinc-600 line-clamp-2">
                      {addr.addressLine1}, {addr.area}, {addr.city} - {addr.pinCode}
                    </p>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleSelectSavedAddress('new')}
                  className={`p-3.5 text-left rounded-lg border border-dashed transition-colors ${
                    selectedAddressId === 'new'
                      ? 'border-blue-600 bg-blue-50/40 text-blue-700'
                      : 'border-zinc-300 text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  <p className="text-xs font-semibold">+ Enter a new address</p>
                </button>
              </div>
            </section>
          )}

          {/* Delivery Details */}
          <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Delivery Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="chk-name" className="block text-xs font-medium text-zinc-700 mb-1">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-medium text-zinc-700 mb-1">
                  Email Address *
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-zinc-700 mb-1">
                  Phone Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-address" className="block text-xs font-medium text-zinc-700 mb-1">
                  Street Address *
                </label>
                <input
                  id="chk-address"
                  type="text"
                  value={form.addressLine1}
                  onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-apt" className="block text-xs font-medium text-zinc-700 mb-1">
                  Apartment / Building
                </label>
                <input
                  id="chk-apt"
                  type="text"
                  value={form.apartment || ''}
                  onChange={(e) => setForm({ ...form, apartment: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-area" className="block text-xs font-medium text-zinc-700 mb-1">
                  Area / Locality *
                </label>
                <input
                  id="chk-area"
                  type="text"
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-zinc-700 mb-1">
                  City *
                </label>
                <input
                  id="chk-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-state" className="block text-xs font-medium text-zinc-700 mb-1">
                  State *
                </label>
                <input
                  id="chk-state"
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="chk-pin" className="block text-xs font-medium text-zinc-700 mb-1">
                  PIN Code *
                </label>
                <input
                  id="chk-pin"
                  type="text"
                  inputMode="numeric"
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                  placeholder="560001"
                  required
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-notes" className="block text-xs font-medium text-zinc-700 mb-1">
                  Delivery Instructions (Optional)
                </label>
                <input
                  id="chk-notes"
                  type="text"
                  value={form.instructions || ''}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {selectedAddressId === 'new' && (
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAddressToAccount}
                  onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                  className="rounded border-zinc-300 text-blue-600"
                />
                <span>Save this address to my account</span>
              </label>
            )}
          </section>

          {/* Payment Method */}
          <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-zinc-900">Payment Method</h2>

            <div className="space-y-3">
              {/* Admin-Configured Online Payment (UPI / Paytm / QR Code) */}
              <div
                className={`rounded-lg border transition-colors ${
                  !onlineQrConfigured
                    ? 'border-zinc-200 bg-zinc-50 opacity-75'
                    : paymentMethod === 'upi_qr'
                      ? 'border-blue-600 bg-blue-50/30'
                      : 'border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <label
                  className={`flex items-start gap-3 p-4 ${
                    !onlineQrConfigured ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="upi_qr"
                    disabled={!onlineQrConfigured}
                    checked={paymentMethod === 'upi_qr'}
                    onChange={() => setPaymentMethod('upi_qr')}
                    className="mt-1 text-blue-600"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-zinc-700" />
                      <span className="text-sm font-medium text-zinc-900">{onlineMethodLabel}</span>
                    </div>
                    {loadingSellerQr ? (
                      <p className="mt-1 text-xs text-zinc-500">
                        Checking seller&apos;s online QR / UPI configuration...
                      </p>
                    ) : !onlineQrConfigured ? (
                      <p className="mt-1 text-xs text-zinc-500">
                        This seller has not configured an online QR / UPI payment profile yet.
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-zinc-500">
                        Scan this seller&apos;s QR code or pay directly via Paytm, Google Pay, PhonePe, or any UPI app.
                      </p>
                    )}
                  </div>
                </label>

                {onlineQrConfigured && paymentMethod === 'upi_qr' && (
                  <div className="px-4 pb-4 pt-2 border-t border-blue-200/70 space-y-4">
                    <div className="bg-white border border-zinc-200 rounded-lg p-4 flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                      {qrImageUrl && !qrImgError && (
                        <div className="w-44 h-44 rounded-lg border border-zinc-200 bg-white p-2 shrink-0 flex items-center justify-center overflow-hidden">
                          <img
                            src={qrImageUrl}
                            alt={`${onlineMethodLabel} QR Code`}
                            referrerPolicy="no-referrer"
                            onError={() => setQrImgError(true)}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left w-full">
                        {sellerPaymentProfile?.accountName && (
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                              Payee Name
                            </p>
                            <p className="text-sm font-semibold text-zinc-900">
                              {sellerPaymentProfile.accountName}
                            </p>
                          </div>
                        )}

                        {upiId && (
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                              UPI ID / Handle
                            </p>
                            <div className="mt-1 flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                              <code className="px-2.5 py-1 text-xs font-mono bg-zinc-100 border border-zinc-200 rounded text-zinc-900 break-all">
                                {upiId}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyUpi()}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-zinc-200 rounded bg-white text-zinc-700 hover:bg-zinc-50 shrink-0"
                              >
                                {copiedUpi ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        <p className="text-xs text-zinc-600">
                          Amount to pay:{' '}
                          <span className="font-semibold text-zinc-900 tabular-nums">
                            {formatCurrencyINR(estimate.total)}
                          </span>
                        </p>

                        {upiDeepLink && (
                          <div className="pt-1">
                            <a
                              href={upiDeepLink}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
                            >
                              <Smartphone className="w-3.5 h-3.5" />
                              <span>Open UPI App to Pay</span>
                            </a>
                          </div>
                        )}

                        {sellerPaymentProfile?.instructions && (
                          <p className="text-xs text-zinc-500 leading-relaxed pt-1">
                            {sellerPaymentProfile.instructions}
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="chk-payment-ref"
                        className="block text-xs font-medium text-zinc-800 mb-1"
                      >
                        UTR / Transaction Reference Number *
                      </label>
                      <input
                        id="chk-payment-ref"
                        type="text"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g. 412345678901 or Paytm Ref ID"
                        maxLength={128}
                        required={paymentMethod === 'upi_qr'}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Complete your transfer first, then enter the reference ID so the store can verify and confirm your order.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Cash on Delivery */}
              <label
                className={`flex items-start gap-3 p-4 rounded-lg border transition-colors ${
                  !settings.shippingSettings.codEnabled
                    ? 'border-zinc-200 bg-zinc-50 opacity-75 cursor-not-allowed'
                    : paymentMethod === 'cod'
                      ? 'border-blue-600 bg-blue-50/30 cursor-pointer'
                      : 'border-zinc-200 hover:border-zinc-300 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="cod"
                  disabled={!settings.shippingSettings.codEnabled}
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="mt-1 text-blue-600"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-zinc-700" />
                    <span className="text-sm font-medium text-zinc-900">Cash on Delivery (COD)</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    Pay in cash or UPI upon delivery. Totals and stock are verified before confirmation.
                  </p>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-5 bg-zinc-50 border border-zinc-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-semibold text-zinc-900">Order Summary</h2>

          <ul className="divide-y divide-zinc-200 max-h-72 overflow-y-auto">
            {cart.map((item, idx) => (
              <li key={`${item.productId}-${idx}`} className="py-3 flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-zinc-900 truncate">{item.name}</p>
                  <p className="text-xs text-zinc-500 tabular-nums">Qty: {item.quantity}</p>
                </div>
                <span className="font-medium text-zinc-900 tabular-nums shrink-0">
                  {formatCurrencyINR(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="space-y-2 text-sm pt-2 border-t border-zinc-200">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrencyINR(estimate.subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Shipping</span>
              <span className="tabular-nums">
                {estimate.shipping === 0 ? 'Free' : formatCurrencyINR(estimate.shipping)}
              </span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Taxes ({settings.shippingSettings.taxRatePercent}%)</span>
              <span className="tabular-nums">{formatCurrencyINR(estimate.tax)}</span>
            </div>
            <div className="pt-3 border-t border-zinc-200 flex justify-between text-base font-semibold text-zinc-900">
              <span>Total Payable</span>
              <span className="tabular-nums">{formatCurrencyINR(estimate.total)}</span>
            </div>
          </div>

          {fieldError && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {fieldError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || noPaymentMethodsAvailable}
            className="w-full py-3 px-5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60"
          >
            {submitting
              ? 'Verifying & Placing Order...'
              : paymentMethod === 'upi_qr'
                ? `Submit Order (${formatCurrencyINR(estimate.total)})`
                : `Place Order (${formatCurrencyINR(estimate.total)} COD)`}
          </button>

          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <CheckCircle2 className="w-4 h-4 text-zinc-600 shrink-0" />
            <span>Prices, stock, shipping, and tax are recalculated from live catalog records before submission.</span>
          </div>
        </aside>
      </form>
    </main>
  );
}
