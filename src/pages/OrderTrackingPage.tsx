import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Package, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  fetchCustomerOrders,
  fetchOrderById,
  getMillis,
  requestOrderCancellation,
} from '../lib/storeService';
import { formatCurrencyINR, ORDER_STATUS_SEQUENCE } from '../utils/commerce';
import { getSafeErrorMessage } from '../utils/security';
import { ConfirmModal } from '../components/ConfirmModal';
import type { Order } from '../types/store';

export function OrderTrackingPage() {
  const { orderId } = useParams<{ orderId?: string }>();
  const { user, authReady } = useAuth();
  const { settings, notify } = useStore();
  const navigate = useNavigate();

  const [lookupId, setLookupId] = useState(orderId || '');
  const [order, setOrder] = useState<Order | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    document.title = `Order Tracking — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    if (!authReady || !user) return;
    fetchCustomerOrders(user.uid)
      .then((list) => setRecentOrders(list))
      .catch(() => setRecentOrders([]));
  }, [authReady, user]);

  useEffect(() => {
    if (!authReady || !user || !orderId) return;
    setLookupId(orderId);
    setLoading(true);
    setErrorMsg('');
    fetchOrderById(orderId)
      .then((res) => {
        if (!res) {
          setErrorMsg('Order could not be found or belongs to a different account.');
          setOrder(null);
        } else {
          setOrder(res);
        }
      })
      .catch(() => {
        setErrorMsg('Order could not be accessed with your current account.');
        setOrder(null);
      })
      .finally(() => setLoading(false));
  }, [authReady, user, orderId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupId.trim();
    if (!cleaned) return;
    navigate(`/orders/${encodeURIComponent(cleaned)}`);
  };

  const handleRequestCancel = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      await requestOrderCancellation(
        order.orderId,
        cancelReason.trim() || 'Requested by customer before shipment.',
      );
      setOrder({
        ...order,
        cancellationRequested: true,
        cancellationReason: cancelReason.trim() || 'Requested by customer before shipment.',
      });
      notify('success', 'Cancellation request submitted for store review.');
      setCancelModalOpen(false);
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to submit cancellation request.'));
    } finally {
      setCancelling(false);
    }
  };

  const isTerminalBranch =
    order?.orderStatus === 'Cancelled' ||
    order?.orderStatus === 'Refund Initiated' ||
    order?.orderStatus === 'Refunded';

  const currentStageIndex = order ? ORDER_STATUS_SEQUENCE.indexOf(order.orderStatus) : -1;

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold text-zinc-900 tracking-tight">
          Track Your Order
        </h1>
        <p className="mt-1.5 text-sm text-zinc-500">
          Inspect live fulfillment milestones for your NEXA Store orders.
        </p>
      </div>

      {!authReady ? (
        <div className="py-12 text-center text-sm text-zinc-500">Loading...</div>
      ) : !user ? (
        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-8 text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            Sign in to view your order tracking
          </h2>
          <p className="text-sm text-zinc-600 max-w-md mx-auto">
            Order details and delivery addresses are protected and accessible only to the customer who placed the order.
          </p>
          <Link
            to="/auth"
            state={{ from: orderId ? `/orders/${orderId}` : '/track-order' }}
            className="inline-block px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
          >
            Sign In
          </Link>
        </div>
      ) : (
        <>
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <label htmlFor="track-order-id" className="sr-only">
                Order ID
              </label>
              <input
                id="track-order-id"
                type="text"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Enter Order ID (e.g. NX-...)"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 whitespace-nowrap"
            >
              Track Order
            </button>
          </form>

          {loading ? (
            <div className="p-8 border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
              Retrieving order status...
            </div>
          ) : errorMsg ? (
            <div className="p-6 border border-red-200 bg-red-50 rounded-xl text-sm text-red-700">
              {errorMsg}
            </div>
          ) : order ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
                <div>
                  <p className="text-xs text-zinc-500">Order ID</p>
                  <h2 className="font-mono text-lg font-semibold text-zinc-900">{order.orderId}</h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Placed {getMillis(order.createdAt) ? new Date(getMillis(order.createdAt)).toLocaleDateString('en-IN') : ''} ·{' '}
                    {order.paymentMethod === 'cod'
                      ? 'Cash on Delivery'
                      : order.paymentMethodLabel || 'Online Payment (UPI / QR)'}{' '}
                    (
                    <span
                      className={`font-medium ${
                        order.paymentStatus === 'paid'
                          ? 'text-emerald-700'
                          : order.paymentStatus === 'pending_verification'
                            ? 'text-amber-700'
                            : 'text-zinc-700'
                      }`}
                    >
                      {order.paymentStatus === 'paid'
                        ? 'Verified Paid'
                        : order.paymentStatus === 'pending_verification'
                          ? 'Pending Verification (Not Paid Yet)'
                          : order.paymentStatus === 'cod_pending'
                            ? 'Unpaid (COD)'
                            : order.paymentStatus.replace(/_/g, ' ')}
                    </span>
                    )
                    {order.paymentReference ? (
                      <>
                        {' '}
                        · Ref <span className="font-mono text-zinc-700">{order.paymentReference}</span>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-zinc-500">Current Status</p>
                  <p className="text-base font-semibold text-blue-600">{order.orderStatus}</p>
                  <p className="text-sm font-semibold text-zinc-900 tabular-nums mt-0.5">
                    {formatCurrencyINR(order.total)}
                  </p>
                </div>
              </div>

              {/* Tracking Timeline */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-5">
                  Fulfillment Timeline
                </h3>

                {isTerminalBranch ? (
                  <div className="p-4 rounded-lg border border-zinc-200 bg-zinc-50 space-y-1">
                    <p className="text-sm font-semibold text-zinc-900">{order.orderStatus}</p>
                    <p className="text-xs text-zinc-600">
                      Payment status: {order.paymentStatus.replace(/_/g, ' ')}
                    </p>
                  </div>
                ) : (
                  <ol className="grid grid-cols-1 sm:grid-cols-6 gap-4">
                    {ORDER_STATUS_SEQUENCE.map((stage, idx) => {
                      const completed = currentStageIndex >= idx;
                      const current = currentStageIndex === idx;
                      return (
                        <li key={stage} className="flex sm:flex-col items-center sm:items-start gap-3">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold border shrink-0 ${
                              completed
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'bg-white border-zinc-300 text-zinc-400'
                            }`}
                          >
                            {completed ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                          </div>
                          <div>
                            <p
                              className={`text-xs font-medium ${
                                current
                                  ? 'text-blue-600 font-semibold'
                                  : completed
                                    ? 'text-zinc-900'
                                    : 'text-zinc-400'
                              }`}
                            >
                              {stage}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {/* Items Snapshot */}
              <div className="pt-6 border-t border-zinc-200">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
                  Items in Order
                </h3>
                <ul className="divide-y divide-zinc-200">
                  {order.itemsSnapshot.map((item, idx) => (
                    <li key={`${item.productId}-${idx}`} className="py-3 flex items-center justify-between gap-4 text-sm">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-md bg-zinc-100 overflow-hidden shrink-0 flex items-center justify-center">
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
                            Qty {item.quantity} × {formatCurrencyINR(item.unitPrice)}
                          </p>
                        </div>
                      </div>
                      <span className="font-medium text-zinc-900 tabular-nums">
                        {formatCurrencyINR(item.lineTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Cancellation Request */}
              {!isTerminalBranch && order.orderStatus !== 'Delivered' && (
                <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-4">
                  {order.cancellationRequested ? (
                    <p className="text-xs text-amber-700 font-medium">
                      Cancellation request submitted ({order.cancellationReason}). Pending store review.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-zinc-500">
                        Need to cancel before delivery? Submit a cancellation request.
                      </p>
                      <button
                        type="button"
                        onClick={() => setCancelModalOpen(true)}
                        className="px-4 py-2 text-xs font-medium border border-red-200 text-red-700 rounded-lg hover:bg-red-50"
                      >
                        Request Cancellation
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : null}

          {/* Recent Customer Orders */}
          {recentOrders.length > 0 && (
            <section className="space-y-3 pt-4">
              <h2 className="font-display text-lg font-semibold text-zinc-900">Your Recent Orders</h2>
              <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-200 bg-white">
                {recentOrders.slice(0, 6).map((ord) => (
                  <Link
                    key={ord.orderId}
                    to={`/orders/${ord.orderId}`}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-zinc-50 transition-colors"
                  >
                    <div>
                      <p className="font-mono text-sm font-medium text-zinc-900">{ord.orderId}</p>
                      <p className="text-xs text-zinc-500">
                        {ord.itemsSnapshot.length} item(s) · {ord.orderStatus}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-zinc-900 tabular-nums">
                      {formatCurrencyINR(ord.total)}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <ConfirmModal
        open={cancelModalOpen}
        title="Request Order Cancellation"
        description="Submit a cancellation request for this order? An administrator will review and process any applicable refund."
        confirmLabel="Submit Request"
        destructive
        loading={cancelling}
        onCancel={() => setCancelModalOpen(false)}
        onConfirm={() => void handleRequestCancel()}
      />
    </main>
  );
}
