#!/usr/bin/env bash
# Switches HTTP/2 on for the site's HTTPS part. Run by install.sh on every update; safe to repeat.
# If nginx doesn't accept the change, the old config is put back.
# When a front proxy answers HTTPS itself (deploy/edge-proxy.sh), HTTP/2 has to be switched on
# there: copy this file to that server and run it with the proxy's own config file:
#   sudo bash http2.sh /etc/nginx/sites-available/<its config>
set -euo pipefail
CONF="${1:-/etc/nginx/sites-available/nassaji}"
[[ -f $CONF ]] || { echo "$CONF not found"; exit 1; }
CONF=$(readlink -f "$CONF")

if ! grep -qE '^\s*listen\s+[^;]*443\s+ssl' "$CONF"; then
  echo "No HTTPS part in $CONF; HTTP/2 needs HTTPS."
  exit 0
fi
if grep -qE '^\s*(listen\s+[^;]*443\s+ssl[^;]*\shttp2\b|http2\s+on\s*;)' "$CONF"; then
  echo "HTTP/2 is already on."
  exit 0
fi

OLD=$(mktemp)
trap 'rm -f "$OLD"' EXIT
cat "$CONF" > "$OLD"
VERSION=$(nginx -v 2>&1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)
if [[ $(printf '%s\n' 1.25.1 "$VERSION" | sort -V | head -1) == 1.25.1 ]]; then
  # Since 1.25.1 a line of its own, once in each HTTPS server block (before its first 443 listen).
  perl -0pi -e 's/(^[ \t]*server\s*\{(?:(?!^\}).)*?)(^[ \t]*)(listen\s+[^;]*443\s+ssl)/$1$2http2 on;\n$2$3/gms' "$CONF"
else
  sed -i -E 's/^(\s*listen\s+[^;]*443\s+ssl[^;]*);/\1 http2;/' "$CONF"
fi
if nginx -t 2>/dev/null; then
  systemctl reload nginx
  echo "HTTP/2 is on."
else
  nginx -t || true
  cat "$OLD" > "$CONF"
  echo "nginx refused the change; the previous config is back."
  exit 1
fi
