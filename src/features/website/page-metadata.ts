import 'server-only';
import type { Metadata } from 'next';
import { siteOrigin } from '@/lib/config';

const SITE_NAME = 'Phronesis Homeschool';

/** The picture shown when a page is shared in WhatsApp and elsewhere (scripts/brand-assets.mjs). */
export const SHARE_IMAGE = {
  path: '/brand/web/share.png',
  width: 1200,
  height: 630,
  alt: 'Phronesis Homeschool: online learning for Grades 7 to 12 in Kenya',
} as const;

/**
 * What search engines and shared links show for a public page: its title, description, one address,
 * and the share picture. `path` is the page's address on this site.
 */
export function pageMetadata({
  title,
  description,
  path,
  standalone = false,
}: {
  title: string;
  description: string;
  path: string;
  /** The title already names Phronesis, so the site's name isn't added to it. */
  standalone?: boolean;
}): Metadata {
  const origin = siteOrigin();
  const url = `${origin}${path}`;
  return {
    title: standalone ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: 'en_KE',
      type: 'website',
      images: [
        {
          url: `${origin}${SHARE_IMAGE.path}`,
          width: SHARE_IMAGE.width,
          height: SHARE_IMAGE.height,
          alt: SHARE_IMAGE.alt,
        },
      ],
    },
    twitter: { card: 'summary_large_image' },
  };
}
