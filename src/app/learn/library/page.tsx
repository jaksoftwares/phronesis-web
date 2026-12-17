import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/display';
import { Library } from '@/features/learning/library';

export const metadata: Metadata = { title: 'Library', robots: { index: false } };

export default function LibraryPage() {
  return (
    // The search lives in the address (useSearchParams), which needs a Suspense boundary.
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Library />
    </Suspense>
  );
}
