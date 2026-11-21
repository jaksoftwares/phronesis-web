import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/app-shell';
import { AgreementsCard } from '@/features/identity/agreements-card';

export const metadata: Metadata = {
  title: 'Agreements',
  robots: { index: false },
};

export default function AgreementsPage() {
  return (
    <>
      <PageHeader
        title="Agreements"
        description="The terms of use and privacy notice you have accepted."
      />
      <AgreementsCard />
    </>
  );
}
