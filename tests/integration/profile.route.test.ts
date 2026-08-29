import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.mock('../../src/services/profileService', () => ({
  getProfileByUrl: vi.fn(),
}));

import { getProfileByUrl } from '../../src/services/profileService';
import { createApp } from '../../src/app';
import { InvalidProfileUrlError, ProfileNotFoundError } from '../../src/utils/errors';

const app = createApp();
const mockedGetProfileByUrl = vi.mocked(getProfileByUrl);

describe('GET /healthz', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('GET /api/v1/profile', () => {
  beforeEach(() => {
    mockedGetProfileByUrl.mockReset();
  });

  it('returns 400 when no url is provided', async () => {
    const res = await request(app).get('/api/v1/profile');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PROFILE_URL');
    expect(mockedGetProfileByUrl).not.toHaveBeenCalled();
  });

  it('returns the profile and a cache status header on success', async () => {
    mockedGetProfileByUrl.mockResolvedValue({
      profile: {
        publicIdentifier: 'jane-doe',
        profileUrl: 'https://www.linkedin.com/in/jane-doe/',
        name: { first: 'Jane', last: 'Doe', full: 'Jane Doe' },
        headline: null,
        location: null,
        about: null,
        industry: null,
        profileImages: [],
        backgroundImages: [],
        experience: [],
        education: [],
        skills: [],
        certifications: [],
        languages: [],
        honors: [],
        contactInfo: null,
        fetchedAt: new Date().toISOString(),
      },
      cacheHit: false,
    });

    const res = await request(app).get('/api/v1/profile').query({ url: 'https://www.linkedin.com/in/jane-doe' });

    expect(res.status).toBe(200);
    expect(res.body.data.publicIdentifier).toBe('jane-doe');
    expect(res.headers['x-cache']).toBe('MISS');
  });

  it('propagates a 400 when the service rejects the URL', async () => {
    mockedGetProfileByUrl.mockRejectedValue(new InvalidProfileUrlError());
    const res = await request(app).get('/api/v1/profile').query({ url: 'https://example.com/not-linkedin' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PROFILE_URL');
  });

  it('propagates a 404 when the profile is not found', async () => {
    mockedGetProfileByUrl.mockRejectedValue(new ProfileNotFoundError('ghost-user'));
    const res = await request(app).get('/api/v1/profile').query({ url: 'https://www.linkedin.com/in/ghost-user' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
  });

  it('does not accept POST - this is a read-only lookup, GET only', async () => {
    const res = await request(app).post('/api/v1/profile').send({ url: 'https://www.linkedin.com/in/jane-doe' });
    expect(res.status).toBe(404);
    expect(mockedGetProfileByUrl).not.toHaveBeenCalled();
  });
});
