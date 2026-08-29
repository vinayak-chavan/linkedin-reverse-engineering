import { InvalidProfileUrlError } from './errors';

// Public identifiers are the slug LinkedIn shows in /in/<this>/. Observed
// charset in the wild: letters, digits, hyphens (and occasionally percent
// encoding for older accounts). Keep this reasonably permissive but bounded.
const IDENTIFIER_PATTERN = /^[a-zA-Z0-9\-._%]{3,100}$/;

/**
 * Extract the LinkedIn public identifier (e.g. "jane-doe-123") from a value
 * that may be a full profile URL, a bare domain path, or just the slug
 * itself. Throws InvalidProfileUrlError for anything that isn't clearly a
 * LinkedIn /in/ profile reference.
 */
export function parsePublicIdentifier(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new InvalidProfileUrlError('Profile URL must not be empty.');
  }

  // Allow a bare slug ("jane-doe-123") with no URL wrapper at all.
  if (!trimmed.includes('/') && !trimmed.includes('.')) {
    return validateIdentifier(trimmed);
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new InvalidProfileUrlError();
  }

  const host = url.hostname.toLowerCase();
  const isLinkedInHost = host === 'linkedin.com' || host.endsWith('.linkedin.com');
  if (!isLinkedInHost) {
    throw new InvalidProfileUrlError('URL must be a linkedin.com profile URL.');
  }

  const match = url.pathname.match(/^\/in\/([^/]+)\/?$/i);
  if (!match) {
    throw new InvalidProfileUrlError('URL must look like https://www.linkedin.com/in/<identifier>.');
  }

  return validateIdentifier(decodeURIComponent(match[1]));
}

function validateIdentifier(identifier: string): string {
  if (!IDENTIFIER_PATTERN.test(identifier)) {
    throw new InvalidProfileUrlError();
  }
  return identifier;
}

export function buildCanonicalProfileUrl(publicIdentifier: string): string {
  return `https://www.linkedin.com/in/${publicIdentifier}/`;
}
