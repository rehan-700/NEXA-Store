import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, MapPin, Package, Plus, Shield, Trash2, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import {
  deleteCustomerAddress,
  fetchCustomerAddresses,
  fetchCustomerOrders,
  getMillis,
  requestAccountDeletion,
  saveCustomerAddress,
  upsertUserProfile,
} from '../lib/storeService';
import { formatCurrencyINR } from '../utils/commerce';
import { getSafeErrorMessage } from '../utils/security';
import { customerAddressSchema, profileUpdateSchema } from '../utils/validation';
import { ConfirmModal } from '../components/ConfirmModal';
import type { Order, SavedAddress } from '../types/store';

type AccountTab = 'profile' | 'orders' | 'addresses' | 'security';

export function AccountPage() {
  const {
    user,
    profile,
    isAdmin,
    isOwner,
    authReady,
    logout,
    refreshProfile,
    sendVerification,
    refreshUserSession,
    changeUserPassword,
  } = useAuth();
  const { settings, notify } = useStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AccountTab>('profile');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    fullName: '',
    email: '',
    phone: '',
    addressLine1: '',
    apartment: '',
    area: '',
    city: '',
    state: '',
    pinCode: '',
    instructions: '',
  });
  const [addrError, setAddrError] = useState('');

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  useEffect(() => {
    document.title = `My Account — ${settings.storeName || 'NEXA Store'}`;
  }, [settings.storeName]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      navigate('/auth', { state: { from: '/account' }, replace: true });
      return;
    }
    setFullName(profile?.fullName || user.displayName || '');
    setPhone(profile?.phone || '');
    setAddrForm((prev) => ({
      ...prev,
      fullName: profile?.fullName || user.displayName || '',
      email: user.email || '',
      phone: profile?.phone || '',
    }));

    fetchCustomerOrders(user.uid).then(setOrders).catch(() => setOrders([]));
    fetchCustomerAddresses(user.uid).then(setAddresses).catch(() => setAddresses([]));
  }, [authReady, user, profile, navigate]);

  if (!authReady || !user) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-zinc-500">
        Loading account...
      </main>
    );
  }

  if (!user.emailVerified) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 space-y-5">
          <h1 className="font-display text-2xl font-semibold text-zinc-900">
            Verify your email to access your account
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Your email (<span className="font-medium text-zinc-900">{user.email}</span>) is not verified yet. To keep profiles, addresses, and orders protected, account management unlocks after verification.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void refreshUserSession()}
              className="px-4 py-2.5 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
            >
              I Have Verified My Email
            </button>
            <button
              type="button"
              onClick={() => void sendVerification().then(() => notify('info', 'Verification email sent.'))}
              className="px-4 py-2.5 text-xs font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => void logout().then(() => navigate('/'))}
              className="px-4 py-2.5 text-xs font-medium border border-zinc-200 text-zinc-600 rounded-lg hover:bg-zinc-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = profileUpdateSchema.safeParse({ fullName, phone });
    if (!parsed.success) {
      notify('error', parsed.error.issues[0]?.message || 'Check your profile fields.');
      return;
    }
    setSavingProfile(true);
    try {
      await upsertUserProfile(
        {
          uid: user.uid,
          fullName: parsed.data.fullName,
          email: user.email || '',
          phone: parsed.data.phone,
          emailVerified: user.emailVerified,
        },
        false,
      );
      await refreshProfile();
      notify('success', 'Profile updated.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError('');
    const parsed = customerAddressSchema.safeParse(addrForm);
    if (!parsed.success) {
      setAddrError(parsed.error.issues[0]?.message || 'Check address fields.');
      return;
    }
    try {
      await saveCustomerAddress(user.uid, { ...parsed.data, label: addrForm.label });
      const updated = await fetchCustomerAddresses(user.uid);
      setAddresses(updated);
      setShowAddrForm(false);
      notify('success', 'Address saved.');
    } catch (err) {
      setAddrError(getSafeErrorMessage(err, 'Could not save address.'));
    }
  };

  const handleDeleteAddress = async (addressId: string) => {
    try {
      await deleteCustomerAddress(addressId);
      setAddresses((prev) => prev.filter((a) => a.addressId !== addressId));
      notify('success', 'Address deleted.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Could not delete address.'));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwMsg('');
    if (newPw.length < 8 || !/[A-Z]/.test(newPw) || !/[0-9]/.test(newPw)) {
      setPwError('New password must be at least 8 characters and include an uppercase letter and number.');
      return;
    }
    try {
      await changeUserPassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setPwMsg('Password updated successfully.');
    } catch (err) {
      setPwError(
        getSafeErrorMessage(err, 'Could not update password. Verify your current password.'),
      );
    }
  };

  const handleDeleteRequest = async () => {
    try {
      await requestAccountDeletion(user.uid);
      await refreshProfile();
      setDeleteModalOpen(false);
      notify('info', 'Account deletion request recorded.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Could not submit request.'));
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/');
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-3xl font-semibold text-zinc-900 tracking-tight">
            My Account
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {profile?.fullName || user.displayName} · {user.email}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link
              to="/admin"
              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              {isOwner ? 'Open Owner Workspace' : 'Open Operations Admin'}
            </Link>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-zinc-200 bg-white text-zinc-800 rounded-lg hover:bg-zinc-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {isAdmin && (
        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-900">
          <span>
            You are viewing your personal customer account ({user.email}). Your{' '}
            <strong>{isOwner ? 'Store Owner' : 'Operations Admin'}</strong> workspace is isolated separately on the Admin route.
          </span>
          <Link
            to="/admin"
            className="px-3.5 py-1.5 font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 shrink-0 self-start sm:self-auto"
          >
            Switch to {isOwner ? 'Owner Workspace' : 'Admin Workspace'}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <nav className="md:col-span-3 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
          {[
            { id: 'profile' as const, label: 'Profile', icon: User },
            { id: 'orders' as const, label: `My Orders (${orders.length})`, icon: Package },
            { id: 'addresses' as const, label: `Addresses (${addresses.length})`, icon: MapPin },
            { id: 'security' as const, label: 'Security', icon: Shield },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-zinc-900 text-white'
                    : 'text-zinc-700 hover:bg-zinc-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="md:col-span-9">
          {tab === 'profile' && (
            <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
              <h2 className="font-display text-lg font-semibold text-zinc-900">Personal Profile</h2>
              <form onSubmit={handleSaveProfile} className="space-y-4 max-w-md">
                <div>
                  <label htmlFor="acc-name" className="block text-xs font-medium text-zinc-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="acc-email" className="block text-xs font-medium text-zinc-700 mb-1">
                    Email
                  </label>
                  <input
                    id="acc-email"
                    type="email"
                    value={user.email || ''}
                    disabled
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg bg-zinc-50 text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="acc-phone" className="block text-xs font-medium text-zinc-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    id="acc-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile || !user.emailVerified}
                  className="px-5 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </form>
            </section>
          )}

          {tab === 'orders' && (
            <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-zinc-900">Order History</h2>
              {orders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-zinc-500">You have not placed any orders yet.</p>
                  <Link
                    to="/shop"
                    className="inline-block px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg"
                  >
                    Browse Products
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-zinc-200">
                  {orders.map((ord) => (
                    <div key={ord.orderId} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-mono text-sm font-semibold text-zinc-900">{ord.orderId}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {getMillis(ord.createdAt)
                            ? new Date(getMillis(ord.createdAt)).toLocaleDateString('en-IN')
                            : ''}{' '}
                          · {ord.itemsSnapshot.length} item(s) · {ord.orderStatus}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-semibold text-zinc-900 tabular-nums">
                          {formatCurrencyINR(ord.total)}
                        </span>
                        <Link
                          to={`/orders/${ord.orderId}`}
                          className="px-3.5 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg hover:bg-zinc-50"
                        >
                          View &amp; Track
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'addresses' && (
            <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-zinc-900">Saved Addresses</h2>
                <button
                  type="button"
                  disabled={!user.emailVerified}
                  onClick={() => setShowAddrForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Address</span>
                </button>
              </div>

              {showAddrForm && (
                <form onSubmit={handleAddAddress} className="p-4 bg-zinc-50 border border-zinc-200 rounded-lg space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Label (e.g. Home, Office)"
                      value={addrForm.label}
                      onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Full Name *"
                      value={addrForm.fullName}
                      onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="email"
                      placeholder="Email *"
                      value={addrForm.email}
                      onChange={(e) => setAddrForm({ ...addrForm, email: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="tel"
                      placeholder="Phone *"
                      value={addrForm.phone}
                      onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Street Address *"
                      value={addrForm.addressLine1}
                      onChange={(e) => setAddrForm({ ...addrForm, addressLine1: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="Area / Locality *"
                      value={addrForm.area}
                      onChange={(e) => setAddrForm({ ...addrForm, area: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="City *"
                      value={addrForm.city}
                      onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="State *"
                      value={addrForm.state}
                      onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                    <input
                      type="text"
                      placeholder="PIN Code *"
                      value={addrForm.pinCode}
                      onChange={(e) => setAddrForm({ ...addrForm, pinCode: e.target.value })}
                      className="px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
                    />
                  </div>
                  {addrError && <p className="text-xs text-red-600">{addrError}</p>}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg"
                    >
                      Save Address
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddrForm(false)}
                      className="px-4 py-2 text-xs font-medium border border-zinc-200 bg-white rounded-lg"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {addresses.length === 0 ? (
                <p className="text-sm text-zinc-500">No saved addresses yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div key={addr.addressId} className="p-4 border border-zinc-200 rounded-lg flex justify-between gap-3">
                      <div className="text-xs text-zinc-600 space-y-1">
                        <p className="font-semibold text-zinc-900">
                          {addr.label || 'Saved'} · {addr.fullName}
                        </p>
                        <p>{addr.addressLine1}</p>
                        <p>
                          {addr.area}, {addr.city}, {addr.state} - {addr.pinCode}
                        </p>
                        <p>Phone: {addr.phone}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(addr.addressId)}
                        aria-label={`Delete address ${addr.label || addr.addressLine1}`}
                        className="p-1.5 text-zinc-400 hover:text-red-600 self-start"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'security' && (
            <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-8">
              <div className="space-y-4 max-w-md">
                <h2 className="font-display text-lg font-semibold text-zinc-900">Change Password</h2>
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div>
                    <label htmlFor="cur-pw" className="block text-xs font-medium text-zinc-700 mb-1">
                      Current Password
                    </label>
                    <input
                      id="cur-pw"
                      type="password"
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-pw" className="block text-xs font-medium text-zinc-700 mb-1">
                      New Password
                    </label>
                    <input
                      id="new-pw"
                      type="password"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
                    />
                  </div>
                  {pwError && <p className="text-xs text-red-600">{pwError}</p>}
                  {pwMsg && <p className="text-xs text-emerald-700">{pwMsg}</p>}
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
                  >
                    Update Password
                  </button>
                </form>
              </div>

              <div className="pt-6 border-t border-zinc-200 space-y-3">
                <h3 className="font-display text-base font-semibold text-zinc-900">
                  Delete Account Request
                </h3>
                {profile?.deleteRequested ? (
                  <p className="text-xs text-amber-700">
                    An account deletion request has already been recorded for your account.
                  </p>
                ) : (
                  <>
                    <p className="text-xs text-zinc-600 max-w-lg">
                      Submit a request to permanently close your customer profile. Existing statutory order records are retained as required.
                    </p>
                    <button
                      type="button"
                      disabled={!user.emailVerified}
                      onClick={() => setDeleteModalOpen(true)}
                      className="px-4 py-2 text-xs font-medium border border-red-200 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50"
                    >
                      Request Account Deletion
                    </button>
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      <ConfirmModal
        open={deleteModalOpen}
        title="Request Account Deletion"
        description="Are you sure you want to submit an account deletion request? Our store administrator will process the request and revoke access."
        confirmLabel="Submit Request"
        destructive
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => void handleDeleteRequest()}
      />
    </main>
  );
}
