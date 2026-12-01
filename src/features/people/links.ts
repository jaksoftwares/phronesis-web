import type { components } from '@/lib/api/schema';

export type Relationship = NonNullable<components['schemas']['Relationship']>;
export type LinkedLearner = components['schemas']['LinkedLearnerItem'];
export type LinkedGuardian = components['schemas']['LinkedGuardianItem'];

export const RELATIONSHIPS: readonly { value: Relationship; label: string }[] = [
  { value: 'Mother', label: 'Mother' },
  { value: 'Father', label: 'Father' },
  { value: 'Guardian', label: 'Legal guardian' },
  { value: 'Grandparent', label: 'Grandparent' },
  { value: 'OtherRelative', label: 'Other relative' },
];

export function relationshipLabel(value: Relationship | null | undefined): string {
  return RELATIONSHIPS.find((r) => r.value === value)?.label ?? 'Parent or guardian';
}

/**
 * The consent a guardian gives, version 1. The API records the version with each link
 * (GuardianLink.CurrentConsentVersion): change both together.
 */
export const CONSENT_STATEMENT =
  "I am this learner's parent or legal guardian. I consent to them learning with Phronesis Homeschool, and to Phronesis using their personal data as described in the privacy notice.";
