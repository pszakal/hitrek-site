# HiTrek public site (Cloudflare Pages)

Public static site for the HiTrek landing page and App Store privacy URL.
The HiTrek app repo stays private — this repo only contains HTML/CSS.

## Production URLs

| Path | Purpose |
| --- | --- |
| `https://hi-trek.unexpectedtoken.org/` | App landing |
| `https://hi-trek.unexpectedtoken.org/privacy` | Privacy policy (App Store) |

Studio hub: [unexpectedtoken.org](https://unexpectedtoken.org).

## App Store Connect

**Privacy Policy URL** (set this after the custom domain is live):

```
https://hi-trek.unexpectedtoken.org/privacy
```

Then disable GitHub Pages on this repo (Settings → Pages → None). Keep the repo public for Cloudflare deploys.

## Local preview

```bash
npm start
# → http://localhost:8788/  (and /privacy, /route/:uuid)
# Share API needs Upstash in .dev.vars (same names as Pages secrets):
#   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN / SITE_URL=http://localhost:8788
# Don’t deploy while `npm start` is running (it temporarily swaps wrangler.toml).
```

## Deploy

See [DEPLOY.md](DEPLOY.md).
