import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { calculateOrderTotals, formatCurrencyINR, sanitizeImageUrl } from '../utils/commerce';

export function CartPage() {
  const {
    cart,
    products,
    settings,
    updateCartQuantity,
    updateCartVariation,
    removeFromCart,
  } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = `Shopping Cart — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  const totals = calculateOrderTotals(
    cart.map((item) => ({ unitPrice: item.price, quantity: item.quantity })),
    settings.shippingSettings,
  );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-semibold text-zinc-900 tracking-tight mb-8">
        Shopping Cart
      </h1>

      {cart.length === 0 ? (
        <div className="py-16 px-6 text-center bg-zinc-50 border border-zinc-200 rounded-xl">
          <div className="w-12 h-12 mx-auto rounded-xl bg-white border border-zinc-200 flex items-center justify-center text-zinc-400 mb-4">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-semibold text-zinc-900">Your cart is empty</h2>
          <p className="mt-2 text-sm text-zinc-500 max-w-sm mx-auto">
            Browse our active collection to add items to your shopping cart.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
          >
            <span>Continue Shopping</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 border border-zinc-200 rounded-xl divide-y divide-zinc-200 bg-white">
            {cart.map((item, idx) => {
              const liveProduct = products.find((p) => p.productId === item.productId);
              const img = sanitizeImageUrl(item.image || liveProduct?.images?.[0]);
              const variations = liveProduct?.variations || [];

              return (
                <div key={`${item.productId}-${idx}`} className="p-5 flex flex-col sm:flex-row gap-5">
                  <Link
                    to={`/product/${item.productId}`}
                    className="w-24 h-24 rounded-lg bg-zinc-100 overflow-hidden shrink-0 border border-zinc-200/80"
                  >
                    {img ? (
                      <img
                        src={img}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </Link>

                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <Link
                          to={`/product/${item.productId}`}
                          className="font-display text-base font-semibold text-zinc-900 hover:text-blue-600"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-0.5 text-sm text-zinc-500 tabular-nums">
                          Unit price: {formatCurrencyINR(item.price)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(idx)}
                        aria-label={`Remove ${item.name}`}
                        className="p-1.5 text-zinc-400 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {variations.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {variations.map((v) => (
                          <div key={v.id} className="flex items-center gap-2">
                            <label
                              htmlFor={`cart-var-${idx}-${v.id}`}
                              className="text-xs text-zinc-500"
                            >
                              {v.name}:
                            </label>
                            <select
                              id={`cart-var-${idx}-${v.id}`}
                              value={item.selectedVariations?.[v.name] || v.options[0]}
                              onChange={(e) => updateCartVariation(idx, v.name, e.target.value)}
                              className="px-2.5 py-1 text-xs border border-zinc-200 rounded-md bg-white text-zinc-800"
                            >
                              {v.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(idx, item.quantity - 1)}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="p-2 text-zinc-600 hover:text-zinc-900"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-sm font-medium text-zinc-900 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(idx, item.quantity + 1)}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="p-2 text-zinc-600 hover:text-zinc-900"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-base font-semibold text-zinc-900 tabular-nums">
                        {formatCurrencyINR(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <aside className="lg:col-span-4 bg-zinc-50 border border-zinc-200 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-zinc-900">Order Summary</h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-zinc-900">
                  {formatCurrencyINR(totals.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {totals.shipping === 0 ? 'Free' : formatCurrencyINR(totals.shipping)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Tax ({settings.shippingSettings.taxRatePercent}%)</span>
                <span className="tabular-nums">{formatCurrencyINR(totals.tax)}</span>
              </div>
              <div className="pt-3 border-t border-zinc-200 flex justify-between text-base font-semibold text-zinc-900">
                <span>Estimated Total</span>
                <span className="tabular-nums">{formatCurrencyINR(totals.total)}</span>
              </div>
            </div>

            {totals.freeShippingRemaining > 0 && settings.shippingSettings.freeShippingThreshold > 0 && (
              <p className="text-xs text-zinc-500 tabular-nums">
                Add {formatCurrencyINR(totals.freeShippingRemaining)} more to qualify for free shipping.
              </p>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="w-full py-3 px-4 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Proceed to Checkout
              </button>
              <Link
                to="/shop"
                className="block w-full py-2.5 px-4 text-center text-sm font-medium border border-zinc-200 bg-white text-zinc-800 rounded-lg hover:bg-zinc-50 transition-colors"
              >
                Continue Shopping
              </Link>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
