import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { DatabaseNotConfiguredError } from '../db';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

function getPgCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  if ('code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  if ('cause' in err && err.cause) {
    return getPgCode(err.cause);
  }
  return undefined;
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof DatabaseNotConfiguredError) {
    res.status(503).json({ error: err.message, code: 'DATABASE_NOT_CONFIGURED' });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      issues: err.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return;
  }

  const pgCode = getPgCode(err);
  if (pgCode === '23505') {
    res.status(409).json({ error: 'A record with that unique value already exists.' });
    return;
  }
  if (pgCode === '23503') {
    res.status(400).json({ error: 'Referenced record does not exist.' });
    return;
  }
  if (pgCode === '22P02') {
    res.status(400).json({ error: 'Invalid input syntax.' });
    return;
  }

  console.error('[API Error]', err);
  res.status(500).json({ error: 'Internal server error' });
}
