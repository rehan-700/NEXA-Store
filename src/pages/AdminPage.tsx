import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Crown,
  ExternalLink,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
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
import { BrandLogo } from '../components/BrandLogo';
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

const OWNER_ONLY_TABS: AdminTab[] = ['team', 'settings'];

function AdminDashboardContent() {
  const { user, profile, adminRecord, isOwner, logout } = useAuth();
  const { settings } = useStore();
  const navigate = useNavigate();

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
    document.title = `${isOwner ? 'Owner Workspace' : 'Operations Admin'} — ${settings.storeName || 'NEXA Store'}`;
  }, [isOwner, settings.storeName]);

  useEffect(() => {
    if (!isOwner && OWNER_ONLY_TABS.includes(tab)) {
      setTab('overview');
    }
  }, [isOwner, tab]);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, cats, ords, custs, msgs, admins, logs] = await Promise.all([
        fetchAllAdminProducts(),
        fetchAllAdminCategories(),
        fetchAllAdminOrders(),
        fetchAllAdminCustomers(),
        fetchAdminContactMessages(),
        isOwner ? fetchAllAdminUsers() : Promise.resolve<AdminUser[]>([]),
        isOwner ? fetchAdminAuditLogs() : Promise.resolve<AdminAuditLog[]>([]),
      ]);
      setProducts(prods);
      setCategories(cats);
      setOrders(ords);
      setCustomers(custs);
      setMessages(msgs);
      setAdminUsers(admins);
      setAuditLogs(logs);
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const allNavItems: {
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    ownerOnly?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'inbox', label: isOwner ? 'Inbox & Logs' : 'Inquiries', icon: MessageSquare },
    { id: 'team', label: 'Owners & Access', icon: Shield, ownerOnly: true },
    { id: 'settings', label: 'Store Settings', icon: Settings, ownerOnly: true },
    { id: 'profile', label: 'Admin Profile', icon: UserCheck },
  ];

  const navItems = allNavItems.filter((item) => !item.ownerOnly || isOwner);
  const displayName =
    adminRecord?.fullName || profile?.fullName || user?.displayName || 'Administrator';

  const handleSignOut = async () => {
    await logout();
    navigate('/auth', { replace: true });
  };

  return (
    <div className="min-h-screen bg-zinc-50/70">
      {/* Dedicated Role-Isolated Admin Header Bar */}
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          isOwner
            ? 'bg-zinc-950 text-white border-zinc-800'
            : 'bg-white/95 text-zinc-900 border-zinc-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className={isOwner ? 'invert' : ''}>
              <BrandLogo storeName={settings.storeName || 'NEXA Store'} />
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider rounded-md shrink-0 ${
                isOwner
                  ? 'bg-blue-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {isOwner ? <Crown className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
              <span>{isOwner ? 'Owner Screen' : 'Admin Screen'}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:block text-right">
              <p className={`text-xs font-semibold ${isOwner ? 'text-white' : 'text-zinc-900'}`}>
                {displayName}
              </p>
              <p className={`text-[11px] ${isOwner ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {user?.email}
              </p>
            </div>
            <Link
              to="/"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                isOwner
                  ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                  : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <span>Storefront</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                isOwner
                  ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                  : 'border-zinc-200 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
          <div>
            <p
              className={`text-xs font-medium uppercase tracking-wider ${
                isOwner ? 'text-blue-600' : 'text-emerald-700'
              }`}
            >
              {isOwner
                ? 'Primary Owner Workspace — Full Governance & Settings'
                : 'Operations Admin Workspace — Catalog, Orders & Inquiries'}
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-zinc-900 tracking-tight">
              {settings.storeName || 'NEXA Store'} {isOwner ? 'Control Center' : 'Operations'}
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Active session: <span className="font-medium text-zinc-800">{user?.email}</span> (
              {isOwner ? 'Owner Role' : 'Operations Admin Role'} · separate screen &amp; permissions)
            </p>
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
                      ? isOwner
                        ? 'bg-zinc-900 text-white'
                        : 'bg-emerald-700 text-white'
                      : 'text-zinc-700 hover:bg-zinc-200/60'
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
                canPromote={isOwner}
                onReload={loadAdminData}
              />
            )}
            {tab === 'inbox' && (
              <AdminLogsAndInbox
                messages={messages}
                auditLogs={auditLogs}
                showLogs={isOwner}
                onReload={loadAdminData}
              />
            )}
            {tab === 'team' && isOwner && <AdminTeamAccess />}
            {tab === 'settings' && isOwner && <AdminSettings />}
            {tab === 'profile' && <AdminProfileSection />}
          </section>
        </div>
      </main>
    </div>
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
