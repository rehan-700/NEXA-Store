import { useEffect, useState } from 'react';
import { Download, QrCode, ShieldCheck, Smartphone, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { saveAdminPaymentProfile, uploadStoreImage } from '../../lib/storeService';
import type { AdminPaymentProfile, OnlineDiscountType } from '../../types/store';
import { formatOnlineDiscountLabel, sanitizeImageUrl } from '../../utils/commerce';
import { extractUpiDetailsFromQrFile } from '../../utils/qrDecoder';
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
  const [paymentLink, setPaymentLink] = useState('');
  const [onlineDiscountType, setOnlineDiscountType] = useState<OnlineDiscountType>('none');
  const [onlineDiscountValue, setOnlineDiscountValue] = useState('0');
  const [onlineDiscountMax, setOnlineDiscountMax] = useState('0');
  const [instructions, setInstructions] = useState(
    'Tap a UPI app button on your phone (or scan the QR from another device), pay the exact discounted total, and enter your 12-digit UTR below.',
  );
  const [detectedQrUpi, setDetectedQrUpi] = useState('');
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
      setPaymentLink(profile.paymentLink || '');
      setOnlineDiscountType(profile.onlineDiscountType || 'none');
      setOnlineDiscountValue(String(profile.onlineDiscountValue ?? 0));
      setOnlineDiscountMax(String(profile.onlineDiscountMax ?? 0));
      setInstructions(
        profile.instructions ||
          'Tap a UPI app button on your phone (or scan the QR from another device), pay the exact discounted total, and enter your 12-digit UTR below.',
      );
    } else {
      setEnabled(false);
      setMethodLabel('UPI / Paytm / PhonePe / Google Pay');
      setAccountName(user?.displayName || settings.storeName || '');
      setUpiId('');
      setQrCodeImage('');
      setPaymentLink('');
      setOnlineDiscountType('none');
      setOnlineDiscountValue('0');
      setOnlineDiscountMax('0');
      setInstructions(
        'Tap a UPI app button on your phone (or scan the QR from another device), pay the exact discounted total, and enter your 12-digit UTR below.',
      );
    }
    setDetectedQrUpi('');
  }, [profile, user?.displayName, settings.storeName]);

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setErrorMsg('');
    setDetectedQrUpi('');
    try {
      const [url, decodedQr] = await Promise.all([
        uploadStoreImage('payment-qr', user.uid, file),
        extractUpiDetailsFromQrFile(file),
      ]);
      setQrCodeImage(url);

      if (decodedQr?.upiId) {
        if (!upiId.trim()) {
          setUpiId(decodedQr.upiId);
          if (decodedQr.accountName && (!accountName.trim() || accountName === settings.storeName)) {
            setAccountName(decodedQr.accountName);
          }
          notify(
            'success',
            `QR uploaded & UPI ID (${decodedQr.upiId}) auto-detected for 1-tap single-phone payments.`,
          );
        } else if (decodedQr.upiId.toLowerCase() !== upiId.trim().toLowerCase()) {
          setDetectedQrUpi(decodedQr.upiId);
          notify('success', 'QR uploaded. We also detected a UPI ID inside the QR image.');
        } else {
          notify('success', 'Payment QR image uploaded.');
        }
      } else {
        notify(
          'success',
          'Payment QR uploaded. Add your UPI ID below so single-phone customers can pay without scanning.',
        );
      }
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

    const parsedValue = onlineDiscountType === 'none' ? 0 : Number(onlineDiscountValue || 0);
    const parsedMax = onlineDiscountType === 'percent' ? Number(onlineDiscountMax || 0) : 0;

    const parsed = adminPaymentProfileSchema.safeParse({
      enabled,
      methodLabel,
      accountName,
      upiId,
      qrCodeImage,
      paymentLink,
      onlineDiscountType,
      onlineDiscountValue: Number.isFinite(parsedValue) ? parsedValue : 0,
      onlineDiscountMax: Number.isFinite(parsedMax) ? parsedMax : 0,
      instructions,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check your payment profile fields.');
      return;
    }

    if (
      parsed.data.enabled &&
      !parsed.data.qrCodeImage &&
      !parsed.data.upiId &&
      !parsed.data.paymentLink
    ) {
      setErrorMsg(
        'Add your UPI ID, upload a QR image, or paste a payment link before enabling online payments.',
      );
      return;
    }

    setSaving(true);
    try {
      await saveAdminPaymentProfile(user.uid, user.email || '', parsed.data);
      await onSaved();
      notify('success', 'Your payment profile and online discount settings have been saved.');
    } catch (err) {
      setErrorMsg(getSafeErrorMessage(err, 'Unable to save payment profile.'));
    } finally {
      setSaving(false);
    }
  };

  const safeQrPreview = sanitizeImageUrl(qrCodeImage);
  const discountPreviewText = formatOnlineDiscountLabel({
    onlineDiscountType,
    onlineDiscountValue: Number(onlineDiscountValue || 0),
    onlineDiscountMax: Number(onlineDiscountMax || 0),
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-blue-600 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-zinc-900">
                My Payment Methods &amp; Online Discount
              </h2>
            </div>
            <p className="text-xs text-zinc-500">
              Account-isolated payout config for{' '}
              <span className="font-medium text-zinc-800 break-all">{user?.email}</span>
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-900 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-zinc-300 text-blue-600"
            />
            <span>Enable Online Payment for My Products</span>
          </label>
        </div>

        <div className="flex items-start gap-2.5 p-3.5 bg-blue-50/60 border border-blue-200/70 rounded-lg text-xs text-blue-900 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p>
            Always enter your <strong>UPI ID</strong> (or upload your QR so we auto-detect it). Single-phone customers can then tap <strong>Open UPI App / GPay / PhonePe / Paytm</strong> or <strong>Copy UPI ID</strong> directly without needing a second phone or taking a screenshot.
          </p>
        </div>

        {/* Payout Account Details */}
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
              Your UPI ID / Handle (Recommended for Single-Phone Pay)
            </label>
            <input
              id="pay-upi-id"
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. yourname@paytm or yourname@okaxis"
              className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg font-mono"
            />
            {detectedQrUpi && (
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-blue-700 bg-blue-50 px-2.5 py-1.5 rounded border border-blue-200">
                <span className="truncate">QR contains UPI ID: {detectedQrUpi}</span>
                <button
                  type="button"
                  onClick={() => {
                    setUpiId(detectedQrUpi);
                    setDetectedQrUpi('');
                  }}
                  className="font-semibold underline shrink-0"
                >
                  Use this
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="pay-qr-url" className="block text-xs font-medium text-zinc-700 mb-1">
              QR Code Image (Upload auto-reads UPI ID)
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
                <span>{uploading ? 'Reading QR...' : 'Upload QR'}</span>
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
            <label htmlFor="pay-link" className="block text-xs font-medium text-zinc-700 mb-1">
              Optional Hosted Payment Link (Paytm / Cashfree / Razorpay.me / UPI Link)
            </label>
            <input
              id="pay-link"
              type="url"
              value={paymentLink}
              onChange={(e) => setPaymentLink(e.target.value)}
              placeholder="https://... (optional 1-click checkout page link for mobile customers)"
              className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
            />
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

        {/* Prepaid / Online Payment Discount Configuration */}
        <div className="pt-5 border-t border-zinc-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <h3 className="font-display text-sm font-semibold text-zinc-900">
                  Online Payment Discount (Prepaid Offer)
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-zinc-500">
                Give customers an automatic extra discount when they pay online instead of Cash on Delivery.
              </p>
            </div>
            {discountPreviewText && (
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Active offer: {discountPreviewText}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pay-discount-type" className="block text-xs font-medium text-zinc-700 mb-1">
                Discount Type
              </label>
              <select
                id="pay-discount-type"
                value={onlineDiscountType}
                onChange={(e) => setOnlineDiscountType(e.target.value as OnlineDiscountType)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg"
              >
                <option value="none">No extra online discount</option>
                <option value="percent">Percentage (%) off subtotal</option>
                <option value="flat">Flat Rupee (₹) off</option>
              </select>
            </div>

            {onlineDiscountType !== 'none' && (
              <div>
                <label htmlFor="pay-discount-value" className="block text-xs font-medium text-zinc-700 mb-1">
                  {onlineDiscountType === 'percent' ? 'Discount Percentage (%)' : 'Flat Discount Amount (₹)'}
                </label>
                <input
                  id="pay-discount-value"
                  type="number"
                  min={1}
                  max={onlineDiscountType === 'percent' ? 90 : 100000}
                  step={onlineDiscountType === 'percent' ? '0.5' : '1'}
                  value={onlineDiscountValue}
                  onChange={(e) => setOnlineDiscountValue(e.target.value)}
                  placeholder={onlineDiscountType === 'percent' ? 'e.g. 5' : 'e.g. 50'}
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
                />
              </div>
            )}

            {onlineDiscountType === 'percent' && (
              <div>
                <label htmlFor="pay-discount-max" className="block text-xs font-medium text-zinc-700 mb-1">
                  Max Discount Cap in ₹ (0 = no cap)
                </label>
                <input
                  id="pay-discount-max"
                  type="number"
                  min={0}
                  max={100000}
                  step="1"
                  value={onlineDiscountMax}
                  onChange={(e) => setOnlineDiscountMax(e.target.value)}
                  placeholder="e.g. 200"
                  className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
                />
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg p-3">
            <Smartphone className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
            <span>
              {onlineDiscountType === 'none'
                ? 'Currently Cash on Delivery and Online Payment show the same price. Choose Percentage or Flat ₹ discount above to encourage prepaid orders.'
                : `Customers who choose Online Payment save ${discountPreviewText}; Cash on Delivery orders still pay the standard price.`}
            </span>
          </div>
        </div>

        {safeQrPreview && (
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-zinc-200">
            <div className="w-28 h-28 rounded-lg border border-zinc-200 bg-white p-2 overflow-hidden">
              <img
                src={safeQrPreview}
                alt="Personal payment QR preview"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={safeQrPreview}
                download="my-payment-qr.webp"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Test Download QR</span>
              </a>
              <button
                type="button"
                onClick={() => setQrCodeImage('')}
                className="text-xs font-medium text-red-600 hover:underline"
              >
                Remove QR Image
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg break-words overflow-hidden">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || uploading}
            className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving Profile...' : 'Save Payment & Discount Settings'}
          </button>
        </div>
      </div>
    </form>
  );
}
