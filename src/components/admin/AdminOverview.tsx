import { useState } from 'react';
import { Database, ExternalLink, Plus, QrCode, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  claimLegacyProductsForOwner,
  getMillis,
  seedSampleCatalogByAdmin,
} from '../../lib/storeService';
import { formatCurrencyINR, formatOnlineDiscountLabel } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import type { AdminPaymentProfile, Order, Product } from '../../types/store';

interface AdminOverviewProps {
  orders: Order[];
  products: Product[];
  paymentProfile: AdminPaymentProfile | null;
  onReloadAdminData: () => Promise<void>;
  onOpenOrder: (orderId: string) => void;
  onOpenPaymentTab: () => void;
  onOpenProductsTab: () => void;
}

export function AdminOverview({
  orders,
  products,
  paymentProfile,
  onReloadAdminData,
  onOpenOrder,
  onOpenPaymentTab,
  onOpenProductsTab,
}: AdminOverviewProps) {
  const { isOwner } = useAuth();
  const { settings, serverConfig, refreshCatalog, notify } = useStore();
  const [seeding, setSeeding] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const onlineQrReady = Boolean(
    paymentProfile?.enabled &&
      (paymentProfile.qrCodeImage?.trim() ||
        paymentProfile.upiId?.trim() ||
        paymentProfile.paymentLink?.trim()),
  );
  const onlineDiscountText = formatOnlineDiscountLabel(paymentProfile || undefined);

  const legacyUnownedProducts = isOwner ? products.filter((p) => !p.sellerUid) : [];
  const buyersCount = new Set(
    orders.map((o) => o.userId || o.customerDetails.email.trim().toLowerCase()),
  ).size;

  const pendingOrders = orders.filter((o) =>
    ['Order Placed', 'Confirmed', 'Processing', 'Shipped', 'Out for Delivery'].includes(o.orderStatus),
  ).length;
  const completedOrders = orders.filter((o) => o.orderStatus === 'Delivered').length;
  const totalSales = orders
    .filter((o) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Refunded')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const stats = [
    { label: 'My Orders', value: String(orders.length) },
    { label: 'My Products', value: String(products.length) },
    { label: 'My Buyers', value: String(buyersCount) },
    { label: 'Pending Orders', value: String(pendingOrders) },
    { label: 'Completed Orders', value: String(completedOrders) },
    { label: 'My Sales', value: formatCurrencyINR(totalSales) },
  ];

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const res = await seedSampleCatalogByAdmin();
      await Promise.all([onReloadAdminData(), refreshCatalog()]);
      notify(
        'success',
        `Added ${res.categoriesAdded} categories and ${res.productsAdded} products to your catalog.`,
      );
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to seed sample catalog.'));
    } finally {
      setSeeding(false);
    }
  };

  const handleClaimLegacy = async () => {
    if (legacyUnownedProducts.length === 0) return;
    setClaiming(true);
    try {
      await claimLegacyProductsForOwner(legacyUnownedProducts);
      await Promise.all([onReloadAdminData(), refreshCatalog()]);
      notify(
        'success',
        `Assigned ${legacyUnownedProducts.length} legacy product(s) to your account.`,
      );
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to assign legacy products.'));
    } finally {
      setClaiming(false);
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

      {/* Legacy Product Ownership Claim Banner (Primary Owners only) */}
      {legacyUnownedProducts.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-amber-950">
              {legacyUnownedProducts.length} Legacy Product(s) Missing Seller Ownership
            </h2>
            <p className="text-xs text-amber-900 max-w-2xl leading-relaxed">
              Pre-existing products without a seller owner cannot show your personal Payment QR at checkout until assigned. Assign them to your account so your QR and order routing apply cleanly.
            </p>
          </div>
          <button
            type="button"
            disabled={claiming}
            onClick={() => void handleClaimLegacy()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <UserCheck className="w-4 h-4" />
            <span>{claiming ? 'Assigning...' : 'Assign to My Account'}</span>
          </button>
        </div>
      )}

      {/* Empty Catalog Onboarding (Owner can seed starter catalog; Admin adds their own products) */}
      {products.length === 0 && (
        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Your product catalog is currently empty
            </h2>
            <p className="text-xs text-zinc-600 max-w-xl">
              {isOwner
                ? 'Add products manually in the Products tab, or initialize starter categories and products assigned to your account.'
                : 'Add your own products in the Products tab. Orders and online QR payments for your products stay strictly separated in your workspace.'}
            </p>
          </div>
          {isOwner ? (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedCatalog()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              <span>{seeding ? 'Initializing...' : 'Initialize Starter Catalog'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenProductsTab}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add My First Product</span>
            </button>
          )}
        </div>
      )}

      {/* Per-Admin Payment & Store Readiness Checklist */}
      <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900">
          My Payment &amp; Store Status
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 flex flex-col justify-between gap-2">
            <div className="space-y-1">
              <p className="font-semibold text-zinc-900">My Online Payment (UPI / QR)</p>
              <p className={onlineQrReady ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                {onlineQrReady
                  ? `Active (${paymentProfile?.methodLabel || 'UPI / QR'})${onlineDiscountText ? ` · ${onlineDiscountText}` : ''}`
                  : 'Not configured yet — online payment is disabled for your products until you add your UPI ID, QR, or payment link.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPaymentTab}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline self-start"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{onlineQrReady ? 'Manage My QR Profile' : 'Set Up My QR Profile'}</span>
            </button>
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

      {/* Recent Orders Scoped Strictly to This Admin */}
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-zinc-900">My Recent Orders</h2>
        </div>
        {orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No orders for your products yet.
          </div>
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
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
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
