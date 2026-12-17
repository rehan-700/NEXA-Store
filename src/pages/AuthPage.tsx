import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/commerce';
import { formatGoogleAuthError, useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { safeFetchJson } from '../lib/storeService';
import { getSafeErrorMessage } from '../utils/security';
import { realEmailSchema, signInSchema, signUpSchema } from '../utils/validation';

type AuthMode = 'signin' | 'signup' | 'forgot';

export function AuthPage() {
  const {
    user,
    isAdmin,
    authReady,
    authRedirectError,
    clearAuthRedirectError,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    resetPassword,
    sendVerification,
    refreshUserSession,
  } = useAuth();
  const { settings, notify } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const explicitFrom = (location.state as { from?: string } | null)?.from;
  const redirectTo = explicitFrom || (isAdmin ? '/admin' : '/account');

  const [mode, setMode] = useState<AuthMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    document.title = `Account Sign In — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    if (authRedirectError) {
      setErrorMsg(authRedirectError);
      clearAuthRedirectError();
    }
  }, [authRedirectError, clearAuthRedirectError]);

  useEffect(() => {
    if (authReady && user && user.emailVerified) {
      navigate(redirectTo, { replace: true });
    }
  }, [authReady, user, navigate, redirectTo]);

  const strength = evaluatePasswordStrength(password);
  const strengthColors = [
    'bg-zinc-200',
    'bg-red-500',
    'bg-amber-500',
    'bg-blue-500',
    'bg-emerald-600',
  ];

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Enter a valid email and password.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmail(parsed.data.email, parsed.data.password);
      notify('success', 'Signed in successfully.');
    } catch {
      // Never disclose whether an email address is registered
      setErrorMsg('Invalid email or password. Please verify your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const parsed = signUpSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      acceptedTerms,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check your registration fields.');
      return;
    }
    setLoading(true);
    try {
      const mxCheck = await safeFetchJson<{ valid: boolean; reason?: string }>(
        '/api/security/check-email',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: parsed.data.email }),
        },
      );
      if (mxCheck && !mxCheck.valid) {
        setErrorMsg(mxCheck.reason || 'This email domain cannot receive verification mail.');
        return;
      }

      await signUpWithEmail(parsed.data.fullName, parsed.data.email, parsed.data.password);
      setInfoMsg('Account created. A verification email has been sent to your inbox.');
      notify('success', 'Account created! Please verify your email address.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/weak-password') {
        setErrorMsg('Please choose a stronger password.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console Authentication settings.',
        );
      } else {
        setErrorMsg(
          getSafeErrorMessage(
            err,
            'Unable to complete registration. Please verify your details or sign in instead.',
          ),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const parsedEmail = realEmailSchema.safeParse(email);
    if (!parsedEmail.success) {
      setErrorMsg(parsedEmail.error.issues[0]?.message || 'Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(parsedEmail.data);
    } catch {
      // Suppress user-not-found to prevent email enumeration
    } finally {
      setLoading(false);
      setInfoMsg(
        'If an account is associated with that email address, a password reset link has been sent.',
      );
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      await signInWithGoogle();
      notify('success', 'Signed in with Google.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code !== 'auth/popup-closed-by-user') {
        setErrorMsg(formatGoogleAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  // Signed in, awaiting email verification
  if (authReady && user && !user.emailVerified) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Mail className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-zinc-900">
            Verify your email address
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-medium text-zinc-900">{user.email}</span>. Verify your email to
            unlock checkout, saved addresses, and account security controls.
          </p>

          {infoMsg && <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-lg">{infoMsg}</p>}
          {errorMsg && <p className="text-xs text-red-600 bg-red-50 p-3 rounded-lg">{errorMsg}</p>}

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={async () => {
                setLoading(true);
                await refreshUserSession();
                setLoading(false);
              }}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
            >
              <RefreshCw className="w-4 h-4" />
              <span>I Have Verified My Email</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                setLoading(true);
                try {
                  await sendVerification();
                  setInfoMsg('Verification email resent. Check your inbox and spam folder.');
                } catch {
                  setErrorMsg('Please wait a moment before requesting another verification email.');
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-zinc-900 tracking-tight">
            {mode === 'signin'
              ? 'Sign in to NEXA Store'
              : mode === 'signup'
                ? 'Create your account'
                : 'Reset password'}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500">
            {mode === 'signin'
              ? 'Access your orders, saved addresses, and synced cart.'
              : mode === 'signup'
                ? 'Create an account for faster checkout and order tracking.'
                : 'Enter your email address to receive a password reset link.'}
          </p>
        </div>

        {/* Segmented Mode Switcher */}
        <div className="grid grid-cols-2 p-1 bg-zinc-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'signin' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'signup' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
            }`}
          >
            Create Account
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200/70 rounded-lg">
            {errorMsg}
          </div>
        )}
        {infoMsg && (
          <div className="p-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-lg">
            {infoMsg}
          </div>
        )}

        {mode === 'signin' && (
          <form onSubmit={handleSignIn} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signin-email" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Email Address
              </label>
              <input
                id="signin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="signin-password" className="block text-xs font-medium text-zinc-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignUp} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signup-name" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Full Name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Email Address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {password.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1 rounded-full ${
                          strength.score >= step ? strengthColors[strength.score] : 'bg-zinc-200'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Strength: <span className="font-medium text-zinc-800">{strength.label}</span> (8+ chars, uppercase &amp; number)
                  </p>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="signup-confirm" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Confirm Password
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-zinc-600 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                I accept the{' '}
                <Link to="/terms" className="underline text-zinc-900">
                  Terms &amp; Conditions
                </Link>{' '}
                and{' '}
                <Link to="/privacy-policy" className="underline text-zinc-900">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="space-y-4" noValidate>
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-medium text-zinc-700 mb-1.5">
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              onClick={() => setMode('signin')}
              className="w-full py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900"
            >
              Back to Sign In
            </button>
          </form>
        )}

        {mode !== 'forgot' && (
          <>
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-zinc-200" />
              <span className="shrink-0 px-3 text-xs text-zinc-400">or</span>
              <div className="flex-grow border-t border-zinc-200" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-medium border border-zinc-200 bg-white text-zinc-800 rounded-lg hover:bg-zinc-50 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-zinc-600" />
              <span>Continue with Google</span>
            </button>
          </>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 pt-1">
          <Lock className="w-3 h-3" />
          <span>Secured by Firebase Authentication</span>
        </div>
      </div>
    </main>
  );
}
