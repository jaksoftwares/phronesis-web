import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('a fresh deployment', () => {
  test('opens on the home page and links only to pages that exist', async ({ page, request }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Inspiring greatness, changing lives'
    );
    await expect(page.getByText(/coming soon|under construction|lorem ipsum/i)).toHaveCount(0);
    const paths = await page
      .locator('a[href^="/"]')
      .evaluateAll((links) => [...new Set(links.map((a) => a.getAttribute('href')!))]);
    expect(paths).toContain('/about');
    for (const path of paths) expect((await request.get(path)).status(), path).toBe(200);
  });

  test('serves the branded 404 page, with no hint of unreleased work', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      // The document's own 404 status is logged by the browser; anything else is a real failure.
      const fromDocument = message.location().url === page.url();
      if (message.type() === 'error' && !fromDocument) errors.push(message.text());
    });
    const failedAssets: string[] = [];
    page.on('response', (r) => {
      if (r.status() >= 400 && r.request().resourceType() !== 'document')
        failedAssets.push(`${r.status()} ${r.url()}`);
    });

    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle('Page not found | Phronesis Homeschool');
    await expect(
      page.getByRole('heading', { level: 1, name: 'This page could not be found' })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Phronesis Homeschool home' })).toBeVisible();
    await expect(page.getByText(/coming soon|under construction|lorem ipsum/i)).toHaveCount(0);
    expect(errors).toEqual([]);
    expect(failedAssets).toEqual([]);
  });

  test('keeps unreleased teacher applications out of sight', async ({ page }) => {
    for (const path of [
      '/apply-to-teach',
      '/teach',
      '/teach/application/details',
      '/staff/teacher-applications',
      '/learn/subjects',
      '/teach/resources',
      '/learn/library',
      '/subjects',
      '/live-classes',
      '/pricing',
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });

  test('meets WCAG 2.2 AA, including colour contrast', async ({ page }) => {
    for (const path of ['/', '/about', '/faq', '/learn']) {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(results.violations.map((v) => `${path} ${v.id}: ${v.help}`)).toEqual([]);
    }
  });

  test('sends a strict, per-request CSP and security headers', async ({ request }) => {
    const first = await request.get('/staff');
    const second = await request.get('/staff');
    const csp = first.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("script-src 'self' 'nonce-");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    // Only same-origin and in-memory documents, and the video service's player (D-028), may be framed.
    expect(csp).toContain("frame-src 'self' blob: https://iframe.mediadelivery.net");
    expect(csp).toContain('https://video.bunnycdn.com');
    expect(csp).toContain('connect-src');
    expect(csp).not.toEqual(second.headers()['content-security-policy']);
    expect(first.headers()['x-content-type-options']).toBe('nosniff');
    expect(first.headers()['x-powered-by']).toBeUndefined();
  });

  test('hides sign-up and legal pages until they are released and published', async ({ page }) => {
    for (const path of ['/register', '/legal/terms', '/legal/refunds', '/legal/unknown']) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
      await expect(
        page.getByRole('heading', { level: 1, name: 'This page could not be found' })
      ).toBeVisible();
    }
  });

  test('has no horizontal scroll at the minimum supported width', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
