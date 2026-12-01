import { LegalPage, legalMetadata, requestedVersion } from '@/features/legal/legal-page';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props) {
  return legalMetadata('teacher-agreement', requestedVersion((await searchParams).version));
}

export default async function TeacherAgreementPage({ searchParams }: Props) {
  return (
    <LegalPage slug="teacher-agreement" version={requestedVersion((await searchParams).version)} />
  );
}
