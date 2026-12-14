# Cutover checklist (do manually)

## Status so far (automated)

- Cloudflare Pages projects deployed:
  - `unexpectedtoken` → https://unexpectedtoken.pages.dev
  - `hitrek-site` → https://hitrek-site.pages.dev (+ `/privacy` → 200)
- Custom domains registered on those projects (SSL init pending until DNS exists).

## You still need: DNS records

Wrangler OAuth cannot write DNS. In Cloudflare Dashboard → **unexpectedtoken.org** → **DNS** → **Records**, add (proxied / orange cloud):

| Type | Name | Target |
| --- | --- | --- |
| CNAME | `@` | `unexpectedtoken.pages.dev` |
| CNAME | `www` | `unexpectedtoken.pages.dev` |
| CNAME | `hi-trek` | `hitrek-site.pages.dev` |

Or open each Pages project → **Custom domains** and use “Refresh” after the records exist.

Smoke when active:

- `https://unexpectedtoken.org/`
- `https://hi-trek.unexpectedtoken.org/`
- `https://hi-trek.unexpectedtoken.org/privacy`

## App Store Connect + retire GitHub Pages

1. App Store Connect → HiTrek → App Information → Privacy Policy URL:

   ```
   https://hi-trek.unexpectedtoken.org/privacy
   ```

   Replace `https://pszakal.github.io/hitrek-site/privacy/`.

2. GitHub → `hitrek-site` → Settings → Pages → **None** (keep the repo).

## Optional: push source to GitHub

```bash
cd hitrek-site && git add -A && git commit -m "Landing + Cloudflare Pages for hi-trek.unexpectedtoken.org" && git push

cd ../unexpectedtoken-site && git add -A && git commit -m "Studio landing for unexpectedtoken.org"
# gh auth refresh -h github.com   # if needed
gh repo create unexpectedtoken-site --public --source=. --remote=origin --push
```

Re-deploy after edits: `./deploy-pages.sh` from `hitrek-site/` (requires `wrangler login`).
