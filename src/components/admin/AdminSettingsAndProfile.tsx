import { useEffect, useState } from 'react';
import { LogOut, Plus, QrCode, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { DEFAULT_STORE_SETTINGS } from '../../lib/storeDefaults';
import { saveAdminStoreSettings, uploadStoreImage } from '../../lib/storeService';
import { sanitizeImageUrl } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import type { StoreSettings } from '../../types/store';

export function AdminSettings() {
  const { settings, refreshCatalog, notify } = useStore();
  const [form, setForm] = useState<StoreSettings>({
    ...DEFAULT_STORE_SETTINGS,
    ...settings,
    onlinePaymentSettings: {
      ...DEFAULT_STORE_SETTINGS.onlinePaymentSettings,
      ...(settings.onlinePaymentSettings || {}),
    },
  });
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'hero' | 'promo' | 'qr' | null>(null);

  useEffect(() => {
    setForm({
      ...DEFAULT_STORE_SETTINGS,
      ...settings,
      shippingSettings: {
        ...DEFAULT_STORE_SETTINGS.shippingSettings,
        ...(settings.shippingSettings || {}),
      },
      onlinePaymentSettings: {
        ...DEFAULT_STORE_SETTINGS.onlinePaymentSettings,
        ...(settings.onlinePaymentSettings || {}),
      },
      homepageSettings: {
        ...DEFAULT_STORE_SETTINGS.homepageSettings,
        ...(settings.homepageSettings || {}),
      },
      policies: {
        ...DEFAULT_STORE_SETTINGS.policies,
        ...(settings.policies || {}),
      },
    });
  }, [settings]);

  const handleUploadBanner = async (
    field: 'hero' | 'promo' | 'qr',
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    try {
      const url = await uploadStoreImage('store', field === 'qr' ? 'payment-qr' : 'main', file);
      if (field === 'qr') {
        setForm((prev) => ({
          ...prev,
          onlinePaymentSettings: {
            ...prev.onlinePaymentSettings,
            qrCodeImage: url,
          },
        }));
        notify('success', 'Payment QR code image uploaded.');
      } else {
        setForm((prev) => ({
          ...prev,
          homepageSettings: {
            ...prev.homepageSettings,
            ...(field === 'hero' ? { heroImage: url } : { promoBannerImage: url }),
          },
        }));
        notify('success', 'Banner image uploaded.');
      }
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Upload failed.'));
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveAdminStoreSettings(form);
      await refreshCatalog();
      notify('success', 'Store settings, payment QR, and policies updated.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Failed to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-8">
      {/* General & Shipping */}
      <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900">
          Store Identity &amp; Shipping
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Store Name</label>
            <input
              type="text"
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Support Email</label>
            <input
              type="email"
              value={form.supportEmail || ''}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Support Phone</label>
            <input
              type="text"
              value={form.supportPhone || ''}
              onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Flat Shipping Fee (INR)</label>
            <input
              type="number"
              min="0"
              value={form.shippingSettings.flatShippingFee}
              onChange={(e) =>
                setForm({
                  ...form,
                  shippingSettings: { ...form.shippingSettings, flatShippingFee: Number(e.target.value) },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Free Shipping Threshold (INR)
            </label>
            <input
              type="number"
              min="0"
              value={form.shippingSettings.freeShippingThreshold}
              onChange={(e) =>
                setForm({
                  ...form,
                  shippingSettings: {
                    ...form.shippingSettings,
                    freeShippingThreshold: Number(e.target.value),
                  },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Tax Rate (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={form.shippingSettings.taxRatePercent}
              onChange={(e) =>
                setForm({
                  ...form,
                  shippingSettings: { ...form.shippingSettings, taxRatePercent: Number(e.target.value) },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Estimated Delivery Text (Shown on order confirmation when configured)
            </label>
            <input
              type="text"
              value={form.shippingSettings.estimatedDeliveryText}
              onChange={(e) =>
                setForm({
                  ...form,
                  shippingSettings: { ...form.shippingSettings, estimatedDeliveryText: e.target.value },
                })
              }
              placeholder="e.g. 3–5 business days across metro cities"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.shippingSettings.codEnabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    shippingSettings: { ...form.shippingSettings, codEnabled: e.target.checked },
                  })
                }
                className="rounded border-zinc-300 text-blue-600"
              />
              <span>Enable Cash on Delivery</span>
            </label>
          </div>
        </div>
      </section>

      {/* Online Payment: UPI / Paytm / Custom QR Code */}
      <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600" />
            <h2 className="font-display text-base font-semibold text-zinc-900">
              Online Payment (UPI / Paytm / QR Code)
            </h2>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.onlinePaymentSettings.enabled}
              onChange={(e) =>
                setForm({
                  ...form,
                  onlinePaymentSettings: {
                    ...form.onlinePaymentSettings,
                    enabled: e.target.checked,
                  },
                })
              }
              className="rounded border-zinc-300 text-blue-600"
            />
            <span>Enable Online QR / UPI Payment at Checkout</span>
          </label>
        </div>

        <p className="text-xs text-zinc-500 leading-relaxed">
          Upload your Paytm, PhonePe, Google Pay, BharatPe, or bank UPI QR code and/or enter your UPI ID. Customers will see it at checkout and submit their transaction UTR reference for verification.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Payment Method Label
            </label>
            <input
              type="text"
              value={form.onlinePaymentSettings.methodLabel}
              onChange={(e) =>
                setForm({
                  ...form,
                  onlinePaymentSettings: {
                    ...form.onlinePaymentSettings,
                    methodLabel: e.target.value,
                  },
                })
              }
              placeholder="e.g. UPI / Paytm / PhonePe / Google Pay"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Payee / Merchant Name
            </label>
            <input
              type="text"
              value={form.onlinePaymentSettings.accountName}
              onChange={(e) =>
                setForm({
                  ...form,
                  onlinePaymentSettings: {
                    ...form.onlinePaymentSettings,
                    accountName: e.target.value,
                  },
                })
              }
              placeholder="e.g. NEXA Store"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              UPI ID / Payment Handle (Optional if QR uploaded)
            </label>
            <input
              type="text"
              value={form.onlinePaymentSettings.upiId}
              onChange={(e) =>
                setForm({
                  ...form,
                  onlinePaymentSettings: {
                    ...form.onlinePaymentSettings,
                    upiId: e.target.value,
                  },
                })
              }
              placeholder="e.g. yourname@paytm or yourname@okaxis"
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Payment QR Code Image (Upload or URL)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.onlinePaymentSettings.qrCodeImage}
                onChange={(e) =>
                  setForm({
                    ...form,
                    onlinePaymentSettings: {
                      ...form.onlinePaymentSettings,
                      qrCodeImage: e.target.value,
                    },
                  })
                }
                placeholder="Upload QR image or paste URL..."
                className="flex-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg"
              />
              <label className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg cursor-pointer hover:bg-zinc-50 whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingField === 'qr' ? '...' : 'Upload QR'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadBanner('qr', e)}
                />
              </label>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Customer Payment Instructions
            </label>
            <textarea
              rows={2}
              value={form.onlinePaymentSettings.instructions}
              onChange={(e) =>
                setForm({
                  ...form,
                  onlinePaymentSettings: {
                    ...form.onlinePaymentSettings,
                    instructions: e.target.value,
                  },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
        </div>

        {sanitizeImageUrl(form.onlinePaymentSettings.qrCodeImage) && (
          <div className="flex items-center gap-4 pt-2">
            <div className="w-28 h-28 rounded-lg border border-zinc-200 bg-white p-1.5 overflow-hidden">
              <img
                src={sanitizeImageUrl(form.onlinePaymentSettings.qrCodeImage)}
                alt="Configured payment QR code preview"
                className="w-full h-full object-contain"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  onlinePaymentSettings: { ...form.onlinePaymentSettings, qrCodeImage: '' },
                })
              }
              className="text-xs font-medium text-red-600 hover:underline"
            >
              Remove QR Image
            </button>
          </div>
        )}
      </section>

      {/* Homepage & Announcements */}
      <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900">
          Storefront Hero, Announcement &amp; Promotional Banner
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">Announcement Bar Text</label>
            <input
              type="text"
              value={form.homepageSettings.announcementText}
              onChange={(e) =>
                setForm({
                  ...form,
                  homepageSettings: { ...form.homepageSettings, announcementText: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
            <label className="mt-2 inline-flex items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={form.homepageSettings.announcementEnabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    homepageSettings: { ...form.homepageSettings, announcementEnabled: e.target.checked },
                  })
                }
              />
              <span>Show announcement bar</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Headline</label>
            <input
              type="text"
              value={form.homepageSettings.heroTitle}
              onChange={(e) =>
                setForm({
                  ...form,
                  homepageSettings: { ...form.homepageSettings, heroTitle: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Button Label</label>
            <input
              type="text"
              value={form.homepageSettings.heroCtaText}
              onChange={(e) =>
                setForm({
                  ...form,
                  homepageSettings: { ...form.homepageSettings, heroCtaText: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Subtitle</label>
            <input
              type="text"
              value={form.homepageSettings.heroSubtitle}
              onChange={(e) =>
                setForm({
                  ...form,
                  homepageSettings: { ...form.homepageSettings, heroSubtitle: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Image URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.homepageSettings.heroImage}
                onChange={(e) =>
                  setForm({
                    ...form,
                    homepageSettings: { ...form.homepageSettings, heroImage: e.target.value },
                  })
                }
                className="flex-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg"
              />
              <label className="inline-flex items-center gap-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingField === 'hero' ? '...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadBanner('hero', e)}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Promo Banner Image URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.homepageSettings.promoBannerImage}
                onChange={(e) =>
                  setForm({
                    ...form,
                    homepageSettings: { ...form.homepageSettings, promoBannerImage: e.target.value },
                  })
                }
                className="flex-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg"
              />
              <label className="inline-flex items-center gap-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingField === 'promo' ? '...' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadBanner('promo', e)}
                />
              </label>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">Promo Banner Title</label>
            <input
              type="text"
              value={form.homepageSettings.promoBannerTitle}
              onChange={(e) =>
                setForm({
                  ...form,
                  homepageSettings: { ...form.homepageSettings, promoBannerTitle: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
            />
            <label className="mt-2 inline-flex items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={form.homepageSettings.promoBannerEnabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    homepageSettings: { ...form.homepageSettings, promoBannerEnabled: e.target.checked },
                  })
                }
              />
              <span>Show promotional banner on homepage</span>
            </label>
          </div>
        </div>
      </section>

      {/* Social Links */}
      <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900">Social Media Links</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(['instagram', 'twitter', 'linkedin', 'youtube'] as const).map((net) => (
            <div key={net}>
              <label className="block text-xs font-medium text-zinc-700 mb-1 capitalize">{net}</label>
              <input
                type="url"
                value={form.socialLinks?.[net] || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialLinks: { ...(form.socialLinks || {}), [net]: e.target.value },
                  })
                }
                placeholder={`https://${net}.com/...`}
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Editable Store Policies & FAQ */}
      <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900">
          Editable Store Policies &amp; FAQ
        </h2>
        <div className="space-y-4">
          {(
            [
              ['aboutUs', 'About Us'],
              ['contactNote', 'Contact Us Intro Note'],
              ['privacyPolicy', 'Privacy Policy'],
              ['termsAndConditions', 'Terms and Conditions'],
              ['shippingPolicy', 'Shipping Policy'],
              ['returnAndRefundPolicy', 'Return and Refund Policy'],
              ['cancellationPolicy', 'Cancellation Policy'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs font-medium text-zinc-700 mb-1">{label}</label>
              <textarea
                rows={3}
                value={form.policies[key]}
                onChange={(e) =>
                  setForm({
                    ...form,
                    policies: { ...form.policies, [key]: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-zinc-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-800">FAQ Items</h3>
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  policies: {
                    ...form.policies,
                    faqItems: [...form.policies.faqItems, { question: '', answer: '' }],
                  },
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-zinc-200 rounded-lg hover:bg-zinc-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Question</span>
            </button>
          </div>
          {form.policies.faqItems.map((faq, idx) => (
            <div key={idx} className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Question"
                  value={faq.question}
                  onChange={(e) => {
                    const next = [...form.policies.faqItems];
                    next[idx] = { ...next[idx], question: e.target.value };
                    setForm({ ...form, policies: { ...form.policies, faqItems: next } });
                  }}
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = form.policies.faqItems.filter((_, i) => i !== idx);
                    setForm({ ...form, policies: { ...form.policies, faqItems: next } });
                  }}
                  aria-label="Remove FAQ item"
                  className="p-1.5 text-zinc-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                placeholder="Answer"
                value={faq.answer}
                onChange={(e) => {
                  const next = [...form.policies.faqItems];
                  next[idx] = { ...next[idx], answer: e.target.value };
                  setForm({ ...form, policies: { ...form.policies, faqItems: next } });
                }}
                className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
              />
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? 'Saving Settings...' : 'Save All Store Settings'}
        </button>
      </div>
    </form>
  );
}

export function AdminProfileSection() {
  const { user, adminRecord, changeUserPassword, logout } = useAuth();
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (newPw.length < 8 || !/[A-Z]/.test(newPw) || !/[0-9]/.test(newPw)) {
      setErr('New password must be at least 8 characters with an uppercase letter and number.');
      return;
    }
    try {
      await changeUserPassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setMsg('Administrator password updated.');
    } catch (error) {
      setErr(getSafeErrorMessage(error, 'Unable to update password.'));
    }
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-8 max-w-xl">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold text-zinc-900">Administrator Profile</h2>
        <p className="text-sm text-zinc-600">
          Account: <span className="font-medium text-zinc-900">{user?.email}</span>
        </p>
        <p className="text-xs text-zinc-500">
          Role: <span className="capitalize font-medium">{adminRecord?.role || 'owner'}</span> · UID:{' '}
          <span className="font-mono">{user?.uid}</span>
        </p>
      </div>

      <form onSubmit={handlePasswordUpdate} className="space-y-3 pt-4 border-t border-zinc-200">
        <h3 className="text-sm font-semibold text-zinc-900">Change Password</h3>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Current Password</label>
          <input
            type="password"
            value={curPw}
            onChange={(e) => setCurPw(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">New Password</label>
          <input
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
          />
        </div>
        {err && <p className="text-xs text-red-600">{err}</p>}
        {msg && <p className="text-xs text-emerald-700">{msg}</p>}
        <button
          type="submit"
          className="px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
        >
          Update Password
        </button>
      </form>

      <div className="pt-4 border-t border-zinc-200">
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out of Admin Session</span>
        </button>
      </div>
    </div>
  );
}
