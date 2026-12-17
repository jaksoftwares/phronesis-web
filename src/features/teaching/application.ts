'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { Tone } from '@/components/ui/display';
import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';

export type TeacherApplication = components['schemas']['TeacherApplicationResponse'];
export type ApplicationStatus = components['schemas']['ApplicationStatus'];
export type TeacherDetails = components['schemas']['TeacherDetailsResponse'];
export type TeacherQualification = components['schemas']['TeacherQualification'];
export type TeacherCompetence = components['schemas']['TeacherCompetence'];
export type TeacherDocument = components['schemas']['TeacherDocumentItem'];
export type DocumentType = components['schemas']['TeacherDocumentType'];
export type DocumentStatus = components['schemas']['TeacherDocumentStatus'];

/** What the server accepts (UploadPolicy.VerificationDocument). */
export const DOCUMENT_ACCEPT = ['.pdf', '.jpg', '.jpeg', '.png'] as const;
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const DOCUMENT_TYPES: Record<DocumentType, { label: string; hint: string }> = {
  NationalId: {
    label: 'National ID or passport',
    hint: 'Both sides of your ID card, or the photo page of your passport.',
  },
  Certificate: {
    label: 'Academic or professional certificate',
    hint: 'One upload for each qualification you listed. Add transcripts if you have them.',
  },
  TscCertificate: {
    label: 'TSC registration certificate',
    hint: 'Needed because you gave a TSC number.',
  },
  GoodConduct: {
    label: 'Certificate of good conduct',
    hint: 'From the DCI, issued in the last 12 months. We need it to keep learners safe.',
  },
  Other: {
    label: 'Other supporting document',
    hint: 'Anything else that supports your application, e.g. a reference letter.',
  },
};

export const DOCUMENT_STATUS: Record<DocumentStatus, { label: string; tone: Tone }> = {
  Pending: { label: 'Waiting for review', tone: 'neutral' },
  Accepted: { label: 'Accepted', tone: 'success' },
  Rejected: { label: 'Not accepted', tone: 'danger' },
};

export const APPLICATION_PATH = '/api/v1/me/teacher-application';

export function useMyApplication() {
  const api = useApi();
  return api.query.useQuery('get', '/api/v1/me/teacher-application');
}

/** Puts a save's answer (the whole application) in the cache, so the next step sees it at once. */
export function useStoreApplication() {
  const api = useApi();
  const queryClient = useQueryClient();
  return (application: TeacherApplication) =>
    queryClient.setQueryData(
      api.query.queryOptions('get', '/api/v1/me/teacher-application').queryKey,
      application
    );
}

/** One state = one tone + plain words + what happens next (brand §3.3). */
export const STATUS: Record<ApplicationStatus, { label: string; tone: Tone; next: string }> = {
  Draft: {
    label: 'Draft',
    tone: 'neutral',
    next: 'Fill in each step. Nothing is sent to our reviewers until you submit.',
  },
  Submitted: {
    label: 'Submitted',
    tone: 'info',
    next: 'A reviewer will pick up your application soon. We will email you at each step.',
  },
  UnderReview: {
    label: 'Under review',
    tone: 'info',
    next: 'A reviewer is checking your details and documents.',
  },
  InterviewScheduled: {
    label: 'Interview scheduled',
    tone: 'gold',
    next: 'We have invited you to a short interview. Check your email for the time and link.',
  },
  ChangesRequested: {
    label: 'Changes requested',
    tone: 'warning',
    next: 'Our reviewer asked for some changes. Make them, then submit again.',
  },
  Approved: {
    label: 'Approved',
    tone: 'success',
    next: 'Congratulations! Complete your onboarding to start teaching.',
  },
  Rejected: {
    label: 'Not approved',
    tone: 'danger',
    next: 'This application was not approved. The reason is below.',
  },
};

/** The application steps the applicant fills in, in order, with where each one is edited. */
export const STEPS = [
  { key: 'details', label: 'Your details', href: '/teach/application/details' },
  { key: 'subjects', label: 'What you teach', href: '/teach/application/subjects' },
  { key: 'documents', label: 'Your documents', href: '/teach/application/documents' },
  { key: 'submit', label: 'Review and submit', href: '/teach/application/submit' },
] as const;

export type StepKey = (typeof STEPS)[number]['key'];

export function isStepDone(application: TeacherApplication, step: StepKey): boolean {
  switch (step) {
    case 'details':
      return application.details !== null;
    case 'subjects':
      return application.competences.length > 0;
    case 'documents':
      return (
        application.requiredDocuments.length > 0 &&
        application.requiredDocuments.every((r) => r.provided)
      );
    case 'submit':
      return !application.isEditable;
  }
}

/** The first step still to do, or null when all are done. */
export function nextStep(application: TeacherApplication) {
  return STEPS.find((s) => !isStepDone(application, s.key)) ?? null;
}
