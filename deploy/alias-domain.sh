#!/usr/bin/env bash
# A second domain (e.g. nassajisport.ir) that sends visitors to the main one (nassajisport.com)
# with a permanent redirect, over HTTP and HTTPS. Its own certificate is taken and renewed here.
# For the setup behind the front proxy (deploy/edge-passthrough.sh): the proxy must send this
# domain's HTTP (port 80) and HTTPS (port 443, PROXY protocol) to this server, like the main one.
#   sudo bash deploy/alias-domain.sh nassajisport.ir
#   sudo bash deploy/alias-domain.sh undo nassajisport.ir
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/alias-domain.sh <domain>"; exit 1; }
DEPLOY_CONF=/etc/nassaji-deploy.conf
# shellcheck disable=SC1090
[[ -f $DEPLOY_CONF ]] && . "$DEPLOY_CONF"
MAIN="${DOMAIN:-}"
[[ -n "$MAIN" ]] || { echo "The main domain isn't set up yet (run install.sh with DOMAIN and EMAIL first)."; exit 1; }

if [[ "${1:-}" == "undo" ]]; then
  A="${2:?domain}"
  rm -f "/etc/nginx/sites-enabled/nassaji-alias-$A" "/etc/nginx/sites-available/nassaji-alias-$A"
  nginx -t && systemctl reload nginx
  echo "Removed the redirect for $A (its certificate stays in /etc/letsencrypt)."
  exit 0
fi

A="${1:-}"
[[ $A =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "Give the domain, e.g.: sudo bash deploy/alias-domain.sh nassajisport.ir"; exit 1; }
[[ "$A" != "$MAIN" ]] || { echo "$A is already the main domain."; exit 1; }
NAMES=("$A")
getent hosts "www.$A" >/dev/null && NAMES+=("www.$A")
getent hosts "$A" >/dev/null || { echo "$A has no DNS record yet; set its A record first."; exit 1; }

CONF=/etc/nginx/sites-available/nassaji-alias-$A
mkdir -p /var/www/html
PP=""
grep -qE 'listen\s+[^;]*443\s+ssl\s+proxy_protocol' /etc/nginx/sites-available/nassaji 2>/dev/null && PP=" proxy_protocol"

write_http() {
  cat > "$CONF" <<EOF
# deploy/alias-domain.sh: $A → https://$MAIN
server {
    listen 80;
    server_name ${NAMES[*]};
    location /.well-known/acme-challenge/ { root /var/www/html; }
    location / { return 301 https://$MAIN\$request_uri; }
}
EOF
}
write_http
ln -sf "$CONF" "/etc/nginx/sites-enabled/nassaji-alias-$A"
nginx -t && systemctl reload nginx

# Certificate for the alias (renewed by certbot's timer through the same port-80 block).
ARGS=()
for n in "${NAMES[@]}"; do ARGS+=(-d "$n"); done
if certbot certonly --webroot -w /var/www/html "${ARGS[@]}" --cert-name "$A" --non-interactive --agree-tos -m "${EMAIL:-admin@$MAIN}" \
    --keep-until-expiring --deploy-hook "systemctl reload nginx"; then
  cat >> "$CONF" <<EOF
server {
    listen 443 ssl$PP;
    server_name ${NAMES[*]};
    ssl_certificate /etc/letsencrypt/live/$A/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$A/privkey.pem;
    return 301 https://$MAIN\$request_uri;
}
EOF
  if nginx -t; then
    # A full restart: a reload didn't always pick up the new HTTPS server block.
    systemctl restart nginx
    echo "Done: http(s)://$A → https://$MAIN"
  else
    write_http
    nginx -t && systemctl reload nginx
    echo "HTTPS part failed the nginx test; only the HTTP redirect is on."
  fi
else
  echo "Certificate for $A failed (does its port 80 reach this server through the proxy?). The HTTP redirect is on."
fi
