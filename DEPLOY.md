# Deploy: unexpectedtoken.org + hi-trek subdomain

Cheapest eligible host for static pages: **Cloudflare Pages** ($0). DNS on Cloudflare.

Route share APIs run as Pages Functions on `hitrek-site` (same host). Apex studio stays on `unexpectedtoken` Pages.

## Current status

| Item | Status |
| --- | --- |
| Zone `unexpectedtoken.org` on Cloudflare | Done (registrar = Cloudflare) |
| Pages project `unexpectedtoken` | Live at https://unexpectedtoken.pages.dev |
| Pages project `hitrek-site` | Live at https://hitrek-site.pages.dev |
| Custom domains | Live (`hi-trek.unexpectedtoken.org`) |
| Route share Functions | Live — needs Upstash secrets (see below) |
| App Store Connect privacy URL | **You** — see [CUTOVER.md](CUTOVER.md) |
| Disable GitHub Pages | **You** — after privacy URL cutover |

## DNS records (required for custom hostnames)

Dashboard → **unexpectedtoken.org** → **DNS** → add (proxied):

| Type | Name | Target |
| --- | --- | --- |
| CNAME | `@` | `unexpectedtoken.pages.dev` |
| CNAME | `www` | `unexpectedtoken.pages.dev` |
| CNAME | `hi-trek` | `hitrek-site.pages.dev` |
| CNAME | `deltaweatha` | `cname.vercel-dns.com` (DNS only / grey cloud — Vercel handles TLS) |

Then smoke:

- `https://unexpectedtoken.org/`
- `https://hi-trek.unexpectedtoken.org/`
- `https://hi-trek.unexpectedtoken.org/privacy`
- `https://deltaweatha.unexpectedtoken.org/`

## Universal Links (iMessage → app)

AASA is live at `/.well-known/apple-app-site-association` (paths `/route/*`).

App side: `ios.associatedDomains` + `HiTrek.entitlements` → `applinks:hi-trek.unexpectedtoken.org`.

Needs a **native iOS rebuild** (entitlement change). Then: share link in iMessage → tap card → HiTrek if installed, Safari if not.

Verify AASA: `curl -sSI https://hi-trek.unexpectedtoken.org/.well-known/apple-app-site-association`

## Route share API (Cloudflare Pages Functions)

Env secrets on the `hitrek-site` Pages project:

| Name | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |
| `SITE_URL` | `https://hi-trek.unexpectedtoken.org` |
| `OG_BAKER_URL` | Canvas baker base URL (no trailing slash), e.g. Cloud Run |
| `OG_BAKER_SECRET` | Bearer secret shared with the baker |

```bash
npx wrangler pages secret put UPSTASH_REDIS_REST_URL --project-name=hitrek-site
npx wrangler pages secret put UPSTASH_REDIS_REST_TOKEN --project-name=hitrek-site
npx wrangler pages secret put SITE_URL --project-name=hitrek-site
# value: https://hi-trek.unexpectedtoken.org
npx wrangler pages secret put OG_BAKER_URL --project-name=hitrek-site
npx wrangler pages secret put OG_BAKER_SECRET --project-name=hitrek-site

./deploy-pages.sh   # or: npx wrangler pages deploy . --project-name=hitrek-site --commit-dirty=true
```

OG PNG: baked by **`hitrek-og`** (Node canvas) on share POST → Redis `share:og:{uuid}`.  
See `../hitrek-og/README.md`. Without baker secrets, share still works; `/api/og` falls back to `/icon.png`.

Self-check (no Redis): `npm run selfcheck` (validators + SVG helpers)

**Share moderation:** denylist always; `@cf/cloudflare/clef-flash` when AI binding works.
Clef-flash needs **Workers Paid** (~$5/mo) or AI Gateway credits — on Free it 403s and we fail-open (denylist only).

Smoke after deploy:

```bash
curl -sS -X POST https://hi-trek.unexpectedtoken.org/api/routes \
  -H 'content-type: application/json' \
  -d '{"place":"Test","distance_m":1000,"duration_min":30,"ascent_m":10,"previewLine":[[16.3,48.2],[16.31,48.21]],"fullGeom":[[16.3,48.2],[16.31,48.21]]}'
```

## Re-deploy (CLI)

```bash
# already logged in once via: npx wrangler login
npx wrangler pages deploy . --project-name=hitrek-site --commit-dirty=true
```

## App Store Connect + retire GitHub Pages

See [CUTOVER.md](CUTOVER.md).
