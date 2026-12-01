'use client';

import { useApi } from '@/lib/api/provider';
import type { components } from '@/lib/api/schema';

export type ReferenceData = components['schemas']['ReferenceDataResponse'];
export type LearnerProfile = components['schemas']['LearnerProfileResponse'];
export type GuardianProfile = components['schemas']['GuardianProfileResponse'];

/** Counties, grades and subjects. Fixed lists, so fetched once per visit. */
export function useReferenceData() {
  const api = useApi();
  return api.query.useQuery('get', '/api/v1/reference', undefined, { staleTime: Infinity });
}

export function countyName(data: ReferenceData | undefined, code: number | string): string {
  return data?.counties.find((c) => Number(c.code) === Number(code))?.name ?? '';
}

export function subjectName(data: ReferenceData | undefined, code: string): string {
  for (const grade of data?.grades ?? []) {
    const subject = grade.subjects.find((s) => s.code === code);
    if (subject) return subject.name;
  }
  return code;
}
