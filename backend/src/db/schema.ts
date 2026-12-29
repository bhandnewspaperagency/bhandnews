import {
  pgTable,
  pgEnum,
  serial,
  integer,
  text,
  numeric,
  boolean,
  date,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ─── Enums ────────────────────────────────────────────────────────────────────

export const userRoleEnum = pgEnum('user_role', ['admin', 'hawker']);
export const paymentTypeEnum = pgEnum('payment_type', ['Cash', 'UPI', 'Credit']);
export const hawkerStatusEnum = pgEnum('hawker_status', ['Active', 'Inactive']);
export const paymentStatusEnum = pgEnum('payment_status', ['Pending', 'Partial', 'Paid']);

// ─── Hawkers ──────────────────────────────────────────────────────────────────

export const hawkers = pgTable(
  'hawkers',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    contact: text('contact').notNull(),
    area: text('area').notNull(),
    paymentType: paymentTypeEnum('payment_type').notNull().default('Cash'),
    status: hawkerStatusEnum('status').notNull().default('Active'),
    joinDate: date('join_date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('hawkers_contact_idx').on(table.contact),
    index('hawkers_name_idx').on(table.name),
    index('hawkers_status_idx').on(table.status),
  ]
);

// ─── Users (Auth Accounts) ────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: userRoleEnum('role').notNull(),
    hawkerId: integer('hawker_id').references(() => hawkers.id, { onDelete: 'cascade' }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_idx').on(table.email),
    uniqueIndex('users_hawker_id_idx').on(table.hawkerId),
  ]
);

// ─── Sessions (Opaque HttpOnly Tokens, SHA-256 hashed in DB) ──────────────────

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_idx').on(table.tokenHash),
    index('sessions_user_id_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ]
);

// ─── Newspapers ───────────────────────────────────────────────────────────────

export const newspapers = pgTable(
  'newspapers',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    rate: numeric('rate', { precision: 10, scale: 2 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('newspapers_name_idx').on(table.name)]
);

// ─── Daily Bills ──────────────────────────────────────────────────────────────

export const dailyBills = pgTable(
  'daily_bills',
  {
    id: text('id').primaryKey(),
    hawkerId: integer('hawker_id')
      .notNull()
      .references(() => hawkers.id, { onDelete: 'cascade' }),
    hawkerName: text('hawker_name').notNull(),
    date: date('date').notNull(),
    totalBill: numeric('total_bill', { precision: 12, scale: 2 }).notNull().default('0.00'),
    whatsappSent: boolean('whatsapp_sent').notNull().default(false),
    whatsappSentAt: timestamp('whatsapp_sent_at', { withTimezone: true }),
    paymentStatus: paymentStatusEnum('payment_status').notNull().default('Pending'),
    paymentType: paymentTypeEnum('payment_type').notNull().default('Cash'),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('daily_bills_hawker_date_idx').on(table.hawkerId, table.date),
    index('daily_bills_date_idx').on(table.date),
    index('daily_bills_payment_status_idx').on(table.paymentStatus),
  ]
);

// ─── Bill Line Items (Snapshot rate & title at billing time) ──────────────────

export const billItems = pgTable(
  'bill_items',
  {
    id: serial('id').primaryKey(),
    billId: text('bill_id')
      .notNull()
      .references(() => dailyBills.id, { onDelete: 'cascade' }),
    newspaperId: integer('newspaper_id').references(() => newspapers.id, {
      onDelete: 'set null',
    }),
    srNo: integer('sr_no').notNull(),
    newspaperName: text('newspaper_name').notNull(),
    rate: numeric('rate', { precision: 10, scale: 2 }).notNull(),
    supplyQty: integer('supply_qty').notNull().default(0),
    returnQty: integer('return_qty').notNull().default(0),
    netQty: integer('net_qty').notNull().default(0),
    total: numeric('total', { precision: 12, scale: 2 }).notNull().default('0.00'),
  },
  (table) => [index('bill_items_bill_id_idx').on(table.billId)]
);

// ─── Agency Settings (Single-row config, id = 1) ──────────────────────────────

export const agencySettings = pgTable('agency_settings', {
  id: integer('id').primaryKey().default(1),
  agencyName: text('agency_name').notNull().default('Bhand News Paper Agency'),
  ownerName: text('owner_name').notNull().default('Admin'),
  phone: text('phone').notNull().default('9876543200'),
  email: text('email').notNull().default('admin@bhandnews.in'),
  city: text('city').notNull().default('Nashik'),
  address: text('address').notNull().default('Nashik Road, Maharashtra'),
  defaultPaymentType: paymentTypeEnum('default_payment_type').notNull().default('Cash'),
  whatsappEnabled: boolean('whatsapp_enabled').notNull().default(true),
  whatsappTemplate: text('whatsapp_template')
    .notNull()
    .default(
      'Hello {hawkerName}, your Bhand News bill for {date} is ₹{totalBill}. Please confirm payment. Thank you!'
    ),
  googleSheetId: text('google_sheet_id').notNull().default(''),
  autoSyncSheets: boolean('auto_sync_sheets').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ─── Inferred Row Types ───────────────────────────────────────────────────────

export type DbHawker = typeof hawkers.$inferSelect;
export type DbUser = typeof users.$inferSelect;
export type DbNewspaper = typeof newspapers.$inferSelect;
export type DbDailyBill = typeof dailyBills.$inferSelect;
export type DbBillItem = typeof billItems.$inferSelect;
export type DbAgencySettings = typeof agencySettings.$inferSelect;
