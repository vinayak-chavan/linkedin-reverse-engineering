import { AxiosInstance } from 'axios';
import { createVoyagerClient } from './httpClient';
import { linkedInRequestGate } from './requestGate';
import { logger } from '../../utils/logger';
import { VoyagerGraphResponse } from '../../types/voyager';
import { buildCanonicalProfileUrl } from '../../utils/linkedinUrl';

let sharedClient: AxiosInstance | undefined;
function getClient(): AxiosInstance {
  if (!sharedClient) {
    sharedClient = createVoyagerClient();
  }
  return sharedClient;
}

/**
 * LinkedIn's old `/voyager/api/identity/profiles/{id}/profileView` endpoint
 * (what most public write-ups about this API still describe) now returns
 * `410 Gone` - confirmed by hitting it live while building this project.
 * It has been superseded by a REST "decoration" query on the newer `dash`
 * resource: you ask for a member's profile with a specific `decorationId`
 * that tells LinkedIn's backend which nested entities to inline into the
 * response. `FullProfileWithEntities` is the one LinkedIn's own profile
 * page requests, and - confirmed live - it inlines everything this project
 * needs in a single call: the profile itself, positions, education, and
 * (when present) certifications/languages/honors/skills, all as flat
 * entities in the response's `included` array, same as the old schema.
 *
 * This is a *bigger* single call than the old three-endpoint approach was,
 * which is a deliberate trade: one request per lookup instead of three
 * means less footprint against the LinkedIn session's rate budget.
 */
export async function fetchFullProfile(publicIdentifier: string): Promise<VoyagerGraphResponse> {
  const client = getClient();
  const referer = buildCanonicalProfileUrl(publicIdentifier);
  const decorationId = 'com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-93';

  return linkedInRequestGate.schedule(async () => {
    const response = await client.get<VoyagerGraphResponse>('/voyager/api/identity/dash/profiles', {
      params: {
        q: 'memberIdentity',
        memberIdentity: publicIdentifier,
        decorationId,
      },
      headers: { Referer: referer },
    });
    return response.data;
  });
}

/**
 * Email/websites/etc. Kept as a separate best-effort call: not required by
 * the brief, not present in FullProfileWithEntities, and many profiles
 * restrict contact-info visibility entirely regardless of endpoint.
 */
export async function fetchContactInfo(publicIdentifier: string): Promise<VoyagerGraphResponse | null> {
  const client = getClient();
  const referer = buildCanonicalProfileUrl(publicIdentifier);

  try {
    return await linkedInRequestGate.schedule(async () => {
      const response = await client.get<VoyagerGraphResponse>(
        `/voyager/api/identity/profiles/${encodeURIComponent(publicIdentifier)}/profileContactInfo`,
        { headers: { Referer: referer } },
      );
      return response.data;
    });
  } catch (error) {
    logger.warn({ err: error, publicIdentifier }, 'fetchContactInfo failed, continuing without it');
    return null;
  }
}
