import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { getAuthHeader, getMillis, updateAdminOrder } from '../../lib/storeService';
import {
  ALL_ORDER_STATUSES,
  canTransitionOrderStatus,
  formatCurrencyINR,
} from '../../utils/commerce';
import type { Order, OrderStatus, PaymentStatus } from '../../types/store';

interface AdminOrdersProps {
  orders: Order[];
  initialSelectedOrderId?: string | null;
  onReload: () => Promise<void>;
}

export function AdminOrders({ orders, initialSelectedOrderId, onReload }: AdminOrdersProps) {
  const { user } = useAuth();
  const { serverConfig, notify } = useStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const [nextStatus, setNextStatus] = useState<OrderStatus>('Confirmed');
  const [nextPaymentStatus, setNextPaymentStatus] = useState<PaymentStatus>('cod_pending');
  const [estimatedDelivery, setEstimatedDelivery] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    if (initialSelectedOrderId) {
      const found = orders.find((o) => o.orderId === initialSelectedOrderId);
      if (found) openOrder(found);
    }
  }, [initialSelectedOrderId, orders]);

  const openOrder = (ord: Order) => {
    setSelectedOrder(ord);
    setNextStatus(ord.orderStatus);
    setNextPaymentStatus(ord.paymentStatus);
    setEstimatedDelivery(ord.estimatedDelivery || '');
    setInternalNotes(ord.internalNotes || '');
  };

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderId.toLowerCase().includes(q) ||
      o.customerDetails.fullName.toLowerCase().includes(q) ||
      o.customerDetails.email.toLowerCase().includes(q)
    );
  });

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    if (!canTransitionOrderStatus(selectedOrder.orderStatus, nextStatus)) {
      notify(
        'error',
        `Transition from "${selectedOrder.orderStatus}" to "${nextStatus}" is not permitted.`,
      );
      return;
    }

    setSaving(true);
    try {
      const history = [...(selectedOrder.statusHistory || [])];
      if (nextStatus !== selectedOrder.orderStatus) {
        history.push({
          status: nextStatus,
          updatedBy: user?.email || 'admin',
          timestamp: new Date().toISOString(),
        });
      }

      await updateAdminOrder(selectedOrder.orderId, {
        orderStatus: nextStatus,
        paymentStatus: nextPaymentStatus,
        estimatedDelivery,
        internalNotes,
        statusHistory: history.slice(-30),
      });

      if (nextStatus !== selectedOrder.orderStatus) {
        const headers = {
          'Content-Type': 'application/json',
          ...(await getAuthHeader()),
        };
        void fetch('/api/notifications/order-event', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            to: selectedOrder.customerDetails.email,
            orderId: selectedOrder.orderId,
            eventType: nextStatus === 'Cancelled' ? 'order_cancelled' : 'status_updated',
            statusLabel: nextStatus,
            total: selectedOrder.total,
          }),
        });
      }

      await onReload();
      setSelectedOrder(null);
      notify('success', `Order ${selectedOrder.orderId} updated.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setSaving(false);
    }
  };

  const handleInitiateRefund = async () => {
    if (!selectedOrder) return;
    if (!selectedOrder.razorpayPaymentId) {
      notify('error', 'No Razorpay payment ID recorded for this order.');
      return;
    }
    setRefunding(true);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(await getAuthHeader()),
      };
      const res = await fetch('/api/payments/razorpay/refund', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          razorpayPaymentId: selectedOrder.razorpayPaymentId,
          amountRupees: selectedOrder.total,
          notes: `Admin refund for ${selectedOrder.orderId}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Refund API request failed.');
      }

      const history = [
        ...(selectedOrder.statusHistory || []),
        {
          status: 'Refund Initiated' as OrderStatus,
          note: `Razorpay Refund ID: ${data.refundId}`,
          updatedBy: user?.email || 'admin',
          timestamp: new Date().toISOString(),
        },
      ];
      await updateAdminOrder(selectedOrder.orderId, {
        orderStatus: 'Refund Initiated',
        paymentStatus: 'refund_initiated',
        internalNotes: `${internalNotes}\nRazorpay Refund ID: ${data.refundId}`.trim(),
        statusHistory: history.slice(-30),
      });
      await onReload();
      setSelectedOrder(null);
      notify('success', `Razorpay refund initiated (${data.refundId}).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Refund failed.');
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-zinc-900">
          Orders ({filtered.length})
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, name, email..."
            className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg w-56"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
          >
            <option value="all">All Statuses</option>
            {ALL_ORDER_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">No matching orders found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-5 py-3 font-medium">Order ID</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Order Status</th>
                  <th className="px-5 py-3 font-medium">Payment</th>
                  <th className="px-5 py-3 font-medium text-right">Total</th>
                  <th className="px-5 py-3 font-medium text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((ord) => (
                  <tr key={ord.orderId} className="hover:bg-zinc-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-zinc-900">
                      {ord.orderId}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-zinc-900 text-xs">{ord.customerDetails.fullName}</p>
                      <p className="text-[11px] text-zinc-500">{ord.customerDetails.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-zinc-500 tabular-nums">
                      {getMillis(ord.createdAt)
                        ? new Date(getMillis(ord.createdAt)).toLocaleDateString('en-IN')
                        : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium text-zinc-800">
                      {ord.orderStatus}
                      {ord.cancellationRequested && ord.orderStatus !== 'Cancelled' && (
                        <span className="block text-[11px] text-amber-700">Cancel Requested</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-zinc-600 capitalize">
                      {ord.paymentMethod.toUpperCase()} · {ord.paymentStatus.replace(/_/g, ' ')}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-zinc-900 tabular-nums">
                      {formatCurrencyINR(ord.total)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openOrder(ord)}
                        className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg hover:bg-zinc-50"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Details & Fulfillment Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-zinc-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-zinc-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-200">
              <div>
                <p className="font-mono text-sm font-semibold text-zinc-900">
                  {selectedOrder.orderId}
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Customer: {selectedOrder.customerDetails.fullName} ({selectedOrder.customerDetails.phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="p-1.5 text-zinc-400 hover:text-zinc-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-zinc-50 p-4 rounded-lg border border-zinc-200">
              <div>
                <p className="font-semibold text-zinc-900 mb-1">Shipping Address</p>
                <p className="text-zinc-600">{selectedOrder.customerDetails.addressLine1}</p>
                {selectedOrder.customerDetails.apartment && (
                  <p className="text-zinc-600">{selectedOrder.customerDetails.apartment}</p>
                )}
                <p className="text-zinc-600">
                  {selectedOrder.customerDetails.area}, {selectedOrder.customerDetails.city},{' '}
                  {selectedOrder.customerDetails.state} - {selectedOrder.customerDetails.pinCode}
                </p>
                {selectedOrder.customerDetails.instructions && (
                  <p className="text-zinc-500 mt-1">Notes: {selectedOrder.customerDetails.instructions}</p>
                )}
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-zinc-900 mb-1">Financial Summary</p>
                <p className="text-zinc-600">Subtotal: {formatCurrencyINR(selectedOrder.subtotal)}</p>
                <p className="text-zinc-600">Shipping: {formatCurrencyINR(selectedOrder.shipping)}</p>
                <p className="text-zinc-600">Tax: {formatCurrencyINR(selectedOrder.tax)}</p>
                <p className="font-semibold text-zinc-900">Total: {formatCurrencyINR(selectedOrder.total)}</p>
                {selectedOrder.razorpayPaymentId && (
                  <p className="font-mono text-[11px] text-zinc-500 pt-1">
                    RZP Pay ID: {selectedOrder.razorpayPaymentId}
                  </p>
                )}
              </div>
            </div>

            {selectedOrder.cancellationRequested && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                Customer requested cancellation: {selectedOrder.cancellationReason}
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-zinc-900 mb-2">Items</p>
              <ul className="divide-y divide-zinc-200 border border-zinc-200 rounded-lg text-xs">
                {selectedOrder.itemsSnapshot.map((item, idx) => (
                  <li key={idx} className="px-3.5 py-2.5 flex justify-between">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatCurrencyINR(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <form onSubmit={handleSaveOrder} className="space-y-4 pt-2 border-t border-zinc-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Order Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-lg bg-white"
                  >
                    {ALL_ORDER_STATUSES.map((st) => (
                      <option
                        key={st}
                        value={st}
                        disabled={!canTransitionOrderStatus(selectedOrder.orderStatus, st)}
                      >
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Payment Status</label>
                  <select
                    value={nextPaymentStatus}
                    onChange={(e) => setNextPaymentStatus(e.target.value as PaymentStatus)}
                    className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-lg bg-white"
                  >
                    <option value="cod_pending">COD Pending</option>
                    <option value="pending_verification">Pending Verification</option>
                    <option value="paid">Paid</option>
                    <option value="failed">Failed</option>
                    <option value="refund_initiated">Refund Initiated</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Estimated Delivery Note
                </label>
                <input
                  type="text"
                  value={estimatedDelivery}
                  onChange={(e) => setEstimatedDelivery(e.target.value)}
                  placeholder="e.g. Expected by 20 Dec"
                  className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Internal Admin Notes
                </label>
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {selectedOrder.paymentMethod === 'razorpay' &&
                selectedOrder.razorpayPaymentId &&
                selectedOrder.paymentStatus !== 'refunded' ? (
                  <button
                    type="button"
                    disabled={!serverConfig.razorpayConfigured || refunding}
                    onClick={() => void handleInitiateRefund()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-red-200 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{refunding ? 'Initiating Refund...' : 'Initiate Razorpay Refund'}</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="px-4 py-2 text-xs font-medium border border-zinc-200 rounded-lg"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    {saving ? 'Saving...' : 'Update Order'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
