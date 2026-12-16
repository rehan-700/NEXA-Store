import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatCurrencyINR, sanitizeImageUrl } from '../utils/commerce';

export function SearchOverlay() {
  const { searchOpen, setSearchOpen, products, categories, loadingCatalog } = useStore();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  if (!searchOpen) return null;

  const q = query.trim().toLowerCase();
  const matchingCategories = q
    ? categories.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q),
      )
    : categories.slice(0, 4);

  const matchingProducts = q
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.categoryName || '').toLowerCase().includes(q),
      )
    : products.slice(0, 4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    navigate(`/shop${q ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-900/35 backdrop-blur-xs flex items-start justify-center pt-16 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search store catalog"
    >
      <div
        className="fixed inset-0"
        onClick={() => setSearchOpen(false)}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden">
        <form onSubmit={handleSubmit} className="flex items-center gap-3 px-5 py-4 border-b border-zinc-200">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <label htmlFor="store-search-input" className="sr-only">
            Search products and categories
          </label>
          <input
            id="store-search-input"
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, categories, or materials..."
            className="flex-1 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="p-1 text-zinc-400 hover:text-zinc-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="px-2.5 py-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 border border-zinc-200 rounded-md"
          >
            Esc
          </button>
        </form>

        <div className="max-h-[65vh] overflow-y-auto p-5 space-y-6">
          {loadingCatalog ? (
            <div className="space-y-3">
              <div className="h-4 w-32 bg-zinc-100 rounded animate-pulse" />
              <div className="h-14 bg-zinc-100 rounded-lg animate-pulse" />
              <div className="h-14 bg-zinc-100 rounded-lg animate-pulse" />
            </div>
          ) : matchingProducts.length === 0 && matchingCategories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-zinc-900">
                No matching products or categories
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Try another search term or browse the full catalog.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate('/shop');
                }}
                className="mt-4 px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
              >
                Browse All Products
              </button>
            </div>
          ) : (
            <>
              {matchingCategories.length > 0 && (
                <div>
                  <h3 className="text-xs font-medium text-zinc-500 mb-2.5">
                    {q ? 'Matching Categories' : 'Categories'}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {matchingCategories.map((cat) => (
                      <button
                        key={cat.categoryId}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/shop?category=${encodeURIComponent(cat.categoryId)}`);
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg transition-colors"
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchingProducts.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-xs font-medium text-zinc-500">
                      {q ? 'Product Results' : 'Featured in Catalog'}
                    </h3>
                    {q && (
                      <button
                        type="button"
                        onClick={handleSubmit}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        <span>View all</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-zinc-100">
                    {matchingProducts.slice(0, 6).map((prod) => {
                      const img = sanitizeImageUrl(prod.images?.[0]);
                      return (
                        <button
                          key={prod.productId}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            navigate(`/product/${prod.productId}`);
                          }}
                          className="w-full py-2.5 flex items-center gap-3.5 text-left hover:bg-zinc-50 rounded-lg px-2 transition-colors"
                        >
                          <div className="w-12 h-12 rounded-md bg-zinc-100 overflow-hidden shrink-0">
                            {img ? (
                              <img
                                src={img}
                                alt={prod.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-zinc-900 truncate">{prod.name}</p>
                            <p className="text-xs text-zinc-500 truncate">
                              {prod.categoryName || 'Catalog'}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-zinc-900 tabular-nums shrink-0">
                            {formatCurrencyINR(prod.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
