import { describe, expect, it } from 'vitest';
import { buildCanonicalProfileUrl, parsePublicIdentifier } from '../../src/utils/linkedinUrl';
import { InvalidProfileUrlError } from '../../src/utils/errors';

describe('parsePublicIdentifier', () => {
  it.each([
    ['https://www.linkedin.com/in/jane-doe-123/', 'jane-doe-123'],
    ['https://linkedin.com/in/jane-doe-123', 'jane-doe-123'],
    ['http://www.linkedin.com/in/jane-doe-123', 'jane-doe-123'],
    ['www.linkedin.com/in/jane-doe-123', 'jane-doe-123'],
    ['https://www.linkedin.com/in/jane-doe-123?trk=public_profile', 'jane-doe-123'],
    ['jane-doe-123', 'jane-doe-123'],
  ])('extracts identifier from %s', (input, expected) => {
    expect(parsePublicIdentifier(input)).toBe(expected);
  });

  it.each([
    [''],
    ['https://www.google.com/in/jane-doe'],
    ['https://www.linkedin.com/company/some-company'],
    ['https://www.linkedin.com/in/'],
    ['not a url at all!!'],
  ])('rejects invalid input: %s', (input) => {
    expect(() => parsePublicIdentifier(input)).toThrow(InvalidProfileUrlError);
  });
});

describe('buildCanonicalProfileUrl', () => {
  it('builds the canonical https URL', () => {
    expect(buildCanonicalProfileUrl('jane-doe-123')).toBe('https://www.linkedin.com/in/jane-doe-123/');
  });
});
