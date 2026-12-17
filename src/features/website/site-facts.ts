import 'server-only';
import { cache } from 'react';
import {
  LEGAL_DOCUMENTS,
  LEGAL_KINDS,
  legalHref,
  type LegalKind,
} from '@/features/legal/documents';
import type { NavItem } from '@/lib/navigation';
import { organisationContact, publishedLegalDocuments, releasedFeatures } from '@/lib/server-api';
import type { OrganisationContact } from '@/lib/server-api';

export interface SiteFacts {
  released: ReadonlySet<string>;
  /** Null when the API couldn't be reached. */
  contact: OrganisationContact | null;
  /** Whether the Contact page has anything to offer: a published email or phone, or the help desk. */
  canContact: boolean;
  /** Legal documents that have been published. */
  published: ReadonlySet<LegalKind>;
  /** Teachers can apply: both their module and sign-up are released. */
  teachersCanApply: boolean;
  /** Whether anyone can start yet: sign-up or the exam papers store is open. */
  howItWorksOpen: boolean;
}

/** What the public site may show right now, read once per request. */
export const siteFacts = cache(async (): Promise<SiteFacts> => {
  const [features, contact, documents] = await Promise.all([
    releasedFeatures(),
    organisationContact(),
    publishedLegalDocuments(),
  ]);
  const released = new Set(features);
  return {
    released,
    contact,
    canContact: Boolean(contact?.email || contact?.phone) || released.has('support'),
    published: new Set(documents?.map((d) => d.kind)),
    teachersCanApply: released.has('teacher-applications') && released.has('registration'),
    howItWorksOpen: released.has('registration') || released.has('exam-store'),
  };
});

/** How many pages fit in the header; the phone menu and the footer list them all. */
const HEADER_LINKS = 6;

/** Published legal documents for everyone. Teachers read their agreement when they accept it. */
export function policyLinks(facts: SiteFacts): NavItem[] {
  return LEGAL_KINDS.filter((k) => k !== 'TeacherAgreement' && facts.published.has(k)).map((k) => ({
    label: LEGAL_DOCUMENTS[k].label,
    href: legalHref(k),
  }));
}

/** Links to the pages that exist and are open, most useful first: the header's, the full menu and the footer's. */
export function siteLinks(facts: SiteFacts): {
  nav: NavItem[];
  menu: NavItem[];
  footer: NavItem[];
} {
  const on = (feature: string) => facts.released.has(feature);
  const pages = [
    { label: 'How it works', href: '/how-it-works', open: facts.howItWorksOpen },
    { label: 'Subjects', href: '/subjects', open: on('subjects') },
    { label: 'Live classes', href: '/live-classes', open: on('classes') },
    { label: 'Exam papers', href: '/exams', open: on('exam-store') },
    { label: 'Pricing', href: '/pricing', open: on('plans') },
    { label: 'About', href: '/about', open: true },
    { label: 'Teach with us', href: '/apply-to-teach', open: facts.teachersCanApply },
    { label: 'Questions', href: '/faq', open: true },
    { label: 'Contact', href: '/contact', open: facts.canContact },
  ];
  const menu = pages.filter((p) => p.open).map(({ label, href }) => ({ label, href }));
  return {
    nav: menu.slice(0, HEADER_LINKS),
    menu,
    footer: [
      { label: 'Home', href: '/' },
      ...menu,
      ...policyLinks(facts),
      { label: 'Sign in', href: '/login' },
    ],
  };
}
