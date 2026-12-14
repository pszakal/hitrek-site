/**
 * SVG → PNG for share OG cards (Cloudflare Workers / Node).
 * Loads resvg WASM + Inter Bold from static ASSETS (Pages has no wrangler `rules`).
 */
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { OG_SIZE } from './og-svg.js';

let wasmReady = null;
/** @type {Uint8Array | null} */
let fontBuf = null;

async function loadAsset(env, request, path) {
  if (!env?.ASSETS) throw new Error('ASSETS binding missing');
  const res = await env.ASSETS.fetch(new URL(path, request.url));
  if (!res.ok) throw new Error(`${path} fetch ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

function ensureWasm(env, request) {
  if (!wasmReady) {
    wasmReady = (async () => {
      const buf = await loadAsset(env, request, '/wasm/resvg.wasm');
      await initWasm(buf);
    })().catch((err) => {
      wasmReady = null;
      throw err;
    });
  }
  return wasmReady;
}

async function loadFont(env, request) {
  if (fontBuf) return fontBuf;
  fontBuf = await loadAsset(env, request, '/fonts/Inter-Bold.ttf');
  return fontBuf;
}

/**
 * @param {string} svg
 * @param {Uint8Array} font
 * @returns {Uint8Array} PNG bytes
 */
export function renderPngFromSvg(svg, font) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: OG_SIZE.width },
    font: {
      fontBuffers: [font],
      defaultFontFamily: 'Inter',
      sansSerifFamily: 'Inter',
    },
  });
  const img = resvg.render();
  try {
    return img.asPng();
  } finally {
    img.free();
    resvg.free();
  }
}

/**
 * @param {string} svg
 * @param {object} env
 * @param {Request} request
 * @returns {Promise<Uint8Array>}
 */
export async function svgToPng(svg, env, request) {
  await ensureWasm(env, request);
  const font = await loadFont(env, request);
  return renderPngFromSvg(svg, font);
}
