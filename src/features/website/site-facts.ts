import 'server-only';
import { cache } from 'react';
import type { NavItem } from '@/lib/navigation';
import { currentLegalDocument, organisationContact, releasedFeatures } from '@/lib/server-api';
import type { OrganisationContact } from '@/lib/server-api';

export interface SiteFacts {
  released: ReadonlySet<string>;
  /** Null when the API couldn't be reached. */
  contact: OrganisationContact | null;
  /** Whether the Contact page has anything to offer: a published email or phone, or the help desk. */
  canContact: boolean;
  termsPublished: boolean;
  privacyPublished: boolean;
  /** Teachers can apply: both their module and sign-up are released. */
  teachersCanApply: boolean;
}

/** What the public site may show right now, read once per request. */
export const siteFacts = cache(async (): Promise<SiteFacts> => {
  const [features, contact, terms, privacy] = await Promise.all([
    releasedFeatures(),
    organisationContact(),
    currentLegalDocument('terms'),
    currentLegalDocument('privacy'),
  ]);
  const released = new Set(features);
  return {
    released,
    contact,
    canContact: Boolean(contact?.email || contact?.phone) || released.has('support'),
    termsPublished: terms !== null,
    privacyPublished: privacy !== null,
    teachersCanApply: released.has('teacher-applications') && released.has('registration'),
  };
});

/** The main menu and footer links: only pages that exist and are open. */
export function siteLinks(facts: SiteFacts): { nav: NavItem[]; footer: NavItem[] } {
  const nav: NavItem[] = [
    { label: 'About', href: '/about' },
    ...(facts.released.has('exam-store') ? [{ label: 'Exam papers', href: '/exams' }] : []),
    ...(facts.teachersCanApply ? [{ label: 'Teach with us', href: '/apply-to-teach' }] : []),
    ...(facts.canContact ? [{ label: 'Contact', href: '/contact' }] : []),
  ];
  return {
    nav,
    footer: [
      { label: 'Home', href: '/' },
      ...nav,
      ...(facts.termsPublished ? [{ label: 'Terms of use', href: '/legal/terms' }] : []),
      ...(facts.privacyPublished ? [{ label: 'Privacy policy', href: '/legal/privacy' }] : []),
      { label: 'Sign in', href: '/login' },
    ],
  };
}
