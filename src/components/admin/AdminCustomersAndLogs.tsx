import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { getMillis } from '../../lib/storeService';
import { formatCurrencyINR } from '../../utils/commerce';
import type { AdminAuditLog, ContactMessage, Order, UserProfile } from '../../types/store';

interface AdminCustomersAndLogsProps {
  customers: UserProfile[];
  orders: Order[];
  messages: ContactMessage[];
  auditLogs: AdminAuditLog[];
  onReload: () => Promise<void>;
}

export function AdminCustomers({
  customers,
  orders,
}: {
  customers: UserProfile[];
  orders: Order[];
}) {
  const [search, setSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
    );
  });

  const selectedCustomer = customers.find((c) => c.uid === selectedUid) || null;
  const customerOrders = selectedUid ? orders.filter((o) => o.userId === selectedUid) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-zinc-900">
          Customers ({filtered.length})
        </h2>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone..."
          className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg w-64"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500">No customers found.</div>
          ) : (
            <div className="divide-y divide-zinc-200">
              {filtered.map((cust) => {
                const custOrders = orders.filter((o) => o.userId === cust.uid);
                const spend = custOrders.reduce((s, o) => s + o.total, 0);
                return (
                  <button
                    key={cust.uid}
                    type="button"
                    onClick={() => setSelectedUid(cust.uid)}
                    className={`w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 transition-colors ${
                      selectedUid === cust.uid ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-zinc-900 truncate">
                        {cust.fullName}
                        {cust.deleteRequested ? (
                          <span className="ml-2 text-xs text-red-600">(Deletion Requested)</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-zinc-500 truncate">
                        {cust.email} {cust.phone ? `· ${cust.phone}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-xs font-semibold text-zinc-900">
                        {custOrders.length} order(s)
                      </p>
                      <p className="text-xs text-zinc-500">{formatCurrencyINR(spend)}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-5">
          {!selectedCustomer ? (
            <p className="text-sm text-zinc-500 text-center py-8">
              Select a customer to inspect contact details and order history.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-900">
                  {selectedCustomer.fullName}
                </h3>
                <p className="text-xs text-zinc-600">{selectedCustomer.email}</p>
                {selectedCustomer.phone && (
                  <p className="text-xs text-zinc-600">Phone: {selectedCustomer.phone}</p>
                )}
              </div>

              <div className="pt-3 border-t border-zinc-200">
                <p className="text-xs font-semibold text-zinc-800 mb-2">
                  Order History ({customerOrders.length})
                </p>
                {customerOrders.length === 0 ? (
                  <p className="text-xs text-zinc-500">No orders placed by this customer.</p>
                ) : (
                  <ul className="divide-y divide-zinc-200 text-xs">
                    {customerOrders.map((ord) => (
                      <li key={ord.orderId} className="py-2.5 flex justify-between">
                        <div>
                          <p className="font-mono font-medium text-zinc-900">{ord.orderId}</p>
                          <p className="text-zinc-500">{ord.orderStatus}</p>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {formatCurrencyINR(ord.total)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminLogsAndInbox({
  messages,
  auditLogs,
  onReload,
}: Pick<AdminCustomersAndLogsProps, 'messages' | 'auditLogs' | 'onReload'>) {
  const handleUpdateMessageStatus = async (
    msgId: string,
    status: ContactMessage['status'],
  ) => {
    await updateDoc(doc(db, 'contactMessages', msgId), { status });
    await onReload();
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
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-zinc-900">{m.subject}</p>
                  <p className="text-xs text-zinc-500">
                    {m.name} ({m.email})
                  </p>
                  <p className="text-xs text-zinc-700 pt-1">{m.message}</p>
                </div>
                <select
                  value={m.status}
                  onChange={(e) =>
                    void handleUpdateMessageStatus(m.messageId, e.target.value as ContactMessage['status'])
                  }
                  className="self-start px-3 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white"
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
    </div>
  );
}
