import { redisExpire, redisIncr, redisTtl, redisConfigured } from './redis.js';

const memory = new Map();

function prune(now) {
  if (memory.size < 2000) return;
  for (const [k, b] of memory) {
    if (b.reset <= now) memory.delete(k);
  }
}

function memoryLimit(key, { limit, windowMs }) {
  const now = Date.now();
  prune(now);
  let b = memory.get(key);
  if (!b || b.reset <= now) {
    b = { count: 0, reset: now + windowMs };
    memory.set(key, b);
  }
  b.count += 1;
  if (b.count > limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
  }
  return { ok: true };
}

export function clientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  ).slice(0, 128);
}

export const LIMITS = {
  sharePost: { limit: 30, windowMs: 60_000 },
  shareGet: { limit: 120, windowMs: 60_000 },
};

/**
 * @returns {Promise<{ ok: true } | { ok: false, retryAfter: number }>}
 */
export async function enforceRateLimit(env, request, name, opts) {
  const ip = clientIp(request);
  const memKey = `${name}:${ip}`;
  if (!redisConfigured(env)) return memoryLimit(memKey, opts);

  const windowSec = Math.max(1, Math.ceil(opts.windowMs / 1000));
  const bucket = Math.floor(Date.now() / opts.windowMs);
  const redisKey = `ratelimit:v1:${name}:${ip}:${bucket}`;
  try {
    const count = await redisIncr(env, redisKey);
    if (count === null) return memoryLimit(memKey, opts);
    if (count === 1) await redisExpire(env, redisKey, windowSec);
    if (count > opts.limit) {
      let ttl = await redisTtl(env, redisKey);
      if (!Number.isFinite(ttl) || ttl < 1) ttl = windowSec;
      return { ok: false, retryAfter: ttl };
    }
    return { ok: true };
  } catch {
    return memoryLimit(memKey, opts);
  }
}
