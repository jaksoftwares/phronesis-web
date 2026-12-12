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

/**
 * The site's own public origin, for absolute addresses that leave the page: the sitemap, canonical
 * links and structured data that search engines read.
 */
export function siteOrigin(): string {
  const origin =
    process.env.SITE_ORIGIN ??
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  if (!origin) {
    throw new Error(
      'SITE_ORIGIN is not set. It must be the site origin, e.g. https://phronesishomeschool.com'
    );
  }
  return origin.replace(/\/+$/, '');
}
