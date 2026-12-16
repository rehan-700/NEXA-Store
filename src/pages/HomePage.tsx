import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, PackageOpen } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getMillis, sanitizeImageUrl } from '../utils/commerce';
import { ProductCard } from '../components/ProductCard';
import { CRAFT_BANNER_DEFAULT_IMAGE, HERO_DEFAULT_IMAGE } from '../lib/storeDefaults';

export function HomePage() {
  const { settings, categories, products, loadingCatalog, catalogError, refreshCatalog } = useStore();

  useEffect(() => {
    document.title = `${settings.storeName || 'NEXA Store'} — Precision Workspace & Everyday Hardware`;
  }, [settings.storeName]);

  const heroImage = sanitizeImageUrl(settings.homepageSettings.heroImage) || HERO_DEFAULT_IMAGE;
  const promoImage =
    sanitizeImageUrl(settings.homepageSettings.promoBannerImage) || CRAFT_BANNER_DEFAULT_IMAGE;

  const featuredProducts = products.filter((p) => p.isFeatured).slice(0, 6);
  const newArrivals = [...products]
    .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt))
    .slice(0, 6);
  const bestSellers = products
    .filter((p) => (p.salesCount ?? 0) > 0)
    .sort((a, b) => (b.salesCount ?? 0) - (a.salesCount ?? 0))
    .slice(0, 3);

  return (
    <main>
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 lg:pt-12 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6 py-2">
            <div className="space-y-4">
              <p className="text-xs font-medium tracking-wider uppercase text-zinc-500">
                {settings.storeName || 'NEXA Store'} Collection
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-zinc-900 leading-[1.12] [text-wrap:balance]">
                {settings.homepageSettings.heroTitle}
              </h1>
              <p className="text-base text-zinc-600 leading-relaxed max-w-md">
                {settings.homepageSettings.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap"
              >
                <span>{settings.homepageSettings.heroCtaText || 'Shop Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/track-order"
                className="inline-flex items-center px-5 py-3 text-sm font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Track Order
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="aspect-[16/9] lg:h-full lg:min-h-[420px] w-full rounded-xl overflow-hidden bg-zinc-100 border border-zinc-200/80">
              <img
                src={heroImage}
                alt={`${settings.storeName || 'NEXA Store'} workspace collection`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== HERO_DEFAULT_IMAGE) {
                    e.currentTarget.src = HERO_DEFAULT_IMAGE;
                  }
                }}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Sections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-zinc-200/80">
        {catalogError ? (
          <div className="py-12 text-center bg-zinc-50 border border-zinc-200 rounded-xl p-8">
            <p className="text-sm font-medium text-zinc-900">Unable to load store inventory</p>
            <p className="mt-1 text-xs text-zinc-500">{catalogError}</p>
            <button
              type="button"
              onClick={() => void refreshCatalog()}
              className="mt-4 px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
            >
              Try Again
            </button>
          </div>
        ) : loadingCatalog ? (
          <div className="space-y-6">
            <div className="h-6 w-48 bg-zinc-100 rounded animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1, 2].map((n) => (
                <div key={n} className="border border-zinc-200 rounded-xl overflow-hidden">
                  <div className="aspect-[4/3] bg-zinc-100 animate-pulse" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-24 bg-zinc-100 rounded animate-pulse" />
                    <div className="h-5 w-3/4 bg-zinc-100 rounded animate-pulse" />
                    <div className="h-4 w-20 bg-zinc-100 rounded animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : products.length === 0 ? (
          <div className="py-10 sm:py-12 px-6 text-center bg-zinc-50 border border-zinc-200 rounded-xl">
            <div className="w-12 h-12 mx-auto rounded-xl bg-white border border-zinc-200 flex items-center justify-center text-zinc-400 mb-4">
              <PackageOpen className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-zinc-900">
              Our shelves are currently being prepared
            </h2>
            <p className="mt-2 text-sm text-zinc-600 max-w-md mx-auto leading-relaxed">
              No active products have been published to the storefront yet. If you are the store owner, sign in to the Admin Dashboard to publish your first products.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/admin"
                className="px-5 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Open Store Admin
              </Link>
              <Link
                to="/contact"
                className="px-5 py-2.5 text-sm font-medium border border-zinc-200 bg-white text-zinc-800 rounded-lg hover:bg-zinc-50 transition-colors"
              >
                Contact Support
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-16">
            {/* Featured Products */}
            {featuredProducts.length > 0 && (
              <div>
                <div className="flex items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-900 tracking-tight">
                      Featured Objects
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500">
                      Selected hardware from our current catalog.
                    </p>
                  </div>
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                  >
                    <span>View all</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {featuredProducts.map((product) => (
                    <ProductCard key={product.productId} product={product} />
                  ))}
                </div>
              </div>
            )}

            {/* Category Browsing */}
            {categories.length > 0 && (
              <div>
                <div className="flex items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-900 tracking-tight">
                      Browse by Category
                    </h2>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {categories.map((cat) => {
                    const catImg = sanitizeImageUrl(cat.image);
                    return (
                      <Link
                        key={cat.categoryId}
                        to={`/shop?category=${encodeURIComponent(cat.categoryId)}`}
                        className="group block bg-zinc-50 border border-zinc-200/80 rounded-xl overflow-hidden hover:border-zinc-300 transition-smooth"
                      >
                        <div className="aspect-[4/3] bg-zinc-100 overflow-hidden">
                          {catImg ? (
                            <img
                              src={catImg}
                              alt={cat.name}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : null}
                        </div>
                        <div className="p-4 flex items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-sm font-semibold text-zinc-900">
                              {cat.name}
                            </h3>
                            {cat.description && (
                              <p className="mt-0.5 text-xs text-zinc-500 line-clamp-1">
                                {cat.description}
                              </p>
                            )}
                          </div>
                          <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 shrink-0 transition-colors" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {/* New Arrivals */}
            {newArrivals.length > 0 && (
              <div>
                <div className="flex items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-900 tracking-tight">
                      New Arrivals
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500">
                      Recently added to NEXA Store inventory.
                    </p>
                  </div>
                  <Link
                    to="/shop?sort=newest"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                  >
                    <span>Shop latest</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {newArrivals.slice(0, 3).map((product) => (
                    <ProductCard key={product.productId} product={product} />
                  ))}
                </div>
              </div>
            )}

            {/* Best-Selling Products (ONLY rendered when genuine sales data exists) */}
            {bestSellers.length > 0 && (
              <div>
                <div className="flex items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-900 tracking-tight">
                      Most Ordered
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500">
                      Based on verified customer orders.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {bestSellers.map((product) => (
                    <ProductCard key={product.productId} product={product} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Admin-Controlled Promotional / Craftsmanship Banner */}
      {settings.homepageSettings.promoBannerEnabled && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl overflow-hidden border border-zinc-200 bg-zinc-50 items-stretch">
            <div className="lg:col-span-6 p-8 sm:p-10 lg:p-12 flex flex-col justify-center space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900 tracking-tight [text-wrap:balance]">
                {settings.homepageSettings.promoBannerTitle}
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-md">
                {settings.homepageSettings.promoBannerSubtitle}
              </p>
              <div className="pt-2">
                <Link
                  to="/about"
                  className="inline-flex items-center gap-2 text-sm font-medium text-zinc-900 underline underline-offset-4 hover:text-blue-600 transition-colors"
                >
                  <span>Read about our materials</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6 aspect-[16/9] lg:aspect-auto lg:min-h-[300px] bg-zinc-200">
              <img
                src={promoImage}
                alt="NEXA Store materials and build quality"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== CRAFT_BANNER_DEFAULT_IMAGE) {
                    e.currentTarget.src = CRAFT_BANNER_DEFAULT_IMAGE;
                  }
                }}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
