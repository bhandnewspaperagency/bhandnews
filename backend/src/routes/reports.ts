import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAdmin } from '../lib/auth';
import { asyncHandler } from '../lib/db-errors';
import { roundMoney } from '../lib/serializers';

const router = Router();

const STATUS_COLORS: Record<string, string> = {
  Paid: '#16a34a',
  Pending: '#dc2626',
  Partial: '#d97706',
};

router.get(
  '/summary',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const dateParam =
      typeof req.query.date === 'string'
        ? req.query.date
        : new Date().toISOString().slice(0, 10);
    const db = getDb();

    const [
      hawkerCounts,
      todayStats,
      allTimeStats,
      monthlyTrendRows,
      newspaperVolumeRows,
      paymentStatusRows,
    ] = await Promise.all([
      db
        .select({
          status: schema.hawkers.status,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.hawkers)
        .groupBy(schema.hawkers.status),
      db
        .select({
          billCount: sql<number>`COUNT(*)::int`,
          totalBill: sql<string>`COALESCE(SUM(${schema.dailyBills.totalBill}), 0)`,
          whatsappSent: sql<number>`COUNT(*) FILTER (WHERE ${schema.dailyBills.whatsappSent} = true)::int`,
        })
        .from(schema.dailyBills)
        .where(eq(schema.dailyBills.date, dateParam)),
      db
        .select({
          billCount: sql<number>`COUNT(*)::int`,
          totalBill: sql<string>`COALESCE(SUM(${schema.dailyBills.totalBill}), 0)`,
        })
        .from(schema.dailyBills),
      db
        .select({
          monthKey: sql<string>`to_char(${schema.dailyBills.date}, 'YYYY-MM')`,
          monthLabel: sql<string>`to_char(${schema.dailyBills.date}, 'Mon')`,
          total: sql<string>`COALESCE(SUM(${schema.dailyBills.totalBill}), 0)`,
        })
        .from(schema.dailyBills)
        .groupBy(
          sql`to_char(${schema.dailyBills.date}, 'YYYY-MM')`,
          sql`to_char(${schema.dailyBills.date}, 'Mon')`
        )
        .orderBy(sql`to_char(${schema.dailyBills.date}, 'YYYY-MM') ASC`)
        .limit(12),
      db
        .select({
          name: schema.billItems.newspaperName,
          netQty: sql<number>`COALESCE(SUM(${schema.billItems.netQty}), 0)::int`,
        })
        .from(schema.billItems)
        .groupBy(schema.billItems.newspaperName)
        .orderBy(desc(sql`SUM(${schema.billItems.netQty})`))
        .limit(10),
      db
        .select({
          name: schema.dailyBills.paymentStatus,
          value: sql<number>`COUNT(*)::int`,
        })
        .from(schema.dailyBills)
        .groupBy(schema.dailyBills.paymentStatus),
    ]);

    const activeHawkers = hawkerCounts.find((h) => h.status === 'Active')?.count ?? 0;
    const inactiveHawkers = hawkerCounts.find((h) => h.status === 'Inactive')?.count ?? 0;
    const todayBillCount = todayStats[0]?.billCount ?? 0;
    const todayTotal = roundMoney(Number(todayStats[0]?.totalBill ?? 0));
    const whatsappSentToday = todayStats[0]?.whatsappSent ?? 0;

    res.json({
      date: dateParam,
      kpis: {
        activeHawkers,
        inactiveHawkers,
        todayBills: todayBillCount,
        todayTotal,
        pendingHawkers: Math.max(0, activeHawkers - todayBillCount),
        whatsappSentToday,
        avgBillToday: todayBillCount > 0 ? roundMoney(todayTotal / todayBillCount) : 0,
        allTimeBills: allTimeStats[0]?.billCount ?? 0,
        allTimeTotal: roundMoney(Number(allTimeStats[0]?.totalBill ?? 0)),
      },
      monthlyTrend: monthlyTrendRows.map((r) => ({
        month: r.monthLabel,
        monthKey: r.monthKey,
        total: roundMoney(Number(r.total)),
      })),
      newspaperVolume: newspaperVolumeRows,
      paymentStatus: paymentStatusRows.map((r) => ({
        name: r.name,
        value: r.value,
        fill: STATUS_COLORS[r.name] ?? '#64748b',
      })),
    });
  })
);

export default router;
