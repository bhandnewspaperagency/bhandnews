import { Router } from 'express';
import { asc, desc } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAdmin } from '../lib/auth';
import { asyncHandler } from '../lib/db-errors';
import {
  serializeBill,
  serializeHawker,
  serializeNewspaper,
  serializeSettings,
} from '../lib/serializers';

const router = Router();

router.get(
  '/export',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const [hawkers, newspapers, bills, items, settingsRows] = await Promise.all([
      db.select().from(schema.hawkers).orderBy(asc(schema.hawkers.id)),
      db.select().from(schema.newspapers).orderBy(asc(schema.newspapers.sortOrder)),
      db.select().from(schema.dailyBills).orderBy(desc(schema.dailyBills.date)),
      db.select().from(schema.billItems).orderBy(asc(schema.billItems.srNo)),
      db.select().from(schema.agencySettings).limit(1),
    ]);

    const itemsByBill = new Map<string, typeof items>();
    for (const item of items) {
      const list = itemsByBill.get(item.billId) ?? [];
      list.push(item);
      itemsByBill.set(item.billId, list);
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'neon-postgresql',
      settings: settingsRows[0] ? serializeSettings(settingsRows[0]) : null,
      newspapers: newspapers.map(serializeNewspaper),
      hawkers: hawkers.map(serializeHawker),
      billing: bills.map((b) => serializeBill(b, itemsByBill.get(b.id) ?? [])),
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="bhandnews-backup-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(payload, null, 2));
  })
);

export default router;
