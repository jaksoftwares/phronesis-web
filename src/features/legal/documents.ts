import type { components } from '@/lib/api/schema';

export type LegalKind = components['schemas']['LegalDocumentKind'];

interface LegalDocumentInfo {
  label: string;
  /** Its address under /legal/. */
  slug: string;
  /** Who is asked to accept it; null for policies that are only there to read. */
  acceptedBy: 'everyone' | 'teachers' | null;
}

/** The legal documents Phronesis can publish, in the order they are listed. */
export const LEGAL_DOCUMENTS: Record<LegalKind, LegalDocumentInfo> = {
  Terms: { label: 'Terms of use', slug: 'terms', acceptedBy: 'everyone' },
  Privacy: { label: 'Privacy notice', slug: 'privacy', acceptedBy: 'everyone' },
  TeacherAgreement: {
    label: 'Teacher agreement',
    slug: 'teacher-agreement',
    acceptedBy: 'teachers',
  },
  Refunds: { label: 'Refund policy', slug: 'refunds', acceptedBy: null },
  Safeguarding: { label: 'Safeguarding policy', slug: 'safeguarding', acceptedBy: null },
  ExamLicence: { label: 'Exam paper licence', slug: 'exam-licence', acceptedBy: null },
  Cookies: { label: 'Cookie notice', slug: 'cookies', acceptedBy: null },
};

export const LEGAL_KINDS = Object.keys(LEGAL_DOCUMENTS) as LegalKind[];

/** `/legal/terms`, or `/legal/terms?version=2` for an exact version. */
export function legalHref(kind: LegalKind, version?: number | string): string {
  const path = `/legal/${LEGAL_DOCUMENTS[kind].slug}`;
  return version === undefined ? path : `${path}?version=${version}`;
}

/** The document at an address, or null if there is no such address. */
export function legalKindAt(slug: string): LegalKind | null {
  return LEGAL_KINDS.find((kind) => LEGAL_DOCUMENTS[kind].slug === slug) ?? null;
}
