import { logger } from '../../utils/logger';
import { ProfileParsingError } from '../../utils/errors';
import { buildCanonicalProfileUrl } from '../../utils/linkedinUrl';
import { VoyagerEntity, VoyagerGraphResponse } from '../../types/voyager';
import {
  CertificationItem,
  DatePart,
  EducationItem,
  ExperienceItem,
  HonorItem,
  LanguageItem,
  LinkedInProfile,
  ProfileImage,
} from '../../types/profile';

/**
 * LinkedIn's `dash` schema tags every entity with a `$type` like
 * "com.linkedin.voyager.dash.identity.profile.Position" and an
 * `entityUrn`, and inlines every entity referenced anywhere in the
 * response into one flat `included` array (confirmed by capturing a real
 * `FullProfileWithEntities` response while building this project - see
 * README "Known limitations"). We match on the final dot-segment of
 * `$type` rather than the full string, since that's the part that has
 * stayed stable across LinkedIn's schema revisions (old non-dash schema
 * used the same final segment, e.g. "...identity.profile.Position").
 */
function lastTypeSegment($type: string | undefined): string | undefined {
  if (!$type) return undefined;
  const parts = $type.split('.');
  return parts[parts.length - 1];
}

function isType(entity: VoyagerEntity, name: string): boolean {
  return lastTypeSegment(entity.$type) === name;
}

function findAllByType(included: VoyagerEntity[], name: string): VoyagerEntity[] {
  return included.filter((entity) => isType(entity, name));
}

function findFirstByType(included: VoyagerEntity[], name: string): VoyagerEntity | undefined {
  return included.find((entity) => isType(entity, name));
}

function buildUrnMap(included: VoyagerEntity[]): Map<string, VoyagerEntity> {
  const map = new Map<string, VoyagerEntity>();
  for (const entity of included) {
    if (typeof entity.entityUrn === 'string') {
      map.set(entity.entityUrn, entity);
    }
  }
  return map;
}

function str(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function urnOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** Resolves a Company/School/Industry-style urn reference to its `name`. */
function resolveEntityName(urnMap: Map<string, VoyagerEntity>, urn: string | null): string | null {
  if (!urn) return null;
  return str(urnMap.get(urn)?.name);
}

/** Geo entities don't have `name` - they use `defaultLocalizedName*` instead. */
function resolveGeoName(urnMap: Map<string, VoyagerEntity>, urn: string | null): string | null {
  if (!urn) return null;
  const geo = urnMap.get(urn);
  return str(geo?.defaultLocalizedName) ?? str(geo?.defaultLocalizedNameWithoutCountryName);
}

function extractDate(dateRange: unknown, key: 'start' | 'end'): DatePart | null {
  if (!dateRange || typeof dateRange !== 'object') return null;
  const raw = (dateRange as Record<string, unknown>)[key];
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const month = num(d.month);
  const year = num(d.year);
  if (month === null && year === null) return null;
  return { month, year };
}

function dateSortKey(date: DatePart | null): number {
  if (!date || date.year === null) return -Infinity;
  return date.year * 12 + (date.month ?? 0);
}

/**
 * Both profile/background photos use the same shape:
 *   <field>.displayImageReference.vectorImage.rootUrl + .artifacts[]
 * Returns every resolution LinkedIn provided, largest first.
 */
function extractImageVariants(pictureLike: unknown): ProfileImage[] {
  if (!pictureLike || typeof pictureLike !== 'object') return [];
  const pic = pictureLike as Record<string, unknown>;
  const displayImageReference = pic.displayImageReference as Record<string, unknown> | undefined;
  const vectorImage = displayImageReference?.vectorImage as Record<string, unknown> | undefined;
  if (!vectorImage) return [];

  const rootUrl = vectorImage.rootUrl;
  const artifacts = vectorImage.artifacts;
  if (typeof rootUrl !== 'string' || !Array.isArray(artifacts)) return [];

  const images: ProfileImage[] = [];
  for (const artifact of artifacts as Record<string, unknown>[]) {
    const segment = artifact.fileIdentifyingUrlPathSegment;
    const width = artifact.width;
    if (typeof segment === 'string' && typeof width === 'number') {
      images.push({ url: rootUrl + segment, width });
    }
  }
  return images.sort((a, b) => b.width - a.width);
}

function buildExperience(included: VoyagerEntity[], urnMap: Map<string, VoyagerEntity>): ExperienceItem[] {
  return findAllByType(included, 'Position')
    .map((position) => {
      const endDate = extractDate(position.dateRange, 'end');
      return {
        title: str(position.title),
        companyName: str(position.companyName) ?? resolveEntityName(urnMap, urnOf(position.companyUrn)),
        location: str(position.locationName) ?? resolveGeoName(urnMap, urnOf(position.geoUrn)),
        description: str(position.description),
        startDate: extractDate(position.dateRange, 'start'),
        endDate,
        isCurrent: endDate === null,
      };
    })
    .sort((a, b) => dateSortKey(b.startDate) - dateSortKey(a.startDate));
}

function buildEducation(included: VoyagerEntity[], urnMap: Map<string, VoyagerEntity>): EducationItem[] {
  return findAllByType(included, 'Education')
    .map((education) => ({
      schoolName: str(education.schoolName) ?? resolveEntityName(urnMap, urnOf(education.schoolUrn)),
      degreeName: str(education.degreeName),
      fieldOfStudy: str(education.fieldOfStudy),
      grade: str(education.grade),
      activities: str(education.activities),
      description: str(education.description),
      startDate: extractDate(education.dateRange, 'start'),
      endDate: extractDate(education.dateRange, 'end'),
    }))
    .sort((a, b) => dateSortKey(b.startDate) - dateSortKey(a.startDate));
}

/**
 * Certification/Language/Honor/Skill field names below follow the same
 * naming convention confirmed live for Profile/Position/Education (plain
 * field name, `dateRange` instead of `timePeriod`) - but LinkedIn's own
 * `*profileCertifications` / `*profileLanguages` / `*profileHonors` /
 * `*profileSkills` references were empty on both profiles used to build
 * this (see README), so these specific field names were not directly
 * observed on a populated example. If a mapping here turns out to be
 * wrong, it fails soft (the field comes back null) rather than throwing -
 * see the `str`/`num` helpers above.
 */
function buildCertifications(included: VoyagerEntity[], urnMap: Map<string, VoyagerEntity>): CertificationItem[] {
  return findAllByType(included, 'Certification').map((cert) => ({
    name: str(cert.name),
    authority: str(cert.authority) ?? resolveEntityName(urnMap, urnOf(cert.companyUrn)),
    licenseNumber: str(cert.licenseNumber),
    startDate: extractDate(cert.dateRange, 'start'),
    endDate: extractDate(cert.dateRange, 'end'),
  }));
}

function buildLanguages(included: VoyagerEntity[]): LanguageItem[] {
  return findAllByType(included, 'Language').map((lang) => ({
    name: str(lang.name),
    proficiency: str(lang.proficiency),
  }));
}

function buildHonors(included: VoyagerEntity[]): HonorItem[] {
  return findAllByType(included, 'Honor').map((honor) => ({
    title: str(honor.title),
    issuer: str(honor.issuer) ?? str(honor.issuerName),
    description: str(honor.description),
  }));
}

function buildSkills(included: VoyagerEntity[]): string[] {
  // LinkedIn has used both "Skill" and "EndorsedSkill" as the final $type
  // segment for this entity across different query surfaces; match both.
  const entities = [...findAllByType(included, 'Skill'), ...findAllByType(included, 'EndorsedSkill')];
  const names = entities.map((s) => str(s.name)).filter((n): n is string => n !== null);
  return Array.from(new Set(names));
}

function buildContactInfo(contactInfo: VoyagerGraphResponse | null): LinkedInProfile['contactInfo'] {
  if (!contactInfo) return null;
  const data = (contactInfo.data ?? contactInfo) as Record<string, unknown>;

  const email = str(data.emailAddress);
  const websitesRaw = Array.isArray(data.websites) ? (data.websites as Record<string, unknown>[]) : [];
  const websites = websitesRaw.map((w) => str(w.url)).filter((url): url is string => url !== null);

  if (!email && websites.length === 0) return null;
  return { email, websites };
}

export interface NormalizeProfileInput {
  publicIdentifier: string;
  fullProfile: VoyagerGraphResponse;
  contactInfo: VoyagerGraphResponse | null;
}

export function normalizeProfile({ publicIdentifier, fullProfile, contactInfo }: NormalizeProfileInput): LinkedInProfile {
  const included = fullProfile.included ?? [];
  const urnMap = buildUrnMap(included);
  const profileEntity = findFirstByType(included, 'Profile');

  if (!profileEntity) {
    logger.error(
      { publicIdentifier, observedTypes: Array.from(new Set(included.map((e) => e.$type))) },
      'No Profile entity found in the response - LinkedIn schema may have changed',
    );
    throw new ProfileParsingError(publicIdentifier);
  }

  const firstName = str(profileEntity.firstName);
  const lastName = str(profileEntity.lastName);

  const geoLocation = profileEntity.geoLocation as Record<string, unknown> | undefined;
  const location =
    str(profileEntity.locationName) ?? resolveGeoName(urnMap, urnOf(geoLocation?.geoUrn));
  const industry =
    str(profileEntity.industryName) ?? resolveEntityName(urnMap, urnOf(profileEntity.industryUrn));

  return {
    publicIdentifier,
    profileUrl: buildCanonicalProfileUrl(publicIdentifier),
    name: {
      first: firstName,
      last: lastName,
      full: [firstName, lastName].filter(Boolean).join(' ') || null,
    },
    headline: str(profileEntity.headline),
    location,
    about: str(profileEntity.summary),
    industry,
    profileImages: extractImageVariants(profileEntity.profilePicture),
    backgroundImages: extractImageVariants(profileEntity.backgroundPicture),
    experience: buildExperience(included, urnMap),
    education: buildEducation(included, urnMap),
    skills: buildSkills(included),
    certifications: buildCertifications(included, urnMap),
    languages: buildLanguages(included),
    honors: buildHonors(included),
    contactInfo: buildContactInfo(contactInfo),
    fetchedAt: new Date().toISOString(),
  };
}
