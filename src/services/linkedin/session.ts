import { config } from '../../config/env';

/**
 * LinkedIn's web app ("Voyager") authenticates browser XHR calls with two
 * cookies obtained during a normal login: `li_at` (the session token) and
 * `JSESSIONID` (a CSRF token, which LinkedIn also expects to be echoed back
 * verbatim - quotes included - in a `csrf-token` request header).
 *
 * We never perform an interactive/programmatic login ourselves - that would
 * mean automating LinkedIn's login form, which is both fragile (CAPTCHA/2FA)
 * and exactly the kind of browser-driven flow this project intentionally
 * avoids. Instead, an operator logs in once in a real browser, copies these
 * two cookie values out of DevTools, and supplies them as env vars. See the
 * README for the exact steps.
 */
export interface LinkedInSession {
  cookieHeader: string;
  csrfToken: string;
  userAgent: string;
}

export function getLinkedInSession(): LinkedInSession {
  const { liAt, jsessionId, userAgent } = config.linkedin;

  return {
    cookieHeader: `li_at=${liAt}; JSESSIONID=${jsessionId}`,
    // LinkedIn expects the csrf-token header to be the JSESSIONID cookie's
    // value including its surrounding double quotes, e.g. "ajax:1234567890".
    csrfToken: jsessionId,
    userAgent,
  };
}
