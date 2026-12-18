/**
 * Host gate for the temporary opening soon page.
 *
 * CME_OPENING_SOON is a Worker variable (apps/web/wrangler.jsonc). While it is
 * "true", christianmusiceurope.com and www.christianmusiceurope.com serve the
 * holding page. Every other host, including the workers.dev preview, serves
 * the full site. Any other value, including unset, serves the full site on
 * every host.
 */

export const OPENING_SOON_HOSTS = new Set([
  'christianmusiceurope.com',
  'www.christianmusiceurope.com',
]);

const PASS_THROUGH_EXTENSION =
  /\.(?:avif|css|gif|ico|jpeg|jpg|js|json|map|mjs|png|svg|ttf|txt|webmanifest|webp|woff2?|xml)$/i;

/** Hostname only, lower case, without a port or a trailing dot. */
export function hostnameFromHostHeader(hostHeader: string | null | undefined): string {
  if (!hostHeader) return '';
  let host = hostHeader.trim().toLowerCase();
  if (!host) return '';
  if (host.startsWith('[')) {
    const end = host.indexOf(']');
    host = end === -1 ? host : host.slice(1, end);
  } else {
    host = host.split(':')[0] ?? '';
  }
  if (host.endsWith('.')) host = host.slice(0, -1);
  return host;
}

export function requestHostname(urlHostname: string, hostHeader: string | null | undefined): string {
  return hostnameFromHostHeader(hostHeader) || hostnameFromHostHeader(urlHostname);
}

/** The switch is on only for the exact string "true", ignoring case and surrounding space. */
export function openingSoonEnabled(value: string | null | undefined): boolean {
  return (value ?? '').trim().toLowerCase() === 'true';
}

export function shouldServeOpeningSoon(
  hostHeader: string | null | undefined,
  flag: string | null | undefined,
): boolean {
  return openingSoonEnabled(flag) && OPENING_SOON_HOSTS.has(hostnameFromHostHeader(hostHeader));
}

/**
 * Static files the holding page (and browsers) still need: images, fonts,
 * favicon, robots.txt. HTML documents are not passed through, so a request
 * for /artists/lin-d/index.html cannot bypass the holding page.
 */
export function isPassThroughAsset(pathname: string): boolean {
  const path = pathname.split('?')[0] ?? pathname;
  if (path.toLowerCase().endsWith('.html')) return false;
  return PASS_THROUGH_EXTENSION.test(path);
}

export function serveOpeningSoonFor(input: {
  hostHeader: string | null;
  pathname: string;
  method: string;
  flag: string | null | undefined;
}): boolean {
  if (input.method !== 'GET' && input.method !== 'HEAD') return false;
  if (!shouldServeOpeningSoon(input.hostHeader, input.flag)) return false;
  return !isPassThroughAsset(input.pathname);
}
