import axios, { AxiosInstance } from 'axios';
import { config } from '../../config/env';
import { getLinkedInSession } from './session';
import {
  LinkedInRateLimitedError,
  LinkedInSessionExpiredError,
  LinkedInUpstreamError,
  ProfileNotFoundError,
} from '../../utils/errors';

/**
 * Pre-configured axios client for LinkedIn's internal "Voyager" API
 * (https://www.linkedin.com/voyager/api/...). These are the same endpoints
 * linkedin.com's own front-end calls after you load a profile page - they
 * are undocumented, unversioned, and can change without notice. The headers
 * below (protocol version, accept type, csrf-token) are the minimal set
 * observed to be required for the endpoints this service uses.
 */
export function createVoyagerClient(): AxiosInstance {
  const session = getLinkedInSession();

  const client = axios.create({
    baseURL: 'https://www.linkedin.com',
    timeout: config.outbound.requestTimeoutMs,
    headers: {
      Cookie: session.cookieHeader,
      'csrf-token': session.csrfToken,
      'User-Agent': session.userAgent,
      Accept: 'application/vnd.linkedin.normalized+json+2.1',
      'X-Restli-Protocol-Version': '2.0.0',
      'X-Li-Lang': 'en_US',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    validateStatus: () => true, // we classify status codes ourselves below
  });

  client.interceptors.response.use(
    (response) => {
      const { status, config: reqConfig } = response;

      if (status >= 200 && status < 300) {
        return response;
      }

      if (status === 401 || status === 403) {
        throw new LinkedInSessionExpiredError();
      }

      if (status === 404) {
        throw new ProfileNotFoundError(String(reqConfig.url));
      }

      // LinkedIn signals bot detection with either a real 429 or its own
      // non-standard 999 status code.
      if (status === 429 || status === 999) {
        throw new LinkedInRateLimitedError();
      }

      throw new LinkedInUpstreamError(status);
    },
    (error) => {
      // A request that never got a response at all (timeout, DNS failure,
      // connection reset, ...) skips the classifier above entirely and
      // would otherwise surface as an opaque 500. Confirmed live while
      // building this project: LinkedIn will silently stall/hang a
      // connection on a session it's throttling instead of returning a
      // clean 429 - so we treat any such network-level failure the same
      // way as an explicit rate-limit response.
      if (axios.isAxiosError(error) && !error.response) {
        throw new LinkedInRateLimitedError();
      }
      throw error;
    },
  );

  return client;
}
