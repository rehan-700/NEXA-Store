import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, CreditCard, Lock, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  fetchCustomerAddresses,
  getAuthHeader,
  placeVerifiedOrderInFirestore,
  saveCustomerAddress,
} from '../lib/storeService';
import { calculateOrderTotals, formatCurrencyINR } from '../utils/commerce';
import { customerAddressSchema } from '../utils/validation';
import type { CustomerDetails, OrderItemSnapshot, PaymentMethod, SavedAddress } from '../types/store';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutPage() {
  const { user, profile, authReady, sendVerification, refreshUserSession } = useAuth();
  const { cart, settings, serverConfig, clearCart, refreshCatalog, notify } = useStore();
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

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    serverConfig.razorpayConfigured ? 'razorpay' : 'cod',
  );
  const [fieldError, setFieldError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = `Checkout — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    if (serverConfig.razorpayConfigured) {
      setPaymentMethod('razorpay');
    } else {
      setPaymentMethod('cod');
    }
  }, [serverConfig.razorpayConfigured]);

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

    if (paymentMethod === 'razorpay' && !serverConfig.razorpayConfigured) {
      setFieldError('Online payment is currently unavailable. Select Cash on Delivery.');
      return;
    }

    setSubmitting(true);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(await getAuthHeader()),
      };

      // Step 1: Server-side authoritative calculation & stock validation
      const calcRes = await fetch('/api/checkout/calculate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            selectedVariations: item.selectedVariations,
          })),
        }),
      });
      const calcData = await calcRes.json();
      if (!calcRes.ok) {
        throw new Error(calcData.error || 'Unable to verify checkout totals.');
      }

      const {
        orderId,
        itemsSnapshot,
        subtotal,
        shipping,
        tax,
        total,
        serverVerificationToken,
      } = calcData as {
        orderId: string;
        itemsSnapshot: OrderItemSnapshot[];
        subtotal: number;
        shipping: number;
        tax: number;
        total: number;
        serverVerificationToken: string;
      };

      if (saveAddressToAccount && selectedAddressId === 'new') {
        await saveCustomerAddress(user.uid, { ...parsedAddr.data, label: 'Delivery' });
      }

      if (paymentMethod === 'cod') {
        await placeVerifiedOrderInFirestore({
          orderId,
          userId: user.uid,
          customerDetails: parsedAddr.data,
          itemsSnapshot,
          subtotal,
          shipping,
          tax,
          total,
          paymentMethod: 'cod',
          paymentStatus: 'cod_pending',
          serverVerificationToken,
          estimatedDelivery: settings.shippingSettings.estimatedDeliveryText || undefined,
        });

        // Fire non-blocking email notification
        void fetch('/api/notifications/order-event', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            to: parsedAddr.data.email,
            orderId,
            eventType: 'order_placed',
            statusLabel: 'Order Placed',
            total,
          }),
        });

        await clearCart();
        await refreshCatalog();
        notify('success', `Order ${orderId} placed successfully.`);
        navigate(`/order-confirmation/${orderId}`, { replace: true });
        return;
      }

      // Razorpay Flow
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout SDK. Check your connection.');
      }

      const rzpCreateRes = await fetch('/api/payments/razorpay/create-order', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          orderId,
          items: cart.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            selectedVariations: item.selectedVariations,
          })),
        }),
      });
      const rzpCreateData = await rzpCreateRes.json();
      if (!rzpCreateRes.ok) {
        throw new Error(rzpCreateData.error || 'Could not initialize Razorpay order.');
      }

      const rzpInstance = new window.Razorpay({
        key: rzpCreateData.keyId,
        amount: rzpCreateData.amountPaise,
        currency: rzpCreateData.currency,
        name: settings.storeName || 'NEXA Store',
        description: `Order ${orderId}`,
        order_id: rzpCreateData.razorpayOrderId,
        prefill: {
          name: parsedAddr.data.fullName,
          email: parsedAddr.data.email,
          contact: parsedAddr.data.phone,
        },
        theme: { color: '#2563EB' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/payments/razorpay/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(await getAuthHeader()),
              },
              body: JSON.stringify({
                orderId,
                ...response,
                expectedTotal: total,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.verified) {
              throw new Error(verifyData.error || 'Payment verification failed.');
            }

            await placeVerifiedOrderInFirestore({
              orderId,
              userId: user.uid,
              customerDetails: parsedAddr.data,
              itemsSnapshot,
              subtotal,
              shipping,
              tax,
              total,
              paymentMethod: 'razorpay',
              paymentStatus: 'pending_verification',
              razorpayOrderId: verifyData.razorpayOrderId,
              razorpayPaymentId: verifyData.razorpayPaymentId,
              serverVerificationToken: verifyData.serverVerificationToken,
              estimatedDelivery: settings.shippingSettings.estimatedDeliveryText || undefined,
            });

            void fetch('/api/notifications/order-event', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(await getAuthHeader()),
              },
              body: JSON.stringify({
                to: parsedAddr.data.email,
                orderId,
                eventType: 'payment_confirmed',
                statusLabel: 'Order Placed',
                total,
              }),
            });

            await clearCart();
            await refreshCatalog();
            notify('success', `Payment verified and order ${orderId} created.`);
            navigate(`/order-confirmation/${orderId}`, { replace: true });
          } catch (err) {
            setFieldError(err instanceof Error ? err.message : 'Payment verification failed.');
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
      });
      rzpInstance.open();
    } catch (err) {
      setFieldError(err instanceof Error ? err.message : 'Unable to place order.');
      setSubmitting(false);
    }
  };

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
              {/* Razorpay */}
              <label
                className={`flex items-start gap-3 p-4 rounded-lg border transition-colors ${
                  !serverConfig.razorpayConfigured
                    ? 'border-zinc-200 bg-zinc-50 opacity-75 cursor-not-allowed'
                    : paymentMethod === 'razorpay'
                      ? 'border-blue-600 bg-blue-50/30 cursor-pointer'
                      : 'border-zinc-200 hover:border-zinc-300 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="razorpay"
                  disabled={!serverConfig.razorpayConfigured}
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                  className="mt-1 text-blue-600"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-zinc-700" />
                    <span className="text-sm font-medium text-zinc-900">
                      Razorpay Online Payment (UPI, Cards, NetBanking)
                    </span>
                  </div>
                  {!serverConfig.razorpayConfigured ? (
                    <p className="mt-1 text-xs text-amber-700">
                      Online payment is temporarily unavailable: Razorpay server credentials and webhook secret have not been configured yet.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-zinc-500">
                      Server-created payment order with cryptographic signature verification.
                    </p>
                  )}
                </div>
              </label>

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
                    Pay in cash or UPI upon delivery. Totals are verified server-side before order confirmation.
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
            disabled={submitting || (!settings.shippingSettings.codEnabled && !serverConfig.razorpayConfigured)}
            className="w-full py-3 px-5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60"
          >
            {submitting
              ? 'Verifying & Placing Order...'
              : paymentMethod === 'razorpay'
                ? `Pay ${formatCurrencyINR(estimate.total)} with Razorpay`
                : `Place Order (${formatCurrencyINR(estimate.total)} COD)`}
          </button>

          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <CheckCircle2 className="w-4 h-4 text-zinc-600 shrink-0" />
            <span>Prices, stock, shipping, and tax are recalculated on our server before submission.</span>
          </div>
        </aside>
      </form>
    </main>
  );
}
