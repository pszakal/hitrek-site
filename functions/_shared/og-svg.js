/**
 * OG share card (1200×1200) matching the dark hi-trek mock:
 * logo + tagline, green path, DISTANCE / DURATION / ASCENT footer.
 * No map tiles. Logo + Inter Bold are inlined data-URIs for SVG fallback
 * (browser has no Inter; Free Workers often can't finish resvg PNG).
 */
import { OG_LOGO_DATA_URI } from './og-logo-data.js';
import { OG_FONT_DATA_URI } from './og-font-data.js';

const W = 1200;
const H = 1200;
const BG = '#303943';
const PANEL = '#2B333C';
const GREEN = '#4A962A';
const LABEL = '#9AA3AD';
const WHITE = '#FFFFFF';
const FLAG = '#FF4400'; // theme.danger — matches app finish flag
const PATH_STROKE = 14;

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** "1.3 km" / "850 m" */
export function fmtDistance(m) {
  const n = Number(m) || 0;
  if (n >= 1000) {
    const km = n / 1000;
    const t = km >= 10 ? km.toFixed(0) : km.toFixed(1);
    return `${t} km`;
  }
  return `${Math.round(n)} m`;
}

/** "0:27" / "1:05" (h:mm) */
export function fmtDuration(min) {
  const total = Math.max(0, Math.round(Number(min) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** "6m" / "480m" */
export function fmtAscent(m) {
  return `${Math.round(Number(m) || 0)}m`;
}

function project(previewLine, width, height, pad) {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of previewLine) {
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }
  const dLng = Math.max(maxLng - minLng, 1e-5);
  const dLat = Math.max(maxLat - minLat, 1e-5);
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const midLat = (minLat + maxLat) / 2;
  const cos = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
  const aspect = (dLng * cos) / dLat;
  let drawW = innerW;
  let drawH = innerH;
  if (aspect > innerW / innerH) {
    drawH = innerW / aspect;
  } else {
    drawW = innerH * aspect;
  }
  const ox = pad + (innerW - drawW) / 2;
  const oy = pad + (innerH - drawH) / 2;
  return previewLine.map(([lng, lat]) => {
    const x = ox + ((lng - minLng) / dLng) * drawW;
    const y = oy + (1 - (lat - minLat) / dLat) * drawH;
    return [x, y];
  });
}

function pathNearlyClosed(line) {
  if (!line || line.length < 3) return false;
  const a = line[0];
  const b = line[line.length - 1];
  const dLng = Math.abs(a[0] - b[0]);
  const dLat = Math.abs(a[1] - b[1]);
  return dLng < 1e-4 && dLat < 1e-4;
}

/**
 * @param {object} route SharedRoute
 * @param {{ embedFont?: boolean }} [opts] embedFont=true for browser SVG; false for resvg+fontBuffers
 * @returns {string} SVG markup
 */
export function renderOgSvg(route, opts = {}) {
  const embedFont = opts.embedFont !== false;
  const pad = 56;
  const logo = 112;
  const headerY = 56;
  const panelH = 200;
  const panelY = H - pad - panelH;
  const panelX = pad;
  const panelW = W - pad * 2;

  const mapX = pad;
  const mapY = headerY + logo + 48;
  const mapW = W - pad * 2;
  const mapH = panelY - mapY - 40;

  const line = route.previewLine || [];
  const pts = project(line, mapW, mapH, 36).map(([x, y]) => [mapX + x, mapY + y]);
  let d = pts
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');
  if (pathNearlyClosed(line) && pts.length >= 3) d += ' Z';

  const dist = esc(fmtDistance(route.distance_m));
  const dur = esc(fmtDuration(route.duration_min));
  const asc = esc(fmtAscent(route.ascent_m));

  // Plan mock: three equal columns, left-aligned text (~392px between starts at 1200).
  const colW = panelW / 3;
  const colPad = 40;
  const colLeft = (i) => panelX + colW * i + colPad;
  const labelY = panelY + 64;
  const valueY = panelY + 140;

  // Start ring + finish flag (same language as RouteEndMarkers in the app).
  const startPt = pts[0];
  const endPt = pts[pts.length - 1] || startPt;
  const startR = (PATH_STROKE * 2.5) / 2;
  let markers = '';
  if (startPt) {
    const [sx, sy] = startPt;
    markers += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${startR}" fill="${WHITE}" stroke="${GREEN}" stroke-width="${PATH_STROKE}"/>`;
  }
  if (endPt) {
    let [ex, ey] = endPt;
    // Loop: nudge flag up so the start ring stays visible under it.
    if (startPt && pathNearlyClosed(line)) ey -= startR + 6;
    const poleH = 52;
    const flagW = 34;
    const flagH = 28;
    const top = ey - poleH;
    markers += `
  <line x1="${ex.toFixed(1)}" y1="${ey.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${top.toFixed(1)}" stroke="${FLAG}" stroke-width="4" stroke-linecap="round"/>
  <path d="M${ex.toFixed(1)} ${top.toFixed(1)} L${(ex + flagW).toFixed(1)} ${(top + flagH / 2).toFixed(1)} L${ex.toFixed(1)} ${(top + flagH).toFixed(1)} Z" fill="${FLAG}"/>`;
  }

  // Only Bold.ttf is shipped — use 700 everywhere so weight 600 doesn't miss glyphs.
  const fontFace = embedFont
    ? `<style type="text/css"><![CDATA[
    @font-face {
      font-family: 'Inter';
      font-weight: 700;
      font-style: normal;
      src: url('${OG_FONT_DATA_URI}') format('truetype');
    }
  ]]></style>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    ${fontFace}
    <clipPath id="logoClip">
      <rect x="${pad}" y="${headerY}" width="${logo}" height="${logo}" rx="36"/>
    </clipPath>
  </defs>
  <rect width="${W}" height="${H}" fill="${BG}"/>
  <image href="${OG_LOGO_DATA_URI}" xlink:href="${OG_LOGO_DATA_URI}" x="${pad}" y="${headerY}" width="${logo}" height="${logo}" preserveAspectRatio="xMidYMid slice" clip-path="url(#logoClip)"/>
  <text x="${pad + logo + 28}" y="${headerY + logo / 2 + 10}" font-family="Inter" font-size="36" font-weight="700" fill="${WHITE}">hi-trek app is your hiking companion</text>
  <path d="${d}" fill="none" stroke="${GREEN}" stroke-width="${PATH_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>
  ${markers}
  <rect x="${panelX}" y="${panelY}" width="${panelW}" height="${panelH}" rx="28" fill="${PANEL}"/>
  <text x="${colLeft(0)}" y="${labelY}" text-anchor="start" font-family="Inter" font-size="22" font-weight="700" fill="${LABEL}" letter-spacing="2">DISTANCE</text>
  <text x="${colLeft(0)}" y="${valueY}" text-anchor="start" font-family="Inter" font-size="56" font-weight="700" fill="${GREEN}">${dist}</text>
  <text x="${colLeft(1)}" y="${labelY}" text-anchor="start" font-family="Inter" font-size="22" font-weight="700" fill="${LABEL}" letter-spacing="2">DURATION</text>
  <text x="${colLeft(1)}" y="${valueY}" text-anchor="start" font-family="Inter" font-size="56" font-weight="700" fill="${GREEN}">${dur}</text>
  <text x="${colLeft(2)}" y="${labelY}" text-anchor="start" font-family="Inter" font-size="22" font-weight="700" fill="${LABEL}" letter-spacing="2">ASCENT</text>
  <text x="${colLeft(2)}" y="${valueY}" text-anchor="start" font-family="Inter" font-size="56" font-weight="700" fill="${GREEN}">${asc}</text>
</svg>`;
}

export const OG_SIZE = { width: W, height: H };
export { GREEN };
