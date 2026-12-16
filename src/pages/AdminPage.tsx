import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  FolderTree,
  LayoutDashboard,
  MessageSquare,
  Package,
  Settings,
  Shield,
  ShoppingCart,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  fetchAdminAuditLogs,
  fetchAdminContactMessages,
  fetchAllAdminCategories,
  fetchAllAdminCustomers,
  fetchAllAdminOrders,
  fetchAllAdminProducts,
  fetchAllAdminUsers,
} from '../lib/storeService';
import { AdminCategories } from '../components/admin/AdminCategories';
import { AdminCustomers, AdminLogsAndInbox } from '../components/admin/AdminCustomersAndLogs';
import { AdminGate } from '../components/admin/AdminGate';
import { AdminOrders } from '../components/admin/AdminOrders';
import { AdminOverview } from '../components/admin/AdminOverview';
import { AdminProducts } from '../components/admin/AdminProducts';
import { AdminProfileSection, AdminSettings } from '../components/admin/AdminSettingsAndProfile';
import { AdminTeamAccess } from '../components/admin/AdminTeamAccess';
import type {
  AdminAuditLog,
  AdminUser,
  Category,
  ContactMessage,
  Order,
  Product,
  UserProfile,
} from '../types/store';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'inbox'
  | 'team'
  | 'settings'
  | 'profile';

function AdminDashboardContent() {
  const { settings } = useStore();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  useEffect(() => {
    document.title = `Admin Dashboard — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, cats, ords, custs, admins, msgs, logs] = await Promise.all([
        fetchAllAdminProducts(),
        fetchAllAdminCategories(),
        fetchAllAdminOrders(),
        fetchAllAdminCustomers(),
        fetchAllAdminUsers(),
        fetchAdminContactMessages(),
        fetchAdminAuditLogs(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setOrders(ords);
      setCustomers(custs);
      setAdminUsers(admins);
      setMessages(msgs);
      setAuditLogs(logs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const navItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'inbox', label: 'Inbox & Logs', icon: MessageSquare },
    { id: 'team', label: 'Owners & Access', icon: Shield },
    { id: 'settings', label: 'Store Settings', icon: Settings },
    { id: 'profile', label: 'Admin Profile', icon: UserCheck },
  ];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
        <div>
          <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">
            Private Administration
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-zinc-900 tracking-tight">
            {settings.storeName || 'NEXA Store'} Operations
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void loadAdminData()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-zinc-200 bg-white rounded-lg hover:bg-zinc-50 self-start"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{loading ? 'Refreshing...' : 'Refresh Live Data'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== 'orders') setSelectedOrderId(null);
                }}
                className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        <section className="lg:col-span-9 min-w-0">
          {tab === 'overview' && (
            <AdminOverview
              orders={orders}
              products={products}
              customers={customers}
              onReloadAdminData={loadAdminData}
              onOpenOrder={(orderId) => {
                setSelectedOrderId(orderId);
                setTab('orders');
              }}
            />
          )}
          {tab === 'products' && (
            <AdminProducts
              products={products}
              categories={categories}
              onReload={loadAdminData}
            />
          )}
          {tab === 'categories' && (
            <AdminCategories
              categories={categories}
              products={products}
              onReload={loadAdminData}
            />
          )}
          {tab === 'orders' && (
            <AdminOrders
              orders={orders}
              initialSelectedOrderId={selectedOrderId}
              onReload={loadAdminData}
            />
          )}
          {tab === 'customers' && (
            <AdminCustomers
              customers={customers}
              orders={orders}
              adminUsers={adminUsers}
              onReload={loadAdminData}
            />
          )}
          {tab === 'inbox' && (
            <AdminLogsAndInbox
              messages={messages}
              auditLogs={auditLogs}
              onReload={loadAdminData}
            />
          )}
          {tab === 'team' && <AdminTeamAccess />}
          {tab === 'settings' && <AdminSettings />}
          {tab === 'profile' && <AdminProfileSection />}
        </section>
      </div>
    </main>
  );
}

export function AdminPage() {
  const { isAdmin } = useAuth();
  return (
    <AdminGate>
      {isAdmin ? <AdminDashboardContent /> : null}
    </AdminGate>
  );
}
