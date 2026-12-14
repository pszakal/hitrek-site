/** Shared constants for HiTrek route share (Cloudflare Pages Functions). */

export const SITE_URL = 'https://hi-trek.unexpectedtoken.org';
export const APP_STORE_URL = 'https://apps.apple.com/us/app/hi-trek/id6819279810';
export const TTL_SECONDS = 30 * 86_400;
export const MAX_BODY_BYTES = 256 * 1024;
export const MAX_PREVIEW_VERTS = 200;
export const MAX_FULL_VERTS = 5000;
export const MAX_PLACE_LEN = 120;
export const MAX_NAME_LEN = 120;

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function siteOrigin() {
  const env = (typeof process !== 'undefined' && process.env?.SITE_URL) || '';
  // Cloudflare Pages binds env on context.env — callers pass override when available.
  const raw = String(env).trim() || SITE_URL;
  return raw.replace(/\/$/, '');
}

export function shareKey(uuid) {
  return `share:route:${uuid}`;
}

/** Base64 PNG from OG baker (same TTL as route). */
export function shareOgKey(uuid) {
  return `share:og:${uuid}`;
}

export function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}
