/**
 * Hand-authored OpenAPI 3.0 document, kept as a plain TS object (rather
 * than a YAML/JSON asset file) so it compiles into `dist` automatically
 * with the rest of the source - no extra "copy this file into the Docker
 * image too" step to forget. Served as interactive docs at `/docs` and as
 * raw JSON at `/openapi.json` (see src/app.ts).
 */
export const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'LinkedIn Profile API',
    version: '1.0.0',
    description:
      'Accepts a LinkedIn profile URL and returns structured profile data, sourced directly from ' +
      "LinkedIn's internal Voyager API using an authenticated session (no browser automation at " +
      'request time). See the project README for the full write-up, setup, and known limitations.',
  },
  servers: [{ url: '/', description: 'This deployment' }],
  tags: [
    { name: 'Profile', description: 'Fetch structured LinkedIn profile data' },
    { name: 'System', description: 'Health and service metadata' },
  ],
  paths: {
    '/healthz': {
      get: {
        tags: ['System'],
        summary: 'Liveness check',
        security: [],
        responses: {
          '200': {
            description: 'Service is up',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { status: { type: 'string', example: 'ok' } } },
              },
            },
          },
        },
      },
    },
    '/api/v1/profile': {
      get: {
        tags: ['Profile'],
        summary: 'Fetch a LinkedIn profile by URL',
        description:
          'Accepts a full LinkedIn profile URL, a bare `linkedin.com/in/...` path, or just the public ' +
          'identifier slug. Results are served from an in-memory cache (default 1h TTL) when available - ' +
          'see the `X-Cache` response header.',
        parameters: [
          {
            name: 'url',
            in: 'query',
            required: true,
            schema: { type: 'string' },
            example: 'https://www.linkedin.com/in/satyanadella/',
            description: 'LinkedIn profile URL, path, or bare slug.',
          },
        ],
        responses: {
          '200': { $ref: '#/components/responses/ProfileFound' },
          '400': { $ref: '#/components/responses/InvalidProfileUrl' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '404': { $ref: '#/components/responses/ProfileNotFound' },
          '429': { $ref: '#/components/responses/RateLimited' },
          '502': { $ref: '#/components/responses/UpstreamError' },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
        description:
          'Required only when the deployment has API_KEYS configured (recommended for any public ' +
          'deployment). Omitted entirely in local/dev setups that leave API_KEYS unset.',
      },
    },
    schemas: {
      DatePart: {
        type: 'object',
        nullable: true,
        properties: {
          month: { type: 'integer', nullable: true, example: 3 },
          year: { type: 'integer', nullable: true, example: 2022 },
        },
      },
      ProfileImage: {
        type: 'object',
        properties: {
          url: { type: 'string', format: 'uri' },
          width: { type: 'integer', example: 400 },
        },
      },
      ExperienceItem: {
        type: 'object',
        properties: {
          title: { type: 'string', nullable: true },
          companyName: { type: 'string', nullable: true },
          location: { type: 'string', nullable: true },
          description: { type: 'string', nullable: true },
          startDate: { $ref: '#/components/schemas/DatePart' },
          endDate: { $ref: '#/components/schemas/DatePart' },
          isCurrent: { type: 'boolean' },
        },
      },
      EducationItem: {
        type: 'object',
        properties: {
          schoolName: { type: 'string', nullable: true },
          degreeName: { type: 'string', nullable: true },
          fieldOfStudy: { type: 'string', nullable: true },
          grade: { type: 'string', nullable: true },
          activities: { type: 'string', nullable: true },
          description: { type: 'string', nullable: true },
          startDate: { $ref: '#/components/schemas/DatePart' },
          endDate: { $ref: '#/components/schemas/DatePart' },
        },
      },
      CertificationItem: {
        type: 'object',
        properties: {
          name: { type: 'string', nullable: true },
          authority: { type: 'string', nullable: true },
          licenseNumber: { type: 'string', nullable: true },
          startDate: { $ref: '#/components/schemas/DatePart' },
          endDate: { $ref: '#/components/schemas/DatePart' },
        },
      },
      LanguageItem: {
        type: 'object',
        properties: {
          name: { type: 'string', nullable: true },
          proficiency: { type: 'string', nullable: true },
        },
      },
      HonorItem: {
        type: 'object',
        properties: {
          title: { type: 'string', nullable: true },
          issuer: { type: 'string', nullable: true },
          description: { type: 'string', nullable: true },
        },
      },
      ContactInfo: {
        type: 'object',
        nullable: true,
        properties: {
          email: { type: 'string', nullable: true },
          websites: { type: 'array', items: { type: 'string', format: 'uri' } },
        },
      },
      LinkedInProfile: {
        type: 'object',
        properties: {
          publicIdentifier: { type: 'string', example: 'satyanadella' },
          profileUrl: { type: 'string', format: 'uri' },
          name: {
            type: 'object',
            properties: {
              first: { type: 'string', nullable: true },
              last: { type: 'string', nullable: true },
              full: { type: 'string', nullable: true },
            },
          },
          headline: { type: 'string', nullable: true },
          location: { type: 'string', nullable: true },
          about: { type: 'string', nullable: true },
          industry: { type: 'string', nullable: true },
          profileImages: { type: 'array', items: { $ref: '#/components/schemas/ProfileImage' } },
          backgroundImages: { type: 'array', items: { $ref: '#/components/schemas/ProfileImage' } },
          experience: { type: 'array', items: { $ref: '#/components/schemas/ExperienceItem' } },
          education: { type: 'array', items: { $ref: '#/components/schemas/EducationItem' } },
          skills: { type: 'array', items: { type: 'string' } },
          certifications: { type: 'array', items: { $ref: '#/components/schemas/CertificationItem' } },
          languages: { type: 'array', items: { $ref: '#/components/schemas/LanguageItem' } },
          honors: { type: 'array', items: { $ref: '#/components/schemas/HonorItem' } },
          contactInfo: { $ref: '#/components/schemas/ContactInfo' },
          fetchedAt: { type: 'string', format: 'date-time' },
        },
      },
      ProfileResponse: {
        type: 'object',
        properties: { data: { $ref: '#/components/schemas/LinkedInProfile' } },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {},
            },
          },
        },
      },
    },
    responses: {
      ProfileFound: {
        description: 'Profile resolved and returned successfully.',
        headers: {
          'X-Cache': {
            description: 'Whether this response came from the in-memory cache.',
            schema: { type: 'string', enum: ['HIT', 'MISS'] },
          },
        },
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ProfileResponse' } } },
      },
      InvalidProfileUrl: {
        description: '`url` is missing or is not a LinkedIn `/in/` profile URL. Code: INVALID_PROFILE_URL.',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      Unauthorized: {
        description: 'Missing/invalid `x-api-key` (only enforced when API_KEYS is configured). Code: UNAUTHORIZED.',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      ProfileNotFound: {
        description:
          'LinkedIn returned 404 for that identifier - removed, or not visible to the configured session. Code: PROFILE_NOT_FOUND.',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      RateLimited: {
        description:
          "This API's own rate limit was exceeded (TOO_MANY_REQUESTS), or LinkedIn is throttling/blocking " +
          'the configured session right now (LINKEDIN_RATE_LIMITED) - back off and retry later.',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
      UpstreamError: {
        description:
          'The configured LinkedIn session has expired (LINKEDIN_SESSION_EXPIRED), the response no longer ' +
          "matched the expected schema (PROFILE_PARSE_ERROR), or another unexpected LinkedIn error occurred " +
          '(LINKEDIN_UPSTREAM_ERROR).',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
      },
    },
  },
  security: [{ ApiKeyAuth: [] }],
} as const;
