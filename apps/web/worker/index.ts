/**
 * Host gate in front of the static Astro build.
 *
 * run_worker_first sends every request here. Unless the opening soon switch
 * is on and the hostname is a public CME host, the request is forwarded
 * unchanged to the asset binding (headers, 404 page, and all).
 */
import { requestHostname, serveOpeningSoonFor } from '../src/lib/opening-soon';

interface Env {
  ASSETS: {
    fetch(input: Request | URL | string): Promise<Response>;
  };
  CME_OPENING_SOON?: string;
}

const OPENING_SOON_ASSET = '/opening-soon/index.html';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const host = requestHostname(url.hostname, request.headers.get('host'));
    if (
      !serveOpeningSoonFor({
        hostHeader: host,
        pathname: url.pathname,
        method: request.method,
        flag: env.CME_OPENING_SOON,
      })
    ) {
      return env.ASSETS.fetch(request);
    }

    const pageUrl = new URL(OPENING_SOON_ASSET, url);
    const asset = await env.ASSETS.fetch(new Request(pageUrl, { method: request.method }));
    if (!asset.ok) {
      return new Response('Opening soon page is missing from the build.', {
        status: 500,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex',
        },
      });
    }

    const headers = new Headers(asset.headers);
    headers.delete('content-encoding');
    headers.delete('content-length');
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.set('cache-control', 'no-cache');
    headers.set('x-robots-tag', 'noindex');
    return new Response(asset.body, { status: asset.status, headers });
  },
};
