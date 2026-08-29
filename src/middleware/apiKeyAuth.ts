import { NextFunction, Request, Response } from 'express';
import { config } from '../config/env';
import { UnauthorizedError } from '../utils/errors';

/**
 * If no API_KEYS are configured, auth is a no-op (useful for local dev).
 * A warning is logged once at startup in that case - see src/app.ts.
 */
export function apiKeyAuth(req: Request, _res: Response, next: NextFunction): void {
  if (config.apiKeys.length === 0) {
    next();
    return;
  }

  const provided = req.header('x-api-key');
  if (!provided || !config.apiKeys.includes(provided)) {
    next(new UnauthorizedError());
    return;
  }

  next();
}
