import pino from 'pino';
import { config } from '../config/env';

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers["x-api-key"]',
      'req.headers.authorization',
      '*.li_at',
      '*.jsessionId',
      '*.cookieHeader',
      '*.csrfToken',
    ],
    censor: '[REDACTED]',
  },
  transport:
    config.nodeEnv === 'development'
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
      : undefined,
});
