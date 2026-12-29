import { Router } from 'express';
import { asc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { hashPassword, requireAdmin, requireAuth } from '../lib/auth';
import { asyncHandler, HttpError } from '../lib/db-errors';
import { serializeHawker } from '../lib/serializers';
import {
  bulkDeleteHawkersSchema,
  createHawkerSchema,
  updateHawkerSchema,
} from '../lib/validation';

const router = Router();

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid hawker ID.');
  }
  return id;
}

router.get(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    const db = getDb();

    const rows =
      statusParam === 'Active' || statusParam === 'Inactive'
        ? await db
            .select()
            .from(schema.hawkers)
            .where(eq(schema.hawkers.status, statusParam))
            .orderBy(asc(schema.hawkers.id))
        : await db.select().from(schema.hawkers).orderBy(asc(schema.hawkers.id));

    res.json({ hawkers: rows.map(serializeHawker) });
  })
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = createHawkerSchema.parse(req.body);
    const db = getDb();
    const joinDate = parsed.joinDate ?? new Date().toISOString().slice(0, 10);

    const [created] = await db
      .insert(schema.hawkers)
      .values({
        name: parsed.name.toUpperCase(),
        contact: parsed.contact,
        area: parsed.area,
        paymentType: parsed.paymentType,
        status: parsed.status,
        joinDate,
      })
      .returning();

    const passwordHash = await hashPassword(parsed.password ?? parsed.contact);
    await db
      .insert(schema.users)
      .values({
        email: `hawker-${created.id}@bhandnews.local`,
        name: created.name,
        passwordHash,
        role: 'hawker',
        hawkerId: created.id,
        isActive: created.status === 'Active',
      })
      .onConflictDoNothing({ target: schema.users.email });

    res.status(201).json({ hawker: serializeHawker(created) });
  })
);

router.delete(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = bulkDeleteHawkersSchema.parse(req.body);
    const db = getDb();

    const deleted = await db
      .delete(schema.hawkers)
      .where(inArray(schema.hawkers.id, parsed.ids))
      .returning({ id: schema.hawkers.id });

    res.json({ deletedCount: deleted.length, deletedIds: deleted.map((d) => d.id) });
  })
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (req.session!.role === 'hawker' && req.session!.hawkerId !== id) {
      throw new HttpError(403, 'You can only view your own profile.');
    }

    const db = getDb();
    const rows = await db
      .select()
      .from(schema.hawkers)
      .where(eq(schema.hawkers.id, id))
      .limit(1);

    if (!rows[0]) {
      throw new HttpError(404, 'Hawker not found.');
    }

    res.json({ hawker: serializeHawker(rows[0]) });
  })
);

router.patch(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const parsed = updateHawkerSchema.parse(req.body);
    const db = getDb();

    const updateValues: Partial<typeof schema.hawkers.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.name !== undefined) updateValues.name = parsed.name.toUpperCase();
    if (parsed.contact !== undefined) updateValues.contact = parsed.contact;
    if (parsed.area !== undefined) updateValues.area = parsed.area;
    if (parsed.paymentType !== undefined) updateValues.paymentType = parsed.paymentType;
    if (parsed.status !== undefined) updateValues.status = parsed.status;
    if (parsed.joinDate !== undefined) updateValues.joinDate = parsed.joinDate;

    const [updated] = await db
      .update(schema.hawkers)
      .set(updateValues)
      .where(eq(schema.hawkers.id, id))
      .returning();

    if (!updated) {
      throw new HttpError(404, 'Hawker not found.');
    }

    const userUpdates: Partial<typeof schema.users.$inferInsert> = {
      name: updated.name,
      isActive: updated.status === 'Active',
      updatedAt: new Date(),
    };
    if (parsed.password) {
      userUpdates.passwordHash = await hashPassword(parsed.password);
    } else if (parsed.contact) {
      userUpdates.passwordHash = await hashPassword(parsed.contact);
    }
    await db
      .update(schema.users)
      .set(userUpdates)
      .where(eq(schema.users.hawkerId, id));

    res.json({ hawker: serializeHawker(updated) });
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const db = getDb();

    const [deleted] = await db
      .delete(schema.hawkers)
      .where(eq(schema.hawkers.id, id))
      .returning({ id: schema.hawkers.id });

    if (!deleted) {
      throw new HttpError(404, 'Hawker not found.');
    }

    res.json({ deletedId: deleted.id });
  })
);

export default router;
