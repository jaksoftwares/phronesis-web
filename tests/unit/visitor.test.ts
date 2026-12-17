import { afterEach, describe, expect, it, vi } from 'vitest';
import { internalApiOrigin, visitorHeaders } from '@/lib/visitor';

afterEach(() => vi.unstubAllEnvs());

describe('calls the web server makes for a visitor', () => {
  it('passes on the address the proxy recorded, never one the visitor claims', () => {
    expect(visitorHeaders(new Headers({ 'x-forwarded-for': '41.90.1.2' }))).toEqual({
      'X-Forwarded-For': '41.90.1.2',
    });
    expect(visitorHeaders(new Headers({ 'x-forwarded-for': '10.0.0.1, 2c0f:fe38::1' }))).toEqual({
      'X-Forwarded-For': '2c0f:fe38::1',
    });
    expect(visitorHeaders(new Headers({ 'x-forwarded-for': 'not an address' }))).toEqual({});
    expect(visitorHeaders(new Headers())).toEqual({});
  });

  it('uses the private address when there is one', () => {
    expect(internalApiOrigin('https://api.example.com')).toBe('https://api.example.com');
    vi.stubEnv('API_INTERNAL_ORIGIN', 'http://prod-api:8080/');
    expect(internalApiOrigin('https://api.example.com')).toBe('http://prod-api:8080');
  });
});
