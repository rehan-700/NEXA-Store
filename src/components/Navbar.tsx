import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';

export function Navbar() {
  const { user, isAdmin, isOwner } = useAuth();
  const {
    settings,
    cartCount,
    setCartDrawerOpen,
    setSearchOpen,
    announcementDismissed,
    dismissAnnouncement,
  } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const showAnnouncement =
    settings.homepageSettings.announcementEnabled &&
    Boolean(settings.homepageSettings.announcementText?.trim()) &&
    !announcementDismissed;

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b ${
      isActive
        ? 'text-zinc-900 border-zinc-900'
        : 'text-zinc-600 border-transparent hover:text-zinc-900 hover:border-zinc-300'
    }`;

  return (
    <div className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200/90">
      {showAnnouncement && (
        <div className="bg-zinc-900 text-white text-[11px] sm:text-xs py-1.5 px-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <span className="mx-auto text-center leading-snug">{settings.homepageSettings.announcementText}</span>
            <button
              type="button"
              onClick={dismissAnnouncement}
              aria-label="Dismiss announcement"
              className="text-zinc-400 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 -ml-2 text-zinc-700 hover:text-zinc-900 rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <BrandLogo storeName={settings.storeName || 'NEXA Store'} />
        </div>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <NavLink to="/shop" className={navLinkClass}>
            Shop
          </NavLink>
          <NavLink to="/shop?view=categories" className={navLinkClass}>
            Categories
          </NavLink>
          <NavLink to="/track-order" className={navLinkClass}>
            Track Order
          </NavLink>
          <NavLink to="/about" className={navLinkClass}>
            About
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              {isOwner ? 'Owner Workspace' : 'Admin Workspace'}
            </NavLink>
          )}
        </nav>

        {/* Zone 3: Primary Action & Utility Group */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search store"
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 bg-zinc-100/80 hover:bg-zinc-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            <span className="hidden lg:inline">Search</span>
          </button>

          <Link
            to={user ? '/account' : '/auth'}
            aria-label={user ? 'Customer account' : 'Sign in or create account'}
            className="p-2 text-zinc-700 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 transition-colors shrink-0"
          >
            <User className="w-5 h-5" />
          </Link>

          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            aria-label={`Open shopping cart (${cartCount} items)`}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="tabular-nums">{cartCount}</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-zinc-200 bg-white px-4 py-4 space-y-1"
        >
          {[
            { label: 'Shop All Products', to: '/shop' },
            { label: 'Browse Categories', to: '/shop?view=categories' },
            { label: 'Track Order', to: '/track-order' },
            { label: 'About Us', to: '/about' },
            { label: 'Contact Us', to: '/contact' },
            { label: user ? 'My Account' : 'Sign In / Register', to: user ? '/account' : '/auth' },
            ...(isAdmin
              ? [{ label: isOwner ? 'Owner Workspace' : 'Admin Workspace', to: '/admin' }]
              : []),
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100 rounded-lg"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
