import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchActiveCategories,
  fetchActiveProducts,
  fetchStoreSettings,
  fetchUserCart,
  syncUserCart,
} from '../lib/storeService';
import { DEFAULT_STORE_SETTINGS } from '../lib/storeDefaults';
import { useAuth } from './AuthContext';
import type { CartItem, Category, Product, StoreSettings } from '../types/store';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface ServerConfigStatus {
  emailConfigured: boolean;
}

interface StoreContextValue {
  settings: StoreSettings;
  categories: Category[];
  products: Product[];
  loadingCatalog: boolean;
  catalogError: string | null;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  announcementDismissed: boolean;
  dismissAnnouncement: () => void;
  serverConfig: ServerConfigStatus;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;
  refreshCatalog: () => Promise<void>;
  addToCart: (product: Product, quantity: number, selectedVariations?: Record<string, string>) => boolean;
  updateCartQuantity: (index: number, quantity: number) => void;
  updateCartVariation: (index: number, variationName: string, option: string) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => Promise<void>;
}

const GUEST_CART_KEY = 'nexa_store_guest_cart_v1';

const StoreContext = createContext<StoreContextValue | null>(null);

function sameVariations(a?: Record<string, string>, b?: Record<string, string>): boolean {
  const keysA = Object.keys(a || {}).sort();
  const keysB = Object.keys(b || {}).sort();
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k, idx) => k === keysB[idx] && a?.[k] === b?.[k]);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, authReady } = useAuth();
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [serverConfig, setServerConfig] = useState<ServerConfigStatus>({
    emailConfigured: false,
  });

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [fetchedSettings, fetchedCategories, fetchedProducts] = await Promise.all([
        fetchStoreSettings(),
        fetchActiveCategories(),
        fetchActiveProducts(60),
      ]);
      setSettings(fetchedSettings);
      setCategories(fetchedCategories);
      setProducts(fetchedProducts);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load store catalog.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
    fetch('/api/payments/config-status')
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.toLowerCase().includes('application/json')) return null;
        return r.json();
      })
      .then((data) => {
        if (data && typeof data === 'object' && 'emailConfigured' in data) {
          setServerConfig({ emailConfigured: Boolean((data as { emailConfigured?: boolean }).emailConfigured) });
        }
      })
      .catch(() => {
        // Static deployment or offline: keep safe defaults
      });
  }, [refreshCatalog]);

  // Sync cart with Firestore when customer signs in (never sync carts for admin accounts)
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      try {
        const raw = localStorage.getItem(GUEST_CART_KEY);
        setCart(raw ? (JSON.parse(raw) as CartItem[]) : []);
      } catch {
        setCart([]);
      }
      return;
    }

    if (isAdmin) {
      setCart([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const remoteCart = await fetchUserCart(user.uid);
        let guestItems: CartItem[] = [];
        try {
          const raw = localStorage.getItem(GUEST_CART_KEY);
          guestItems = raw ? (JSON.parse(raw) as CartItem[]) : [];
        } catch {
          guestItems = [];
        }

        const merged = [...remoteCart];
        for (const gItem of guestItems) {
          const gSeller = (gItem.sellerUid || '').trim() || 'legacy_store';
          if (merged.length > 0) {
            const firstSeller = (merged[0].sellerUid || '').trim() || 'legacy_store';
            if (firstSeller !== gSeller) continue;
          }
          const existingIdx = merged.findIndex(
            (m) =>
              m.productId === gItem.productId &&
              sameVariations(m.selectedVariations, gItem.selectedVariations),
          );
          if (existingIdx >= 0) {
            merged[existingIdx] = {
              ...merged[existingIdx],
              quantity: Math.min(
                merged[existingIdx].maxStock || 50,
                merged[existingIdx].quantity + gItem.quantity,
              ),
            };
          } else {
            merged.push(gItem);
          }
        }

        if (!cancelled) {
          setCart(merged);
          if (guestItems.length > 0) {
            localStorage.removeItem(GUEST_CART_KEY);
            await syncUserCart(user.uid, merged);
          }
        }
      } catch {
        // Ignore cart hydration error silently; user still sees current state
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, isAdmin, user]);

  const persistCart = useCallback(
    (nextCart: CartItem[]) => {
      if (isAdmin) return;
      setCart(nextCart);
      if (user) {
        void syncUserCart(user.uid, nextCart);
      } else {
        try {
          localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [isAdmin, user],
  );

  const addToCart = useCallback(
    (product: Product, quantity: number, selectedVariations?: Record<string, string>): boolean => {
      if (isAdmin) {
        notify(
          'error',
          'Administrator emails cannot shop on the customer side. Sign out and use a customer email.',
        );
        return false;
      }

      if (!product.isActive || product.stock <= 0) {
        notify('error', `${product.name} is currently out of stock.`);
        return false;
      }

      const incomingSeller = (product.sellerUid || '').trim() || 'legacy_store';
      if (cart.length > 0) {
        const cartSeller = (cart[0].sellerUid || '').trim() || 'legacy_store';
        if (cartSeller !== incomingSeller) {
          notify(
            'error',
            'Your cart has items from another seller. Complete checkout or clear your cart before adding products from this seller.',
          );
          return false;
        }
      }

      const safeQty = Math.max(1, Math.floor(quantity));
      const existingIdx = cart.findIndex(
        (item) =>
          item.productId === product.productId &&
          sameVariations(item.selectedVariations, selectedVariations),
      );

      if (existingIdx >= 0) {
        const nextQty = cart[existingIdx].quantity + safeQty;
        if (nextQty > product.stock) {
          notify('error', `Only ${product.stock} unit(s) of ${product.name} available.`);
          return false;
        }
        const nextCart = cart.map((item, idx) =>
          idx === existingIdx
            ? {
                ...item,
                quantity: nextQty,
                price: product.price,
                maxStock: product.stock,
                ...(product.sellerUid ? { sellerUid: product.sellerUid } : {}),
                ...(product.sellerEmail ? { sellerEmail: product.sellerEmail } : {}),
                ...(product.sellerName ? { sellerName: product.sellerName } : {}),
              }
            : item,
        );
        persistCart(nextCart);
      } else {
        if (safeQty > product.stock) {
          notify('error', `Only ${product.stock} unit(s) of ${product.name} available.`);
          return false;
        }
        const nextCart: CartItem[] = [
          ...cart,
          {
            productId: product.productId,
            ...(product.sellerUid ? { sellerUid: product.sellerUid } : {}),
            ...(product.sellerEmail ? { sellerEmail: product.sellerEmail } : {}),
            ...(product.sellerName ? { sellerName: product.sellerName } : {}),
            name: product.name,
            price: product.price,
            ...(product.originalPrice ? { originalPrice: product.originalPrice } : {}),
            image: product.images[0] || '',
            quantity: safeQty,
            ...(selectedVariations && Object.keys(selectedVariations).length > 0
              ? { selectedVariations }
              : {}),
            maxStock: product.stock,
          },
        ];
        persistCart(nextCart);
      }

      notify('success', `Added ${product.name} to cart.`);
      setCartDrawerOpen(true);
      return true;
    },
    [cart, isAdmin, notify, persistCart],
  );

  const updateCartQuantity = useCallback(
    (index: number, quantity: number) => {
      const target = cart[index];
      if (!target) return;
      if (quantity <= 0) {
        persistCart(cart.filter((_, i) => i !== index));
        return;
      }
      const liveProduct = products.find((p) => p.productId === target.productId);
      const maxStock = liveProduct ? liveProduct.stock : target.maxStock;
      if (quantity > maxStock) {
        notify('error', `Maximum available stock for ${target.name} is ${maxStock}.`);
        return;
      }
      persistCart(
        cart.map((item, i) => (i === index ? { ...item, quantity, maxStock } : item)),
      );
    },
    [cart, notify, persistCart, products],
  );

  const updateCartVariation = useCallback(
    (index: number, variationName: string, option: string) => {
      const target = cart[index];
      if (!target) return;
      const nextCart = cart.map((item, i) =>
        i === index
          ? {
              ...item,
              selectedVariations: {
                ...(item.selectedVariations || {}),
                [variationName]: option,
              },
            }
          : item,
      );
      persistCart(nextCart);
    },
    [cart, persistCart],
  );

  const removeFromCart = useCallback(
    (index: number) => {
      persistCart(cart.filter((_, i) => i !== index));
    },
    [cart, persistCart],
  );

  const clearCart = useCallback(async () => {
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
    if (user) {
      await syncUserCart(user.uid, []);
    }
  }, [user]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        settings,
        categories,
        products,
        loadingCatalog,
        catalogError,
        cart,
        cartCount,
        cartSubtotal,
        cartDrawerOpen,
        setCartDrawerOpen,
        searchOpen,
        setSearchOpen,
        announcementDismissed,
        dismissAnnouncement: () => setAnnouncementDismissed(true),
        serverConfig,
        toasts,
        notify,
        dismissToast,
        refreshCatalog,
        addToCart,
        updateCartQuantity,
        updateCartVariation,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
