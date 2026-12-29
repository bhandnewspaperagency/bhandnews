import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { getDb, isDatabaseConfigured, schema } from '../db';
import { HttpError } from './db-errors';

export const SESSION_COOKIE_NAME = 'bhandnews_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface ServerSession {
  sessionId: number;
  userId: number;
  email: string;
  name: string;
  role: 'admin' | 'hawker';
  hawkerId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      session?: ServerSession;
    }
  }
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export async function createSession(res: Response, userId: number): Promise<void> {
  const db = getDb();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(schema.sessions).values({
    tokenHash,
    userId,
    expiresAt,
  });

  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
    expires: expiresAt,
  });
}

export async function destroySession(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;

  if (rawToken && isDatabaseConfigured()) {
    const db = getDb();
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, tokenHash));
  }

  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  });
}

export async function getServerSession(req: Request): Promise<ServerSession | null> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!rawToken) return null;

  const db = getDb();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: schema.sessions.id,
      userId: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      role: schema.users.role,
      hawkerId: schema.users.hawkerId,
      isActive: schema.users.isActive,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(
      and(
        eq(schema.sessions.tokenHash, tokenHash),
        gt(schema.sessions.expiresAt, now)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row || !row.isActive) return null;

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    email: row.email,
    name: row.name,
    role: row.role,
    hawkerId: row.hawkerId,
  };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const session = await getServerSession(req);
    if (!session) {
      throw new HttpError(401, 'Authentication required. Please sign in.');
    }
    req.session = session;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await getServerSession(req);
    if (!session) {
      throw new HttpError(401, 'Authentication required. Please sign in.');
    }
    if (session.role !== 'admin') {
      throw new HttpError(403, 'Admin access required.');
    }
    req.session = session;
    next();
  } catch (err) {
    next(err);
  }
}
