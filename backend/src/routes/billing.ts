import { Router } from 'express';
import { and, asc, desc, eq, inArray, SQL } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAdmin, requireAuth } from '../lib/auth';
import { asyncHandler, HttpError } from '../lib/db-errors';
import { roundMoney, serializeBill, toNumericString } from '../lib/serializers';
import { createBillSchema, updateBillSchema } from '../lib/validation';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const session = req.session!;
    const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
    const hawkerIdParam =
      typeof req.query.hawkerId === 'string' ? req.query.hawkerId : undefined;
    const db = getDb();

    const conditions: SQL[] = [];

    if (session.role === 'hawker') {
      if (!session.hawkerId) {
        res.json({ bills: [] });
        return;
      }
      conditions.push(eq(schema.dailyBills.hawkerId, session.hawkerId));
    } else if (hawkerIdParam) {
      const hawkerId = Number(hawkerIdParam);
      if (!Number.isInteger(hawkerId) || hawkerId <= 0) {
        throw new HttpError(400, 'Invalid hawkerId filter.');
      }
      conditions.push(eq(schema.dailyBills.hawkerId, hawkerId));
    }

    if (dateParam) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        throw new HttpError(400, 'date must be in YYYY-MM-DD format.');
      }
      conditions.push(eq(schema.dailyBills.date, dateParam));
    }

    const bills =
      conditions.length > 0
        ? await db
            .select()
            .from(schema.dailyBills)
            .where(and(...conditions))
            .orderBy(desc(schema.dailyBills.date), desc(schema.dailyBills.createdAt))
        : await db
            .select()
            .from(schema.dailyBills)
            .orderBy(desc(schema.dailyBills.date), desc(schema.dailyBills.createdAt));

    if (bills.length === 0) {
      res.json({ bills: [] });
      return;
    }

    const billIds = bills.map((b) => b.id);
    const allItems = await db
      .select()
      .from(schema.billItems)
      .where(inArray(schema.billItems.billId, billIds))
      .orderBy(asc(schema.billItems.srNo));

    const itemsByBill = new Map<string, typeof allItems>();
    for (const item of allItems) {
      const list = itemsByBill.get(item.billId) ?? [];
      list.push(item);
      itemsByBill.set(item.billId, list);
    }

    res.json({
      bills: bills.map((bill) => serializeBill(bill, itemsByBill.get(bill.id) ?? [])),
    });
  })
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = createBillSchema.parse(req.body);
    const db = getDb();

    const hawkerRows = await db
      .select()
      .from(schema.hawkers)
      .where(eq(schema.hawkers.id, parsed.hawkerId))
      .limit(1);

    const hawker = hawkerRows[0];
    if (!hawker) {
      throw new HttpError(404, 'Selected hawker not found.');
    }

    const newspaperRows = await db.select().from(schema.newspapers);
    const newspaperByName = new Map(
      newspaperRows.map((n) => [n.name.toLowerCase(), n])
    );

    const computedItems = parsed.entries
      .filter((e) => e.supplyQty > 0)
      .map((entry, idx) => {
        const np = newspaperByName.get(entry.newspaper.toLowerCase());
        if (!np) {
          throw new HttpError(400, `Unknown newspaper: ${entry.newspaper}`);
        }
        if (entry.returnQty > entry.supplyQty) {
          throw new HttpError(
            400,
            `Return quantity cannot exceed supply quantity for ${np.name}.`
          );
        }
        const rate = Number(np.rate);
        const netQty = entry.supplyQty - entry.returnQty;
        const total = roundMoney(netQty * rate);
        return {
          newspaperId: np.id,
          srNo: idx + 1,
          newspaperName: np.name,
          rate: toNumericString(rate),
          supplyQty: entry.supplyQty,
          returnQty: entry.returnQty,
          netQty,
          total: toNumericString(total),
          numericTotal: total,
        };
      });

    if (computedItems.length === 0) {
      throw new HttpError(400, 'At least one entry must have supplyQty > 0.');
    }

    const totalBill = roundMoney(
      computedItems.reduce((sum, item) => sum + item.numericTotal, 0)
    );
    const billId = `bill-${parsed.date.replace(/-/g, '')}-${hawker.id}-${Date.now()}`;

    const [insertedBills, insertedItems] = await db.batch([
      db
        .insert(schema.dailyBills)
        .values({
          id: billId,
          hawkerId: hawker.id,
          hawkerName: hawker.name,
          date: parsed.date,
          totalBill: toNumericString(totalBill),
          whatsappSent: false,
          paymentStatus: parsed.paymentStatus,
          paymentType: parsed.paymentType,
          createdByUserId: req.session!.userId,
        })
        .returning(),
      db
        .insert(schema.billItems)
        .values(
          computedItems.map(({ numericTotal: _unused, ...item }) => ({
            billId,
            ...item,
          }))
        )
        .returning(),
    ]);

    res.status(201).json({ bill: serializeBill(insertedBills[0], insertedItems) });
  })
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const billRows = await db
      .select()
      .from(schema.dailyBills)
      .where(eq(schema.dailyBills.id, req.params.id))
      .limit(1);

    const bill = billRows[0];
    if (!bill) {
      throw new HttpError(404, 'Bill not found.');
    }

    if (req.session!.role === 'hawker' && req.session!.hawkerId !== bill.hawkerId) {
      throw new HttpError(403, 'You can only view your own bills.');
    }

    const items = await db
      .select()
      .from(schema.billItems)
      .where(eq(schema.billItems.billId, bill.id))
      .orderBy(asc(schema.billItems.srNo));

    res.json({ bill: serializeBill(bill, items) });
  })
);

router.patch(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = updateBillSchema.parse(req.body);
    const db = getDb();

    const updateValues: Partial<typeof schema.dailyBills.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.paymentStatus !== undefined) updateValues.paymentStatus = parsed.paymentStatus;
    if (parsed.paymentType !== undefined) updateValues.paymentType = parsed.paymentType;
    if (parsed.whatsappSent !== undefined) {
      updateValues.whatsappSent = parsed.whatsappSent;
      updateValues.whatsappSentAt = parsed.whatsappSent ? new Date() : null;
    }

    const [updated] = await db
      .update(schema.dailyBills)
      .set(updateValues)
      .where(eq(schema.dailyBills.id, req.params.id))
      .returning();

    if (!updated) {
      throw new HttpError(404, 'Bill not found.');
    }

    const items = await db
      .select()
      .from(schema.billItems)
      .where(eq(schema.billItems.billId, updated.id))
      .orderBy(asc(schema.billItems.srNo));

    res.json({ bill: serializeBill(updated, items) });
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const [deleted] = await db
      .delete(schema.dailyBills)
      .where(eq(schema.dailyBills.id, req.params.id))
      .returning({ id: schema.dailyBills.id });

    if (!deleted) {
      throw new HttpError(404, 'Bill not found.');
    }

    res.json({ deletedId: deleted.id });
  })
);

export default router;
