import type { OrganisationContact } from '@/lib/server-api';

/** schema.org facts about Phronesis for search engines: the school, and the website's name. */
export function organisationData(origin: string, contact: OrganisationContact | null) {
  const id = `${origin}/#organisation`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'EducationalOrganization',
        '@id': id,
        name: 'Phronesis Homeschool',
        url: `${origin}/`,
        logo: `${origin}/brand/web/emblem-512.webp`,
        slogan: 'Inspiring greatness, changing lives',
        description:
          'An online homeschool for Kenyan learners in Grades 7 to 12, following the Competency Based Curriculum.',
        areaServed: { '@type': 'Country', name: 'Kenya' },
        ...(contact?.email ? { email: contact.email } : {}),
        ...(contact?.phone ? { telephone: contact.phone } : {}),
        ...(contact?.address ? { address: contact.address } : {}),
      },
      {
        '@type': 'WebSite',
        name: 'Phronesis Homeschool',
        url: `${origin}/`,
        inLanguage: 'en-KE',
        publisher: { '@id': id },
      },
    ],
  };
}

/** The way to a page from the site's main pages, as search results show it. */
export function breadcrumbData(origin: string, steps: readonly { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((step, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: step.name,
      item: `${origin}${step.path}`,
    })),
  };
}
