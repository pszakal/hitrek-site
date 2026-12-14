import { APP_STORE_URL, shareKey, siteOrigin } from '../_shared/constants.js';
import { redisConfigured, redisGet } from '../_shared/redis.js';
import { isUuid, parseStoredRoute } from '../_shared/validate.js';

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtKm(m) {
  if (m >= 1000) return `${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)} km`;
  return `${Math.round(m)} m`;
}

function fmtMin(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h <= 0) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function relativeTime(ms) {
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return `${hr} h ago`;
  const d = Math.floor(hr / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

function expiredHtml(origin) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex"/>
  <title>Link expired — HiTrek</title>
  <link rel="icon" href="/icon.png" type="image/png"/>
  <link rel="apple-touch-icon" href="/icon.png"/>
  <link rel="stylesheet" href="/styles.css"/>
</head>
<body>
  <header class="site-header"><a class="brand" href="/">HiTrek</a></header>
  <main class="hero">
    <p class="eyebrow">Share</p>
    <h1>This link expired</h1>
    <p class="lede">Shared routes are available for about 30 days. Ask the sender for a fresh link.</p>
    <p class="cta-row"><a class="app-store-badge" href="${esc(APP_STORE_URL)}"><img src="/badges/download-on-the-app-store.svg" alt="Download on the App Store" width="120" height="40"/></a>
    <a class="btn-ghost" href="${esc(origin)}/">HiTrek home</a></p>
  </main>
</body>
</html>`;
}

function pageHtml(route, uuid, origin) {
  const place = route.place || 'the hills';
  const name = route.name || '';
  // Plans ship place="Custom"; lead with route name when we have one.
  const title = name
    ? `${name} — HiTrek`
    : `A route in “${place}” — HiTrek`;
  const description = name
    ? `${name} was shared with you · ${fmtKm(route.distance_m)} · ${fmtMin(route.duration_min)} · ↑ ${Math.round(route.ascent_m)} m`
    : `A route in “${place}” was shared with you · ${fmtKm(route.distance_m)} · ${fmtMin(route.duration_min)} · ↑ ${Math.round(route.ascent_m)} m`;
  const headline = name
    ? `${esc(name)} was just shared with you`
    : `A route in “${esc(place)}” is just shared with you`;
  const placeMeta =
    place &&
    place !== 'Custom' &&
    place !== 'Unknown' &&
    place !== name
      ? ` · ${esc(place)}`
      : '';
  // Per-route PNG card from /api/og (SVG→PNG on CF Free); ?format=svg for debug
  const ogImage = `${origin}/api/og/${uuid}`;
  const pageUrl = `${origin}/route/${uuid}`;
  const deepLink = `hitrek://share/${uuid}`;
  const when = relativeTime(route.createdAt || Date.now());
  const lineJson = JSON.stringify(route.previewLine);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex, nofollow"/>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}"/>
  <link rel="icon" href="/icon.png" type="image/png"/>
  <link rel="apple-touch-icon" href="/icon.png"/>
  <meta property="og:type" content="website"/>
  <meta property="og:title" content="${esc(title)}"/>
  <meta property="og:description" content="${esc(description)}"/>
  <meta property="og:url" content="${esc(pageUrl)}"/>
  <meta property="og:image" content="${esc(ogImage)}"/>
  <meta property="og:image:width" content="1200"/>
  <meta property="og:image:height" content="1200"/>
  <meta property="og:image:type" content="image/png"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <meta name="twitter:title" content="${esc(title)}"/>
  <meta name="twitter:description" content="${esc(description)}"/>
  <meta name="twitter:image" content="${esc(ogImage)}"/>
  <link rel="stylesheet" href="/styles.css"/>
  <link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet"/>
  <style>
    body {
      background: #3A4250;
    }
    /* Muted blue-gray so Privacy sits with #3A4250 (not site accent green-gray). */
    .site-header nav a {
      color: #8B95A3;
    }
    .site-header nav a:hover,
    .site-header nav a:focus-visible {
      color: #C8D0D8;
    }
    .share-card {
      max-width: 28rem;
      margin: 2rem auto;
      padding: 0 1.25rem 2rem;
    }
    .share-panel {
      background: #f4f6f5;
      color: #0b1210;
      border-radius: 18px;
      overflow: hidden;
      border: none;
    }
    #map {
      height: 280px;
      width: 100%;
      background: #3A4250;
      border: none;
      outline: none;
    }
    .share-body { padding: 1.1rem 1.15rem 1.25rem; }
    .share-body h1 {
      font-family: var(--sans);
      font-size: 1.35rem;
      margin: 0 0 0.35rem;
      letter-spacing: -0.02em;
      color: #0b1210;
    }
    .share-meta { color: #4a5c52; font-size: 0.95rem; margin: 0 0 0.75rem; }
    .share-stats { color: #0b1210; font-weight: 600; margin: 0 0 1rem; }
    .share-brand {
      display: flex; align-items: center; gap: 0.65rem;
      margin-top: 1rem; padding-top: 0.85rem;
      border-top: 1px solid rgba(11,18,16,0.1);
      color: #4a5c52; font-size: 0.85rem;
    }
    .share-brand strong { color: #0b1210; }
    .share-open {
      background: #0091FF;
      color: #fff;
    }
    .share-open:hover {
      color: #fff;
      filter: brightness(1.06);
    }
    /* Attribution stays collapsed (ⓘ only) until tapped — no white strip. */
    .maplibregl-ctrl-attrib {
      font-size: 10px;
      background: transparent !important;
      box-shadow: none !important;
      
    }
    .maplibregl-ctrl-attrib.maplibregl-compact:not(.maplibregl-compact-show) {
      background: rgba(0, 0, 0, 0.35) !important;
      color: rgba(255, 255, 255, 0.85);
      
    }
    .maplibregl-ctrl-attrib.maplibregl-compact-show {
      background: rgba(0, 0, 0, 0.55) !important;
      color: rgba(255, 255, 255, 0.9);
      
    }
    .maplibregl-ctrl-attrib a { color: inherit; }
    .maplibregl-ctrl-attrib .maplibregl-ctrl-attrib-button {
      background-color: #3A4250 !important;
    }
    .route-start {
      width: 10px; height: 10px; border-radius: 50%;
      border: 4px solid #2da96b; background: #fff;
      box-sizing: border-box; pointer-events: none;
    }
    .route-finish {
      width: 20px; height: 20px; margin-left: -5px;
      line-height: 0; pointer-events: none;
    }
    .route-finish svg { display: block; }
  </style>
</head>
<body>
  <header class="site-header">
    <a class="brand" href="/">HiTrek</a>
    <nav><a href="/privacy">Privacy</a></nav>
  </header>
  <main class="share-card">
    <div class="share-panel">
      <div id="map" role="img" aria-label="Route map"></div>
      <div class="share-body">
        <h1>${headline}</h1>
        <p class="share-meta">${esc(when)}${placeMeta}</p>
        <p class="share-stats">${esc(fmtKm(route.distance_m))} · ${esc(fmtMin(route.duration_min))} · ↑ ${Math.round(route.ascent_m)} m</p>
        <p class="cta-row" style="margin:0">
          <a class="btn share-open" href="${esc(deepLink)}">Open app</a>
          <a class="btn-ghost" href="${esc(APP_STORE_URL)}" style="color:#4a5c52">App Store</a>
        </p>
        <div class="share-brand">
          <strong>hi-trek</strong>
          <span>is your hiking companion</span>
        </div>
      </div>
    </div>
  </main>
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <script>
    (function () {
      var line = ${lineJson};
      if (!window.maplibregl || !line || line.length < 2) return;
      // Same liberty-hike colors as the app (OpenFreeMap vector).
      var map = new maplibregl.Map({
        container: 'map',
        style: '/map-styles/liberty-hike.json',
        attributionControl: false
      });
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.on('load', function () {
        var attrib = document.querySelector('.maplibregl-ctrl-attrib');
        if (attrib) attrib.classList.remove('maplibregl-compact-show');
        map.addSource('route', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }
        });
        map.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route',
          paint: { 'line-color': '#2da96b', 'line-width': 4, 'line-opacity': 0.95 }
        });
        var startEl = document.createElement('div');
        startEl.className = 'route-start';
        new maplibregl.Marker({ element: startEl, anchor: 'center' })
          .setLngLat(line[0])
          .addTo(map);
        var finishEl = document.createElement('div');
        finishEl.className = 'route-finish';
        finishEl.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="#FF4400" stroke="#FF4400" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0v-9"/><path d="M5 21v-7"/></svg>';
        new maplibregl.Marker({ element: finishEl, anchor: 'bottom-left' })
          .setLngLat(line[line.length - 1])
          .addTo(map);
        var bounds = line.reduce(function (b, c) { return b.extend(c); }, new maplibregl.LngLatBounds(line[0], line[0]));
        map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
      });
    })();
  </script>
</body>
</html>`;
}

export async function onRequestGet(context) {
  const { env, params } = context;
  const uuid = String(params.uuid || '');
  const origin = (env.SITE_URL || siteOrigin()).replace(/\/$/, '');

  if (!isUuid(uuid)) {
    return new Response('Invalid share link', { status: 400, headers: { 'Content-Type': 'text/plain' } });
  }

  if (!redisConfigured(env)) {
    return new Response(expiredHtml(origin), {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const raw = await redisGet(env, shareKey(uuid));
  const route = parseStoredRoute(raw);
  if (!route) {
    return new Response(expiredHtml(origin), {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  return new Response(pageHtml(route, uuid, origin), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60, s-maxage=300',
    },
  });
}
