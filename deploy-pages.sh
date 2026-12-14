#!/usr/bin/env bash
# Deploy hitrek-site (static + Pages Functions) to Cloudflare Pages.
set -euo pipefail
cd "$(dirname "$0")"
npx --yes wrangler@4 pages deploy . --project-name=hitrek-site --commit-dirty=true
echo "Set secrets if needed: UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, SITE_URL"
echo "See DEPLOY.md"
