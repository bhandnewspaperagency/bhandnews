import './env';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { errorHandler } from './lib/db-errors';
import healthRouter from './routes/health';
import authRouter from './routes/auth';
import hawkersRouter from './routes/hawkers';
import newspapersRouter from './routes/newspapers';
import billingRouter from './routes/billing';
import monthlyTrackerRouter from './routes/monthly-tracker';
import reportsRouter from './routes/reports';
import settingsRouter from './routes/settings';
import exportRouter from './routes/export';
import googleSheetsRouter from './routes/google-sheets';

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const isProd = process.env.NODE_ENV === 'production';

// Supports a single URL or comma-separated list (e.g. "https://bhandnews.vercel.app,http://localhost:4028")
const ALLOWED_ORIGINS = (process.env.FRONTEND_URL || 'http://localhost:4028')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.disable('x-powered-by');
if (isProd) {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser tools (curl/health checks with no Origin) or allowed frontend origins
      if (!origin || ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Defense-in-depth CSRF Origin check for state-changing requests
app.use((req, res, next) => {
  const mutating = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
  if (mutating) {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.includes(origin.replace(/\/+$/, ''))) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
  }
  next();
});

// Rate limiters
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', loginLimiter);

// Root status route
app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'BhandNews API',
    health: '/api/health',
  });
});

// API Routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/hawkers', hawkersRouter);
app.use('/api/newspapers', newspapersRouter);
app.use('/api/billing', billingRouter);
app.use('/api/monthly-tracker', monthlyTrackerRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/admin', exportRouter);
app.use('/api/google-sheets', googleSheetsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use(errorHandler);

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 BhandNews Backend running at http://localhost:${PORT}`);
    console.log(`   Allowed frontend origins: ${ALLOWED_ORIGINS.join(', ')}`);
  });
}

export default app;
