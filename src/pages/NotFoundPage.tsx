import { useEffect } from 'react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Page Not Found — NEXA Store';
  }, []);

  return (
    <main className="max-w-xl mx-auto px-4 py-24 text-center space-y-5">
      <p className="font-mono text-xs font-semibold text-zinc-400">404</p>
      <h1 className="font-display text-3xl font-semibold text-zinc-900 tracking-tight">
        Page not found
      </h1>
      <p className="text-sm text-zinc-600">
        The page you requested does not exist or has been moved.
      </p>
      <div className="pt-2 flex justify-center gap-3">
        <Link
          to="/"
          className="px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
        >
          Return Home
        </Link>
        <Link
          to="/shop"
          className="px-5 py-2.5 text-sm font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
        >
          Browse Catalog
        </Link>
      </div>
    </main>
  );
}
