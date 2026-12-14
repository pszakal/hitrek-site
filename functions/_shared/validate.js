import {
  MAX_FULL_VERTS,
  MAX_NAME_LEN,
  MAX_PLACE_LEN,
  MAX_PREVIEW_VERTS,
  UUID_RE,
} from './constants.js';

export function isUuid(s) {
  return typeof s === 'string' && UUID_RE.test(s);
}

function cleanText(v, max) {
  if (v == null) return '';
  return String(v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function asNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function asLine(raw, maxVerts, allowElev) {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  if (raw.length > maxVerts) return null;
  const out = [];
  for (const p of raw) {
    if (!Array.isArray(p) || p.length < 2) return null;
    const lng = Number(p[0]);
    const lat = Number(p[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
    if (allowElev && p.length >= 3 && Number.isFinite(Number(p[2]))) {
      out.push([lng, lat, Number(p[2])]);
    } else {
      out.push([lng, lat]);
    }
  }
  return out;
}

/**
 * @returns {{ ok: true, value: object } | { ok: false, error: string }}
 */
export function parseShareBody(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid JSON' };

  const place = cleanText(body.place, MAX_PLACE_LEN);
  if (!place) return { ok: false, error: 'place required' };

  const name = cleanText(body.name, MAX_NAME_LEN) || undefined;
  const distance_m = asNum(body.distance_m);
  const duration_min = asNum(body.duration_min);
  const ascent_m = asNum(body.ascent_m);
  if (distance_m == null || duration_min == null || ascent_m == null) {
    return { ok: false, error: 'distance_m, duration_min, ascent_m required' };
  }
  if (distance_m < 0 || duration_min < 0 || ascent_m < 0) {
    return { ok: false, error: 'stats must be non-negative' };
  }

  const previewLine = asLine(body.previewLine, MAX_PREVIEW_VERTS, false);
  if (!previewLine) {
    return { ok: false, error: `previewLine: 2–${MAX_PREVIEW_VERTS} [lng,lat] points` };
  }

  const fullGeom = asLine(body.fullGeom, MAX_FULL_VERTS, true);
  if (!fullGeom) {
    return { ok: false, error: `fullGeom: 2–${MAX_FULL_VERTS} points` };
  }

  let catalogId;
  if (body.catalogId != null && body.catalogId !== '') {
    catalogId = cleanText(body.catalogId, 200);
    if (!catalogId) return { ok: false, error: 'invalid catalogId' };
  }

  return {
    ok: true,
    value: {
      v: 1,
      createdAt: Date.now(),
      place,
      name,
      distance_m,
      duration_min,
      ascent_m,
      previewLine,
      fullGeom,
      catalogId,
    },
  };
}

export function parseStoredRoute(raw) {
  if (raw == null) return null;
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || obj.v !== 1 || !Array.isArray(obj.previewLine)) return null;
  return obj;
}
