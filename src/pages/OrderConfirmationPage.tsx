import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Package } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { fetchOrderById, getMillis } from '../lib/storeService';
import { formatCurrencyINR } from '../utils/commerce';
import type { Order } from '../types/store';

export function OrderConfirmationPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user, authReady } = useAuth();
  const { settings } = useStore();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = `Order Confirmation — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    if (!authReady || !user || !orderId) {
      if (authReady) setLoading(false);
      return;
    }
    fetchOrderById(orderId)
      .then((res) => setOrder(res))
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [authReady, user, orderId]);

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-zinc-500">
        Loading order confirmation...
      </main>
    );
  }

  if (!order) {
    return (
      <main className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold text-zinc-900">Order not found</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Ensure you are signed in with the account used to place this order.
        </p>
        <Link
          to="/account"
          className="mt-6 inline-block px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg"
        >
          View My Orders
        </Link>
      </main>
    );
  }

  const createdMs = getMillis(order.createdAt);
  const formattedDate = createdMs ? new Date(createdMs).toLocaleString('en-IN') : 'Just now';
  const isPaymentVerified = order.paymentStatus === 'paid';
  const isPaymentPending = order.paymentStatus === 'pending_verification';
  const paymentBadgeLabel =
    order.paymentStatus === 'paid'
      ? 'Verified Paid'
      : order.paymentStatus === 'pending_verification'
        ? 'Pending Payment Verification (Not Confirmed Paid)'
        : order.paymentStatus === 'cod_pending'
          ? 'Unpaid — Cash on Delivery'
          : order.paymentStatus.replace(/_/g, ' ');

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-10 space-y-8">
        <div className="flex items-start gap-4">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              isPaymentPending
                ? 'bg-amber-50 text-amber-600'
                : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {isPaymentPending ? (
              <Clock className="w-6 h-6" />
            ) : (
              <CheckCircle2 className="w-6 h-6" />
            )}
          </div>
          <div>
            <p
              className={`text-xs font-medium ${
                isPaymentPending ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {isPaymentPending
                ? 'Order Submitted — Payment Verification Pending'
                : isPaymentVerified
                  ? 'Order Confirmed & Payment Verified'
                  : 'Order Submitted (Cash on Delivery)'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-zinc-900">
              Thank you, {order.customerDetails.fullName}
            </h1>
            <p className="mt-1 text-sm text-zinc-600">
              Order ID <span className="font-mono font-medium text-zinc-900">{order.orderId}</span> · Placed on {formattedDate}
            </p>
            {isPaymentPending && (
              <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Your UTR reference has been recorded for manual store verification. Payment is NOT marked as paid until confirmed against our bank / UPI settlement.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-y border-zinc-200 text-sm">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
              Delivery Address
            </h2>
            <p className="font-medium text-zinc-900">{order.customerDetails.fullName}</p>
            <p className="text-zinc-600 mt-0.5">
              {order.customerDetails.addressLine1}
              {order.customerDetails.apartment ? `, ${order.customerDetails.apartment}` : ''}
            </p>
            <p className="text-zinc-600">
              {order.customerDetails.area}, {order.customerDetails.city}, {order.customerDetails.state} -{' '}
              {order.customerDetails.pinCode}
            </p>
            <p className="text-zinc-600 mt-1">Phone: {order.customerDetails.phone}</p>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
              Payment &amp; Fulfillment
            </h2>
            <p className="text-zinc-700">
              Method:{' '}
              <span className="font-medium text-zinc-900">
                {order.paymentMethod === 'cod'
                  ? 'Cash on Delivery'
                  : order.paymentMethodLabel || 'Online Payment (UPI / QR)'}
              </span>
            </p>
            {order.paymentReference && (
              <p className="text-zinc-700">
                Payment Ref:{' '}
                <span className="font-mono font-medium text-zinc-900">{order.paymentReference}</span>
              </p>
            )}
            <p className="text-zinc-700">
              Payment Status:{' '}
              <span
                className={`font-medium ${
                  isPaymentVerified
                    ? 'text-emerald-700'
                    : isPaymentPending
                      ? 'text-amber-700'
                      : 'text-zinc-900'
                }`}
              >
                {paymentBadgeLabel}
              </span>
            </p>
            <p className="text-zinc-700">
              Order Status: <span className="font-medium text-zinc-900">{order.orderStatus}</span>
            </p>
            {order.estimatedDelivery && (
              <p className="text-zinc-700">
                Estimated Delivery:{' '}
                <span className="font-medium text-zinc-900">{order.estimatedDelivery}</span>
              </p>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
            Items Ordered
          </h2>
          <ul className="divide-y divide-zinc-200">
            {order.itemsSnapshot.map((item, idx) => (
              <li key={`${item.productId}-${idx}`} className="py-3 flex items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-md bg-zinc-100 overflow-hidden shrink-0 flex items-center justify-center">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-4 h-4 text-zinc-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-900 truncate">{item.name}</p>
                    <p className="text-xs text-zinc-500 tabular-nums">
                      {item.quantity} × {formatCurrencyINR(item.unitPrice)}
                    </p>
                  </div>
                </div>
                <span className="font-semibold text-zinc-900 tabular-nums shrink-0">
                  {formatCurrencyINR(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-4 space-y-1.5 text-sm">
          <div className="flex justify-between text-zinc-600">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatCurrencyINR(order.subtotal)}</span>
          </div>
          {order.onlineDiscount && order.onlineDiscount > 0 ? (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Online Payment Discount</span>
              <span className="tabular-nums">−{formatCurrencyINR(order.onlineDiscount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-zinc-600">
            <span>Shipping</span>
            <span className="tabular-nums">
              {order.shipping === 0 ? 'Free' : formatCurrencyINR(order.shipping)}
            </span>
          </div>
          <div className="flex justify-between text-zinc-600">
            <span>Taxes</span>
            <span className="tabular-nums">{formatCurrencyINR(order.tax)}</span>
          </div>
          <div className="pt-2 border-t border-zinc-200 flex justify-between font-semibold text-zinc-900">
            <span>Total</span>
            <span className="tabular-nums">{formatCurrencyINR(order.total)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={`/orders/${order.orderId}`}
            className="px-5 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            View Order
          </Link>
          <Link
            to="/shop"
            className="px-5 py-2.5 text-sm font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50 transition-colors"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}
