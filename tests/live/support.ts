import { createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, request, type APIRequestContext } from '@playwright/test';

/** Shared by the live journeys (phase exit checks). Prerequisites are in tests/live/README.md. */
export const API = process.env.LIVE_API_URL ?? 'http://localhost:5145';
export const MAIL = process.env.LIVE_MAILPIT_URL ?? 'http://localhost:8040';
export const WEB = process.env.LIVE_WEB_URL ?? 'http://localhost:3318';
export const OWNER_EMAIL = process.env.LIVE_OWNER_EMAIL ?? '';
export const OWNER_PASSWORD = process.env.LIVE_OWNER_PASSWORD ?? '';

export function fromBase32(value: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let buffer = 0;
  let bits = 0;
  const out: number[] = [];
  for (const c of value.replace(/\s/g, '').toUpperCase()) {
    buffer = (buffer << 5) | alphabet.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 code for the current 30-second step. */
export function totp(secret: Buffer): string {
  const counter = Buffer.alloc(8);
  counter.writeBigInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', secret).update(counter).digest();
  const o = h[h.length - 1]! & 15;
  const n = ((h[o]! & 127) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(n % 1_000_000).padStart(6, '0');
}

/** The first link in the newest email to `to` with `subject`, waiting for it to arrive. */
export async function linkFromEmail(to: string, subject: string): Promise<string> {
  const query = encodeURIComponent(`to:${to} subject:"${subject}"`);
  for (let i = 0; i < 30; i++) {
    const found = (await (await fetch(`${MAIL}/api/v1/search?query=${query}`)).json()) as {
      messages?: { ID: string }[];
    };
    const id = found.messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetch(`${MAIL}/api/v1/message/${id}`)).json()) as {
        HTML: string;
      };
      const href = /href="([^"]+)"/.exec(message.HTML)?.[1];
      if (href) return href.replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`No email "${subject}" reached ${to}.`);
}

/** The Super Admin's API session, for setting up what the journeys need. */
export async function ownerApi(): Promise<APIRequestContext> {
  const anonymous = await request.newContext({ baseURL: API });
  const attempt = () =>
    anonymous.post('/api/v1/auth/sign-in', {
      data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
    });
  let signIn = await attempt();
  if (signIn.status() === 429) {
    // A run straight after another can meet the per-minute sign-in limit; wait it out once.
    await new Promise((r) => setTimeout(r, 61_000));
    signIn = await attempt();
  }
  expect(signIn.status(), 'the owner signs in with a password').toBe(202);
  const challenge = (await signIn.json()) as { challengeToken: string; purpose: string };

  let token: string;
  if (challenge.purpose === 'Enrol') {
    // First run against a fresh owner: set two-step up and keep the key for later runs.
    const setup = (await (
      await anonymous.post('/api/v1/auth/mfa/setup', {
        data: { challengeToken: challenge.challengeToken },
      })
    ).json()) as { secret: string };
    mkdirSync('.live', { recursive: true });
    writeFileSync('.live/owner-totp.txt', setup.secret);
    const confirmed = await anonymous.post('/api/v1/auth/mfa/setup/confirm', {
      data: { challengeToken: challenge.challengeToken, code: totp(fromBase32(setup.secret)) },
    });
    expect(confirmed.status()).toBe(200);
    token = ((await confirmed.json()) as { accessToken: string }).accessToken;
  } else {
    const secret = process.env.LIVE_OWNER_TOTP_SECRET;
    expect(secret, "set LIVE_OWNER_TOTP_SECRET to the owner's authenticator key").toBeTruthy();
    const verify = () =>
      anonymous.post('/api/v1/auth/mfa/verify', {
        data: { challengeToken: challenge.challengeToken, code: totp(fromBase32(secret!)) },
      });
    let verified = await verify();
    if (verified.status() === 400) {
      // A code works once: a journey straight after another waits for the next one.
      await new Promise((r) => setTimeout(r, 31_000));
      verified = await verify();
    }
    expect(verified.status()).toBe(200);
    token = ((await verified.json()) as { accessToken: string }).accessToken;
  }

  await anonymous.dispose();
  return request.newContext({
    baseURL: API,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
}
