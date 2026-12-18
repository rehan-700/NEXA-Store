import type { Category, Product, StoreSettings } from '../types/store';

export const HERO_DEFAULT_IMAGE = '/src/assets/images/hero_nexa_workspace_1797432062158.jpg';
export const CRAFT_BANNER_DEFAULT_IMAGE = '/src/assets/images/nexa_craftsmanship_banner_1797432060513.jpg';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'NEXA Store',
  supportEmail: '',
  supportPhone: '',
  shippingSettings: {
    flatShippingFee: 99,
    freeShippingThreshold: 2999,
    taxRatePercent: 18,
    estimatedDeliveryText: '',
    codEnabled: true,
  },
  onlinePaymentSettings: {
    enabled: false,
    methodLabel: 'UPI / Paytm / PhonePe / Google Pay',
    upiId: '',
    accountName: 'NEXA Store',
    qrCodeImage: '',
    paymentLink: '',
    onlineDiscountType: 'none',
    onlineDiscountValue: 0,
    onlineDiscountMax: 0,
    instructions:
      'Tap a UPI app button on this phone or scan the QR code, complete the transfer, and enter your UTR / Transaction Reference ID below.',
  },
  homepageSettings: {
    announcementText: 'Complimentary shipping on orders above ₹2,999 across India.',
    announcementEnabled: true,
    heroTitle: 'Precision tools for calm, focused work.',
    heroSubtitle:
      'Minimalist acoustic hardware, anodized desk instruments, and everyday carry objects engineered for daily longevity.',
    heroCtaText: 'Shop Now',
    heroImage: HERO_DEFAULT_IMAGE,
    promoBannerTitle: 'Engineered from raw aluminum, travertine, and acoustic weave.',
    promoBannerSubtitle:
      'Every NEXA object is built around repairability, tactile balance, and quiet visual clarity.',
    promoBannerEnabled: true,
    promoBannerImage: CRAFT_BANNER_DEFAULT_IMAGE,
  },
  policies: {
    aboutUs:
      'NEXA Store is an independent design and hardware storefront focused on minimal, durable objects for modern workspaces and daily carry. Configure full brand details in Store Settings inside the admin dashboard.',
    contactNote:
      'Reach out through the inquiry form below for order assistance, product specifications, or fulfillment updates.',
    privacyPolicy:
      'We collect only the personal information required to authenticate your account, process orders, and coordinate delivery. Customer records and addresses are isolated to your account and store fulfillment operations. Configure your complete legal privacy notice in the admin Store Settings.',
    termsAndConditions:
      'All orders placed on NEXA Store are subject to live inventory availability and server-side price verification. Configure your complete commercial terms in the admin Store Settings.',
    shippingPolicy:
      'Shipping rates and free-delivery thresholds are calculated dynamically at checkout from current store settings. Configure dispatch timelines and carrier terms in the admin Store Settings.',
    returnAndRefundPolicy:
      'Eligible items may be reviewed for return or refund through your order tracking page or support inquiry. Online payments are refunded through the configured payment gateway workflow. Update specific return windows in the admin Store Settings.',
    cancellationPolicy:
      'Customers may request cancellation before an order enters final delivery. Authorized administrators review and process cancellations and applicable refunds. Update specific cancellation terms in the admin Store Settings.',
    faqItems: [
      {
        question: 'How are shipping and taxes calculated?',
        answer:
          'Subtotal, shipping charges, free-shipping eligibility, and applicable taxes are verified server-side at checkout using live product prices and store settings.',
      },
      {
        question: 'Which payment methods are supported?',
        answer:
          'Cash on Delivery is available when enabled in store settings. Online UPI / QR Code payments (Paytm, PhonePe, Google Pay, and any UPI app) appear automatically when configured by the store administrator.',
      },
      {
        question: 'How can I track my order status?',
        answer:
          'Open My Orders from your Account page or enter your Order ID on the Track Order page to view live fulfillment milestones.',
      },
    ],
  },
  socialLinks: {
    instagram: '',
    twitter: '',
    linkedin: '',
    youtube: '',
  },
};

export const SAMPLE_SEED_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  {
    categoryId: 'cat_audio',
    name: 'Acoustic Audio',
    slug: 'acoustic-audio',
    description: 'Studio-grade wireless headphones and precision listening hardware.',
    image: '/src/assets/images/nexa_audio_headphones_1797432062389.jpg',
    isActive: true,
    sortOrder: 1,
  },
  {
    categoryId: 'cat_desk',
    name: 'Desk Instruments',
    slug: 'desk-instruments',
    description: 'Machined aluminum keyboards and tactile workspace tools.',
    image: '/src/assets/images/nexa_desk_keyboard_1797432062909.jpg',
    isActive: true,
    sortOrder: 2,
  },
  {
    categoryId: 'cat_lighting',
    name: 'Architectural Lighting',
    slug: 'architectural-lighting',
    description: 'Balanced task illumination with solid metal hardware.',
    image: '/src/assets/images/nexa_desk_lamp_1797432062238.jpg',
    isActive: true,
    sortOrder: 3,
  },
  {
    categoryId: 'cat_carry',
    name: 'Everyday Carry',
    slug: 'everyday-carry',
    description: 'Structured tech organizers and anodized portable power.',
    image: '/src/assets/images/nexa_carry_pack_1797432062564.jpg',
    isActive: true,
    sortOrder: 4,
  },
];

export const SAMPLE_SEED_PRODUCTS: Omit<Product, 'createdAt' | 'updatedAt'>[] = [
  {
    productId: 'prod_studio_one_anc',
    name: 'NEXA Studio One Wireless Headphones',
    slug: 'nexa-studio-one-wireless-headphones',
    description:
      'Closed-back over-ear acoustic headphones machined with matte anodized aluminum yokes, memory-foam ear cushions, and 45-hour USB-C battery endurance.',
    price: 12999,
    originalPrice: 15999,
    categoryId: 'cat_audio',
    categoryName: 'Acoustic Audio',
    images: ['/src/assets/images/nexa_audio_headphones_1797432062389.jpg'],
    stock: 24,
    variations: [
      { id: 'var_color', name: 'Finish', options: ['Matte Charcoal', 'Brushed Silver'] },
    ],
    isActive: true,
    isFeatured: true,
    salesCount: 0,
  },
  {
    productId: 'prod_milled_65_kb',
    name: 'NEXA Type-65 Machined Keyboard',
    slug: 'nexa-type-65-machined-keyboard',
    description:
      'Gasket-mounted 65% wireless mechanical keyboard milled from solid 6063 aluminum with PBT dye-sub keycaps and hot-swappable tactile switches.',
    price: 9499,
    originalPrice: 10999,
    categoryId: 'cat_desk',
    categoryName: 'Desk Instruments',
    images: ['/src/assets/images/nexa_desk_keyboard_1797432062909.jpg'],
    stock: 18,
    variations: [
      { id: 'var_switch', name: 'Switch', options: ['Tactile Brown', 'Linear Silent'] },
      { id: 'var_finish', name: 'Case', options: ['Raw Silver', 'Slate Grey'] },
    ],
    isActive: true,
    isFeatured: true,
    salesCount: 0,
  },
  {
    productId: 'prod_arc_desk_lamp',
    name: 'NEXA Arc Counterbalance Task Lamp',
    slug: 'nexa-arc-counterbalance-task-lamp',
    description:
      'Glare-free 97+ CRI architectural desk lamp featuring precision stainless pivot joints, stepless rotary dimming, and weighted matte powder-coated base.',
    price: 6499,
    originalPrice: 7499,
    categoryId: 'cat_lighting',
    categoryName: 'Architectural Lighting',
    images: ['/src/assets/images/nexa_desk_lamp_1797432062238.jpg'],
    stock: 14,
    variations: [
      { id: 'var_color', name: 'Finish', options: ['Warm Chalk', 'Anodized Black'] },
    ],
    isActive: true,
    isFeatured: true,
    salesCount: 0,
  },
  {
    productId: 'prod_field_carry_kit',
    name: 'NEXA Transit Tech Pouch & 10K Power Cell',
    slug: 'nexa-transit-tech-pouch-power-cell',
    description:
      'Water-resistant ballistic nylon cable organizer paired with a brushed aluminum 10,000mAh USB-C PD fast-charging power bank.',
    price: 3499,
    originalPrice: 3999,
    categoryId: 'cat_carry',
    categoryName: 'Everyday Carry',
    images: ['/src/assets/images/nexa_carry_pack_1797432062564.jpg'],
    stock: 35,
    variations: [
      { id: 'var_color', name: 'Color', options: ['Storm Slate', 'Obsidian'] },
    ],
    isActive: true,
    isFeatured: false,
    salesCount: 0,
  },
];
