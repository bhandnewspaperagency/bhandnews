import { Router } from 'express';
import { and, eq, lt, ne, sql } from 'drizzle-orm';
import { getDb, schema } from '../db';
import {
  createSession,
  destroySession,
  getServerSession,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../lib/auth';
import { asyncHandler, HttpError } from '../lib/db-errors';
import { serializeHawker } from '../lib/serializers';
import { changePasswordSchema, loginSchema } from '../lib/validation';

const router = Router();

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.parse(req.body);
    const db = getDb();

    if (parsed.role === 'admin') {
      // Opportunistically prune expired sessions
      await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));

      const email = parsed.email.toLowerCase();
      const rows = await db
        .select()
        .from(schema.users)
        .where(and(eq(schema.users.email, email), eq(schema.users.role, 'admin')))
        .limit(1);

      const user = rows[0];
      if (!user || !user.isActive) {
        throw new HttpError(401, 'Invalid email or password.');
      }

      const valid = await verifyPassword(parsed.password, user.passwordHash);
      if (!valid) {
        throw new HttpError(401, 'Invalid email or password.');
      }

      await createSession(res, user.id);
      res.json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          hawkerId: null,
        },
      });
      return;
    }

    const hawkerRows = await db
      .select()
      .from(schema.hawkers)
      .where(sql`lower(${schema.hawkers.name}) = lower(${parsed.hawkerName})`)
      .limit(1);

    const hawker = hawkerRows[0];
    if (!hawker) {
      throw new HttpError(401, 'Invalid hawker name or contact number.');
    }

    const userRows = await db
      .select()
      .from(schema.users)
      .where(and(eq(schema.users.hawkerId, hawker.id), eq(schema.users.role, 'hawker')))
      .limit(1);

    const user = userRows[0];
    if (!user || !user.isActive) {
      throw new HttpError(401, 'Invalid hawker name or contact number.');
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      throw new HttpError(401, 'Invalid hawker name or contact number.');
    }

    await createSession(res, user.id);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        hawkerId: hawker.id,
      },
      hawker: serializeHawker(hawker),
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await destroySession(req, res);
    res.json({ ok: true });
  })
);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const session = await getServerSession(req);
    if (!session) {
      res.status(401).json({ user: null });
      return;
    }

    let hawker = null;
    if (session.role === 'hawker' && session.hawkerId) {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.hawkers)
        .where(eq(schema.hawkers.id, session.hawkerId))
        .limit(1);
      if (rows[0]) hawker = serializeHawker(rows[0]);
    }

    res.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
        role: session.role,
        hawkerId: session.hawkerId,
      },
      hawker,
    });
  })
);

router.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = changePasswordSchema.parse(req.body);
    const session = req.session!;
    const db = getDb();

    const rows = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, session.userId))
      .limit(1);

    const user = rows[0];
    if (!user) {
      throw new HttpError(404, 'User not found.');
    }

    const valid = await verifyPassword(parsed.currentPassword, user.passwordHash);
    if (!valid) {
      throw new HttpError(401, 'Current password is incorrect.');
    }

    const newHash = await hashPassword(parsed.newPassword);
    await db
      .update(schema.users)
      .set({ passwordHash: newHash, updatedAt: new Date() })
      .where(eq(schema.users.id, user.id));

    // Revoke all other active sessions for this user
    await db
      .delete(schema.sessions)
      .where(
        and(
          eq(schema.sessions.userId, user.id),
          ne(schema.sessions.id, session.sessionId)
        )
      );

    res.json({ ok: true, message: 'Password updated successfully.' });
  })
);

export default router;
