// Runs before any test file is imported, so src/config/env.ts sees valid
// values instead of exiting the process for missing required vars.
process.env.NODE_ENV ??= 'test';
process.env.LOG_LEVEL ??= 'silent';
process.env.API_KEYS ??= '';
process.env.LINKEDIN_LI_AT ??= 'test-li-at-cookie-value';
process.env.LINKEDIN_JSESSIONID ??= '"ajax:test1234567890123"';
process.env.MIN_REQUEST_INTERVAL_MS ??= '0';
