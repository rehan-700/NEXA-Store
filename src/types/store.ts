export type OrderStatus =
  | 'Order Placed'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Refund Initiated'
  | 'Refunded';

export type PaymentMethod = 'cod' | 'upi_qr';

export type PaymentStatus =
  | 'cod_pending'
  | 'pending_verification'
  | 'paid'
  | 'failed'
  | 'refund_initiated'
  | 'refunded';

export interface ProductVariation {
  id: string;
  name: string; // e.g., "Color" or "Size"
  options: string[];
}

export interface Product {
  productId: string;
  sellerUid?: string;
  sellerEmail?: string;
  sellerName?: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  originalPrice?: number;
  categoryId: string;
  categoryName?: string;
  images: string[];
  stock: number;
  variations?: ProductVariation[];
  isActive: boolean;
  isFeatured: boolean;
  salesCount?: number;
  lastOrderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  categoryId: string;
  createdByUid?: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  isActive: boolean;
  sortOrder?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  sellerUid?: string;
  sellerEmail?: string;
  sellerName?: string;
  name: string;
  price: number;
  originalPrice?: number;
  image: string;
  quantity: number;
  selectedVariations?: Record<string, string>;
  maxStock: number;
}

export interface CustomerDetails {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  apartment?: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  instructions?: string;
}

export interface SavedAddress extends CustomerDetails {
  addressId: string;
  userId: string;
  label?: string;
  isDefault?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItemSnapshot {
  productId: string;
  sellerUid?: string;
  name: string;
  slug: string;
  image: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  selectedVariations?: Record<string, string>;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  note?: string;
  updatedBy: string;
  timestamp: string;
}

export type OnlineDiscountType = 'none' | 'percent' | 'flat';

export interface Order {
  orderId: string;
  userId: string;
  sellerUid?: string;
  sellerEmail?: string;
  sellerName?: string;
  customerDetails: CustomerDetails;
  itemsSnapshot: OrderItemSnapshot[];
  subtotal: number;
  onlineDiscount?: number;
  shipping: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod | string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  paymentMethodLabel?: string;
  paymentReference?: string;
  serverVerificationToken?: string;
  estimatedDelivery?: string;
  internalNotes?: string;
  cancellationRequested?: boolean;
  cancellationReason?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShippingSettings {
  flatShippingFee: number;
  freeShippingThreshold: number;
  taxRatePercent: number;
  estimatedDeliveryText: string;
  codEnabled: boolean;
}

export interface OnlinePaymentSettings {
  enabled: boolean;
  methodLabel: string;
  upiId: string;
  accountName: string;
  qrCodeImage: string;
  paymentLink?: string;
  onlineDiscountType?: OnlineDiscountType;
  onlineDiscountValue?: number;
  onlineDiscountMax?: number;
  instructions: string;
}

export interface AdminPaymentProfile extends OnlinePaymentSettings {
  adminUid: string;
  adminEmail: string;
  updatedAt?: unknown;
}

export interface HomepageSettings {
  announcementText: string;
  announcementEnabled: boolean;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroImage: string;
  promoBannerTitle: string;
  promoBannerSubtitle: string;
  promoBannerEnabled: boolean;
  promoBannerImage: string;
}

export interface StorePolicies {
  aboutUs: string;
  contactNote: string;
  privacyPolicy: string;
  termsAndConditions: string;
  shippingPolicy: string;
  returnAndRefundPolicy: string;
  cancellationPolicy: string;
  faqItems: { question: string; answer: string }[];
}

export interface SocialLinks {
  instagram?: string;
  twitter?: string;
  linkedin?: string;
  youtube?: string;
}

export interface StoreSettings {
  storeName: string;
  supportEmail?: string;
  supportPhone?: string;
  shippingSettings: ShippingSettings;
  onlinePaymentSettings: OnlinePaymentSettings;
  homepageSettings: HomepageSettings;
  policies: StorePolicies;
  socialLinks?: SocialLinks;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  emailVerified?: boolean;
  deleteRequested?: boolean;
  deleteRequestedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  fullName: string;
  role: 'owner' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminInvite {
  inviteId: string;
  email: string;
  role: 'owner' | 'admin';
  addedByUid: string;
  addedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  logId: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  target: string;
  details?: string;
  timestamp?: unknown;
}

export interface ContactMessage {
  messageId: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed' | 'resolved';
  createdAt?: unknown;
}
