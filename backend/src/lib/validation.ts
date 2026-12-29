import { z } from 'zod';

export const paymentTypeSchema = z.enum(['Cash', 'UPI', 'Credit']);
export const hawkerStatusSchema = z.enum(['Active', 'Inactive']);
export const paymentStatusSchema = z.enum(['Pending', 'Partial', 'Paid']);

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const loginSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('admin'),
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(1, 'Password is required'),
  }),
  z.object({
    role: z.literal('hawker'),
    hawkerName: z.string().trim().min(1, 'Hawker name is required'),
    password: z.string().trim().min(1, 'Contact number or password is required'),
  }),
]);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128, 'Password is too long'),
});

// ─── Hawkers ──────────────────────────────────────────────────────────────────

export const createHawkerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  contact: z.string().trim().regex(/^\d{10}$/, 'Contact must be a 10-digit number'),
  area: z.string().trim().min(2, 'Area is required').max(120),
  paymentType: paymentTypeSchema.default('Cash'),
  status: hawkerStatusSchema.default('Active'),
  joinDate: dateStringSchema.optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

export const updateHawkerSchema = createHawkerSchema.partial();

export const bulkDeleteHawkersSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'At least one hawker ID is required'),
});

// ─── Newspapers ───────────────────────────────────────────────────────────────

export const createNewspaperSchema = z.object({
  name: z.string().trim().min(1, 'Newspaper name is required').max(120),
  rate: z.number().positive('Rate must be greater than 0').max(1000),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative().optional(),
});

export const updateNewspaperSchema = createNewspaperSchema.partial();

export const syncNewspapersSchema = z.object({
  rates: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        rate: z.number().nonnegative().max(1000),
      })
    )
    .min(1, 'At least one newspaper rate is required'),
});

// ─── Billing ──────────────────────────────────────────────────────────────────

export const billingEntryInputSchema = z.object({
  newspaper: z.string().trim().min(1),
  supplyQty: z.number().int().nonnegative(),
  returnQty: z.number().int().nonnegative(),
});

export const createBillSchema = z.object({
  hawkerId: z.number().int().positive(),
  date: dateStringSchema,
  paymentType: paymentTypeSchema.default('Cash'),
  paymentStatus: paymentStatusSchema.default('Pending'),
  entries: z.array(billingEntryInputSchema).min(1, 'At least one newspaper entry is required'),
});

export const updateBillSchema = z.object({
  paymentStatus: paymentStatusSchema.optional(),
  paymentType: paymentTypeSchema.optional(),
  whatsappSent: z.boolean().optional(),
});

// ─── Settings ─────────────────────────────────────────────────────────────────

export const updateSettingsSchema = z.object({
  agencyName: z.string().trim().min(1).max(160).optional(),
  ownerName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().email().optional(),
  city: z.string().trim().max(100).optional(),
  address: z.string().trim().max(400).optional(),
  defaultPaymentType: paymentTypeSchema.optional(),
  whatsappEnabled: z.boolean().optional(),
  whatsappTemplate: z.string().max(1000).optional(),
  googleSheetId: z.string().trim().max(200).optional(),
  autoSyncSheets: z.boolean().optional(),
});
