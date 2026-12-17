import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { subscribeNewsletter } from '../lib/storeService';
import { newsletterSchema } from '../utils/validation';
import { sanitizeImageUrl } from '../utils/commerce';
import { getSafeErrorMessage } from '../utils/security';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  const { settings, notify } = useStore();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const parsed = newsletterSchema.safeParse({ email, consentAccepted: consent });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check your input.');
      return;
    }

    setSubmitting(true);
    try {
      await subscribeNewsletter(parsed.data.email);
      setEmail('');
      setConsent(false);
      notify('success', 'Subscribed to NEXA Store updates.');
    } catch (err) {
      setErrorMsg(getSafeErrorMessage(err, 'Unable to subscribe right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const socialEntries = [
    { label: 'Instagram', url: sanitizeImageUrl(settings.socialLinks?.instagram) },
    { label: 'X / Twitter', url: sanitizeImageUrl(settings.socialLinks?.twitter) },
    { label: 'LinkedIn', url: sanitizeImageUrl(settings.socialLinks?.linkedin) },
    { label: 'YouTube', url: sanitizeImageUrl(settings.socialLinks?.youtube) },
  ].filter((s) => Boolean(s.url));

  return (
    <footer className="border-t border-zinc-200 bg-zinc-50/70 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-4">
            <BrandLogo storeName={settings.storeName || 'NEXA Store'} />
            <p className="text-sm text-zinc-600 leading-relaxed max-w-sm">
              Minimalist hardware and workspace objects engineered for everyday reliability.
            </p>
            {(settings.supportEmail || settings.supportPhone) && (
              <div className="text-xs text-zinc-500 space-y-1">
                {settings.supportEmail && <p>Support: {settings.supportEmail}</p>}
                {settings.supportPhone && <p>Phone: {settings.supportPhone}</p>}
              </div>
            )}
            {socialEntries.length > 0 && (
              <div className="flex flex-wrap gap-4 pt-1">
                {socialEntries.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline underline-offset-4"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">Store</h3>
            <ul className="space-y-2.5 text-sm text-zinc-600">
              <li>
                <Link to="/shop" className="hover:text-zinc-900 transition-colors">
                  All Products
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="hover:text-zinc-900 transition-colors">
                  Track Order
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-zinc-900 transition-colors">
                  My Account
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-zinc-900 transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-zinc-900 transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">Policies</h3>
            <ul className="space-y-2.5 text-sm text-zinc-600">
              <li>
                <Link to="/privacy-policy" className="hover:text-zinc-900 transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-zinc-900 transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="hover:text-zinc-900 transition-colors">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-zinc-900 transition-colors">
                  Return &amp; Refund
                </Link>
              </li>
              <li>
                <Link to="/cancellation-policy" className="hover:text-zinc-900 transition-colors">
                  Cancellation Policy
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-zinc-900 transition-colors">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-900 uppercase tracking-wider">
              Newsletter
            </h3>
            <p className="text-sm text-zinc-600">
              Receive product release notes and restock alerts. No spam.
            </p>
            <form onSubmit={handleSubscribe} className="space-y-3" noValidate>
              <div className="flex gap-2">
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {submitting ? 'Saving...' : 'Subscribe'}
                </button>
              </div>
              <label className="flex items-start gap-2.5 text-xs text-zinc-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  I agree to receive store updates and have read the{' '}
                  <Link to="/privacy-policy" className="underline text-zinc-800">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
            </form>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <p>
            © {new Date().getFullYear()} {settings.storeName || 'NEXA Store'}. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/admin" className="hover:text-zinc-900 transition-colors">
              Store Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
