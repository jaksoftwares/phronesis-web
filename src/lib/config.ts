import 'server-only';

/**
 * Runtime configuration, read on the server at request time (not inlined at build), so one image
 * serves staging and production. Values reach client code only through props.
 */
export function apiOrigin(): string {
  const origin =
    process.env.API_ORIGIN ??
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5145');
  if (!origin) {
    throw new Error(
      'API_ORIGIN is not set. It must be the API origin, e.g. https://api.phronesishomeschool.com'
    );
  }
  return origin.replace(/\/+$/, '');
}
