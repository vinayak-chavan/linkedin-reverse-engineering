import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors';
import { config } from '../config/env';
import { logger } from '../utils/logger';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `No route ${req.method} ${req.originalUrl}`,
    },
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    logger.warn({ err, path: req.originalUrl }, 'Request failed');
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(config.isProduction ? {} : { details: err.details }),
      },
    });
    return;
  }

  logger.error({ err, path: req.originalUrl }, 'Unhandled error');
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
  });
}
