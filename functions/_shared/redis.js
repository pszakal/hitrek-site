/**
 * Upstash Redis via REST (no npm). Works on Cloudflare Workers / Pages Functions.
 * Env: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 *   (or KV_REST_API_URL / KV_REST_API_TOKEN aliases)
 */

function creds(env) {
  const url = (
    env?.UPSTASH_REDIS_REST_URL ||
    env?.KV_REST_API_URL ||
    ''
  )
    .trim()
    .replace(/\/$/, '');
  const token = (env?.UPSTASH_REDIS_REST_TOKEN || env?.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

async function command(env, args) {
  const c = creds(env);
  if (!c) return { ok: false, error: 'redis_unconfigured' };
  const res = await fetch(c.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${c.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { ok: false, error: `redis_http_${res.status}`, detail: text.slice(0, 200) };
  }
  const json = await res.json();
  // Upstash returns { result: ... }
  return { ok: true, result: json.result };
}

export async function redisGet(env, key) {
  const out = await command(env, ['GET', key]);
  if (!out.ok) return null;
  return out.result;
}

export async function redisSetEx(env, key, value, ttlSeconds) {
  const out = await command(env, ['SET', key, value, 'EX', String(ttlSeconds)]);
  return out.ok;
}

export async function redisIncr(env, key) {
  const out = await command(env, ['INCR', key]);
  if (!out.ok) return null;
  return Number(out.result);
}

export async function redisExpire(env, key, seconds) {
  await command(env, ['EXPIRE', key, String(seconds)]);
}

export async function redisTtl(env, key) {
  const out = await command(env, ['TTL', key]);
  if (!out.ok) return -1;
  return Number(out.result);
}

export function redisConfigured(env) {
  return !!creds(env);
}
