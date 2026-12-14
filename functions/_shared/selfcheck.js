/**
 * Self-check for share validators + OG SVG/PNG (no Cloudflare / Redis required).
 * Run: node functions/_shared/selfcheck.js
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { parseShareBody, parseStoredRoute } from './validate.js';
import {
  renderOgSvg,
  fmtDistance,
  fmtDuration,
  fmtAscent,
  GREEN,
  OG_SIZE,
} from './og-svg.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const sample = {
  place: 'Dornbach, Vienna',
  name: 'Kahlenberg loop',
  distance_m: 6400,
  duration_min: 85,
  ascent_m: 241,
  previewLine: [
    [16.3, 48.25],
    [16.32, 48.27],
    [16.34, 48.26],
    [16.36, 48.28],
    [16.38, 48.27],
  ],
  fullGeom: [
    [16.3, 48.25, 250],
    [16.32, 48.27, 300],
    [16.34, 48.26, 280],
    [16.36, 48.28, 310],
    [16.38, 48.27, 290],
  ],
};

assert(fmtDistance(6400) === '6.4 km', 'fmt distance');
assert(fmtDuration(85) === '1:25', 'fmt duration');
assert(fmtAscent(241) === '241m', 'fmt ascent');

const parsed = parseShareBody(sample);
assert(parsed.ok, parsed.error || 'parse failed');
assert(parsed.value.previewLine.length === 5, 'preview len');

const bad = parseShareBody({ ...sample, previewLine: [[1]] });
assert(!bad.ok, 'should reject bad line');

const svg = renderOgSvg(parsed.value, { embedFont: true });
assert(svg.includes('<svg'), 'svg root');
assert(svg.includes('@font-face'), 'embedded font');
assert(svg.includes('DISTANCE'), 'distance label');
assert(svg.includes('6.4 km'), 'distance value');
assert(svg.includes('1:25'), 'duration value');
assert(svg.includes('241m'), 'ascent value');
assert(svg.includes(`stroke="${GREEN}"`), 'path color');
assert(svg.includes('<circle'), 'start circle');
assert(svg.includes('#FF4400'), 'finish flag');
assert(svg.includes('hi-trek app is your hiking companion'), 'tagline');
assert(OG_SIZE.width === 1200 && OG_SIZE.height === 1200, 'square og');

const svgLite = renderOgSvg(parsed.value, { embedFont: false });
assert(!svgLite.includes('@font-face'), 'lite svg has no font blob');

const round = parseStoredRoute(JSON.stringify(parsed.value));
assert(round && round.place === 'Dornbach, Vienna', 'roundtrip store');

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
await initWasm(readFileSync(join(root, 'node_modules/@resvg/resvg-wasm/index_bg.wasm')));
const font = new Uint8Array(readFileSync(join(root, 'fonts/Inter-Bold.ttf')));
const resvg = new Resvg(svgLite, {
  fitTo: { mode: 'width', value: OG_SIZE.width },
  font: {
    fontBuffers: [font],
    defaultFontFamily: 'Inter',
    sansSerifFamily: 'Inter',
  },
});
const img = resvg.render();
const png = img.asPng();
img.free();
resvg.free();
assert(png[0] === 0x89 && png[1] === 0x50 && png[2] === 0x4e && png[3] === 0x47, 'png magic');
assert(png.byteLength > 1000, 'png size');
writeFileSync(join(root, '.tmp-og-sample.png'), png);

console.log('selfcheck ok', { pngBytes: png.byteLength, sample: '.tmp-og-sample.png' });
