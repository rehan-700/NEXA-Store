import { Link } from 'react-router-dom';
import { Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, authReady, refreshUserSession, sendVerification } = useAuth();
  const { notify } = useStore();

  if (!authReady) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-20 text-center text-sm text-zinc-500">
        Verifying session...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-11 h-11 mx-auto rounded-xl bg-zinc-100 text-zinc-800 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl font-semibold text-zinc-900">
            Admin Authentication Required
          </h1>
          <p className="text-sm text-zinc-600">
            Sign in with your verified store administrator account to access NEXA Store management.
          </p>
          <Link
            to="/auth"
            state={{ from: '/admin' }}
            className="inline-block w-full py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  if (!user.emailVerified) {
    return (
      <main className="max-w-md mx-auto px-4 py-20">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
          <h1 className="font-display text-xl font-semibold text-zinc-900">
            Verified Email Required
          </h1>
          <p className="text-sm text-zinc-600">
            Your email ({user.email}) must be verified before administrator access can be activated.
          </p>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void refreshUserSession()}
              className="w-full py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg"
            >
              Refresh Verification Status
            </button>
            <button
              type="button"
              onClick={() => void sendVerification().then(() => notify('info', 'Verification email sent.'))}
              className="w-full py-2.5 px-4 text-sm font-medium border border-zinc-200 rounded-lg"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16 space-y-6">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-zinc-900">
                Access Restricted
              </h1>
              <p className="text-xs text-zinc-500">
                Signed in as {user.email}
              </p>
            </div>
          </div>

          <p className="text-sm text-zinc-600 leading-relaxed">
            This dashboard is reserved for verified store administrators. An existing store admin can promote your account from the Customers or Owners &amp; Access panel using your email address (<span className="font-medium text-zinc-900">{user.email}</span>), and your session will update automatically.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void refreshUserSession()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Access Status</span>
            </button>
            <Link to="/" className="text-xs font-medium text-blue-600 hover:underline">
              Return to Storefront
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
