import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { calculateOrderTotals, formatCurrencyINR, sanitizeImageUrl } from '../utils/commerce';

export function CartDrawer() {
  const {
    cart,
    cartCount,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    settings,
  } = useStore();
  const navigate = useNavigate();

  if (!cartDrawerOpen) return null;

  const totals = calculateOrderTotals(
    cart.map((item) => ({ unitPrice: item.price, quantity: item.quantity })),
    settings.shippingSettings,
  );

  const handleCheckout = () => {
    setCartDrawerOpen(false);
    navigate('/checkout');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-900/35 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart"
    >
      <div
        className="fixed inset-0"
        onClick={() => setCartDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-zinc-700" />
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Your Cart ({cartCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close shopping cart"
            className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-zinc-100 flex items-center justify-center text-zinc-400 mb-4">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-semibold text-zinc-900">
              Your cart is empty
            </p>
            <p className="mt-1.5 text-sm text-zinc-500 max-w-xs">
              Explore our active catalog to add objects to your cart.
            </p>
            <Link
              to="/shop"
              onClick={() => setCartDrawerOpen(false)}
              className="mt-6 px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          <>
            {totals.freeShippingRemaining > 0 && settings.shippingSettings.freeShippingThreshold > 0 && (
              <div className="px-6 py-2.5 bg-zinc-50 border-b border-zinc-200 text-xs text-zinc-600 tabular-nums">
                Add{' '}
                <span className="font-semibold text-zinc-900">
                  {formatCurrencyINR(totals.freeShippingRemaining)}
                </span>{' '}
                more for complimentary shipping.
              </div>
            )}

            <ul className="flex-1 overflow-y-auto divide-y divide-zinc-200 px-6">
              {cart.map((item, idx) => {
                const safeImg = sanitizeImageUrl(item.image);
                const variationEntries = Object.entries(item.selectedVariations || {});
                return (
                  <li key={`${item.productId}-${idx}`} className="py-4 flex gap-4">
                    <div className="w-20 h-20 rounded-lg bg-zinc-100 overflow-hidden shrink-0 border border-zinc-200/70">
                      {safeImg ? (
                        <img
                          src={safeImg}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-400">
                          <ShoppingBag className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to={`/product/${item.productId}`}
                            onClick={() => setCartDrawerOpen(false)}
                            className="text-sm font-medium text-zinc-900 hover:text-blue-600 truncate block"
                          >
                            {item.name}
                          </Link>
                          {variationEntries.length > 0 && (
                            <p className="mt-0.5 text-xs text-zinc-500">
                              {variationEntries.map(([k, v]) => `${k}: ${v}`).join(' · ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(idx)}
                          aria-label={`Remove ${item.name} from cart`}
                          className="p-1 text-zinc-400 hover:text-red-600 transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(idx, item.quantity - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="p-1.5 text-zinc-600 hover:text-zinc-900"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-medium text-zinc-900 tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(idx, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="p-1.5 text-zinc-600 hover:text-zinc-900"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold text-zinc-900 tabular-nums">
                          {formatCurrencyINR(item.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-zinc-200 p-6 bg-zinc-50/60 space-y-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium text-zinc-900">
                    {formatCurrencyINR(totals.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-zinc-500 text-xs">
                  <span>Estimated Shipping</span>
                  <span className="tabular-nums">
                    {totals.shipping === 0 ? 'Free' : formatCurrencyINR(totals.shipping)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Link
                  to="/cart"
                  onClick={() => setCartDrawerOpen(false)}
                  className="px-4 py-2.5 text-center text-sm font-medium border border-zinc-200 bg-white text-zinc-900 rounded-lg hover:bg-zinc-50 transition-colors whitespace-nowrap"
                >
                  View Cart
                </Link>
                <button
                  type="button"
                  onClick={handleCheckout}
                  className="px-4 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  Checkout
                </button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
