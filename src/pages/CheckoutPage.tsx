import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  Lock,
  QrCode,
  ShieldCheck,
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
import {
  buildUpiPaymentLinks,
  calculateOrderTotals,
  formatCurrencyINR,
  formatOnlineDiscountLabel,
  sanitizeImageUrl,
  sanitizePaymentLinkUrl,
} from '../utils/commerce';
import { getSafeErrorMessage } from '../utils/security';
import {
  customerAddressSchema,
  paymentReferenceSchema,
  validateDeliveryFields,
  type DeliveryFieldKey,
} from '../utils/validation';
import type {
  AdminPaymentProfile,
  CustomerDetails,
  OrderItemSnapshot,
  PaymentMethod,
  SavedAddress,
} from '../types/store';

const FIELD_DOM_IDS: Record<DeliveryFieldKey, string> = {
  fullName: 'chk-name',
  email: 'chk-email',
  phone: 'chk-phone',
  addressLine1: 'chk-address',
  apartment: 'chk-apt',
  area: 'chk-area',
  city: 'chk-city',
  state: 'chk-state',
  pinCode: 'chk-pin',
  instructions: 'chk-notes',
};

interface UpiLaunchState {
  appLabel: string;
  launchedAt: number;
  txRef: string;
}

interface PersistedCheckoutDraft {
  form: CustomerDetails;
  selectedAddressId: string;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  upiLaunch: UpiLaunchState | null;
}

function getDraftStorageKey(uid: string): string {
  return `nexa_checkout_draft_${uid}`;
}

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

  const [deliveryErrors, setDeliveryErrors] = useState<Partial<Record<DeliveryFieldKey, string>>>({});
  const [upiLaunch, setUpiLaunch] = useState<UpiLaunchState | null>(null);
  const [returnedFromApp, setReturnedFromApp] = useState(false);
  const draftRestoredRef = useRef(false);
  const paymentRefInputRef = useRef<HTMLInputElement | null>(null);

  const [sessionTxRef] = useState(
    () => `NXA${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
  );

  const firstCartProduct = products.find((p) => p.productId === cart[0]?.productId);
  const cartSellerUid = (cart[0]?.sellerUid || firstCartProduct?.sellerUid || '').trim();
  const cartSellerName = (cart[0]?.sellerName || firstCartProduct?.sellerName || '').trim();

  const [sellerPaymentProfile, setSellerPaymentProfile] = useState<AdminPaymentProfile | null>(null);
  const [loadingSellerQr, setLoadingSellerQr] = useState(false);

  const qrImageUrl = sanitizeImageUrl(sellerPaymentProfile?.qrCodeImage);
  const upiId = (sellerPaymentProfile?.upiId || '').trim();
  const safePaymentLink = sanitizePaymentLinkUrl(sellerPaymentProfile?.paymentLink);
  const onlineQrConfigured = Boolean(
    sellerPaymentProfile?.enabled && (qrImageUrl || upiId || safePaymentLink),
  );
  const onlineMethodLabel =
    (sellerPaymentProfile?.methodLabel || '').trim() || 'Online Payment (UPI / Paytm / GPay)';

  const onlineDiscountConfig = onlineQrConfigured
    ? {
        onlineDiscountType: sellerPaymentProfile?.onlineDiscountType,
        onlineDiscountValue: sellerPaymentProfile?.onlineDiscountValue,
        onlineDiscountMax: sellerPaymentProfile?.onlineDiscountMax,
      }
    : undefined;

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [paymentReference, setPaymentReference] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [qrImgError, setQrImgError] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = `Checkout — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    setQrImgError(false);
  }, [qrImageUrl]);

  // Restore draft if mobile browser refreshed while user was inside UPI app
  useEffect(() => {
    if (!authReady || !user || draftRestoredRef.current) return;
    draftRestoredRef.current = true;
    try {
      const raw = sessionStorage.getItem(getDraftStorageKey(user.uid));
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedCheckoutDraft>;
      if (parsed.form) {
        setForm((prev) => ({ ...prev, ...parsed.form }));
      }
      if (parsed.selectedAddressId) {
        setSelectedAddressId(parsed.selectedAddressId);
      }
      if (parsed.paymentMethod === 'cod' || parsed.paymentMethod === 'upi_qr') {
        setPaymentMethod(parsed.paymentMethod);
      }
      if (typeof parsed.paymentReference === 'string') {
        setPaymentReference(parsed.paymentReference);
      }
      if (parsed.upiLaunch && Date.now() - parsed.upiLaunch.launchedAt < 30 * 60 * 1000) {
        setUpiLaunch(parsed.upiLaunch);
        setReturnedFromApp(true);
      }
    } catch {
      // Ignore corrupt sessionStorage draft
    }
  }, [authReady, user]);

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
    } else if (onlineQrConfigured && !upiLaunch) {
      setPaymentMethod('upi_qr');
    }
  }, [onlineQrConfigured, settings.shippingSettings.codEnabled, upiLaunch]);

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
          setSelectedAddressId((prevId) => {
            if (prevId !== 'new') return prevId;
            return def.addressId;
          });
          setForm((prev) => {
            // Preserve restored draft address if user already entered street/PIN
            if (prev.addressLine1.trim() && prev.pinCode.trim()) {
              return prev;
            }
            return {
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
            };
          });
        }
      })
      .catch(() => {
        // Ignore address fetch failure silently
      });
  }, [authReady, user, profile]);

  // Detect when user switches back from their mobile UPI app to complete the order
  useEffect(() => {
    if (!upiLaunch) return;

    const handleReturnToCheckout = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (Date.now() - upiLaunch.launchedAt < 800) return;
      setReturnedFromApp(true);
      setTimeout(() => {
        paymentRefInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        paymentRefInputRef.current?.focus();
      }, 150);
    };

    document.addEventListener('visibilitychange', handleReturnToCheckout);
    window.addEventListener('focus', handleReturnToCheckout);
    return () => {
      document.removeEventListener('visibilitychange', handleReturnToCheckout);
      window.removeEventListener('focus', handleReturnToCheckout);
    };
  }, [upiLaunch]);

  const isDeliveryComplete = useMemo(
    () => customerAddressSchema.safeParse(form).success,
    [form],
  );

  const persistCheckoutDraft = useCallback(
    (nextLaunch: UpiLaunchState | null) => {
      if (!user) return;
      try {
        const draft: PersistedCheckoutDraft = {
          form,
          selectedAddressId,
          paymentMethod,
          paymentReference,
          upiLaunch: nextLaunch,
        };
        sessionStorage.setItem(getDraftStorageKey(user.uid), JSON.stringify(draft));
      } catch {
        // Ignore quota / privacy mode failures
      }
    },
    [user, form, selectedAddressId, paymentMethod, paymentReference],
  );

  const clearCheckoutDraft = useCallback(() => {
    if (!user) return;
    try {
      sessionStorage.removeItem(getDraftStorageKey(user.uid));
    } catch {
      // Ignore
    }
  }, [user]);

  const updateFormField = <K extends DeliveryFieldKey>(key: K, value: CustomerDetails[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (deliveryErrors[key]) {
      setDeliveryErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (fieldError) setFieldError('');
  };

  const ensureDeliveryComplete = (reasonPrefix?: string): boolean => {
    const check = validateDeliveryFields(form);
    if (check.valid) {
      setDeliveryErrors({});
      return true;
    }
    setDeliveryErrors(check.fieldErrors);
    setFieldError(
      reasonPrefix
        ? `${reasonPrefix} ${check.firstMessage || 'Complete all required delivery fields.'}`
        : check.firstMessage || 'Please complete all required delivery fields.',
    );
    if (check.firstErrorField) {
      const el = document.getElementById(FIELD_DOM_IDS[check.firstErrorField]);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }
    notify('error', 'Please fill all required delivery fields first.');
    return false;
  };

  const handleSelectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    setDeliveryErrors({});
    setFieldError('');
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

  const cartLines = cart.map((c) => ({ unitPrice: c.price, quantity: c.quantity }));
  const estimate = calculateOrderTotals(cartLines, settings.shippingSettings, {
    paymentMethod,
    onlineDiscountConfig,
  });
  const onlinePreviewTotals = calculateOrderTotals(cartLines, settings.shippingSettings, {
    paymentMethod: 'upi_qr',
    onlineDiscountConfig,
  });
  const onlineOfferLabel = formatOnlineDiscountLabel(onlineDiscountConfig);

  const upiLinks = upiId
    ? buildUpiPaymentLinks({
        upiId,
        accountName: sellerPaymentProfile?.accountName || cartSellerName || settings.storeName || 'NEXA Store',
        amount: onlinePreviewTotals.total,
        note: `${settings.storeName || 'NEXA Store'} Order`,
        transactionRef: sessionTxRef,
      })
    : null;

  const handleLaunchUpiApp = (uri: string, appLabel: string) => {
    setFieldError('');
    if (!ensureDeliveryComplete('Complete your delivery details before paying online:')) {
      return;
    }
    const nextLaunch: UpiLaunchState = {
      appLabel,
      launchedAt: Date.now(),
      txRef: sessionTxRef,
    };
    setUpiLaunch(nextLaunch);
    setReturnedFromApp(false);
    persistCheckoutDraft(nextLaunch);
    notify('info', `Opening ${appLabel} with ${formatCurrencyINR(onlinePreviewTotals.total)} pre-filled...`);
    window.location.href = uri;
  };

  const handleLaunchPaymentLink = (url: string) => {
    setFieldError('');
    if (!ensureDeliveryComplete('Complete your delivery details before opening the payment page:')) {
      return;
    }
    const nextLaunch: UpiLaunchState = {
      appLabel: 'Seller Payment Page',
      launchedAt: Date.now(),
      txRef: sessionTxRef,
    };
    setUpiLaunch(nextLaunch);
    setReturnedFromApp(false);
    persistCheckoutDraft(nextLaunch);
    window.location.assign(url);
  };

  const handlePasteUtrFromClipboard = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        notify('info', 'Clipboard is empty. Please enter your 12-digit UTR number.');
        paymentRefInputRef.current?.focus();
        return;
      }
      setPaymentReference(text);
      setFieldError('');
      notify('success', 'UTR pasted. Tap Complete Order to finish.');
    } catch {
      notify('info', 'Tap inside the UTR field and paste manually.');
      paymentRefInputRef.current?.focus();
    }
  };

  const handleCopyUpi = async () => {
    if (!upiId) return;
    if (!ensureDeliveryComplete('Please fill your delivery details first:')) {
      return;
    }
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      notify('success', 'UPI ID copied. Open any UPI app and paste to pay.');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      notify('error', 'Unable to copy automatically. Please copy the UPI ID manually.');
    }
  };

  const handleCopyAmount = async () => {
    try {
      await navigator.clipboard.writeText(estimate.total.toFixed(2));
      setCopiedAmount(true);
      notify('success', `Amount ${formatCurrencyINR(estimate.total)} copied.`);
      setTimeout(() => setCopiedAmount(false), 2000);
    } catch {
      notify('error', 'Unable to copy amount.');
    }
  };

  const handlePlaceOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFieldError('');

    if (!ensureDeliveryComplete()) {
      return;
    }

    const parsedAddr = customerAddressSchema.safeParse(form);
    if (!parsedAddr.success) {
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
        const msg =
          parsedRef.error.issues[0]?.message ||
          'Enter a valid 10–64 character UPI UTR or bank transaction ID after paying.';
        setFieldError(msg);
        paymentRefInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        paymentRefInputRef.current?.focus();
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

      // Step 1: Try Express API calculation first; fall back cleanly to authoritative Firestore calculation on static hosts
      const apiCalc = await safeFetchJson<{
        orderId: string;
        sellerUid: string;
        sellerEmail: string;
        sellerName?: string;
        itemsSnapshot: OrderItemSnapshot[];
        subtotal: number;
        onlineDiscount?: number;
        shipping: number;
        tax: number;
        total: number;
        serverVerificationToken: string;
      }>('/api/checkout/calculate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: itemPayload, paymentMethod }),
      });

      const resolvedOrder =
        apiCalc || (await computeAuthoritativeOrderFromFirestore(itemPayload, paymentMethod));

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
        onlineDiscount: resolvedOrder.onlineDiscount,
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

      clearCheckoutDraft();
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

  const inputClass = (key: DeliveryFieldKey, extra = '') =>
    `w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none focus:ring-2 ${
      deliveryErrors[key]
        ? 'border-red-400 bg-red-50/40 focus:ring-red-500'
        : 'border-zinc-200 focus:ring-blue-600'
    } ${extra}`;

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-zinc-900">
                1. Delivery Information
              </h2>
              <span
                className={`text-xs font-medium ${
                  isDeliveryComplete ? 'text-emerald-700' : 'text-zinc-500'
                }`}
              >
                {isDeliveryComplete ? 'All required fields complete' : '* Required before payment'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="chk-name" className="block text-xs font-medium text-zinc-700 mb-1">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  value={form.fullName}
                  onChange={(e) => updateFormField('fullName', e.target.value)}
                  required
                  className={inputClass('fullName')}
                />
                {deliveryErrors.fullName && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.fullName}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-medium text-zinc-700 mb-1">
                  Email Address *
                </label>
                <input
                  id="chk-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateFormField('email', e.target.value)}
                  required
                  className={inputClass('email')}
                />
                {deliveryErrors.email && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.email}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-zinc-700 mb-1">
                  Phone Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateFormField('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  required
                  className={inputClass('phone')}
                />
                {deliveryErrors.phone && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.phone}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-address" className="block text-xs font-medium text-zinc-700 mb-1">
                  Street Address *
                </label>
                <input
                  id="chk-address"
                  type="text"
                  value={form.addressLine1}
                  onChange={(e) => updateFormField('addressLine1', e.target.value)}
                  required
                  className={inputClass('addressLine1')}
                />
                {deliveryErrors.addressLine1 && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.addressLine1}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-apt" className="block text-xs font-medium text-zinc-700 mb-1">
                  Apartment / Building
                </label>
                <input
                  id="chk-apt"
                  type="text"
                  value={form.apartment || ''}
                  onChange={(e) => updateFormField('apartment', e.target.value)}
                  className={inputClass('apartment')}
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
                  onChange={(e) => updateFormField('area', e.target.value)}
                  required
                  className={inputClass('area')}
                />
                {deliveryErrors.area && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.area}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-city" className="block text-xs font-medium text-zinc-700 mb-1">
                  City *
                </label>
                <input
                  id="chk-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => updateFormField('city', e.target.value)}
                  required
                  className={inputClass('city')}
                />
                {deliveryErrors.city && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.city}</p>
                )}
              </div>

              <div>
                <label htmlFor="chk-state" className="block text-xs font-medium text-zinc-700 mb-1">
                  State *
                </label>
                <input
                  id="chk-state"
                  type="text"
                  value={form.state}
                  onChange={(e) => updateFormField('state', e.target.value)}
                  required
                  className={inputClass('state')}
                />
                {deliveryErrors.state && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.state}</p>
                )}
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
                  onChange={(e) => updateFormField('pinCode', e.target.value)}
                  placeholder="560001"
                  required
                  className={inputClass('pinCode', 'tabular-nums')}
                />
                {deliveryErrors.pinCode && (
                  <p className="mt-1 text-xs text-red-600">{deliveryErrors.pinCode}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-notes" className="block text-xs font-medium text-zinc-700 mb-1">
                  Delivery Instructions (Optional)
                </label>
                <input
                  id="chk-notes"
                  type="text"
                  value={form.instructions || ''}
                  onChange={(e) => updateFormField('instructions', e.target.value)}
                  className={inputClass('instructions')}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-zinc-900">
                2. Payment Method
              </h2>
              {onlinePreviewTotals.onlineDiscount > 0 && (
                <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                  Save {formatCurrencyINR(onlinePreviewTotals.onlineDiscount)} by paying online
                </span>
              )}
            </div>

            <div className="space-y-3">
              {/* Online UPI App Redirect + UTR Confirmation */}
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
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-zinc-700 shrink-0" />
                        <span className="text-sm font-medium text-zinc-900">{onlineMethodLabel}</span>
                      </div>
                      {onlineQrConfigured && onlinePreviewTotals.onlineDiscount > 0 && (
                        <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                          Save {formatCurrencyINR(onlinePreviewTotals.onlineDiscount)}
                          {onlineOfferLabel ? ` · ${onlineOfferLabel}` : ''}
                        </span>
                      )}
                    </div>
                    {loadingSellerQr ? (
                      <p className="mt-1 text-xs text-zinc-500">
                        Checking seller&apos;s online payment configuration...
                      </p>
                    ) : !onlineQrConfigured ? (
                      <p className="mt-1 text-xs text-zinc-500">
                        This seller has not configured an online UPI / QR payment profile yet.
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-zinc-500">
                        Redirects straight into Google Pay, PhonePe, Paytm, or any UPI app on this phone with exact amount pre-filled.
                      </p>
                    )}
                  </div>
                </label>

                {onlineQrConfigured && paymentMethod === 'upi_qr' && (
                  <div className="px-4 pb-5 pt-3 border-t border-blue-200/70 space-y-5">
                    {!isDeliveryComplete && (
                      <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          Complete all required (<span className="font-semibold">*</span>) delivery fields above first. Tapping any payment app will verify your delivery address before redirecting.
                        </span>
                      </div>
                    )}

                    {/* Single-Phone Fast Pay Controls */}
                    <div className="bg-white border border-zinc-200 rounded-lg p-4 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                            Step 1 · Pay {sellerPaymentProfile?.accountName || cartSellerName || 'Seller'}
                          </p>
                          <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                            <span className="text-lg font-semibold text-zinc-900 tabular-nums">
                              {formatCurrencyINR(estimate.total)}
                            </span>
                            {estimate.onlineDiscount > 0 && (
                              <span className="text-xs text-emerald-700 font-medium tabular-nums">
                                ({formatCurrencyINR(estimate.onlineDiscount)} online discount applied)
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyAmount()}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg bg-zinc-50 text-zinc-700 hover:bg-zinc-100 whitespace-nowrap self-start sm:self-auto"
                        >
                          {copiedAmount ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedAmount ? 'Amount Copied' : 'Copy Amount'}</span>
                        </button>
                      </div>

                      {/* 1-Tap Same-Phone UPI Launchers (Strict Delivery Gate) */}
                      {upiLinks && (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-zinc-800">
                              Pay directly on this phone (exact amount {formatCurrencyINR(estimate.total)} pre-filled):
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleLaunchUpiApp(upiLinks.generic, 'your UPI app')}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
                          >
                            <Smartphone className="w-4 h-4" />
                            <span>Pay {formatCurrencyINR(estimate.total)} via Phone UPI App</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => handleLaunchUpiApp(upiLinks.gpay, 'Google Pay')}
                              className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg bg-white text-zinc-800 hover:bg-zinc-50 whitespace-nowrap"
                            >
                              Google Pay
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLaunchUpiApp(upiLinks.phonepe, 'PhonePe')}
                              className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg bg-white text-zinc-800 hover:bg-zinc-50 whitespace-nowrap"
                            >
                              PhonePe
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLaunchUpiApp(upiLinks.paytm, 'Paytm')}
                              className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg bg-white text-zinc-800 hover:bg-zinc-50 whitespace-nowrap"
                            >
                              Paytm
                            </button>
                          </div>

                          <p className="text-[11px] text-zinc-500 leading-relaxed">
                            Your delivery address is saved before opening the app. Complete your UPI PIN payment in the app, then return to this tab to confirm your UTR and complete the order.
                          </p>

                          <div className="pt-1">
                            <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                              Or Copy UPI ID &amp; Pay Manually
                            </p>
                            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                              <code className="px-2.5 py-1.5 text-xs font-mono bg-zinc-100 border border-zinc-200 rounded text-zinc-900 break-all">
                                {upiId}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyUpi()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg bg-white text-zinc-800 hover:bg-zinc-50 shrink-0"
                              >
                                {copiedUpi ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedUpi ? 'Copied UPI ID' : 'Copy UPI ID'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Optional Hosted Payment Link (Also Gated on Delivery Fields) */}
                      {safePaymentLink && (
                        <div className="pt-2 border-t border-zinc-100">
                          <button
                            type="button"
                            onClick={() => handleLaunchPaymentLink(safePaymentLink)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium border border-blue-600 text-blue-700 bg-blue-50/40 rounded-lg hover:bg-blue-50 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Pay via Seller Payment Page ({formatCurrencyINR(estimate.total)})</span>
                          </button>
                        </div>
                      )}

                      {/* QR Code for Second Device / Desktop + 1-Tap Download */}
                      {qrImageUrl && !qrImgError && (
                        <div className="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                          <div className="w-36 h-36 rounded-lg border border-zinc-200 bg-white p-2 shrink-0 flex items-center justify-center overflow-hidden">
                            <img
                              src={qrImageUrl}
                              alt={`${onlineMethodLabel} QR Code`}
                              referrerPolicy="no-referrer"
                              onError={() => setQrImgError(true)}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="space-y-2 text-center sm:text-left">
                            <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-medium text-zinc-800">
                              <QrCode className="w-3.5 h-3.5 text-zinc-600" />
                              <span>Scan with another phone or download QR</span>
                            </div>
                            <p className="text-xs text-zinc-500 leading-relaxed">
                              On a computer? Scan this QR directly. On a single phone, tap Pay via Phone UPI App above or download the QR to upload in Paytm, PhonePe, or GPay.
                            </p>
                            <a
                              href={qrImageUrl}
                              download="nexa-payment-qr.webp"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg bg-white text-zinc-700 hover:bg-zinc-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download QR Image</span>
                            </a>
                          </div>
                        </div>
                      )}

                      {sellerPaymentProfile?.instructions && (
                        <p className="text-xs text-zinc-500 leading-relaxed pt-1 border-t border-zinc-100">
                          {sellerPaymentProfile.instructions}
                        </p>
                      )}
                    </div>

                    {/* Step 2: Post-App Return UTR Confirmation */}
                    <div
                      className={`rounded-lg border p-4 space-y-3 transition-colors ${
                        returnedFromApp
                          ? 'bg-emerald-50/70 border-emerald-300'
                          : 'bg-white border-zinc-200'
                      }`}
                    >
                      {returnedFromApp && upiLaunch && (
                        <div className="flex items-start gap-2 text-xs text-emerald-800 font-medium">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>
                            Welcome back from {upiLaunch.appLabel}! Paste your 12-digit UTR / Reference ID below and tap Complete Order.
                          </span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="chk-payment-ref"
                          className="block text-xs font-medium text-zinc-800 mb-1"
                        >
                          Step 2 · UTR / Transaction Reference Number *
                        </label>
                        <div className="flex gap-2">
                          <input
                            ref={paymentRefInputRef}
                            id="chk-payment-ref"
                            type="text"
                            value={paymentReference}
                            onChange={(e) => {
                              setPaymentReference(e.target.value);
                              if (fieldError) setFieldError('');
                            }}
                            placeholder="e.g. 412345678901 or Paytm Ref ID"
                            maxLength={128}
                            required={paymentMethod === 'upi_qr'}
                            className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => void handlePasteUtrFromClipboard()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-300 rounded-lg bg-white text-zinc-800 hover:bg-zinc-50 shrink-0 whitespace-nowrap"
                          >
                            <ClipboardPaste className="w-3.5 h-3.5" />
                            <span>Paste UTR</span>
                          </button>
                        </div>
                        <p className="mt-1.5 text-[11px] text-zinc-500">
                          After completing PIN payment in your UPI app, copy the 12-digit UTR / transaction ID so the seller verifies genuine settlement and prevents fake paid orders.
                        </p>
                      </div>

                      {upiLaunch && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handlePlaceOrder()}
                          className="w-full py-2.5 px-4 text-sm font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-60"
                        >
                          {submitting
                            ? 'Confirming & Placing Order...'
                            : `Confirm UTR & Complete Order (${formatCurrencyINR(estimate.total)})`}
                        </button>
                      )}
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
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className="w-4 h-4 text-zinc-700 shrink-0" />
                      <span className="text-sm font-medium text-zinc-900">Cash on Delivery (COD)</span>
                    </div>
                    {onlineQrConfigured && onlinePreviewTotals.onlineDiscount > 0 && (
                      <span className="text-xs text-zinc-500 tabular-nums">
                        Standard price ({formatCurrencyINR(onlinePreviewTotals.subtotal + onlinePreviewTotals.shipping + onlinePreviewTotals.tax)})
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {onlineQrConfigured && onlinePreviewTotals.onlineDiscount > 0
                      ? `Pay on delivery without prepaid discount. Choose Online Payment above to save ${formatCurrencyINR(onlinePreviewTotals.onlineDiscount)}.`
                      : 'Pay in cash or UPI upon delivery. Totals and stock are verified before confirmation.'}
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
            {estimate.onlineDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Online Payment Discount</span>
                <span className="tabular-nums">−{formatCurrencyINR(estimate.onlineDiscount)}</span>
              </div>
            )}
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

          {paymentMethod === 'cod' && onlineQrConfigured && onlinePreviewTotals.onlineDiscount > 0 && (
            <button
              type="button"
              onClick={() => setPaymentMethod('upi_qr')}
              className="w-full py-2 px-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100/70 transition-colors text-center"
            >
              Switch to Online Payment &amp; save {formatCurrencyINR(onlinePreviewTotals.onlineDiscount)}
            </button>
          )}

          {fieldError && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg break-words overflow-hidden">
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
            <span>Prices, online discounts, stock, shipping, and tax are verified before order submission.</span>
          </div>
        </aside>
      </form>
    </main>
  );
}
