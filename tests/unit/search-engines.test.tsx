import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { JsonLd } from '@/features/website/json-ld';
import { pageMetadata } from '@/features/website/page-metadata';
import { breadcrumbData, organisationData } from '@/features/website/structured-data';
import { fakeApi, json } from './fake-api';

vi.mock('server-only', () => ({}));

beforeEach(() => {
  vi.stubEnv('SITE_ORIGIN', 'https://phronesis.test/');
  vi.stubEnv('API_ORIGIN', 'https://api.phronesis.test');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('what search engines and shared links show', () => {
  it('gives a page one address, and a picture to share', () => {
    const metadata = pageMetadata({ title: 'About', description: 'Who we are.', path: '/about' });
    expect(metadata.alternates?.canonical).toBe('https://phronesis.test/about');
    expect(metadata.openGraph).toMatchObject({
      title: 'About',
      url: 'https://phronesis.test/about',
      siteName: 'Phronesis Homeschool',
      images: [{ url: 'https://phronesis.test/brand/web/share.png', width: 1200, height: 630 }],
    });
  });

  it('describes the school with only the contact details that are published', () => {
    const contact = { name: 'Phronesis', email: 'hello@example.org', phone: null, address: null };
    const [school] = organisationData('https://phronesis.test', contact as never)['@graph'];
    expect(school).toMatchObject({
      '@type': 'EducationalOrganization',
      url: 'https://phronesis.test/',
      email: 'hello@example.org',
    });
    expect(school).not.toHaveProperty('telephone');
    expect(school).not.toHaveProperty('address');
  });

  it('writes structured data that cannot break out of its tag', () => {
    const data = breadcrumbData('https://phronesis.test', [
      { name: '</script><b>', path: '/exams' },
    ]);
    const { container } = render(<JsonLd data={data} />);
    const script = container.querySelector('script[type="application/ld+json"]')!;
    expect(script.innerHTML).not.toContain('</script>');
    expect(JSON.parse(script.textContent!)).toEqual(data);
  });

  it('points search engines to the sitemap', () => {
    expect(robots()).toMatchObject({ sitemap: 'https://phronesis.test/sitemap.xml' });
  });

  it('lists open pages, published policies, and only subjects that have topics', async () => {
    const outline = (strands: object[]) => () => json(200, { isOffered: true, strands });
    fakeApi({
      '/api/v1/features': () => json(200, ['subjects']),
      '/api/v1/organisation': () => json(200, { name: 'P', email: null, phone: null, address: '' }),
      '/api/v1/legal': () => json(200, [{ kind: 'Cookies' }, { kind: 'TeacherAgreement' }]),
      '/api/v1/reference': () =>
        json(200, {
          counties: [],
          levels: [],
          grades: [
            {
              number: 7,
              name: 'Grade 7',
              level: 'junior',
              subjects: [
                { code: 'mathematics', name: 'Mathematics' },
                { code: 'music', name: 'Music' },
              ],
            },
          ],
        }),
      '/api/v1/curriculum/grades/7/subjects/mathematics': outline([{ isArchived: false }]),
      '/api/v1/curriculum/grades/7/subjects/music': outline([{ isArchived: true }]),
    });
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(paths).toEqual([
      '/',
      '/subjects',
      '/about',
      '/faq',
      '/subjects/7/mathematics',
      '/legal/cookies',
    ]);
  });
});
