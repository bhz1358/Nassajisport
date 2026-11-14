#!/usr/bin/env bash
# Tells the site that an address is shared by many visitors (e.g. the datacenter's router, when
# the real visitor address doesn't reach the server). Per-address limits are skipped for it in
# nginx and in the site (the admin captcha and account lock still apply), and fail2ban never bans it.
#   sudo bash deploy/shared-ip.sh 172.27.110.1 [more addresses]
#   sudo bash deploy/shared-ip.sh none          # remove the list
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/shared-ip.sh <address>"; exit 1; }
ENV_FILE=/etc/nassaji.env
LIST=/etc/nginx/nassaji-shared-ips.conf
JAIL=/etc/fail2ban/jail.d/nassaji-shared.local
[[ $# -gt 0 ]] || { echo "Give the address, e.g.: sudo bash deploy/shared-ip.sh 172.27.110.1"; exit 1; }

IPS=()
if [[ "$1" != "none" ]]; then
  for ip in "$@"; do
    [[ $ip =~ ^[0-9a-fA-F.:/]+$ ]] || { echo "Not an address: $ip"; exit 1; }
    IPS+=("$ip")
  done
fi

: > "$LIST"
for ip in "${IPS[@]}"; do echo "$ip 1;" >> "$LIST"; done
sed -i '/^SHARED_CLIENT_IPS=/d' "$ENV_FILE"
[[ ${#IPS[@]} -gt 0 ]] && echo "SHARED_CLIENT_IPS=$(IFS=,; echo "${IPS[*]}")" >> "$ENV_FILE"

# nginx limits keyed so that shared addresses aren't limited (older harden.sh versions keyed by address).
LIMITS=/etc/nginx/conf.d/nassaji-limits.conf
if [[ -f $LIMITS ]] && ! grep -q "ns_limit_key" "$LIMITS"; then
  cp "$LIMITS" "$LIMITS.before-shared"
  sed -i 's/limit_req_zone \$binary_remote_addr /limit_req_zone $ns_limit_key /' "$LIMITS"
  sed -i '/^server_tokens off;/a geo $ns_shared {\n    default 0;\n    include /etc/nginx/nassaji-shared-ips.conf;\n}\nmap $ns_shared $ns_limit_key { 1 ""; default $binary_remote_addr; }' "$LIMITS"
fi
if nginx -t; then
  systemctl reload nginx
else
  [[ -f $LIMITS.before-shared ]] && cp "$LIMITS.before-shared" "$LIMITS"
  nginx -t && systemctl reload nginx
  echo "nginx test failed; nginx left as it was."
fi

if [[ -d /etc/fail2ban/jail.d ]]; then
  if [[ ${#IPS[@]} -gt 0 ]]; then
    printf '[DEFAULT]\nignoreip = 127.0.0.1/8 ::1 %s\n' "${IPS[*]}" > "$JAIL"
  else
    rm -f "$JAIL"
  fi
  systemctl restart fail2ban 2>/dev/null || true
  for ip in "${IPS[@]}"; do fail2ban-client unban "$ip" >/dev/null 2>&1 || true; done
fi
systemctl restart nassaji
echo "Shared addresses: ${IPS[*]:-none}"
