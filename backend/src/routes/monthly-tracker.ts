import { Router } from 'express';
import { and, asc, eq, sql, SQL } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAuth } from '../lib/auth';
import { asyncHandler, HttpError } from '../lib/db-errors';
import { roundMoney } from '../lib/serializers';
import type { MonthlyTrackerRow } from '../lib/types';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const session = req.session!;
    const monthParam = typeof req.query.month === 'string' ? req.query.month : undefined;
    const db = getDb();

    const billConditions: SQL[] = [];
    if (session.role === 'hawker') {
      if (!session.hawkerId) {
        res.json({ rows: [] });
        return;
      }
      billConditions.push(eq(schema.dailyBills.hawkerId, session.hawkerId));
    }

    if (monthParam) {
      if (!/^\d{4}-\d{2}$/.test(monthParam)) {
        throw new HttpError(400, 'month must be in YYYY-MM format.');
      }
      billConditions.push(
        sql`to_char(${schema.dailyBills.date}, 'YYYY-MM') = ${monthParam}`
      );
    }

    const hawkerList =
      session.role === 'hawker' && session.hawkerId
        ? await db
            .select({ id: schema.hawkers.id, name: schema.hawkers.name })
            .from(schema.hawkers)
            .where(eq(schema.hawkers.id, session.hawkerId))
        : await db
            .select({ id: schema.hawkers.id, name: schema.hawkers.name })
            .from(schema.hawkers)
            .orderBy(asc(schema.hawkers.id));

    const aggregated = await db
      .select({
        hawkerId: schema.dailyBills.hawkerId,
        hawkerName: schema.dailyBills.hawkerName,
        newspaperName: schema.billItems.newspaperName,
        totalAmount: sql<string>`COALESCE(SUM(${schema.billItems.total}), 0)`,
      })
      .from(schema.billItems)
      .innerJoin(schema.dailyBills, eq(schema.billItems.billId, schema.dailyBills.id))
      .where(billConditions.length > 0 ? and(...billConditions) : undefined)
      .groupBy(
        schema.dailyBills.hawkerId,
        schema.dailyBills.hawkerName,
        schema.billItems.newspaperName
      );

    const rowMap = new Map<number, MonthlyTrackerRow>();
    for (const h of hawkerList) {
      rowMap.set(h.id, {
        hawkerId: h.id,
        hawkerName: h.name,
        newspapers: {},
        grandTotal: 0,
      });
    }

    for (const entry of aggregated) {
      let row = rowMap.get(entry.hawkerId);
      if (!row) {
        row = {
          hawkerId: entry.hawkerId,
          hawkerName: entry.hawkerName,
          newspapers: {},
          grandTotal: 0,
        };
        rowMap.set(entry.hawkerId, row);
      }
      const amt = roundMoney(Number(entry.totalAmount));
      row.newspapers[entry.newspaperName] = amt;
      row.grandTotal = roundMoney(row.grandTotal + amt);
    }

    const rows = Array.from(rowMap.values()).sort((a, b) => a.hawkerId - b.hawkerId);
    res.json({ rows, month: monthParam ?? 'all' });
  })
);

export default router;
