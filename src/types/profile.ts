export interface DatePart {
  month: number | null;
  year: number | null;
}

export interface ProfileImage {
  url: string;
  width: number;
}

export interface ExperienceItem {
  title: string | null;
  companyName: string | null;
  location: string | null;
  description: string | null;
  startDate: DatePart | null;
  endDate: DatePart | null;
  isCurrent: boolean;
}

export interface EducationItem {
  schoolName: string | null;
  degreeName: string | null;
  fieldOfStudy: string | null;
  grade: string | null;
  activities: string | null;
  description: string | null;
  startDate: DatePart | null;
  endDate: DatePart | null;
}

export interface CertificationItem {
  name: string | null;
  authority: string | null;
  licenseNumber: string | null;
  startDate: DatePart | null;
  endDate: DatePart | null;
}

export interface LanguageItem {
  name: string | null;
  proficiency: string | null;
}

export interface HonorItem {
  title: string | null;
  issuer: string | null;
  description: string | null;
}

export interface LinkedInProfile {
  publicIdentifier: string;
  profileUrl: string;
  name: {
    first: string | null;
    last: string | null;
    full: string | null;
  };
  headline: string | null;
  location: string | null;
  about: string | null;
  industry: string | null;
  profileImages: ProfileImage[];
  backgroundImages: ProfileImage[];
  experience: ExperienceItem[];
  education: EducationItem[];
  skills: string[];
  certifications: CertificationItem[];
  languages: LanguageItem[];
  honors: HonorItem[];
  contactInfo: {
    email: string | null;
    websites: string[];
  } | null;
  fetchedAt: string;
}
