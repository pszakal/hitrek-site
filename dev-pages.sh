#!/usr/bin/env bash
# Local Pages preview. Swaps in wrangler.local.toml (no AI) because Pages
# ignores --config and the AI binding forces a remote workers.dev session.
set -euo pipefail
cd "$(dirname "$0")"
cp wrangler.toml .wrangler.toml.prod.bak
cleanup() { mv -f .wrangler.toml.prod.bak wrangler.toml; }
trap cleanup EXIT INT TERM
cp wrangler.local.toml wrangler.toml
npx --yes wrangler@4 pages dev . --port 8788
