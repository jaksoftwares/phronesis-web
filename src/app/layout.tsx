import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { apiOrigin } from '@/lib/config';
import { fontVariables } from './fonts';
import { Providers } from './providers';
import './globals.css';

// Only finished screens are routed (implementation plan §3.5). Unreleased modules have no routes
// and no navigation; the API's feature flags decide what appears.

export const metadata: Metadata = {
  title: {
    template: '%s | Phronesis Homeschool',
    default: 'Phronesis Homeschool',
  },
  description:
    'Phronesis Homeschool: structured CBC learning, verified teachers and live classes for learners in Grades 7–12 across Kenya.',
  applicationName: 'Phronesis Homeschool',
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // eslint-disable-next-line no-restricted-syntax -- browser chrome colour must be a literal (brand crimson)
  themeColor: '#C01B22',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading request headers makes rendering dynamic, which the per-request CSP nonce (src/proxy.ts) requires.
  await headers();
  return (
    <html lang="en-KE" className={fontVariables} suppressHydrationWarning>
      <body>
        <Providers apiOrigin={apiOrigin()}>{children}</Providers>
      </body>
    </html>
  );
}
