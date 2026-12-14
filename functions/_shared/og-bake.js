/**
 * Call external OG baker (Node/canvas) and stash PNG in Redis.
 * Env: OG_BAKER_URL, OG_BAKER_SECRET — if unset, skip (share still works).
 */
import { TTL_SECONDS, shareOgKey } from './constants.js';
import { redisSetEx } from './redis.js';

/**
 * @param {object} env
 * @param {string} uuid
 * @param {object} route parsed share payload
 * @returns {Promise<boolean>} true if PNG stored
 */
export async function bakeAndStoreOg(env, uuid, route) {
  const base = String(env.OG_BAKER_URL || '')
    .trim()
    .replace(/\/$/, '');
  const secret = String(env.OG_BAKER_SECRET || '').trim();
  if (!base || !secret) return false;

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`${base}/render`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
        Accept: 'image/png',
      },
      body: JSON.stringify({
        uuid,
        place: route.place,
        name: route.name,
        distance_m: route.distance_m,
        duration_min: route.duration_min,
        ascent_m: route.ascent_m,
        previewLine: route.previewLine,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.error('og-bake http', res.status);
      return false;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength < 100 || buf[0] !== 0x89 || buf[1] !== 0x50) {
      console.error('og-bake bad png');
      return false;
    }
    // Store as base64 — Upstash REST is text-friendly.
    const b64 = bytesToB64(buf);
    return redisSetEx(env, shareOgKey(uuid), b64, TTL_SECONDS);
  } catch (e) {
    console.error('og-bake failed', e?.message || e);
    return false;
  } finally {
    clearTimeout(t);
  }
}

function bytesToB64(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

/** @param {string} b64 */
export function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
