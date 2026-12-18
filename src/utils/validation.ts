import { z } from 'zod';
import {
  isPlausiblePhone,
  isPlausibleTextField,
  isValidIndianPinCode,
  isValidRealEmail,
  validatePaymentReference,
} from './security.ts';

// Constants synchronized verbatim with firebase-blueprint.json
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const SLUG_PATTERN = /^[a-z0-9-]+$/;
export const PIN_PATTERN = /^[1-8][0-9]{5}$/;

export const realEmailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address')
  .max(200)
  .refine((val) => isValidRealEmail(val), {
    message: 'Temporary, disposable, or fake email addresses are not permitted.',
  });

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name is too long')
      .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 120 }), {
        message: 'Enter your real full name',
      }),
    email: realEmailSchema,
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, {
      message: 'You must accept the Terms and Privacy Policy',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const signInSchema = z.object({
  email: realEmailSchema,
  password: z.string().min(1, 'Password is required').max(128),
});

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120)
    .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 120 }), {
      message: 'Enter a valid full name',
    }),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((val) => val === '' || isPlausiblePhone(val), {
      message: 'Enter a valid 10-digit mobile phone number',
    }),
});

export const customerAddressSchema = z.object({
  label: z.string().trim().max(40).optional(),
  fullName: z
    .string()
    .trim()
    .min(2, 'Recipient name is required')
    .max(120)
    .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 120 }), {
      message: 'Enter a valid recipient name',
    }),
  email: realEmailSchema,
  phone: z
    .string()
    .trim()
    .min(10, 'Enter a valid 10-digit mobile phone number')
    .max(20, 'Phone number is too long')
    .refine((val) => isPlausiblePhone(val), {
      message: 'Enter a real 10-digit Indian mobile number (e.g. +91 98XXXXXX10)',
    }),
  addressLine1: z
    .string()
    .trim()
    .min(8, 'Enter a complete street address (at least 8 characters)')
    .max(240)
    .refine((val) => isPlausibleTextField(val, { minLength: 8, maxLength: 240 }), {
      message: 'Enter a real house/flat number and street address',
    }),
  apartment: z.string().trim().max(120).optional(),
  area: z
    .string()
    .trim()
    .min(2, 'Area / locality is required')
    .max(120)
    .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 120 }), {
      message: 'Enter a valid area or locality',
    }),
  city: z
    .string()
    .trim()
    .min(2, 'City is required')
    .max(80)
    .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 80 }), {
      message: 'Enter a valid city name',
    }),
  state: z
    .string()
    .trim()
    .min(2, 'State is required')
    .max(80)
    .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 80 }), {
      message: 'Enter a valid state name',
    }),
  pinCode: z
    .string()
    .trim()
    .regex(PIN_PATTERN, 'Enter a valid 6-digit Indian PIN code')
    .refine((val) => isValidIndianPinCode(val), {
      message: 'Enter a genuine 6-digit delivery PIN code',
    }),
  instructions: z.string().trim().max(300).optional(),
});

export type DeliveryFieldKey =
  | 'fullName'
  | 'email'
  | 'phone'
  | 'addressLine1'
  | 'apartment'
  | 'area'
  | 'city'
  | 'state'
  | 'pinCode'
  | 'instructions';

export function validateDeliveryFields(input: unknown): {
  valid: boolean;
  data?: z.infer<typeof customerAddressSchema>;
  fieldErrors: Partial<Record<DeliveryFieldKey, string>>;
  firstErrorField?: DeliveryFieldKey;
  firstMessage?: string;
} {
  const parsed = customerAddressSchema.safeParse(input);
  if (parsed.success) {
    return { valid: true, data: parsed.data, fieldErrors: {} };
  }
  const fieldErrors: Partial<Record<DeliveryFieldKey, string>> = {};
  let firstErrorField: DeliveryFieldKey | undefined;
  let firstMessage: string | undefined;

  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as DeliveryFieldKey | undefined;
    if (key && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
      if (!firstErrorField) {
        firstErrorField = key;
        firstMessage = issue.message;
      }
    } else if (!firstMessage) {
      firstMessage = issue.message;
    }
  }

  return {
    valid: false,
    fieldErrors,
    firstErrorField,
    firstMessage: firstMessage || 'Please complete all required delivery fields.',
  };
}

export const paymentReferenceSchema = z
  .string()
  .trim()
  .superRefine((val, ctx) => {
    const res = validatePaymentReference(val);
    if (!res.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.reason || 'Enter a valid UPI UTR or bank transaction ID',
      });
    }
  });

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80),
  slug: z.string().trim().min(2).max(100).regex(SLUG_PATTERN, 'Slug may contain only lowercase letters, numbers, and hyphens'),
  description: z.string().trim().max(500).optional(),
  image: z.string().trim().max(250000).optional(),
  isActive: z.boolean(),
  sortOrder: z.number().min(0).max(10000).optional(),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(140),
  slug: z.string().trim().min(2).max(160).regex(SLUG_PATTERN, 'Slug may contain only lowercase letters, numbers, and hyphens'),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(4000),
  price: z.number().positive('Price must be greater than 0').max(10000000),
  originalPrice: z.number().min(0).max(10000000).optional(),
  categoryId: z.string().trim().min(1, 'Category is required').max(128).regex(ID_PATTERN),
  categoryName: z.string().trim().max(80).optional(),
  images: z.array(z.string().trim().max(250000)).max(8),
  stock: z.number().int().min(0, 'Stock cannot be negative').max(1000000),
  variations: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        name: z.string().trim().min(1).max(60),
        options: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
      }),
    )
    .max(20)
    .optional(),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
});

export const contactFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name is required')
    .max(120)
    .refine((val) => isPlausibleTextField(val, { minLength: 2, maxLength: 120 }), {
      message: 'Enter a valid name',
    }),
  email: realEmailSchema,
  subject: z.string().trim().min(2, 'Subject is required').max(160),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(2500),
});

export const newsletterSchema = z.object({
  email: realEmailSchema,
  consentAccepted: z.literal(true, {
    message: 'Please confirm newsletter consent',
  }),
});

export const checkoutCalculateSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(128).regex(ID_PATTERN),
        quantity: z.number().int().min(1).max(50),
        selectedVariations: z.record(z.string().max(60), z.string().max(60)).optional(),
      }),
    )
    .min(1)
    .max(50),
  paymentMethod: z.enum(['cod', 'upi_qr']).optional().default('cod'),
});

export const adminPaymentProfileSchema = z
  .object({
    enabled: z.boolean(),
    methodLabel: z.string().trim().min(2, 'Enter a payment method label').max(80),
    accountName: z.string().trim().min(2, 'Enter payee or store display name').max(120),
    upiId: z
      .string()
      .trim()
      .max(120)
      .refine((val) => val === '' || /^[a-zA-Z0-9._\-]{2,}@[a-zA-Z0-9]{2,}$/.test(val), {
        message: 'Enter a valid UPI ID (e.g. name@paytm or name@okaxis)',
      }),
    qrCodeImage: z.string().trim().max(250000),
    paymentLink: z
      .string()
      .trim()
      .max(400)
      .refine((val) => val === '' || /^https:\/\/[^\s]+$/i.test(val), {
        message: 'Payment link must start with https://',
      })
      .optional()
      .default(''),
    onlineDiscountType: z.enum(['none', 'percent', 'flat']).optional().default('none'),
    onlineDiscountValue: z.number().min(0).max(100000).optional().default(0),
    onlineDiscountMax: z.number().min(0).max(100000).optional().default(0),
    instructions: z.string().trim().max(1000),
  })
  .superRefine((val, ctx) => {
    if (val.onlineDiscountType === 'percent') {
      if (val.onlineDiscountValue <= 0 || val.onlineDiscountValue > 90) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['onlineDiscountValue'],
          message: 'Online payment percentage discount must be between 1% and 90%.',
        });
      }
    } else if (val.onlineDiscountType === 'flat') {
      if (val.onlineDiscountValue <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['onlineDiscountValue'],
          message: 'Flat online payment discount must be greater than ₹0.',
        });
      }
    }
  });
