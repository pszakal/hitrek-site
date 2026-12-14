import { corsHeaders, MAX_BODY_BYTES, TTL_SECONDS, siteOrigin, shareKey } from '../_shared/constants.js';
import { redisConfigured, redisSetEx } from '../_shared/redis.js';
import { enforceRateLimit, LIMITS } from '../_shared/rate-limit.js';
import { parseShareBody } from '../_shared/validate.js';
import { moderateShareText } from '../_shared/moderate.js';
import { bakeAndStoreOg } from '../_shared/og-bake.js';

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

export async function onRequestPost(context) {
  const { request, env } = context;
  const origin = (env.SITE_URL || siteOrigin()).replace(/\/$/, '');

  const limited = await enforceRateLimit(env, request, 'share-post', LIMITS.sharePost);
  if (!limited.ok) {
    return json(
      { error: 'Rate limit exceeded' },
      429,
      { 'Retry-After': String(limited.retryAfter) },
    );
  }

  if (!redisConfigured(env)) {
    return json({ error: 'Share service not configured' }, 503);
  }

  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY_BYTES) return json({ error: 'Body too large' }, 413);

  let raw;
  try {
    raw = await request.arrayBuffer();
  } catch {
    return json({ error: 'Invalid body' }, 400);
  }
  if (raw.byteLength > MAX_BODY_BYTES) return json({ error: 'Body too large' }, 413);

  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  const parsed = parseShareBody(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const mod = await moderateShareText(env, {
    name: parsed.value.name,
    place: parsed.value.place,
  });
  if (!mod.ok) {
    return json({ error: mod.error, code: mod.code }, 422);
  }

  const uuid = crypto.randomUUID();
  const ok = await redisSetEx(
    env,
    shareKey(uuid),
    JSON.stringify(parsed.value),
    TTL_SECONDS,
  );
  if (!ok) return json({ error: 'Failed to store share' }, 502);

  // Best-effort: baker PNG → Redis. Share URL works even if this fails.
  await bakeAndStoreOg(env, uuid, parsed.value);

  const path = `/route/${uuid}`;
  const url = `${origin}${path}`;
  return json(
    { uuid, url, path },
    200,
    { 'Cache-Control': 'no-store' },
  );
}

export async function onRequestGet() {
  return json({ error: 'Use GET /api/routes/:uuid' }, 405);
}
