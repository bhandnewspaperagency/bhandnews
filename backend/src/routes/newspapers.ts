import { Router } from 'express';
import { asc, eq, notInArray } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAdmin, requireAuth } from '../lib/auth';
import { asyncHandler, HttpError } from '../lib/db-errors';
import { serializeNewspaper, toNumericString } from '../lib/serializers';
import {
  createNewspaperSchema,
  syncNewspapersSchema,
  updateNewspaperSchema,
} from '../lib/validation';

const router = Router();

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid newspaper ID.');
  }
  return id;
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.newspapers)
      .orderBy(asc(schema.newspapers.sortOrder), asc(schema.newspapers.id));

    res.json({ newspapers: rows.map(serializeNewspaper) });
  })
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = createNewspaperSchema.parse(req.body);
    const db = getDb();

    const [created] = await db
      .insert(schema.newspapers)
      .values({
        name: parsed.name,
        rate: toNumericString(parsed.rate),
        isActive: parsed.isActive ?? true,
        sortOrder: parsed.sortOrder ?? 99,
      })
      .returning();

    res.status(201).json({ newspaper: serializeNewspaper(created) });
  })
);

router.put(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = syncNewspapersSchema.parse(req.body);
    const db = getDb();
    const names = parsed.rates.map((r) => r.name);

    for (let i = 0; i < parsed.rates.length; i++) {
      const item = parsed.rates[i];
      await db
        .insert(schema.newspapers)
        .values({
          name: item.name,
          rate: toNumericString(item.rate),
          isActive: true,
          sortOrder: i + 1,
        })
        .onConflictDoUpdate({
          target: schema.newspapers.name,
          set: {
            rate: toNumericString(item.rate),
            isActive: true,
            sortOrder: i + 1,
            updatedAt: new Date(),
          },
        });
    }

    await db
      .update(schema.newspapers)
      .set({ isActive: false, updatedAt: new Date() })
      .where(notInArray(schema.newspapers.name, names));

    const updated = await db
      .select()
      .from(schema.newspapers)
      .orderBy(asc(schema.newspapers.sortOrder), asc(schema.newspapers.id));

    res.json({ newspapers: updated.map(serializeNewspaper) });
  })
);

router.patch(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const parsed = updateNewspaperSchema.parse(req.body);
    const db = getDb();

    const updateValues: Partial<typeof schema.newspapers.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.name !== undefined) updateValues.name = parsed.name;
    if (parsed.rate !== undefined) updateValues.rate = toNumericString(parsed.rate);
    if (parsed.isActive !== undefined) updateValues.isActive = parsed.isActive;
    if (parsed.sortOrder !== undefined) updateValues.sortOrder = parsed.sortOrder;

    const [updated] = await db
      .update(schema.newspapers)
      .set(updateValues)
      .where(eq(schema.newspapers.id, id))
      .returning();

    if (!updated) {
      throw new HttpError(404, 'Newspaper not found.');
    }

    res.json({ newspaper: serializeNewspaper(updated) });
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const db = getDb();

    const [deleted] = await db
      .delete(schema.newspapers)
      .where(eq(schema.newspapers.id, id))
      .returning({ id: schema.newspapers.id });

    if (!deleted) {
      throw new HttpError(404, 'Newspaper not found.');
    }

    res.json({ deletedId: deleted.id });
  })
);

export default router;
