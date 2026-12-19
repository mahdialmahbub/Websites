#!/usr/bin/env bash

# Usage:
#   bash scripts/post-deploy-seo.sh https://hire-me-theta-beryl.vercel.app/
#   SITE_URL=https://hire-me-theta-beryl.vercel.app/ bash scripts/post-deploy-seo.sh

set -u

SITE="${1:-${SITE_URL:-}}"

if [ -z "$SITE" ]; then
  echo "Usage: bash scripts/post-deploy-seo.sh https://hire-me-theta-beryl.vercel.app/"
  exit 2
fi

SITE="${SITE%/}"

case "$SITE" in
  https://*) IS_HTTPS=1 ;;
  http://*) IS_HTTPS=0 ;;
  *) echo "SITE must start with https:// (or http:// for local testing)"; exit 2 ;;
esac

fail=0
CURL=(curl -s --max-time 20)

# Helper functions
chk() {
  local label=$1
  shift
  printf "%-46s" "$label"
  if "$@"; then
    echo "✓"
  else
    echo "✗"
    fail=1
  fi
}

code() {
  "${CURL[@]}" -o /dev/null -w '%{http_code}' "$1"
}

status_is() {
  [ "$(code "$1")" = "$2" ]
}

is_redirect() {
  local c
  c=$(code "$1")
  [ "$c" = 301 ] || [ "$c" = 308 ]
}

contains() {
  grep -qF -- "$2" <<<"$1"
}

matches() {
  grep -qiE -- "$2" <<<"$1"
}

not() {
  ! "$@"
}

star_group_blocks_all() {
  awk '
    {
      line = tolower($0)
      sub(/\r$/, "", line)
    }
    line ~ /^user-agent:/ {
      star = (line ~ /^user-agent:[ \t]*\*[ \t]*$/)
    }
    star && line ~ /^disallow:[ \t]*\/[ \t]*$/ {
      found = 1
    }
    END {
      exit !found
    }
  ' <<<"$ROBOTS"
}

# Fetch required resources
HOME_HTML=$("${CURL[@]}" "$SITE/")
HOME_HEADERS=$("${CURL[@]}" -I "$SITE/")
ROBOTS=$("${CURL[@]}" "$SITE/robots.txt")
SITEMAP=$("${CURL[@]}" "$SITE/sitemap.xml")

echo "SEO Smoke Test: $SITE"
echo

# 1. HTTPS and redirects
chk "Home 200" status_is "$SITE/" 200

if [ "$IS_HTTPS" = 1 ]; then
  chk "HTTP -> HTTPS redirect (301/308)" is_redirect "${SITE/https:/http:}/"
fi

# 2. robots.txt
chk "robots.txt 200" status_is "$SITE/robots.txt" 200
chk "robots.txt: entire site is not blocked" not star_group_blocks_all
chk "robots.txt contains Sitemap directive" matches "$ROBOTS" '^sitemap:'

# 3. Sitemap
chk "sitemap.xml 200" status_is "$SITE/sitemap.xml" 200
chk "sitemap uses production URLs" contains "$SITEMAP" "<loc>$SITE/"

if ! matches "$SITE" 'localhost|127\.0\.0\.1'; then
  chk "sitemap contains no localhost URLs" not matches "$SITEMAP" 'localhost|127\.0\.0\.1'
fi

chk "sitemap includes template pages" matches "$SITEMAP" '<loc>[^<]*/templates/[^/<]+</loc>'
chk "/templates 200" status_is "$SITE/templates" 200

# 4. Homepage metadata
chk "title tag" matches "$HOME_HTML" '<title>[^<]+</title>'
chk "meta description" matches "$HOME_HTML" '<meta[^>]*name="description"'
chk "canonical URL exists" matches "$HOME_HTML" '<link[^>]*rel="canonical"'
chk "canonical URL points to this site" matches "$HOME_HTML" "<link[^>]*rel=\"canonical\"[^>]*href=\"$SITE"
chk "no noindex meta tag" not matches "$HOME_HTML" '<meta[^>]*name="(robots|googlebot)"[^>]*content="[^"]*noindex'
chk "no X-Robots-Tag noindex header" not matches "$HOME_HEADERS" '^x-robots-tag:.*noindex'
chk "og:image exists" matches "$HOME_HTML" '<meta[^>]*property="og:image"'
chk "JSON-LD structured data exists" matches "$HOME_HTML" 'application/ld\+json'

if ! matches "$SITE" 'localhost|127\.0\.0\.1'; then
  chk "HTML contains no localhost URLs" not matches "$HOME_HTML" 'localhost:[0-9]+'
fi

# 5. Required files
chk "manifest.webmanifest 200" status_is "$SITE/manifest.webmanifest" 200
chk "opengraph-image 200" status_is "$SITE/opengraph-image" 200

# 6. 404 handling
chk "404 page returns HTTP 404" status_is "$SITE/__nope__" 404

echo

if [ "$fail" = 0 ]; then
  echo "✓ All checks passed"
else
  echo "✗ One or more checks failed"
fi

exit "$fail"