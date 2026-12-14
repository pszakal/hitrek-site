import { corsHeaders, shareKey } from '../../_shared/constants.js';
import { redisConfigured, redisGet } from '../../_shared/redis.js';
import { enforceRateLimit, LIMITS } from '../../_shared/rate-limit.js';
import { isUuid, parseStoredRoute } from '../../_shared/validate.js';

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(),
      ...extra,
    },
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const uuid = String(params.uuid || '');

  const limited = await enforceRateLimit(env, request, 'share-get', LIMITS.shareGet);
  if (!limited.ok) {
    return json(
      { error: 'Rate limit exceeded' },
      429,
      { 'Retry-After': String(limited.retryAfter) },
    );
  }

  if (!isUuid(uuid)) return json({ error: 'Invalid id' }, 400);
  if (!redisConfigured(env)) return json({ error: 'Share service not configured' }, 503);

  const raw = await redisGet(env, shareKey(uuid));
  const route = parseStoredRoute(raw);
  if (!route) return json({ error: 'Not found or expired' }, 404);

  // App needs fullGeom; browsers/pages can ignore it.
  return json(route, 200, {
    'Cache-Control': 'private, max-age=60',
  });
}
