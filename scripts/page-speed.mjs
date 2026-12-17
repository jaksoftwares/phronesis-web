#!/usr/bin/env node
// Checks every public page against the performance budgets (target architecture §4: JavaScript under
// 170 KB compressed per page, largest content painted within 2.5 s on 4G). Run after `npm run build`:
//   node scripts/page-speed.mjs            both budgets (needs Playwright's Chromium)
//   node scripts/page-speed.mjs --weight   JavaScript only, no browser
// Starts the production build against a stand-in API with every module released, on ports 3978 and 5978.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';

const JS_BUDGET_KB = 170;
const LCP_BUDGET_MS = 2500;
// Lighthouse's mobile profile: a slow 4G connection and a mid-range phone.
const NETWORK = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
const CPU_SLOWDOWN = 4;

const SITE = 'http://localhost:3978';
const API = 'http://localhost:5978';
const at = '2026-12-01T00:00:00Z';

const product = {
  id: 'p1',
  slug: 'grade-9-mathematics-mock',
  title: 'Grade 9 Mathematics Mock',
  kind: 'Single',
  price: 150,
  priceNow: 120,
  currency: 'KES',
  saleOn: false,
  saleEndsAt: null,
  isNew: true,
  grades: [9],
  subjects: [{ code: 'mathematics', name: 'Mathematics' }],
  examKinds: ['Mock'],
  years: [2024],
  terms: [2],
  paperCount: 1,
  updatedAt: at,
};
const subject = { code: 'mathematics', name: 'Mathematics' };
const answers = {
  '/features': [
    'registration',
    'exam-store',
    'teacher-applications',
    'support',
    'classes',
    'library',
    'subjects',
    'plans',
    'assessments',
    'learning',
  ],
  '/organisation': {
    name: 'Phronesis Homeschool',
    email: 'hello@example.org',
    phone: null,
    address: 'Kenya',
  },
  '/legal': ['Terms', 'Privacy', 'Refunds', 'Safeguarding', 'ExamLicence', 'Cookies'].map(
    (kind) => ({ kind, version: 1, title: kind, changeSummary: null, publishedAt: at })
  ),
  '/legal/terms': {
    kind: 'Terms',
    version: 1,
    title: 'Terms of use',
    body: '## 1. Using Phronesis\n\nText of the terms. '.repeat(40),
    changeSummary: null,
    publishedAt: at,
  },
  '/maintenance': { active: false, message: null, expectedEnd: null },
  '/reference': {
    counties: [],
    levels: [{ code: 'junior', name: 'Junior School' }],
    grades: [{ number: 9, name: 'Grade 9', level: 'junior', subjects: [subject] }],
  },
  '/curriculum/grades/9/subjects/mathematics': {
    offeringId: 'o1',
    grade: 9,
    gradeName: 'Grade 9',
    subjectCode: 'mathematics',
    subjectName: 'Mathematics',
    isOffered: true,
    source: null,
    strands: [{ id: 's1', number: '1.0', name: 'Numbers', isArchived: false, subStrands: [] }],
  },
  '/library/search': { items: [] },
  '/plans': [
    {
      id: 'p',
      code: 'month',
      audience: 'Learner',
      name: 'Monthly',
      description: null,
      price: 1500,
      currency: 'KES',
      duration: 'P1M',
      entitlements: [{ key: 'class.group_access', quantity: null, grades: null }],
    },
  ],
  '/store/products': {
    data: [product],
    meta: { pagination: { page: 1, size: 24, totalItems: 1, totalPages: 1 } },
  },
  '/store/facets': {
    grades: [],
    subjects: [],
    counties: [],
    examKinds: [],
    years: [],
    terms: [],
    kinds: [],
  },
  [`/store/products/${product.slug}`]: {
    product,
    description: null,
    previewPages: 2,
    markingSchemesIncluded: false,
    markingSchemePrice: null,
    papers: [
      { id: 'r1', reference: 'R1', title: 'Paper 1', pages: 8, hasMarkingScheme: true, exam: null },
    ],
  },
};

const PAGES = [
  '/',
  '/about',
  '/how-it-works',
  '/subjects',
  '/subjects/9/mathematics',
  '/live-classes',
  '/pricing',
  '/faq',
  '/contact',
  '/apply-to-teach',
  '/exams',
  `/exams/${product.slug}`,
  '/legal/terms',
];

const api = createServer((request, response) => {
  const answer = answers[request.url.replace('/api/v1', '').split('?')[0]];
  response.writeHead(answer ? 200 : 404, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': SITE,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'content-type, x-correlation-id, authorization',
  });
  response.end(JSON.stringify(answer ?? { status: 404, title: 'Not found' }));
}).listen(5978);

const web = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3978'], {
  env: { ...process.env, API_ORIGIN: API, SITE_ORIGIN: SITE },
  stdio: 'ignore',
});

async function ready() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${SITE}/icon.png`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error('The site did not start. Run `npm run build` first.');
}

const sizes = new Map();
async function compressed(path) {
  if (!sizes.has(path)) {
    const body = await (await fetch(new URL(path, SITE))).arrayBuffer();
    sizes.set(path, gzipSync(Buffer.from(body)).length);
  }
  return sizes.get(path);
}

/** Compressed JavaScript a modern browser loads with the page (the polyfills marked noModule are skipped). */
async function scriptKb(path) {
  const response = await fetch(SITE + path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  const html = await response.text();
  const files = new Set(
    [...html.matchAll(/<script\b[^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => !/\bnomodule\b/i.test(tag))
      .map((tag) => /\bsrc="([^"]+)"/.exec(tag)?.[1])
      .filter(Boolean)
  );
  let total = 0;
  for (const file of files) {
    const size = await compressed(file);
    if (process.argv.includes('--files')) console.log(`    ${(size / 1024).toFixed(1)} KB ${file}`);
    total += size;
  }
  return total / 1024;
}

async function largestPaintMs(browser, path) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
  });
  const page = await context.newPage();
  const devtools = await context.newCDPSession(page);
  await devtools.send('Network.enable');
  await devtools.send('Network.emulateNetworkConditions', NETWORK);
  await devtools.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
  await page.goto(SITE + path, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const ms = await page.evaluate(
    () =>
      new Promise((done) => {
        new PerformanceObserver((list) => done(list.getEntries().at(-1)?.startTime ?? 0)).observe({
          type: 'largest-contentful-paint',
          buffered: true,
        });
      })
  );
  await context.close();
  return ms;
}

let failed = false;
try {
  await ready();
  const browser = process.argv.includes('--weight')
    ? null
    : await (await import('@playwright/test')).chromium.launch();
  for (const path of PAGES) {
    const kb = await scriptKb(path);
    const ms = browser ? await largestPaintMs(browser, path) : null;
    const ok = kb <= JS_BUDGET_KB && (ms ?? 0) <= LCP_BUDGET_MS;
    failed ||= !ok;
    console.log(
      `${ok ? 'ok  ' : 'OVER'} ${path}: ${kb.toFixed(0)} KB of JavaScript` +
        (ms === null ? '' : `, largest content after ${(ms / 1000).toFixed(2)} s`)
    );
  }
  await browser?.close();
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  web.kill();
  api.close();
  api.closeAllConnections();
}
process.exit(failed ? 1 : 0);
