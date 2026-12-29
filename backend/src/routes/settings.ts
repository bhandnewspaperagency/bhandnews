import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '../db';
import { requireAdmin } from '../lib/auth';
import { asyncHandler } from '../lib/db-errors';
import { serializeSettings } from '../lib/serializers';
import { updateSettingsSchema } from '../lib/validation';

const router = Router();

router.get(
  '/',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const db = getDb();
    let rows = await db
      .select()
      .from(schema.agencySettings)
      .where(eq(schema.agencySettings.id, 1))
      .limit(1);

    if (!rows[0]) {
      rows = await db
        .insert(schema.agencySettings)
        .values({ id: 1 })
        .onConflictDoNothing({ target: schema.agencySettings.id })
        .returning();
      if (!rows[0]) {
        rows = await db
          .select()
          .from(schema.agencySettings)
          .where(eq(schema.agencySettings.id, 1))
          .limit(1);
      }
    }

    res.json({ settings: serializeSettings(rows[0]) });
  })
);

router.put(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = updateSettingsSchema.parse(req.body);
    const db = getDb();

    const [updated] = await db
      .insert(schema.agencySettings)
      .values({
        id: 1,
        ...parsed,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.agencySettings.id,
        set: {
          ...parsed,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ settings: serializeSettings(updated) });
  })
);

export default router;
