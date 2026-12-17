import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ShieldAlert } from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { SearchOverlay } from './components/SearchOverlay';
import { ToastContainer } from './components/ToastContainer';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider } from './context/StoreContext';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ContactPage } from './pages/ContactPage';
import { FaqPage } from './pages/FaqPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { PolicyPage } from './pages/PolicyPage';
import { ProductDetailsPage } from './pages/ProductDetailsPage';
import { ShopPage } from './pages/ShopPage';

function AdminCustomerSideBlocked() {
  const { user, isOwner, logout } = useAuth();
  const navigate = useNavigate();

  const handleSwitchToCustomer = async () => {
    await logout();
    navigate('/auth', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      <header className="h-16 bg-white border-b border-zinc-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        <BrandLogo storeName="NEXA Store" to="/admin" />
        <button
          type="button"
          onClick={() => void handleSwitchToCustomer()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 bg-white text-zinc-700 rounded-lg hover:bg-zinc-50 whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-xl font-semibold text-zinc-900">
              Admin Email Restricted from Customer Side
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Your signed-in account (<span className="font-medium text-zinc-900 break-all">{user?.email}</span>) has{' '}
              <span className="font-medium text-zinc-900">{isOwner ? 'Store Owner' : 'Admin'}</span>{' '}
              access. Administrator emails cannot browse, shop, or place orders on the customer side.
            </p>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Use your isolated Admin Dashboard to manage your own products, QR payment profile, and orders, or sign out and sign in with a separate non-admin email to use the customer store.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <Link
              to="/admin"
              className="w-full py-2.5 px-4 text-center text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Open My Admin Dashboard
            </Link>
            <button
              type="button"
              onClick={() => void handleSwitchToCustomer()}
              className="w-full py-2.5 px-4 text-sm font-medium border border-zinc-200 bg-white text-zinc-800 rounded-lg hover:bg-zinc-50 transition-colors"
            >
              Sign Out &amp; Use a Customer Email
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

function AppShell() {
  const location = useLocation();
  const { user, isAdmin, authReady } = useAuth();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isAuthRoute = location.pathname.startsWith('/auth');

  if (authReady && user && isAdmin && !isAdminRoute && !isAuthRoute) {
    return (
      <>
        <ToastContainer />
        <AdminCustomerSideBlocked />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900">
      {!isAdminRoute && <Navbar />}
      {!isAdminRoute && <SearchOverlay />}
      {!isAdminRoute && <CartDrawer />}
      <ToastContainer />

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/product/:id" element={<ProductDetailsPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-confirmation/:orderId" element={<OrderConfirmationPage />} />
          <Route path="/orders/:orderId" element={<OrderTrackingPage />} />
          <Route path="/track-order" element={<OrderTrackingPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/about" element={<PolicyPage title="About Us" policyKey="aboutUs" />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route
            path="/privacy-policy"
            element={<PolicyPage title="Privacy Policy" policyKey="privacyPolicy" />}
          />
          <Route
            path="/terms"
            element={<PolicyPage title="Terms & Conditions" policyKey="termsAndConditions" />}
          />
          <Route
            path="/shipping-policy"
            element={<PolicyPage title="Shipping Policy" policyKey="shippingPolicy" />}
          />
          <Route
            path="/refund-policy"
            element={<PolicyPage title="Return & Refund Policy" policyKey="returnAndRefundPolicy" />}
          />
          <Route
            path="/cancellation-policy"
            element={<PolicyPage title="Cancellation Policy" policyKey="cancellationPolicy" />}
          />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>

      {!isAdminRoute && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <BrowserRouter>
            <AppShell />
          </BrowserRouter>
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
