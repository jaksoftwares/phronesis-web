/**
 * Calls the web server makes to the API while rendering a page. They carry the visitor's own address, so the
 * API's per-address limits apply to each visitor; without it every visitor would share the web server's one
 * allowance, and a single person could use it up for everybody.
 */

/** Where the web server reaches the API: inside the server's private network if set, else the public address. */
export function internalApiOrigin(publicOrigin: string): string {
  return (process.env.API_INTERNAL_ORIGIN || publicOrigin).replace(/\/+$/, '');
}

/**
 * The visitor's address, as the reverse proxy recorded it. The last entry is the one the proxy added;
 * anything before it came from the visitor and can't be believed.
 */
export function visitorHeaders(incoming: Headers): Record<string, string> {
  const address = incoming.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return address && /^[0-9a-fA-F.:]{3,45}$/.test(address) ? { 'X-Forwarded-For': address } : {};
}
