import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from './firebase';
import { DEFAULT_STORE_SETTINGS, SAMPLE_SEED_CATEGORIES, SAMPLE_SEED_PRODUCTS } from './storeDefaults';
import { calculateOrderTotals, roundCurrency } from '../utils/commerce';
import type {
  AdminAuditLog,
  AdminInvite,
  AdminPaymentProfile,
  AdminUser,
  CartItem,
  Category,
  ContactMessage,
  CustomerDetails,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  SavedAddress,
  StoreSettings,
  UserProfile,
} from '../types/store';

export async function getAuthHeader(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) return {};
  const token = await currentUser.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function safeFetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return null;
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    // Static hosts (e.g., Netlify) return HTML fallback pages for /api/* routes
    return null;
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return null;
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

// Compress and resize image before Firebase Storage upload or compact inline fallback
export async function compressImageFile(file: File, maxDimension = 1200, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are permitted.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Source image exceeds 12MB maximum.');
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Image compression context unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Image compression failed.'));
            return;
          }
          resolve(blob);
        },
        'image/webp',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to decode image file.'));
    };
    img.src = objectUrl;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to encode image.'));
    };
    reader.onerror = () => reject(new Error('Failed to read compressed image.'));
    reader.readAsDataURL(blob);
  });
}

async function compressToCompactDataUrl(file: File): Promise<string> {
  const attempts: [number, number][] = [
    [720, 0.68],
    [520, 0.56],
    [380, 0.45],
    [280, 0.36],
  ];
  for (const [dim, q] of attempts) {
    const blob = await compressImageFile(file, dim, q);
    const dataUrl = await blobToDataUrl(blob);
    if (dataUrl.length <= 85000) {
      return dataUrl;
    }
  }
  throw new Error('Image is still too large after compression. Choose a smaller image file.');
}

export async function uploadStoreImage(
  folder: 'products' | 'categories' | 'store' | 'payment-qr',
  entityId: string,
  file: File,
): Promise<string> {
  const compressed = await compressImageFile(file);
  if (compressed.size > 5 * 1024 * 1024) {
    throw new Error('Compressed image exceeds 5MB upload limit.');
  }
  const safeBase = file.name
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .slice(0, 60);
  const fileName = `${safeBase || 'asset'}-${Date.now()}.webp`;
  const safeEntity = entityId.replace(/[^a-zA-Z0-9_-]+/g, '').slice(0, 80) || 'asset';
  const storagePath =
    folder === 'store'
      ? `store/${fileName}`
      : folder === 'payment-qr'
        ? `store/qr-${safeEntity}-${fileName}`
        : `${folder}/${safeEntity}/${fileName}`;
  const storageRef = ref(storage, storagePath);

  try {
    // Attempt Firebase Storage with a 4.5s timeout so unconfigured/CORS Storage fails fast to compact WebP fallback
    const url = await Promise.race<string>([
      (async () => {
        await uploadBytes(storageRef, compressed, { contentType: 'image/webp' });
        return getDownloadURL(storageRef);
      })(),
      new Promise<string>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Storage upload timed out')), 4500),
      ),
    ]);
    return url;
  } catch {
    return compressToCompactDataUrl(file);
  }
}

// =========================================================================
// Public Storefront Reads
// =========================================================================

export async function fetchStoreSettings(): Promise<StoreSettings> {
  const path = 'storeSettings/main';
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'main'));
    if (!snap.exists()) {
      return DEFAULT_STORE_SETTINGS;
    }
    const data = snap.data() as Partial<StoreSettings>;
    return {
      ...DEFAULT_STORE_SETTINGS,
      ...data,
      shippingSettings: {
        ...DEFAULT_STORE_SETTINGS.shippingSettings,
        ...(data.shippingSettings || {}),
      },
      onlinePaymentSettings: {
        ...DEFAULT_STORE_SETTINGS.onlinePaymentSettings,
        ...(data.onlinePaymentSettings || {}),
      },
      homepageSettings: {
        ...DEFAULT_STORE_SETTINGS.homepageSettings,
        ...(data.homepageSettings || {}),
      },
      policies: {
        ...DEFAULT_STORE_SETTINGS.policies,
        ...(data.policies || {}),
      },
      socialLinks: {
        ...DEFAULT_STORE_SETTINGS.socialLinks,
        ...(data.socialLinks || {}),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchActiveCategories(): Promise<Category[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as Category);
    return items.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActiveProducts(maxItems = 60): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('isActive', '==', true), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProductById(productId: string): Promise<Product | null> {
  const path = `products/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'products', productId));
    return snap.exists() ? (snap.data() as Product) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// =========================================================================
// Customer Profile, Cart, Addresses, Orders
// =========================================================================

export async function upsertUserProfile(profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>, isNew: boolean) {
  const path = `users/${profile.uid}`;
  try {
    const refDoc = doc(db, 'users', profile.uid);
    let shouldCreate = isNew;
    if (isNew) {
      const existingSnap = await getDoc(refDoc);
      if (existingSnap.exists()) {
        shouldCreate = false;
      }
    }

    if (shouldCreate) {
      await setDoc(refDoc, {
        uid: profile.uid,
        fullName: (profile.fullName || 'Customer').trim().slice(0, 120),
        email: (profile.email || '').trim().toLowerCase().slice(0, 200),
        phone: (profile.phone || '').trim().slice(0, 24),
        emailVerified: Boolean(profile.emailVerified),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        fullName: (profile.fullName || 'Customer').trim().slice(0, 120),
        ...(profile.phone !== undefined ? { phone: profile.phone.trim().slice(0, 24) } : {}),
        ...(profile.emailVerified !== undefined ? { emailVerified: Boolean(profile.emailVerified) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function requestAccountDeletion(uid: string) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      deleteRequested: true,
      deleteRequestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCustomerAddresses(uid: string): Promise<SavedAddress[]> {
  const path = 'addresses';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedAddress);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCustomerAddress(
  uid: string,
  details: CustomerDetails & { label?: string; isDefault?: boolean },
  existingId?: string,
): Promise<string> {
  const addressId = existingId || `addr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `addresses/${addressId}`;
  try {
    const payload = {
      addressId,
      userId: uid,
      label: details.label || 'Home',
      fullName: details.fullName,
      email: details.email,
      phone: details.phone,
      addressLine1: details.addressLine1,
      apartment: details.apartment || '',
      area: details.area,
      city: details.city,
      state: details.state,
      pinCode: details.pinCode,
      instructions: details.instructions || '',
      isDefault: Boolean(details.isDefault),
    };
    if (existingId) {
      await updateDoc(doc(db, 'addresses', addressId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'addresses', addressId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return addressId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCustomerAddress(addressId: string) {
  const path = `addresses/${addressId}`;
  try {
    await deleteDoc(doc(db, 'addresses', addressId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserCart(uid: string): Promise<CartItem[]> {
  const path = `carts/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'carts', uid));
    if (!snap.exists()) return [];
    const data = snap.data() as { items?: CartItem[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncUserCart(uid: string, items: CartItem[]) {
  const path = `carts/${uid}`;
  try {
    await setDoc(doc(db, 'carts', uid), {
      uid,
      items: items.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCustomerOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Order)
      .sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderById(orderId: string): Promise<Order | null> {
  const path = `orders/${orderId}`;
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    return snap.exists() ? (snap.data() as Order) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function requestOrderCancellation(orderId: string, reason: string) {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      cancellationRequested: true,
      cancellationReason: reason.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function computeAuthoritativeOrderFromFirestore(
  items: { productId: string; quantity: number; selectedVariations?: Record<string, string> }[],
  paymentMethod: PaymentMethod = 'cod',
): Promise<{
  orderId: string;
  sellerUid: string;
  sellerEmail: string;
  sellerName?: string;
  itemsSnapshot: OrderItemSnapshot[];
  subtotal: number;
  onlineDiscount: number;
  shipping: number;
  tax: number;
  total: number;
}> {
  const liveSettings = await fetchStoreSettings();
  const itemsSnapshot: OrderItemSnapshot[] = [];
  let orderSellerUid = '';
  let orderSellerEmail = '';
  let orderSellerName = '';

  for (const item of items) {
    const prodSnap = await getDoc(doc(db, 'products', item.productId));
    if (!prodSnap.exists()) {
      throw new Error(`Product ${item.productId} could not be found.`);
    }
    const prod = prodSnap.data() as Product;
    if (prod.isActive !== true) {
      throw new Error(`${prod.name || item.productId} is currently unavailable.`);
    }
    const itemSellerUid = (prod.sellerUid || '').trim() || 'legacy_store';
    const itemSellerEmail = (prod.sellerEmail || '').trim().toLowerCase() || 'khanrehanmd.780@gmail.com';
    const itemSellerName = (prod.sellerName || '').trim() || 'NEXA Store';

    if (!orderSellerUid) {
      orderSellerUid = itemSellerUid;
      orderSellerEmail = itemSellerEmail;
      orderSellerName = itemSellerName;
    } else if (orderSellerUid !== itemSellerUid) {
      throw new Error(
        'Products from different sellers must be checked out separately. Remove items from other sellers to continue.',
      );
    }

    const availableStock = Number(prod.stock ?? 0);
    if (availableStock < item.quantity) {
      throw new Error(`Insufficient stock for ${prod.name || item.productId} (available: ${availableStock}).`);
    }
    const unitPrice = Number(prod.price);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Invalid price configuration for ${prod.name || item.productId}.`);
    }
    itemsSnapshot.push({
      productId: item.productId,
      sellerUid: itemSellerUid,
      name: prod.name,
      slug: prod.slug || item.productId,
      image: (prod.images && prod.images[0]) || '',
      unitPrice: roundCurrency(unitPrice),
      quantity: item.quantity,
      lineTotal: roundCurrency(unitPrice * item.quantity),
      ...(item.selectedVariations ? { selectedVariations: item.selectedVariations } : {}),
    });
  }

  let sellerProfile: AdminPaymentProfile | null = null;
  if (paymentMethod === 'upi_qr' && orderSellerUid && orderSellerUid !== 'legacy_store') {
    sellerProfile = await fetchAdminPaymentProfile(orderSellerUid).catch(() => null);
  }

  const totals = calculateOrderTotals(itemsSnapshot, liveSettings.shippingSettings, {
    paymentMethod,
    onlineDiscountConfig: sellerProfile?.enabled
      ? {
          onlineDiscountType: sellerProfile.onlineDiscountType,
          onlineDiscountValue: sellerProfile.onlineDiscountValue,
          onlineDiscountMax: sellerProfile.onlineDiscountMax,
        }
      : undefined,
  });
  const randBytes = new Uint8Array(3);
  crypto.getRandomValues(randBytes);
  const hexSuffix = Array.from(randBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

  return {
    orderId: `NX-${Date.now()}-${hexSuffix}`,
    sellerUid: orderSellerUid,
    sellerEmail: orderSellerEmail,
    sellerName: orderSellerName,
    itemsSnapshot,
    subtotal: totals.subtotal,
    onlineDiscount: totals.onlineDiscount,
    shipping: totals.shipping,
    tax: totals.tax,
    total: totals.total,
  };
}

// Atomic batch creation of Order + Product Stock Decrement + Cart Clear
export async function placeVerifiedOrderInFirestore(params: {
  orderId: string;
  userId: string;
  sellerUid: string;
  sellerEmail: string;
  sellerName?: string;
  customerDetails: CustomerDetails;
  itemsSnapshot: OrderItemSnapshot[];
  subtotal: number;
  onlineDiscount?: number;
  shipping: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: Extract<PaymentStatus, 'cod_pending' | 'pending_verification'>;
  paymentMethodLabel?: string;
  paymentReference?: string;
  serverVerificationToken?: string;
  estimatedDelivery?: string;
}) {
  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', params.orderId);

  const cleanCustomer: CustomerDetails = {
    fullName: params.customerDetails.fullName,
    email: params.customerDetails.email,
    phone: params.customerDetails.phone,
    addressLine1: params.customerDetails.addressLine1,
    area: params.customerDetails.area,
    city: params.customerDetails.city,
    state: params.customerDetails.state,
    pinCode: params.customerDetails.pinCode,
    ...(params.customerDetails.apartment ? { apartment: params.customerDetails.apartment } : {}),
    ...(params.customerDetails.instructions ? { instructions: params.customerDetails.instructions } : {}),
  };

  const discountAmount =
    params.paymentMethod === 'upi_qr' && params.onlineDiscount && params.onlineDiscount > 0
      ? roundCurrency(params.onlineDiscount)
      : 0;

  const orderDoc = {
    orderId: params.orderId,
    userId: params.userId,
    sellerUid: params.sellerUid,
    sellerEmail: params.sellerEmail,
    ...(params.sellerName ? { sellerName: params.sellerName.slice(0, 120) } : {}),
    customerDetails: cleanCustomer,
    itemsSnapshot: params.itemsSnapshot,
    subtotal: params.subtotal,
    ...(discountAmount > 0 ? { onlineDiscount: discountAmount } : {}),
    shipping: params.shipping,
    tax: params.tax,
    total: params.total,
    paymentMethod: params.paymentMethod,
    paymentStatus: params.paymentStatus,
    orderStatus: 'Order Placed' as OrderStatus,
    ...(params.paymentMethodLabel ? { paymentMethodLabel: params.paymentMethodLabel.slice(0, 80) } : {}),
    ...(params.paymentReference ? { paymentReference: params.paymentReference.slice(0, 128) } : {}),
    ...(params.serverVerificationToken ? { serverVerificationToken: params.serverVerificationToken } : {}),
    ...(params.estimatedDelivery ? { estimatedDelivery: params.estimatedDelivery } : {}),
    statusHistory: [
      {
        status: 'Order Placed' as OrderStatus,
        note:
          params.paymentMethod === 'cod'
            ? 'Order submitted with Cash on Delivery'
            : `Online payment submitted (${params.paymentMethodLabel || 'UPI / QR'}${params.paymentReference ? ` · Ref: ${params.paymentReference}` : ''})`,
        updatedBy: params.userId,
        timestamp: new Date().toISOString(),
      },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(orderRef, orderDoc);

  // Atomically decrement stock and record salesCount tied to lastOrderId via getAfter() rule
  for (const item of params.itemsSnapshot) {
    const productRef = doc(db, 'products', item.productId);
    const productSnap = await getDoc(productRef);
    if (!productSnap.exists()) {
      throw new Error(`Product ${item.name} is no longer available.`);
    }
    const productData = productSnap.data() as Product;
    const newStock = productData.stock - item.quantity;
    if (newStock < 0) {
      throw new Error(`Insufficient stock for ${item.name}. Available: ${productData.stock}.`);
    }
    batch.update(productRef, {
      stock: newStock,
      salesCount: increment(item.quantity),
      lastOrderId: params.orderId,
      updatedAt: serverTimestamp(),
    });
  }

  // Clear user cart inside same atomic batch
  batch.set(doc(db, 'carts', params.userId), {
    uid: params.userId,
    items: [],
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${params.orderId}`);
  }
}

// =========================================================================
// Newsletter & Contact Forms
// =========================================================================

export async function subscribeNewsletter(email: string): Promise<void> {
  const subscriberId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `newsletterSubscribers/${subscriberId}`;
  try {
    await setDoc(doc(db, 'newsletterSubscribers', subscriberId), {
      subscriberId,
      email: email.trim().toLowerCase(),
      consentAccepted: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `contactMessages/${messageId}`;
  try {
    await setDoc(doc(db, 'contactMessages', messageId), {
      messageId,
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// =========================================================================
// Admin Operations (Protected by Firestore Rules & Server Verification)
// =========================================================================

export async function recordAdminAuditLog(action: string, target: string, details?: string) {
  const user = auth.currentUser;
  const email = (user?.email || '').trim().toLowerCase();
  if (!user || !email) return;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'adminAuditLogs', logId), {
      logId,
      adminUid: user.uid,
      adminEmail: email,
      action: action.slice(0, 120),
      target: (target || 'store').slice(0, 200),
      ...(details ? { details: details.slice(0, 1000) } : {}),
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    // Audit logging must never break or mask a completed store action
    console.warn('Audit log skipped:', error instanceof Error ? error.message : String(error));
  }
}

export async function fetchAllAdminProducts(
  sellerUid?: string,
  includeLegacyUnowned = false,
): Promise<Product[]> {
  const path = 'products';
  const currentUid = sellerUid || auth.currentUser?.uid || '';
  if (!currentUid) return [];
  try {
    const ownedQuery = query(collection(db, path), where('sellerUid', '==', currentUid), limit(150));
    const ownedSnap = await getDocs(ownedQuery);
    const byId = new Map<string, Product>();
    for (const d of ownedSnap.docs) {
      const prod = d.data() as Product;
      byId.set(prod.productId, prod);
    }

    if (includeLegacyUnowned) {
      try {
        const activeQuery = query(collection(db, path), where('isActive', '==', true), limit(150));
        const activeSnap = await getDocs(activeQuery);
        for (const d of activeSnap.docs) {
          const prod = d.data() as Product;
          if (!prod.sellerUid && !byId.has(prod.productId)) {
            byId.set(prod.productId, prod);
          }
        }
      } catch {
        // Ignore legacy unowned lookup failure so owned products always load
      }
    }

    return Array.from(byId.values()).sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAdminCategories(): Promise<Category[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Category)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAdminOrders(
  sellerUid?: string,
  includeLegacyUnowned = false,
): Promise<Order[]> {
  const path = 'orders';
  const currentUid = sellerUid || auth.currentUser?.uid || '';
  if (!currentUid) return [];
  try {
    const ownedQuery = query(collection(db, path), where('sellerUid', '==', currentUid), limit(150));
    const ownedSnap = await getDocs(ownedQuery);
    const byId = new Map<string, Order>();
    for (const d of ownedSnap.docs) {
      const ord = d.data() as Order;
      byId.set(ord.orderId, ord);
    }

    if (includeLegacyUnowned) {
      try {
        const legacyQuery = query(collection(db, path), where('sellerUid', '==', 'legacy_store'), limit(100));
        const legacySnap = await getDocs(legacyQuery);
        for (const d of legacySnap.docs) {
          const ord = d.data() as Order;
          if (!byId.has(ord.orderId)) {
            byId.set(ord.orderId, ord);
          }
        }
      } catch {
        // Ignore legacy order lookup failure so seller's own orders always load
      }
    }

    return Array.from(byId.values()).sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAdminCustomers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLog[]> {
  const path = 'adminAuditLogs';
  try {
    const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminAuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminContactMessages(): Promise<ContactMessage[]> {
  const path = 'contactMessages';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ContactMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminPaymentProfile(adminUid: string): Promise<AdminPaymentProfile | null> {
  if (!adminUid || adminUid === 'legacy_store') return null;
  const path = `adminPaymentProfiles/${adminUid}`;
  try {
    const snap = await getDoc(doc(db, 'adminPaymentProfiles', adminUid));
    return snap.exists() ? (snap.data() as AdminPaymentProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminPaymentProfile(
  adminUid: string,
  adminEmail: string,
  payload: Omit<AdminPaymentProfile, 'adminUid' | 'adminEmail' | 'updatedAt'>,
) {
  const path = `adminPaymentProfiles/${adminUid}`;
  const discountType =
    payload.onlineDiscountType === 'percent' || payload.onlineDiscountType === 'flat'
      ? payload.onlineDiscountType
      : 'none';
  const discountValue =
    discountType === 'none'
      ? 0
      : Math.max(0, roundCurrency(Number(payload.onlineDiscountValue ?? 0)));
  const discountMax =
    discountType === 'percent'
      ? Math.max(0, roundCurrency(Number(payload.onlineDiscountMax ?? 0)))
      : 0;
  try {
    await setDoc(doc(db, 'adminPaymentProfiles', adminUid), {
      adminUid,
      adminEmail: adminEmail.trim().toLowerCase(),
      enabled: Boolean(payload.enabled),
      methodLabel: payload.methodLabel.trim().slice(0, 80),
      accountName: payload.accountName.trim().slice(0, 120),
      upiId: payload.upiId.trim().slice(0, 120),
      qrCodeImage: payload.qrCodeImage.trim().slice(0, 250000),
      paymentLink: (payload.paymentLink || '').trim().slice(0, 400),
      onlineDiscountType: discountType,
      onlineDiscountValue: discountValue,
      onlineDiscountMax: discountMax,
      instructions: payload.instructions.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
    await recordAdminAuditLog(
      'UPDATE_PAYMENT_PROFILE',
      path,
      `${payload.methodLabel}${discountType !== 'none' ? ` · Discount: ${discountValue}${discountType === 'percent' ? '%' : ' INR'}` : ''}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAdminCategory(
  category: Omit<Category, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
) {
  const path = `categories/${category.categoryId}`;
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required to manage categories.');
  }
  const safeSortOrder = Number.isFinite(Number(category.sortOrder))
    ? Math.max(0, Math.round(Number(category.sortOrder)))
    : 0;
  try {
    const refDoc = doc(db, 'categories', category.categoryId);
    if (isNew) {
      await setDoc(refDoc, {
        categoryId: category.categoryId,
        createdByUid: currentUser.uid,
        name: category.name.trim(),
        slug: category.slug.trim().toLowerCase(),
        description: (category.description || '').trim(),
        image: (category.image || '').trim(),
        isActive: Boolean(category.isActive),
        sortOrder: safeSortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        name: category.name.trim(),
        slug: category.slug.trim().toLowerCase(),
        description: (category.description || '').trim(),
        image: (category.image || '').trim(),
        isActive: Boolean(category.isActive),
        sortOrder: safeSortOrder,
        updatedAt: serverTimestamp(),
      });
    }
    await recordAdminAuditLog(isNew ? 'CREATE_CATEGORY' : 'UPDATE_CATEGORY', category.categoryId, category.name);
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteAdminCategory(categoryId: string) {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
    await recordAdminAuditLog('DELETE_CATEGORY', categoryId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAdminProduct(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
) {
  const path = `products/${product.productId}`;
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required to manage products.');
  }
  const ownerEmail = (currentUser.email || '').trim().toLowerCase();
  const ownerName = (currentUser.displayName || '').trim() || ownerEmail;

  try {
    const refDoc = doc(db, 'products', product.productId);
    if (isNew) {
      await setDoc(refDoc, {
        ...product,
        sellerUid: currentUser.uid,
        sellerEmail: ownerEmail,
        sellerName: ownerName.slice(0, 120),
        salesCount: product.salesCount ?? 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        ...(!product.sellerUid ? { sellerUid: currentUser.uid, sellerName: ownerName.slice(0, 120) } : {}),
        ...(!product.sellerEmail ? { sellerEmail: ownerEmail } : {}),
        name: product.name,
        slug: product.slug,
        description: product.description,
        price: product.price,
        ...(product.originalPrice !== undefined && Number.isFinite(product.originalPrice)
          ? { originalPrice: product.originalPrice }
          : { originalPrice: deleteField() }),
        categoryId: product.categoryId,
        categoryName: product.categoryName || '',
        images: product.images,
        stock: product.stock,
        variations: product.variations || [],
        isActive: product.isActive,
        isFeatured: product.isFeatured,
        updatedAt: serverTimestamp(),
      });
    }
    await recordAdminAuditLog(isNew ? 'CREATE_PRODUCT' : 'UPDATE_PRODUCT', product.productId, product.name);
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function claimLegacyProductsForOwner(legacyProducts: Product[]) {
  const currentUser = auth.currentUser;
  if (!currentUser || legacyProducts.length === 0) return;
  const ownerEmail = (currentUser.email || '').trim().toLowerCase();
  const ownerName = (currentUser.displayName || '').trim() || ownerEmail;
  const batch = writeBatch(db);
  for (const prod of legacyProducts) {
    if (!prod.sellerUid) {
      batch.update(doc(db, 'products', prod.productId), {
        sellerUid: currentUser.uid,
        sellerEmail: ownerEmail,
        sellerName: ownerName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

export async function deleteAdminProduct(productId: string) {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
    await recordAdminAuditLog('DELETE_PRODUCT', productId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateAdminOrder(
  orderId: string,
  updates: {
    orderStatus: OrderStatus;
    paymentStatus: PaymentStatus;
    estimatedDelivery?: string;
    internalNotes?: string;
    statusHistory?: Order['statusHistory'];
  },
) {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      orderStatus: updates.orderStatus,
      paymentStatus: updates.paymentStatus,
      ...(updates.estimatedDelivery !== undefined ? { estimatedDelivery: updates.estimatedDelivery } : {}),
      ...(updates.internalNotes !== undefined ? { internalNotes: updates.internalNotes } : {}),
      ...(updates.statusHistory ? { statusHistory: updates.statusHistory } : {}),
      updatedAt: serverTimestamp(),
    });
    await recordAdminAuditLog('UPDATE_ORDER', orderId, `Status: ${updates.orderStatus}, Payment: ${updates.paymentStatus}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAdminStoreSettings(settings: StoreSettings) {
  const path = 'storeSettings/main';
  try {
    await setDoc(doc(db, 'storeSettings', 'main'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
    await recordAdminAuditLog('UPDATE_STORE_SETTINGS', 'storeSettings/main');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function hashEmailToInviteId(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const encoded = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchMyAdminInvite(email: string): Promise<AdminInvite | null> {
  if (!email.trim()) return null;
  try {
    const inviteId = await hashEmailToInviteId(email);
    const snap = await getDoc(doc(db, 'adminInvites', inviteId));
    return snap.exists() ? (snap.data() as AdminInvite) : null;
  } catch {
    return null;
  }
}

export async function fetchAllAdminUsers(): Promise<AdminUser[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAdminInvites(): Promise<AdminInvite[]> {
  const path = 'adminInvites';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminInvite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminAccessByEmail(
  email: string,
  role: 'owner' | 'admin',
  addedByUid: string,
  addedByEmail: string,
): Promise<AdminInvite> {
  const normalizedEmail = email.trim().toLowerCase();
  const inviteId = await hashEmailToInviteId(normalizedEmail);
  const path = `adminInvites/${inviteId}`;
  try {
    const inviteRef = doc(db, 'adminInvites', inviteId);
    const existingSnap = await getDoc(inviteRef);
    const payload = {
      inviteId,
      email: normalizedEmail,
      role,
      addedByUid,
      addedByEmail: addedByEmail.trim().toLowerCase(),
      updatedAt: serverTimestamp(),
      ...(existingSnap.exists() ? {} : { createdAt: serverTimestamp() }),
    };

    if (existingSnap.exists()) {
      await updateDoc(inviteRef, payload);
    } else {
      await setDoc(inviteRef, payload);
    }

    // If the user already signed in as a customer (`users/{uid}` exists), promote their `admins/{uid}` doc right away!
    const existingUsersSnap = await getDocs(
      query(collection(db, 'users'), where('email', '==', normalizedEmail), limit(5)),
    );
    for (const userDocSnap of existingUsersSnap.docs) {
      const cust = userDocSnap.data() as UserProfile;
      const adminRef = doc(db, 'admins', cust.uid);
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        const currentAdmin = adminSnap.data() as AdminUser;
        if (currentAdmin.role !== role) {
          await updateDoc(adminRef, {
            role,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(adminRef, {
          uid: cust.uid,
          email: normalizedEmail,
          fullName: (cust.fullName || '').trim().slice(0, 120) || 'Store Admin',
          role,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await recordAdminAuditLog('GRANT_ADMIN_ACCESS', normalizedEmail, `Role: ${role}`);
    return {
      inviteId,
      email: normalizedEmail,
      role,
      addedByUid,
      addedByEmail: addedByEmail.trim().toLowerCase(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function promoteCustomerToAdmin(
  customer: UserProfile,
  role: 'owner' | 'admin',
  addedByUid: string,
  addedByEmail: string,
): Promise<AdminUser> {
  const normalizedEmail = customer.email.trim().toLowerCase();
  const path = `admins/${customer.uid}`;
  try {
    const inviteId = await hashEmailToInviteId(normalizedEmail);
    const inviteRef = doc(db, 'adminInvites', inviteId);
    const inviteSnap = await getDoc(inviteRef);
    const invitePayload = {
      inviteId,
      email: normalizedEmail,
      role,
      addedByUid,
      addedByEmail: addedByEmail.trim().toLowerCase(),
      updatedAt: serverTimestamp(),
      ...(inviteSnap.exists() ? {} : { createdAt: serverTimestamp() }),
    };
    if (inviteSnap.exists()) {
      await updateDoc(inviteRef, invitePayload);
    } else {
      await setDoc(inviteRef, invitePayload);
    }

    const adminRef = doc(db, 'admins', customer.uid);
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      await updateDoc(adminRef, {
        role,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(adminRef, {
        uid: customer.uid,
        email: normalizedEmail,
        fullName: (customer.fullName || '').trim().slice(0, 120) || 'Store Admin',
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await recordAdminAuditLog('PROMOTE_CUSTOMER_TO_ADMIN', normalizedEmail, `UID: ${customer.uid}, Role: ${role}`);
    return {
      uid: customer.uid,
      email: normalizedEmail,
      fullName: customer.fullName,
      role,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAdminUserRole(uid: string, role: 'owner' | 'admin', email?: string) {
  const path = `admins/${uid}`;
  try {
    await updateDoc(doc(db, 'admins', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
    if (email) {
      const inviteId = await hashEmailToInviteId(email);
      const inviteRef = doc(db, 'adminInvites', inviteId);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        await updateDoc(inviteRef, { role, updatedAt: serverTimestamp() });
      }
    }
    await recordAdminAuditLog('UPDATE_ADMIN_ROLE', email || uid, `Role: ${role}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeAdminAccess(email: string, uid?: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const inviteId = await hashEmailToInviteId(normalizedEmail);
  const path = uid ? `admins/${uid}` : `adminInvites/${inviteId}`;
  try {
    const inviteRef = doc(db, 'adminInvites', inviteId);
    const inviteSnap = await getDoc(inviteRef);
    if (inviteSnap.exists()) {
      await deleteDoc(inviteRef);
    }
    if (uid && uid !== auth.currentUser?.uid) {
      await deleteDoc(doc(db, 'admins', uid));
    }
    await recordAdminAuditLog('REVOKE_ADMIN_ACCESS', normalizedEmail, uid || inviteId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function claimOwnerAdminDoc(
  uid: string,
  email: string,
  fullName: string,
  role: 'owner' | 'admin' = 'owner',
): Promise<AdminUser> {
  const path = `admins/${uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'admins', uid));
    if (existingSnap.exists()) {
      return existingSnap.data() as AdminUser;
    }
    const adminDoc = {
      uid,
      email: email.trim().toLowerCase(),
      fullName: fullName.trim().slice(0, 120) || 'Store Owner',
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'admins', uid), adminDoc);
    } catch (firstErr) {
      const code = (firstErr as { code?: string })?.code || '';
      if (code === 'permission-denied' && auth.currentUser) {
        await auth.currentUser.getIdToken(true);
        await new Promise((resolve) => setTimeout(resolve, 450));
        await setDoc(doc(db, 'admins', uid), adminDoc);
      } else {
        throw firstErr;
      }
    }
    await recordAdminAuditLog('OWNER_BOOTSTRAP', uid, `${email} (${role})`);
    return adminDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Explicit admin-only action to seed initial starter catalog (never auto-runs on mount)
export async function seedSampleCatalogByAdmin(): Promise<{ categoriesAdded: number; productsAdded: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required to initialize catalog.');
  }
  const ownerEmail = (currentUser.email || '').trim().toLowerCase();
  const ownerName = (currentUser.displayName || '').trim() || ownerEmail;

  const batch = writeBatch(db);
  for (const cat of SAMPLE_SEED_CATEGORIES) {
    batch.set(doc(db, 'categories', cat.categoryId), {
      ...cat,
      createdByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const prod of SAMPLE_SEED_PRODUCTS) {
    batch.set(doc(db, 'products', prod.productId), {
      ...prod,
      sellerUid: currentUser.uid,
      sellerEmail: ownerEmail,
      sellerName: ownerName.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    await recordAdminAuditLog(
      'SEED_SAMPLE_CATALOG',
      'catalog',
      `Seeded ${SAMPLE_SEED_CATEGORIES.length} categories and ${SAMPLE_SEED_PRODUCTS.length} products`,
    );
    return {
      categoriesAdded: SAMPLE_SEED_CATEGORIES.length,
      productsAdded: SAMPLE_SEED_PRODUCTS.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}
