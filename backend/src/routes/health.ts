import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '../db';

const router = Router();

router.get('/', async (_req, res) => {
  if (!isDatabaseConfigured()) {
    res.status(503).json({
      status: 'unconfigured',
      database: 'neon-postgresql',
      configured: false,
      connected: false,
      message: 'DATABASE_URL is not set yet. Add your Neon connection string to backend/.env.',
    });
    return;
  }

  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    res.json({
      status: 'ok',
      database: 'neon-postgresql',
      configured: true,
      connected: true,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Health Check Failed]', err);
    res.status(503).json({
      status: 'error',
      database: 'neon-postgresql',
      configured: true,
      connected: false,
      message: 'Unable to connect to Neon PostgreSQL.',
    });
  }
});

export default router;
