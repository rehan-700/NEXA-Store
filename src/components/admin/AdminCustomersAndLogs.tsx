import { useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { useStore } from '../../context/StoreContext';
import { db } from '../../lib/firebase';
import { getMillis } from '../../lib/storeService';
import { formatCurrencyINR } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import type { AdminAuditLog, ContactMessage, Order } from '../../types/store';

interface BuyerSummary {
  key: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  orders: Order[];
  totalSpend: number;
  lastOrderMillis: number;
}

export function AdminCustomers({ orders }: { orders: Order[] }) {
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const buyers = useMemo(() => {
    const map = new Map<string, BuyerSummary>();
    for (const ord of orders) {
      const emailLower = ord.customerDetails.email.trim().toLowerCase();
      const key = ord.userId || emailLower;
      const ordMillis = getMillis(ord.createdAt);
      const existing = map.get(key);
      const orderAmount =
        ord.orderStatus !== 'Cancelled' && ord.orderStatus !== 'Refunded'
          ? Number(ord.total || 0)
          : 0;

      if (existing) {
        existing.orders.push(ord);
        existing.totalSpend += orderAmount;
        if (ordMillis > existing.lastOrderMillis) {
          existing.lastOrderMillis = ordMillis;
          existing.fullName = ord.customerDetails.fullName;
          existing.phone = ord.customerDetails.phone;
        }
      } else {
        map.set(key, {
          key,
          userId: ord.userId,
          fullName: ord.customerDetails.fullName,
          email: ord.customerDetails.email,
          phone: ord.customerDetails.phone,
          orders: [ord],
          totalSpend: orderAmount,
          lastOrderMillis: ordMillis,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.lastOrderMillis - a.lastOrderMillis);
  }, [orders]);

  const filtered = buyers.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      b.fullName.toLowerCase().includes(q) ||
      b.email.toLowerCase().includes(q) ||
      b.phone.toLowerCase().includes(q)
    );
  });

  const selectedBuyer = buyers.find((b) => b.key === selectedKey) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-900">
            My Buyers ({filtered.length})
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Shows only customers who have placed orders for your products.
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone..."
          className="w-full sm:w-64 px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">
              No buyers from your orders yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {filtered.map((buyer) => (
                <button
                  key={buyer.key}
                  type="button"
                  onClick={() => setSelectedKey(buyer.key)}
                  className={`w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 transition-colors ${
                    selectedKey === buyer.key ? 'bg-blue-50/40' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-zinc-900 truncate">{buyer.fullName}</p>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">
                      {buyer.email} {buyer.phone ? `· ${buyer.phone}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-xs font-semibold text-zinc-900">
                      {buyer.orders.length} order(s)
                    </p>
                    <p className="text-xs text-zinc-500">{formatCurrencyINR(buyer.totalSpend)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-5">
          {!selectedBuyer ? (
            <p className="text-sm text-zinc-500 text-center py-8">
              Select a buyer to inspect their contact details and orders placed with you.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-900">
                  {selectedBuyer.fullName}
                </h3>
                <p className="text-xs text-zinc-600 break-all">{selectedBuyer.email}</p>
                {selectedBuyer.phone && (
                  <p className="text-xs text-zinc-600">Phone: {selectedBuyer.phone}</p>
                )}
              </div>

              <div className="pt-3 border-t border-zinc-200">
                <p className="text-xs font-semibold text-zinc-800 mb-2">
                  Orders With You ({selectedBuyer.orders.length})
                </p>
                <ul className="divide-y divide-zinc-200 text-xs">
                  {selectedBuyer.orders.map((ord) => (
                    <li key={ord.orderId} className="py-2.5 flex justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono font-medium text-zinc-900 truncate">{ord.orderId}</p>
                        <p className="text-zinc-500">{ord.orderStatus}</p>
                      </div>
                      <span className="font-semibold tabular-nums shrink-0">
                        {formatCurrencyINR(ord.total)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface AdminLogsAndInboxProps {
  messages: ContactMessage[];
  auditLogs: AdminAuditLog[];
  showLogs?: boolean;
  onReload: () => Promise<void>;
}

export function AdminLogsAndInbox({
  messages,
  auditLogs,
  showLogs = true,
  onReload,
}: AdminLogsAndInboxProps) {
  const { notify } = useStore();
  const handleUpdateMessageStatus = async (
    msgId: string,
    status: ContactMessage['status'],
  ) => {
    try {
      await updateDoc(doc(db, 'contactMessages', msgId), { status });
      await onReload();
      notify('success', 'Inquiry status updated.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to update inquiry status.'));
    }
  };

  return (
    <div className="space-y-8">
      <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200">
          <h2 className="font-display text-base font-semibold text-zinc-900">
            Customer Inquiries ({messages.length})
          </h2>
        </div>
        {messages.length === 0 ? (
          <div className="p-6 text-sm text-zinc-500 text-center">No inquiries received yet.</div>
        ) : (
          <div className="divide-y divide-zinc-200">
            {messages.map((m) => (
              <div key={m.messageId} className="p-5 flex flex-col sm:flex-row justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-zinc-900">{m.subject}</p>
                  <p className="text-xs text-zinc-500 break-all">
                    {m.name} ({m.email})
                  </p>
                  <p className="text-xs text-zinc-700 pt-1">{m.message}</p>
                </div>
                <select
                  value={m.status}
                  onChange={(e) =>
                    void handleUpdateMessageStatus(m.messageId, e.target.value as ContactMessage['status'])
                  }
                  className="self-start px-3 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white shrink-0"
                >
                  <option value="new">New</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </section>

      {showLogs && (
        <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-200">
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Admin Audit Logs ({auditLogs.length})
            </h2>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-6 text-sm text-zinc-500 text-center">No audit entries recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200">
                  <tr>
                    <th className="px-5 py-3 font-medium">Timestamp</th>
                    <th className="px-5 py-3 font-medium">Admin</th>
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-5 py-3 font-medium">Target</th>
                    <th className="px-5 py-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {auditLogs.map((log) => (
                    <tr key={log.logId}>
                      <td className="px-5 py-3 text-zinc-500 tabular-nums whitespace-nowrap">
                        {getMillis(log.timestamp)
                          ? new Date(getMillis(log.timestamp)).toLocaleString('en-IN')
                          : '—'}
                      </td>
                      <td className="px-5 py-3 text-zinc-700">{log.adminEmail}</td>
                      <td className="px-5 py-3 font-mono font-medium text-zinc-900">{log.action}</td>
                      <td className="px-5 py-3 font-mono text-zinc-600">{log.target}</td>
                      <td className="px-5 py-3 text-zinc-600">{log.details || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
