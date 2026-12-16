import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { SearchOverlay } from './components/SearchOverlay';
import { ToastContainer } from './components/ToastContainer';
import { AuthProvider } from './context/AuthContext';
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

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <BrowserRouter>
            <div className="min-h-screen flex flex-col bg-white text-zinc-900">
              <Navbar />
              <SearchOverlay />
              <CartDrawer />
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

              <Footer />
            </div>
          </BrowserRouter>
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
