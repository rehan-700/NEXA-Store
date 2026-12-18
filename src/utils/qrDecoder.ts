import jsQR from 'jsqr';
import { parseUpiQrUri } from './commerce';

/**
 * Decodes a UPI QR code image locally in the browser using jsQR so admins who upload
 * a Paytm / PhonePe / GPay QR screenshot automatically unlock 1-tap UPI app buttons
 * for single-phone customers without typing their UPI ID manually.
 */
export async function extractUpiDetailsFromQrFile(
  file: File,
): Promise<{ upiId?: string; accountName?: string; rawUri: string } | null> {
  if (!file.type.startsWith('image/')) return null;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const scales = [1000, 640];
        for (const maxDim of scales) {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          // Fill white behind transparent PNG QR codes before drawing
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded?.data) {
            const parsed = parseUpiQrUri(decoded.data);
            if (parsed) {
              resolve(parsed);
              return;
            }
          }
        }
        resolve(null);
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };

    img.src = objectUrl;
  });
}
