import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Package, Plus, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { fetchProductById } from '../lib/storeService';
import { formatCurrencyINR, getDiscountPercentage, sanitizeImageUrl } from '../utils/commerce';
import { ProductCard } from '../components/ProductCard';
import type { Product } from '../types/store';

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { products, addToCart, settings } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSelectedImageIdx(0);
    setQuantity(1);

    const cached = products.find((p) => p.productId === id);
    if (cached) {
      setProduct(cached);
      const defaults: Record<string, string> = {};
      for (const v of cached.variations || []) {
        if (v.options[0]) defaults[v.name] = v.options[0];
      }
      setSelectedVariations(defaults);
      setLoading(false);
      document.title = `${cached.name} — ${settings.storeName || 'NEXA Store'}`;
      return;
    }

    if (!id) {
      setLoading(false);
      return;
    }

    fetchProductById(id)
      .then((fetched) => {
        if (!active) return;
        if (fetched && fetched.isActive) {
          setProduct(fetched);
          const defaults: Record<string, string> = {};
          for (const v of fetched.variations || []) {
            if (v.options[0]) defaults[v.name] = v.options[0];
          }
          setSelectedVariations(defaults);
          document.title = `${fetched.name} — ${settings.storeName || 'NEXA Store'}`;
        } else {
          setProduct(null);
        }
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, products, settings.storeName]);

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 aspect-[4/3] bg-zinc-100 rounded-xl animate-pulse" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 w-32 bg-zinc-100 rounded animate-pulse" />
            <div className="h-8 w-3/4 bg-zinc-100 rounded animate-pulse" />
            <div className="h-6 w-28 bg-zinc-100 rounded animate-pulse" />
            <div className="h-24 w-full bg-zinc-100 rounded animate-pulse" />
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-zinc-900">Product unavailable</h1>
        <p className="mt-2 text-sm text-zinc-600">
          This item is either unpublished or no longer exists in the active catalog.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Catalog</span>
        </Link>
      </main>
    );
  }

  const images = (product.images || []).map((u) => sanitizeImageUrl(u)).filter(Boolean);
  const currentImg = images[selectedImageIdx] || '';
  const discount = getDiscountPercentage(product.price, product.originalPrice);
  const inStock = product.isActive && product.stock > 0;
  const related = products
    .filter((p) => p.isActive && p.productId !== product.productId && p.categoryId === product.categoryId)
    .slice(0, 3);

  const handleAdd = () => {
    addToCart(product, quantity, selectedVariations);
  };

  const handleBuyNow = () => {
    const added = addToCart(product, quantity, selectedVariations);
    if (added) {
      navigate('/checkout');
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      <div className="mb-6">
        <Link
          to="/shop"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Catalog</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Sticky Media Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-zinc-100 border border-zinc-200/80">
            {currentImg && !failedImages[currentImg] ? (
              <img
                src={currentImg}
                alt={product.name}
                referrerPolicy="no-referrer"
                onError={() => setFailedImages((prev) => ({ ...prev, [currentImg]: true }))}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400">
                <Package className="w-10 h-10 mb-2" />
                <span className="text-sm">{product.name}</span>
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`View image ${idx + 1} of ${product.name}`}
                  className={`aspect-[4/3] rounded-lg overflow-hidden border transition-colors ${
                    selectedImageIdx === idx
                      ? 'border-blue-600 ring-2 ring-blue-600/20'
                      : 'border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  {!failedImages[img] ? (
                    <img
                      src={img}
                      alt={`${product.name} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [img]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-zinc-100 text-zinc-400">
                      <Package className="w-4 h-4" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <span>{product.categoryName || 'Catalog'}</span>
              <span aria-hidden="true">·</span>
              <span className={inStock ? 'text-zinc-700 font-medium' : 'text-red-600 font-medium'}>
                {inStock ? `${product.stock} available` : 'Out of Stock'}
              </span>
            </div>

            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-zinc-900 tracking-tight [text-wrap:balance]">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold text-zinc-900">
                {formatCurrencyINR(product.price)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <>
                  <span className="text-base text-zinc-400 line-through">
                    {formatCurrencyINR(product.originalPrice)}
                  </span>
                  {discount > 0 && (
                    <span className="text-sm font-medium text-blue-600">
                      Save {discount}%
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <p className="text-sm text-zinc-600 leading-relaxed whitespace-pre-line">
            {product.description}
          </p>

          {/* Variations */}
          {(product.variations || []).length > 0 && (
            <div className="space-y-4 pt-2 border-t border-zinc-100">
              {(product.variations || []).map((variation) => (
                <div key={variation.id}>
                  <span className="block text-xs font-medium text-zinc-700 mb-2">
                    {variation.name}:{' '}
                    <span className="text-zinc-900 font-semibold">
                      {selectedVariations[variation.name]}
                    </span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {variation.options.map((opt) => {
                      const active = selectedVariations[variation.name] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setSelectedVariations((prev) => ({ ...prev, [variation.name]: opt }))
                          }
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                            active
                              ? 'border-zinc-900 bg-zinc-900 text-white'
                              : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5" />}
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2 border-t border-zinc-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-700">Quantity</span>
              <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={!inStock || quantity <= 1}
                  aria-label="Decrease quantity"
                  className="p-2.5 text-zinc-600 hover:text-zinc-900 disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-medium text-zinc-900 tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                  disabled={!inStock || quantity >= product.stock}
                  aria-label="Increase quantity"
                  className="p-2.5 text-zinc-600 hover:text-zinc-900 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={handleAdd}
                disabled={!inStock}
                className="w-full px-5 py-3 text-sm font-medium border border-zinc-900 bg-white text-zinc-900 rounded-lg hover:bg-zinc-50 transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                {inStock ? 'Add to Cart' : 'Unavailable'}
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!inStock}
                className="w-full px-5 py-3 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:pointer-events-none"
              >
                Buy Now
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 flex items-center gap-2.5 text-xs text-zinc-500">
            <ShieldCheck className="w-4 h-4 text-zinc-700 shrink-0" />
            <span>
              Server-verified inventory &amp; pricing at checkout.
              {settings.shippingSettings.freeShippingThreshold > 0
                ? ` Free shipping over ${formatCurrencyINR(settings.shippingSettings.freeShippingThreshold)}.`
                : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 pt-12 border-t border-zinc-200">
          <h2 className="font-display text-2xl font-semibold text-zinc-900 tracking-tight mb-6">
            Related Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((item) => (
              <ProductCard key={item.productId} product={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
