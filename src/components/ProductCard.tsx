import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatCurrencyINR, getDiscountPercentage, sanitizeImageUrl } from '../utils/commerce';
import type { Product } from '../types/store';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addToCart } = useStore();
  const [imgError, setImgError] = useState(false);
  const safeImage = sanitizeImageUrl(product.images?.[0]);
  const discount = getDiscountPercentage(product.price, product.originalPrice);
  const inStock = product.isActive && product.stock > 0;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const defaults: Record<string, string> = {};
    for (const v of product.variations || []) {
      if (v.options.length > 0) {
        defaults[v.name] = v.options[0];
      }
    }
    addToCart(product, 1, defaults);
  };

  return (
    <article className="group flex flex-col bg-white border border-zinc-200/80 rounded-xl overflow-hidden transition-smooth hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/product/${product.productId}`}
        className="relative aspect-[4/3] w-full bg-zinc-100 overflow-hidden block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {safeImage && !imgError ? (
          <img
            src={safeImage}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-100 to-zinc-200/70 text-zinc-400 p-4 text-center">
            <Package className="w-8 h-8 mb-2 stroke-[1.5]" />
            <span className="text-xs font-medium text-zinc-500 line-clamp-1">{product.name}</span>
          </div>
        )}
      </Link>

      <div className="flex-1 flex flex-col justify-between p-4 gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <span className="truncate">{product.categoryName || 'Catalog'}</span>
            <span aria-hidden="true">·</span>
            <span className={inStock ? 'text-zinc-600' : 'text-red-600 font-medium'}>
              {inStock ? (product.stock <= 5 ? `Only ${product.stock} left` : 'In Stock') : 'Out of Stock'}
            </span>
          </div>

          <Link
            to={`/product/${product.productId}`}
            className="mt-1.5 block font-display text-base font-semibold text-zinc-900 leading-snug line-clamp-2 hover:text-blue-600 transition-colors"
          >
            {product.name}
          </Link>
        </div>

        <div className="flex items-end justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-[15px] font-semibold text-zinc-900">
              {formatCurrencyINR(product.price)}
            </span>
            {product.originalPrice && product.originalPrice > product.price && (
              <>
                <span className="text-xs text-zinc-400 line-through">
                  {formatCurrencyINR(product.originalPrice)}
                </span>
                {discount > 0 && (
                  <span className="text-xs font-medium text-blue-600">
                    {discount}% off
                  </span>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={!inStock}
            aria-label={`Add ${product.name} to cart`}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 text-zinc-900 bg-white hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>
    </article>
  );
}
