import { describe, expect, it } from 'vitest';
import { normalizeProfile } from '../../src/services/linkedin/profileNormalizer';
import { ProfileParsingError } from '../../src/utils/errors';
import { VoyagerGraphResponse } from '../../src/types/voyager';

// Shaped after a real `FullProfileWithEntities` response captured while
// building this project (see README "How it works"): a flat `included`
// array of dash-schema entities (`com.linkedin.voyager.dash.identity.
// profile.*`), using `dateRange` (not `timePeriod`), with company/school/
// geo/industry looked up by urn rather than embedded inline.
const sampleFullProfile: VoyagerGraphResponse = {
  data: {},
  included: [
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Profile',
      entityUrn: 'urn:li:fsd_profile:ACoAA123',
      firstName: 'Jane',
      lastName: 'Doe',
      headline: 'Senior Software Engineer at Acme',
      summary: 'Building things at the intersection of X and Y.',
      publicIdentifier: 'jane-doe',
      locationName: null,
      geoLocation: { geoUrn: 'urn:li:fsd_geo:100' },
      industryUrn: 'urn:li:fsd_industry:4',
      profilePicture: {
        displayImageReference: {
          vectorImage: {
            rootUrl: 'https://media.licdn.com/dms/image/abc/',
            artifacts: [
              { width: 100, fileIdentifyingUrlPathSegment: '100_100.jpg' },
              { width: 400, fileIdentifyingUrlPathSegment: '400_400.jpg' },
            ],
          },
        },
      },
    },
    {
      $type: 'com.linkedin.voyager.dash.common.Geo',
      entityUrn: 'urn:li:fsd_geo:100',
      defaultLocalizedName: 'San Francisco, California, United States',
      defaultLocalizedNameWithoutCountryName: 'San Francisco, California',
    },
    {
      $type: 'com.linkedin.voyager.dash.common.Industry',
      entityUrn: 'urn:li:fsd_industry:4',
      name: 'Software Development',
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Position',
      entityUrn: 'urn:li:fsd_profilePosition:1',
      title: 'Senior Software Engineer',
      companyName: 'Acme Corp',
      locationName: 'San Francisco, CA',
      description: 'Working on the platform team.',
      dateRange: { start: { month: 3, year: 2022 } },
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Position',
      entityUrn: 'urn:li:fsd_profilePosition:2',
      title: 'Software Engineer',
      companyName: null,
      companyUrn: 'urn:li:fsd_company:9',
      dateRange: { start: { month: 6, year: 2019 }, end: { month: 2, year: 2022 } },
    },
    {
      $type: 'com.linkedin.voyager.dash.organization.Company',
      entityUrn: 'urn:li:fsd_company:9',
      name: 'Startup Inc',
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Education',
      entityUrn: 'urn:li:fsd_profileEducation:1',
      schoolName: null,
      schoolUrn: 'urn:li:fsd_school:5',
      degreeName: 'B.S.',
      fieldOfStudy: 'Computer Science',
      dateRange: { start: { year: 2015 }, end: { year: 2019 } },
    },
    {
      $type: 'com.linkedin.voyager.dash.organization.School',
      entityUrn: 'urn:li:fsd_school:5',
      name: 'State University',
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Certification',
      entityUrn: 'urn:li:fsd_profileCertification:1',
      name: 'Certified Kubernetes Administrator',
      authority: 'CNCF',
      dateRange: { start: { year: 2023 } },
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Language',
      entityUrn: 'urn:li:fsd_profileLanguage:1',
      name: 'Spanish',
      proficiency: 'Professional working proficiency',
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Honor',
      entityUrn: 'urn:li:fsd_profileHonor:1',
      title: "Dean's List",
      issuer: 'State University',
    },
    {
      $type: 'com.linkedin.voyager.dash.identity.profile.Skill',
      entityUrn: 'urn:li:fsd_profileSkill:1',
      name: 'TypeScript',
    },
  ],
};

describe('normalizeProfile', () => {
  it('extracts core profile fields, resolving location and industry by urn', () => {
    const profile = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: null,
    });

    expect(profile.publicIdentifier).toBe('jane-doe');
    expect(profile.profileUrl).toBe('https://www.linkedin.com/in/jane-doe/');
    expect(profile.name).toEqual({ first: 'Jane', last: 'Doe', full: 'Jane Doe' });
    expect(profile.headline).toBe('Senior Software Engineer at Acme');
    expect(profile.location).toBe('San Francisco, California, United States');
    expect(profile.industry).toBe('Software Development');
    expect(profile.about).toContain('Building things');
  });

  it('sorts profile images largest-first and builds full URLs', () => {
    const profile = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: null,
    });
    expect(profile.profileImages).toEqual([
      { url: 'https://media.licdn.com/dms/image/abc/400_400.jpg', width: 400 },
      { url: 'https://media.licdn.com/dms/image/abc/100_100.jpg', width: 100 },
    ]);
  });

  it('sorts experience most-recent-first, marks the open-ended one current, and resolves company by urn when companyName is null', () => {
    const profile = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: null,
    });
    expect(profile.experience).toHaveLength(2);
    expect(profile.experience[0].title).toBe('Senior Software Engineer');
    expect(profile.experience[0].companyName).toBe('Acme Corp');
    expect(profile.experience[0].isCurrent).toBe(true);
    expect(profile.experience[1].title).toBe('Software Engineer');
    expect(profile.experience[1].companyName).toBe('Startup Inc');
    expect(profile.experience[1].isCurrent).toBe(false);
    expect(profile.experience[1].endDate).toEqual({ month: 2, year: 2022 });
  });

  it('resolves education school name by urn when schoolName is null', () => {
    const profile = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: null,
    });
    expect(profile.education[0]).toMatchObject({
      schoolName: 'State University',
      degreeName: 'B.S.',
      fieldOfStudy: 'Computer Science',
    });
  });

  it('extracts certifications, languages, honors, and skills', () => {
    const profile = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: null,
    });
    expect(profile.certifications[0]).toMatchObject({ name: 'Certified Kubernetes Administrator', authority: 'CNCF' });
    expect(profile.languages[0]).toMatchObject({ name: 'Spanish' });
    expect(profile.honors[0]).toMatchObject({ issuer: 'State University' });
    expect(profile.skills).toEqual(['TypeScript']);
  });

  it('parses contact info when present and returns null otherwise', () => {
    const withContact = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: { data: { emailAddress: 'jane@example.com', websites: [{ url: 'https://jane.dev' }] } },
    });
    expect(withContact.contactInfo).toEqual({ email: 'jane@example.com', websites: ['https://jane.dev'] });

    const withoutContact = normalizeProfile({
      publicIdentifier: 'jane-doe',
      fullProfile: sampleFullProfile,
      contactInfo: null,
    });
    expect(withoutContact.contactInfo).toBeNull();
  });

  it('throws ProfileParsingError when no Profile entity is present (schema drift)', () => {
    expect(() =>
      normalizeProfile({
        publicIdentifier: 'jane-doe',
        fullProfile: { included: [] },
        contactInfo: null,
      }),
    ).toThrow(ProfileParsingError);
  });
});
