import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.string().default('info'),
  CORS_ORIGIN: z.string().default('*'),

  API_KEYS: z.string().optional().default(''),

  LINKEDIN_LI_AT: z.string().min(1, 'LINKEDIN_LI_AT is required'),
  LINKEDIN_JSESSIONID: z.string().min(1, 'LINKEDIN_JSESSIONID is required'),
  LINKEDIN_USER_AGENT: z
    .string()
    .default(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    ),

  CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(3600),
  MIN_REQUEST_INTERVAL_MS: z.coerce.number().int().nonnegative().default(2000),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    // Fail fast and loudly at startup rather than crashing later mid-request.
    // eslint-disable-next-line no-console
    console.error(`Invalid environment configuration:\n${issues}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();

export const config = {
  port: env.PORT,
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  logLevel: env.LOG_LEVEL,
  corsOrigin: env.CORS_ORIGIN,
  apiKeys: env.API_KEYS.split(',')
    .map((k) => k.trim())
    .filter(Boolean),
  linkedin: {
    liAt: env.LINKEDIN_LI_AT,
    jsessionId: env.LINKEDIN_JSESSIONID,
    userAgent: env.LINKEDIN_USER_AGENT,
  },
  cache: {
    ttlSeconds: env.CACHE_TTL_SECONDS,
  },
  outbound: {
    minRequestIntervalMs: env.MIN_REQUEST_INTERVAL_MS,
    requestTimeoutMs: env.REQUEST_TIMEOUT_MS,
  },
};
