import '../env';
import bcrypt from 'bcryptjs';
import { eq, sql } from 'drizzle-orm';
import { getDb, isDatabaseConfigured, schema } from './index';
import { MASTER_DATA, MOCK_DAILY_BILLING, NEWSPAPERS } from './seed-data';
import { DEFAULT_SETTINGS } from '../lib/types';

async function seed() {
  if (!isDatabaseConfigured()) {
    console.error('❌ DATABASE_URL is missing or invalid in backend/.env.');
    process.exit(1);
  }

  const db = getDb();
  console.log('🌱 Seeding BhandNews Neon PostgreSQL database...');

  console.log(`   → Upserting ${NEWSPAPERS.length} newspapers...`);
  for (let i = 0; i < NEWSPAPERS.length; i++) {
    const np = NEWSPAPERS[i];
    await db
      .insert(schema.newspapers)
      .values({
        name: np.name,
        rate: np.rate.toFixed(2),
        isActive: true,
        sortOrder: i + 1,
      })
      .onConflictDoNothing({ target: schema.newspapers.name });
  }

  const dbNewspapers = await db.select().from(schema.newspapers);
  const newspaperIdByName = new Map(dbNewspapers.map((n) => [n.name, n.id]));

  console.log(`   → Upserting ${MASTER_DATA.length} hawkers...`);
  for (const h of MASTER_DATA) {
    await db
      .insert(schema.hawkers)
      .values({
        id: h.id,
        name: h.name,
        contact: h.contact,
        area: h.area,
        paymentType: h.paymentType,
        status: h.status,
        joinDate: h.joinDate,
      })
      .onConflictDoNothing({ target: schema.hawkers.id });
  }

  await db.execute(
    sql`SELECT setval(pg_get_serial_sequence('hawkers', 'id'), COALESCE((SELECT MAX(id) FROM hawkers), 1), true)`
  );

  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim() || 'admin@bhandnews.in';
  const envAdminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (!envAdminPassword && process.env.NODE_ENV === 'production') {
    console.error('❌ SEED_ADMIN_PASSWORD must be set in production before seeding.');
    process.exit(1);
  }
  const adminPassword = envAdminPassword || 'BhandNews@2026';
  if (!envAdminPassword) {
    console.warn('   ⚠️ Using default dev admin password. Set SEED_ADMIN_PASSWORD in backend/.env for production.');
  }
  console.log(`   → Ensuring admin account (${adminEmail})...`);
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  await db
    .insert(schema.users)
    .values({
      email: adminEmail.toLowerCase(),
      name: 'Agency Admin',
      passwordHash: adminPasswordHash,
      role: 'admin',
      hawkerId: null,
      isActive: true,
    })
    .onConflictDoNothing({ target: schema.users.email });

  console.log(`   → Ensuring login accounts for ${MASTER_DATA.length} hawkers...`);
  const allHawkers = await db.select().from(schema.hawkers);
  for (const h of allHawkers) {
    const email = `hawker-${h.id}@bhandnews.local`;
    const existing = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.hawkerId, h.id))
      .limit(1);

    if (existing.length === 0) {
      const contactHash = await bcrypt.hash(h.contact, 10);
      await db
        .insert(schema.users)
        .values({
          email,
          name: h.name,
          passwordHash: contactHash,
          role: 'hawker',
          hawkerId: h.id,
          isActive: h.status === 'Active',
        })
        .onConflictDoNothing({ target: schema.users.email });
    }
  }

  console.log(`   → Upserting ${MOCK_DAILY_BILLING.length} sample daily bills...`);
  for (const bill of MOCK_DAILY_BILLING) {
    const existingBill = await db
      .select({ id: schema.dailyBills.id })
      .from(schema.dailyBills)
      .where(eq(schema.dailyBills.id, bill.id))
      .limit(1);

    if (existingBill.length > 0) continue;

    await db.insert(schema.dailyBills).values({
      id: bill.id,
      hawkerId: bill.hawkerId,
      hawkerName: bill.hawkerName,
      date: bill.date,
      totalBill: bill.totalBill.toFixed(2),
      whatsappSent: bill.whatsappSent,
      whatsappSentAt: bill.whatsappSent ? new Date(`${bill.date}T08:00:00Z`) : null,
      paymentStatus: bill.paymentStatus,
      paymentType: bill.paymentType,
    });

    if (bill.entries.length > 0) {
      await db.insert(schema.billItems).values(
        bill.entries.map((entry) => ({
          billId: bill.id,
          newspaperId: newspaperIdByName.get(entry.newspaper) ?? null,
          srNo: entry.srNo,
          newspaperName: entry.newspaper,
          rate: entry.rate.toFixed(2),
          supplyQty: entry.supplyQty,
          returnQty: entry.returnQty,
          netQty: entry.netQty,
          total: entry.total.toFixed(2),
        }))
      );
    }
  }

  console.log('   → Ensuring default agency settings...');
  await db
    .insert(schema.agencySettings)
    .values({
      id: 1,
      agencyName: DEFAULT_SETTINGS.agencyName,
      ownerName: DEFAULT_SETTINGS.ownerName,
      phone: DEFAULT_SETTINGS.phone,
      email: DEFAULT_SETTINGS.email,
      city: DEFAULT_SETTINGS.city,
      address: DEFAULT_SETTINGS.address,
      defaultPaymentType: DEFAULT_SETTINGS.defaultPaymentType,
      whatsappEnabled: DEFAULT_SETTINGS.whatsappEnabled,
      whatsappTemplate: DEFAULT_SETTINGS.whatsappTemplate,
      googleSheetId: DEFAULT_SETTINGS.googleSheetId,
      autoSyncSheets: DEFAULT_SETTINGS.autoSyncSheets,
    })
    .onConflictDoNothing({ target: schema.agencySettings.id });

  console.log('✅ Seed complete!');
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  });
