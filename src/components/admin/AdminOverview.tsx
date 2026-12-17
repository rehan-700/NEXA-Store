import { useState } from 'react';
import { Database, ExternalLink } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getMillis, seedSampleCatalogByAdmin } from '../../lib/storeService';
import { formatCurrencyINR } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import type { Order, Product, UserProfile } from '../../types/store';

interface AdminOverviewProps {
  orders: Order[];
  products: Product[];
  customers: UserProfile[];
  onReloadAdminData: () => Promise<void>;
  onOpenOrder: (orderId: string) => void;
}

export function AdminOverview({
  orders,
  products,
  customers,
  onReloadAdminData,
  onOpenOrder,
}: AdminOverviewProps) {
  const { settings, serverConfig, refreshCatalog, notify } = useStore();
  const [seeding, setSeeding] = useState(false);

  const onlinePay = settings.onlinePaymentSettings;
  const onlineQrReady = Boolean(
    onlinePay?.enabled && (onlinePay.qrCodeImage?.trim() || onlinePay.upiId?.trim()),
  );

  const pendingOrders = orders.filter((o) =>
    ['Order Placed', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery'].includes(o.orderStatus),
  ).length;
  const completedOrders = orders.filter((o) => o.orderStatus === 'Delivered').length;
  const totalSales = orders
    .filter((o) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Refunded')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const stats = [
    { label: 'Total Orders', value: String(orders.length) },
    { label: 'Total Products', value: String(products.length) },
    { label: 'Total Customers', value: String(customers.length) },
    { label: 'Pending Orders', value: String(pendingOrders) },
    { label: 'Completed Orders', value: String(completedOrders) },
    { label: 'Total Sales', value: formatCurrencyINR(totalSales) },
  ];

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const res = await seedSampleCatalogByAdmin();
      await Promise.all([onReloadAdminData(), refreshCatalog()]);
      notify(
        'success',
        `Added ${res.categoriesAdded} categories and ${res.productsAdded} products to Firestore.`,
      );
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to seed sample catalog.'));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white border border-zinc-200 rounded-xl p-4">
            <p className="text-xs text-zinc-500">{stat.label}</p>
            <p className="mt-1.5 font-display text-xl font-semibold text-zinc-900 tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Explicit Admin Action to Seed Initial Catalog if Empty */}
      {products.length === 0 && (
        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Your Firestore catalog is currently empty
            </h2>
            <p className="text-xs text-zinc-600 max-w-xl">
              Add products manually in the Products tab, or initialize the store with 4 starter categories and 4 products using the generated studio photography.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedCatalog()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'Initializing...' : 'Initialize Starter Catalog'}</span>
          </button>
        </div>
      )}

      {/* Payment & Store Readiness Checklist */}
      <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900">
          Store Payment &amp; Notification Status
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
            <p className="font-semibold text-zinc-900">Online Payment (UPI / QR Code)</p>
            <p className={onlineQrReady ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
              {onlineQrReady
                ? `Active (${onlinePay.methodLabel || 'UPI / QR'})`
                : 'Not configured yet (add your UPI ID or QR Code in Store Settings)'}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
            <p className="font-semibold text-zinc-900">Cash on Delivery (COD)</p>
            <p className={settings.shippingSettings.codEnabled ? 'text-emerald-700 font-medium' : 'text-zinc-600'}>
              {settings.shippingSettings.codEnabled ? 'Enabled at Checkout' : 'Disabled'}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
            <p className="font-semibold text-zinc-900">Order Email Notifications</p>
            <p className={serverConfig.emailConfigured ? 'text-emerald-700 font-medium' : 'text-zinc-600'}>
              {serverConfig.emailConfigured
                ? 'Configured (SMTP active)'
                : 'Optional (add SMTP_* environment vars for email alerts)'}
            </p>
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-zinc-900">Recent Orders</h2>
        </div>
        {orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">No orders placed yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-6 py-3 font-medium">Order ID</th>
                  <th className="px-6 py-3 font-medium">Customer</th>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Payment</th>
                  <th className="px-6 py-3 font-medium text-right">Total</th>
                  <th className="px-6 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {orders.slice(0, 8).map((ord) => (
                  <tr key={ord.orderId} className="hover:bg-zinc-50/70">
                    <td className="px-6 py-3.5 font-mono text-xs font-medium text-zinc-900">
                      {ord.orderId}
                    </td>
                    <td className="px-6 py-3.5 text-zinc-700">{ord.customerDetails.fullName}</td>
                    <td className="px-6 py-3.5 text-xs text-zinc-500 tabular-nums">
                      {getMillis(ord.createdAt)
                        ? new Date(getMillis(ord.createdAt)).toLocaleDateString('en-IN')
                        : '—'}
                    </td>
                    <td className="px-6 py-3.5 text-xs font-medium text-zinc-800">{ord.orderStatus}</td>
                    <td className="px-6 py-3.5 text-xs text-zinc-600 capitalize">
                      {ord.paymentStatus.replace(/_/g, ' ')}
                    </td>
                    <td className="px-6 py-3.5 text-right font-semibold text-zinc-900 tabular-nums">
                      {formatCurrencyINR(ord.total)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(ord.orderId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                      >
                        <span>Manage</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
