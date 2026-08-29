export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode: number, code: string, details?: unknown) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export class InvalidProfileUrlError extends AppError {
  constructor(message = 'The provided value is not a valid LinkedIn profile URL.') {
    super(message, 400, 'INVALID_PROFILE_URL');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Missing or invalid API key.') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ProfileNotFoundError extends AppError {
  constructor(publicIdentifier: string) {
    super(
      `No LinkedIn profile found for identifier "${publicIdentifier}" (it may be private, removed, or restricted).`,
      404,
      'PROFILE_NOT_FOUND',
    );
  }
}

/**
 * The li_at / JSESSIONID session cookies configured on the server are no
 * longer valid. This is an operator problem, not a client one, so we surface
 * it as a 502 rather than a 401 (the caller of *our* API did nothing wrong).
 */
export class LinkedInSessionExpiredError extends AppError {
  constructor() {
    super(
      'The configured LinkedIn session has expired or been invalidated. Refresh LINKEDIN_LI_AT / LINKEDIN_JSESSIONID.',
      502,
      'LINKEDIN_SESSION_EXPIRED',
    );
  }
}

export class LinkedInRateLimitedError extends AppError {
  constructor() {
    super(
      'LinkedIn is throttling or blocking this session right now. Try again later.',
      429,
      'LINKEDIN_RATE_LIMITED',
    );
  }
}

export class LinkedInUpstreamError extends AppError {
  constructor(status: number, details?: unknown) {
    super(`LinkedIn returned an unexpected error (status ${status}).`, 502, 'LINKEDIN_UPSTREAM_ERROR', details);
  }
}

/**
 * The request to LinkedIn succeeded, but the response didn't contain a
 * recognizable profile entity. This almost always means LinkedIn has
 * changed the Voyager response schema and the normalizer needs updating -
 * see README "Known limitations".
 */
export class ProfileParsingError extends AppError {
  constructor(publicIdentifier: string) {
    super(
      `LinkedIn's response for "${publicIdentifier}" didn't match the expected schema. LinkedIn may have changed its internal API - see README known limitations.`,
      502,
      'PROFILE_PARSE_ERROR',
    );
  }
}
