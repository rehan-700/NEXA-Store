import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { claimOwnerAdminDoc, getAuthHeader } from '../../lib/storeService';

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, authReady, refreshUserSession, sendVerification } = useAuth();
  const { serverConfig, notify } = useStore();
  const [secretInput, setSecretInput] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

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
            Your email ({user.email}) must be verified before administrator verification can proceed.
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
    const handleOwnerBootstrap = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');
      setClaiming(true);
      try {
        const headers = {
          'Content-Type': 'application/json',
          ...(await getAuthHeader()),
        };
        const res = await fetch('/api/admin/bootstrap-verify', {
          method: 'POST',
          headers,
          body: JSON.stringify({ bootstrapSecret: secretInput }),
        });
        const data = await res.json();
        if (!res.ok || !data.authorized) {
          throw new Error(data.error || 'Owner verification denied.');
        }

        await claimOwnerAdminDoc(
          user.uid,
          user.email || '',
          user.displayName || 'Store Owner',
        );
        await refreshUserSession();
        notify('success', 'Owner administrator profile verified and activated.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Authorization failed.');
      } finally {
        setClaiming(false);
      }
    };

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
            This dashboard is reserved for verified store administrators. Normal customer accounts cannot access or escalate into administrative roles.
          </p>

          <form onSubmit={handleOwnerBootstrap} className="pt-4 border-t border-zinc-200 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
              <KeyRound className="w-4 h-4 text-blue-600" />
              <span>One-Time Store Owner Verification</span>
            </div>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Primary owners (<span className="font-medium text-zinc-700">khanrehanmd.123@gmail.com</span>,{' '}
              <span className="font-medium text-zinc-700">khanrehanmd.780@gmail.com</span>) and emails invited by an existing owner are granted access automatically once verified. If your account was just granted access, verify below to refresh.
            </p>
            {serverConfig.bootstrapSecretConfigured && (
              <div>
                <label htmlFor="owner-secret" className="block text-xs font-medium text-zinc-700 mb-1">
                  Owner Bootstrap Secret
                </label>
                <input
                  id="owner-secret"
                  type="password"
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="Enter ADMIN_BOOTSTRAP_SECRET"
                  className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
            )}
            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
            <button
              type="submit"
              disabled={claiming}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{claiming ? 'Verifying...' : 'Verify & Activate Access'}</span>
            </button>
          </form>

          <div className="pt-2">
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
