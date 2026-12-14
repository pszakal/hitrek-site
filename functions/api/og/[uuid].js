import { corsHeaders, shareKey, shareOgKey } from '../../_shared/constants.js';
import { redisConfigured, redisGet } from '../../_shared/redis.js';
import { isUuid, parseStoredRoute } from '../../_shared/validate.js';
import { enforceRateLimit, LIMITS } from '../../_shared/rate-limit.js';
import { renderOgSvg } from '../../_shared/og-svg.js';
import { b64ToBytes, bakeAndStoreOg } from '../../_shared/og-bake.js';

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

/** Raster fallback — iMessage/Applebot ignore SVG for og:image. */
async function fallbackRaster(env, request, reason) {
  for (const [path, type] of [
    ['/icon.png', 'image/png'],
    ['/og.gif', 'image/gif'],
  ]) {
    const asset = await env.ASSETS.fetch(new URL(path, request.url));
    if (!asset.ok) continue;
    return new Response(asset.body, {
      status: 200,
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
        'X-Og-Fallback': reason,
        ...corsHeaders(),
      },
    });
  }
  return new Response('OG asset missing', { status: 500, headers: corsHeaders() });
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const rawId = String(params.uuid || '');
  const uuid = rawId.replace(/\.(png|svg)$/i, '');
  const wantSvg = /\.svg$/i.test(rawId) || new URL(request.url).searchParams.get('format') === 'svg';

  const limited = await enforceRateLimit(env, request, 'share-get', LIMITS.shareGet);
  if (!limited.ok) {
    return new Response('Rate limit exceeded', {
      status: 429,
      headers: { ...corsHeaders(), 'Retry-After': String(limited.retryAfter) },
    });
  }

  if (!isUuid(uuid)) {
    return new Response('Invalid id', { status: 400, headers: corsHeaders() });
  }
  if (!redisConfigured(env)) {
    return fallbackRaster(env, request, 'no-redis');
  }

  const raw = await redisGet(env, shareKey(uuid));
  const route = parseStoredRoute(raw);
  if (!route) {
    return new Response('Not found', { status: 404, headers: corsHeaders() });
  }

  const cache = 'public, s-maxage=86400, stale-while-revalidate=604800';

  if (wantSvg) {
    return new Response(renderOgSvg(route, { embedFont: true }), {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': cache,
        ...corsHeaders(),
      },
    });
  }

  // Prefer baker PNG from Redis (baked on share POST).
  let b64 = await redisGet(env, shareOgKey(uuid));
  if (!b64) {
    if (!env.OG_BAKER_URL || !env.OG_BAKER_SECRET) {
      return fallbackRaster(env, request, 'no-baker-env');
    }
    // Lazy bake for shares created before baker was wired.
    const ok = await bakeAndStoreOg(env, uuid, route);
    if (!ok) return fallbackRaster(env, request, 'bake-failed');
    b64 = await redisGet(env, shareOgKey(uuid));
  }
  if (b64 && typeof b64 === 'string') {
    try {
      const png = b64ToBytes(b64);
      if (png.byteLength > 100 && png[0] === 0x89) {
        return new Response(png, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Cache-Control': cache,
            ...corsHeaders(),
          },
        });
      }
    } catch {
      /* fall through */
    }
  }

  return fallbackRaster(env, request, 'no-og-png');
}
