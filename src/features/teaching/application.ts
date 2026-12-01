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
] as const;

export type StepKey = (typeof STEPS)[number]['key'];

export function isStepDone(application: TeacherApplication, step: StepKey): boolean {
  if (step === 'details') return application.details !== null;
  return application.competences.length > 0;
}

/** The first step still to do, or null when all are done. */
export function nextStep(application: TeacherApplication) {
  return STEPS.find((s) => !isStepDone(application, s.key)) ?? null;
}
