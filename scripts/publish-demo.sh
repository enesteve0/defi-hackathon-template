#!/usr/bin/env bash
# Builds the frontend as a static site and publishes it to the GitHub Pages repository that serves the
# live demo. Run from anywhere inside the repository:
#   scripts/publish-demo.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_REPO="${SEANS_SITE_REPO:-https://github.com/enesteve0/seans-demo.git}"
SITE_DIR="${SEANS_SITE_DIR:-$ROOT/.site}"
BASE_PATH="${NEXT_PUBLIC_BASE_PATH:-/seans-demo}"

node "$ROOT/scripts/sync-deployments.mjs"

cd "$ROOT/app"
NEXT_PUBLIC_BASE_PATH="$BASE_PATH" pnpm build
test -f out/index.html || { echo "static export missing: app/out/index.html" >&2; exit 1; }

if [ ! -d "$SITE_DIR/.git" ]; then
  git clone --quiet "$SITE_REPO" "$SITE_DIR"
fi
cd "$SITE_DIR"
git pull --quiet --ff-only
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R "$ROOT/app/out/." .
touch .nojekyll

git add -A
if git diff --cached --quiet; then
  echo "site unchanged; nothing to publish"
else
  git commit --quiet -m "site: build from $(git -C "$ROOT" rev-parse --short HEAD)"
  git push --quiet origin main
  echo "published $(git rev-parse --short HEAD) to $SITE_REPO"
fi
