import { Cinzel, EB_Garamond, JetBrains_Mono, Source_Sans_3 } from 'next/font/google';

// Self-hosted at build time by next/font: no request to Google at runtime (privacy, speed on 4G).
// Brand §4: Cinzel for the wordmark and eyebrows (uppercase only), EB Garamond for headings,
// Source Sans 3 for all interface and body text, JetBrains Mono for codes and references.

export const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-cinzel',
  display: 'swap',
});

export const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-eb-garamond',
  display: 'swap',
});

export const sourceSans = Source_Sans_3({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-source-sans',
  display: 'swap',
});

export const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains',
  display: 'swap',
  preload: false,
});

export const fontVariables = [cinzel, ebGaramond, sourceSans, jetbrainsMono]
  .map((f) => f.variable)
  .join(' ');
