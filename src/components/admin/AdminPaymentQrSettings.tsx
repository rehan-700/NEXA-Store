import { useEffect, useState } from 'react';
import { QrCode, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { saveAdminPaymentProfile, uploadStoreImage } from '../../lib/storeService';
import type { AdminPaymentProfile } from '../../types/store';
import { sanitizeImageUrl } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import { adminPaymentProfileSchema } from '../../utils/validation';

interface AdminPaymentQrSettingsProps {
  profile: AdminPaymentProfile | null;
  onSaved: () => Promise<void>;
}

export function AdminPaymentQrSettings({ profile, onSaved }: AdminPaymentQrSettingsProps) {
  const { user } = useAuth();
  const { settings, notify } = useStore();

  const [enabled, setEnabled] = useState(false);
  const [methodLabel, setMethodLabel] = useState('UPI / Paytm / PhonePe / Google Pay');
  const [accountName, setAccountName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [qrCodeImage, setQrCodeImage] = useState('');
  const [instructions, setInstructions] = useState(
    'Scan the QR code or transfer via UPI, then enter your 12-digit UTR / transaction reference below.',
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (profile) {
      setEnabled(Boolean(profile.enabled));
      setMethodLabel(profile.methodLabel || 'UPI / Paytm / PhonePe / Google Pay');
      setAccountName(profile.accountName || '');
      setUpiId(profile.upiId || '');
      setQrCodeImage(profile.qrCodeImage || '');
      setInstructions(
        profile.instructions ||
          'Scan the QR code or transfer via UPI, then enter your 12-digit UTR / transaction reference below.',
      );
    } else {
      setEnabled(false);
      setMethodLabel('UPI / Paytm / PhonePe / Google Pay');
      setAccountName(user?.displayName || settings.storeName || '');
      setUpiId('');
      setQrCodeImage('');
      setInstructions(
        'Scan the QR code or transfer via UPI, then enter your 12-digit UTR / transaction reference below.',
      );
    }
  }, [profile, user?.displayName, settings.storeName]);

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const url = await uploadStoreImage('payment-qr', user.uid, file);
      setQrCodeImage(url);
      notify('success', 'Your personal payment QR image was uploaded.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'QR upload failed.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg('');

    const parsed = adminPaymentProfileSchema.safeParse({
      enabled,
      methodLabel,
      accountName,
      upiId,
      qrCodeImage,
      instructions,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check your payment profile fields.');
      return;
    }

    if (parsed.data.enabled && !parsed.data.qrCodeImage && !parsed.data.upiId) {
      setErrorMsg('Upload a QR code image or enter a UPI ID before enabling online payments.');
      return;
    }

    setSaving(true);
    try {
      await saveAdminPaymentProfile(user.uid, user.email || '', parsed.data);
      await onSaved();
      notify('success', 'Your isolated payment QR & UPI profile has been saved.');
    } catch (err) {
      setErrorMsg(getSafeErrorMessage(err, 'Unable to save payment profile.'));
    } finally {
      setSaving(false);
    }
  };

  const safeQrPreview = sanitizeImageUrl(qrCodeImage);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-blue-600 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-zinc-900">
                My Payment QR &amp; UPI Profile
              </h2>
            </div>
            <p className="text-xs text-zinc-500">
              Account-isolated payout config for <span className="font-medium text-zinc-800 break-all">{user?.email}</span>
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-900 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-zinc-300 text-blue-600"
            />
            <span>Enable Online QR / UPI for My Products</span>
          </label>
        </div>

        <div className="flex items-start gap-2.5 p-3.5 bg-blue-50/60 border border-blue-200/70 rounded-lg text-xs text-blue-900 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p>
            This QR code and UPI ID apply strictly to orders containing products you created. Other admins cannot view, share, or overwrite your QR code, and checkout never falls back to another admin&apos;s QR if yours is not configured.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pay-method-label" className="block text-xs font-medium text-zinc-700 mb-1">
              Payment Method Label *
            </label>
            <input
              id="pay-method-label"
              type="text"
              required
              value={methodLabel}
              onChange={(e) => setMethodLabel(e.target.value)}
              placeholder="e.g. UPI / Paytm / PhonePe / Google Pay"
              className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="pay-account-name" className="block text-xs font-medium text-zinc-700 mb-1">
              Payee / Merchant Name *
            </label>
            <input
              id="pay-account-name"
              type="text"
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="e.g. Your Business or Legal Name"
              className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="pay-upi-id" className="block text-xs font-medium text-zinc-700 mb-1">
              Your UPI ID / Handle (Optional if QR uploaded)
            </label>
            <input
              id="pay-upi-id"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. yourname@paytm or yourname@okaxis"
              className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg font-mono"
            />
          </div>

          <div>
            <label htmlFor="pay-qr-url" className="block text-xs font-medium text-zinc-700 mb-1">
              Your Payment QR Code Image (Upload or URL)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="pay-qr-url"
                type="text"
                value={qrCodeImage}
                onChange={(e) => setQrCodeImage(e.target.value)}
                placeholder="Upload QR image or paste URL..."
                className="flex-1 min-w-0 px-3 py-2 text-xs border border-zinc-200 rounded-lg"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg cursor-pointer hover:bg-zinc-50 whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload QR'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadQr(e)}
                />
              </label>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="pay-instructions" className="block text-xs font-medium text-zinc-700 mb-1">
              Customer Payment Instructions
            </label>
            <textarea
              id="pay-instructions"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
            />
          </div>
        </div>

        {safeQrPreview && (
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="w-32 h-32 rounded-lg border border-zinc-200 bg-white p-2 overflow-hidden">
              <img
                src={safeQrPreview}
                alt="Personal payment QR preview"
                className="w-full h-full object-contain"
              />
            </div>
            <button
              type="button"
              onClick={() => setQrCodeImage('')}
              className="text-xs font-medium text-red-600 hover:underline"
            >
              Remove QR Image
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || uploading}
            className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving Profile...' : 'Save My Payment QR'}
          </button>
        </div>
      </div>
    </form>
  );
}
