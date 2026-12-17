import { NextResponse, type NextRequest } from 'next/server';
import { isReleasedBy, type FeatureGate } from '@/lib/feature-gate';
import { internalApiOrigin, visitorHeaders } from '@/lib/visitor';

/**
 * Runs before every page request. It sets a strict, nonce-based Content Security Policy and the other
 * security headers (target architecture §4.4). Authentication redirects are optimistic only and arrive with
 * identity (Phase 2); the API remains the authority for every permission check.
 */
/**
 * Pages that belong to a releasable module. Until the module is released they answer with the real
 * 404 page and status. Checked here, before rendering starts: a check inside a nested layout comes after
 * the response has begun streaming, so it could only show the 404 page with a 200 status.
 */
const MODULE_ROUTES: readonly (readonly [prefix: string, features: FeatureGate])[] = [
  ['/apply-to-teach', 'teacher-applications'],
  // More specific prefixes first: the first match decides.
  ['/teach/resources', 'contributions'],
  ['/teach/questions', ['contributions', 'assessments']],
  ['/teach/assessments', ['contributions', 'assessments']],
  ['/teach/learners', 'learning'],
  ['/teach/work', 'learning'],
  ['/teach/classes', 'classes'],
  ['/teach/earnings', 'classes'],
  ['/teach', 'teacher-applications'],
  ['/staff/teacher-applications', 'teacher-applications'],
  ['/staff/questions', 'assessments'],
  ['/staff/assessments', 'assessments'],
  ['/staff/grading', 'assessments'],
  ['/staff/learners', 'learning'],
  ['/staff/classes', 'classes'],
  ['/staff/earnings', 'classes'],
  ['/family/learners', 'learning'],
  ['/family/classes', 'classes'],
  ['/learn/classes', 'classes'],
  ['/learn/subjects', 'subjects'],
  ['/learn/library', 'library'],
  ['/learn/attempts', 'assessments'],
  ['/learn/progress', 'learning'],
  ['/plans', 'plans'],
  // Store buyers pay their invoices here too.
  ['/account/orders', { anyOf: ['plans', 'exam-store'] }],
  ['/account/cart', 'exam-store'],
  ['/account/purchases', 'exam-store'],
  ['/account/marking-schemes', 'exam-store'],
  ['/account/subscriptions', 'plans'],
  ['/account/notifications', 'messaging'],
  ['/announcements', 'messaging'],
  ['/staff/announcements', 'messaging'],
  ['/support', 'support'],
  ['/staff/support', 'support'],
  ['/exams', 'exam-store'],
  ['/subjects', 'subjects'],
  ['/live-classes', 'classes'],
  ['/pricing', 'plans'],
  ['/staff/store', 'exam-store'],
  // The learner's home: /learn itself (anything more specific matched above).
  ['/learn', 'learning'],
];

/** Bunny Stream (D-028): its player, framed for playback, and its upload endpoint. */
const BUNNY_PLAYER = 'https://iframe.mediadelivery.net';
const BUNNY_UPLOADS = 'https://video.bunnycdn.com';

function moduleOf(pathname: string): FeatureGate | null {
  const match = MODULE_ROUTES.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return match ? match[1] : null;
}

/** Released modules, read fresh from the API; unreleased (or unknown, if the API is down) means hidden. */
async function isReleased(
  api: string,
  features: FeatureGate,
  visitor: Record<string, string>
): Promise<boolean> {
  try {
    const response = await fetch(`${api}/api/v1/features`, {
      cache: 'no-store',
      headers: { Accept: 'application/json', ...visitor },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return false;
    const released = (await response.json()) as string[];
    return isReleasedBy(features, (f) => released.includes(f));
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const api = (process.env.API_ORIGIN ?? 'http://localhost:5145').replace(/\/+$/, '');

  const csp = [
    "default-src 'self'",
    // Next.js applies the nonce to its own scripts; 'strict-dynamic' lets them load their chunks.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Component libraries position popovers with inline style attributes, so styles allow 'unsafe-inline'.
    // Style injection is far lower risk than script injection, which stays nonce-only.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    // Reviewers view private documents fetched with their token as in-memory blob: URLs (Staff Console).
    // Lesson videos play in Bunny Stream's player, through links the API signs (D-028).
    `frame-src 'self' blob: ${BUNNY_PLAYER}`,
    "font-src 'self'",
    // Authors' browsers upload videos straight to Bunny Stream (resumable uploads, signed per video).
    `connect-src 'self' ${api} ${BUNNY_UPLOADS}${isDev ? ' ws:' : ''}`,
    // Nothing here starts web workers; naming it stops it falling back to the script rules.
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const features = moduleOf(request.nextUrl.pathname);
  const hidden =
    features !== null &&
    !(await isReleased(internalApiOrigin(api), features, visitorHeaders(request.headers)));
  // A path that doesn't exist, so Next.js renders the branded 404 page with a 404 status.
  const response = hidden
    ? NextResponse.rewrite(new URL('/_unreleased', request.url), {
        request: { headers: requestHeaders },
      })
    : NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=()'
  );
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|brand/|icon.png|apple-icon.png|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
