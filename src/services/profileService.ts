import { logger } from '../utils/logger';
import { profileCache } from '../utils/cache';
import { parsePublicIdentifier } from '../utils/linkedinUrl';
import { fetchContactInfo, fetchFullProfile } from './linkedin/voyagerClient';
import { normalizeProfile } from './linkedin/profileNormalizer';
import { LinkedInProfile } from '../types/profile';

const CACHE_PREFIX = 'profile:';

export interface GetProfileResult {
  profile: LinkedInProfile;
  cacheHit: boolean;
}

/**
 * Public entry point used by the HTTP layer: takes whatever URL/slug the
 * caller supplied, resolves it to LinkedIn's canonical identifier, serves
 * from cache when possible, and otherwise fetches the aggregate profile
 * payload (+ best-effort contact info) and normalizes the result.
 */
export async function getProfileByUrl(rawUrl: string): Promise<GetProfileResult> {
  const publicIdentifier = parsePublicIdentifier(rawUrl);
  const cacheKey = `${CACHE_PREFIX}${publicIdentifier}`;

  const cached = profileCache.get<LinkedInProfile>(cacheKey);
  if (cached) {
    return { profile: cached, cacheHit: true };
  }

  logger.info({ publicIdentifier }, 'Fetching fresh profile from LinkedIn');

  const fullProfile = await fetchFullProfile(publicIdentifier);
  const contactInfo = await fetchContactInfo(publicIdentifier);

  const profile = normalizeProfile({ publicIdentifier, fullProfile, contactInfo });

  profileCache.set(cacheKey, profile);
  return { profile, cacheHit: false };
}
