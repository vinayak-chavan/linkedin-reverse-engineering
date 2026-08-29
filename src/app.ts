import express, { Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/env';
import { logger } from './utils/logger';
import { apiRouter } from './routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { openapiSpec } from './docs/openapiSpec';

export function createApp(): Express {
  if (config.apiKeys.length === 0) {
    logger.warn(
      'API_KEYS is not set - the API is unauthenticated. Anyone who can reach it can spend your LinkedIn session budget. Set API_KEYS before exposing this publicly.',
    );
  }

  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',') }));
  app.use(express.json({ limit: '10kb' }));
  app.use(pinoHttp({ logger }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'linkedin-profile-api',
      docs: 'GET /docs for interactive Swagger UI, GET /openapi.json for the raw OpenAPI 3.0 spec, or see README.md.',
      endpoints: {
        health: 'GET /healthz',
        docs: 'GET /docs',
        openapi: 'GET /openapi.json',
        profile: 'GET /api/v1/profile?url=<linkedin profile url>',
      },
    });
  });

  app.get('/openapi.json', (_req, res) => {
    res.status(200).json(openapiSpec);
  });

  // Swagger UI's default page inlines a small initialization <script>, which
  // the global helmet() CSP above (script-src 'self', no unsafe-inline)
  // would block. Relax CSP for this path only, rather than loosening it
  // app-wide.
  app.use(
    '/docs',
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'script-src': ["'self'", "'unsafe-inline'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:'],
        },
      },
    }),
    swaggerUi.serve,
    swaggerUi.setup(openapiSpec, { customSiteTitle: 'LinkedIn Profile API Docs' }),
  );

  const apiLimiter = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many requests, slow down.' } },
  });

  app.use('/api/v1', apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
