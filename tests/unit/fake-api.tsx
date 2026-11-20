import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { ApiProvider } from '@/lib/api/provider';
import { SessionRoot } from '@/lib/session/session-provider';

/** Test helpers: a fake API answering by path, and the app's providers around a component. */

export const ORIGIN = 'https://api.phronesis.test';

type Handler = (request: { method: string; body: unknown }) => Response;

export function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' },
  });
}

export function problem(
  status: number,
  code: string,
  title: string,
  errors?: Record<string, string[]>
): Response {
  return json(status, { status, code, title, errors });
}

/** Routes fetch calls by path and records what was sent. Call `vi.unstubAllGlobals()` after each test. */
export function fakeApi(routes: Record<string, Handler>) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      const path = new URL(request.url).pathname;
      const text = await request.clone().text();
      const body = text ? (JSON.parse(text) as unknown) : undefined;
      calls.push({ path, method: request.method, body });
      const route = routes[path];
      return route ? route({ method: request.method, body }) : json(404);
    })
  );
  return calls;
}

export function withApi(ui: ReactNode) {
  return render(
    <ApiProvider apiOrigin={ORIGIN}>
      <SessionRoot>{ui}</SessionRoot>
    </ApiProvider>
  );
}
