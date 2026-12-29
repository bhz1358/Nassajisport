#!/usr/bin/env bash
# A second lock in front of the panel (/admin/ and /panel/), in nginx, before the site is even asked.
#   sudo bash deploy/admin-lock.sh password [name]      # asks for a name and password first
#   sudo bash deploy/admin-lock.sh allow 1.2.3.4 …      # these addresses only (VPN or fixed IP);
#                                                       # with a password set: they skip the password
#   sudo bash deploy/admin-lock.sh off                  # takes it all away
# It also limits sign-in tries (10 a minute per address), keeps a log of the panel's visits
# (/var/log/nginx/nassaji-admin.log, without the secret sign-in address) and bans repeated wrong
# passwords (fail2ban). Locked out? Run it with "off" over SSH.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/admin-lock.sh …"; exit 1; }

STATE=/etc/nassaji-admin-lock.conf
HT=/etc/nginx/nassaji-admin.htpasswd
CONF=/etc/nginx/conf.d/nassaji-admin.conf
SNIPPET=/etc/nginx/snippets/nassaji-admin.conf
SECURITY=/etc/nginx/snippets/nassaji-security.conf
SITE=/etc/nginx/sites-available/nassaji
JAIL=/etc/fail2ban/jail.d/nassaji-admin.local
LOG=/var/log/nginx/access.log
[[ -f $SITE ]] || { echo "$SITE not found"; exit 1; }

BAK=$(mktemp -d)
trap 'rm -rf "$BAK"' EXIT
FILES=("$STATE" "$HT" "$CONF" "$SNIPPET" "$SECURITY" "$SITE")
for f in "${FILES[@]}"; do [[ -f $f ]] && cp -p "$f" "$BAK/${f//\//_}"; done
apply() {
  if nginx -t 2>"$BAK/out"; then
    systemctl reload nginx
    sleep 1 # the old workers finish their requests
  else
    cat "$BAK/out"
    for f in "${FILES[@]}"; do
      if [[ -f $BAK/${f//\//_} ]]; then cp -p "$BAK/${f//\//_}" "$f"; else rm -f "$f"; fi
    done
    echo "nginx refused the change; everything is as it was."
    exit 1
  fi
}
no_limit() { [[ -f $SECURITY ]] && sed -i '/zone=ns_admin /d' "$SECURITY"; true; }

IPS=""
# shellcheck disable=SC1090
[[ -f $STATE ]] && . "$STATE"

case "${1:-}" in
  off)
    sed -i '/snippets\/nassaji-admin.conf/d' "$SITE"
    no_limit
    rm -f "$STATE" "$HT" "$CONF" "$SNIPPET"
    apply
    [[ -f $JAIL ]] && { rm -f "$JAIL"; systemctl restart fail2ban 2>/dev/null || true; }
    echo "The extra lock is off; the panel's own sign-in stays as it is."
    exit 0 ;;
  password)
    NAME="${2:-}"
    [[ -n $NAME ]] || read -rp "Name for the extra lock: " NAME
    [[ $NAME =~ ^[A-Za-z0-9._-]{2,40}$ ]] || { echo "Letters, digits, . _ - only."; exit 1; }
    read -rsp "Password (12 characters or more, not the panel's; empty = make one): " PASS; echo
    MADE=""
    if [[ -z $PASS ]]; then PASS=$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | head -c 20); MADE=1; fi
    [[ ${#PASS} -ge 12 ]] || { echo "Too short."; exit 1; }
    printf '%s:%s\n' "$NAME" "$(printf '%s' "$PASS" | openssl passwd -6 -stdin)" > "$HT"
    chown root:www-data "$HT"; chmod 640 "$HT" ;;
  allow)
    shift
    [[ $# -gt 0 ]] || { echo "Give one or more addresses."; exit 1; }
    for ip in "$@"; do [[ $ip =~ ^[0-9a-fA-F.:/]+$ ]] || { echo "Not an address: $ip"; exit 1; }; done
    # Behind a router that hides visitors' addresses, everyone comes from the same private one.
    TOP=$(tail -n 2000 "$LOG" 2>/dev/null | awk '$1 != "127.0.0.1" {n[$1]++; t++} END {for (i in n) if (n[i] > m) {m = n[i]; a = i} if (t > 50 && m / t > 0.8) print a}')
    if [[ $TOP =~ ^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.) ]]; then
      echo "Nothing changed: nearly all visitors reach this server from one address ($TOP, a router or"
      echo "proxy), so addresses can't tell you from others. Use: sudo bash deploy/admin-lock.sh password"
      exit 1
    fi
    IPS="$*" ;;
  refresh) ;;
  *) sed -n '2,11p' "${BASH_SOURCE[0]}"; exit 1 ;;
esac
[[ -n $IPS || -f $HT ]] || { echo "Nothing to set up."; exit 0; }
printf 'IPS=%q\n' "$IPS" > "$STATE"; chmod 600 "$STATE"

{
  echo "# deploy/admin-lock.sh: the extra lock on the panel."
  echo 'geo $ns_admin_ip {'
  echo '    default 0;'
  for ip in $IPS; do echo "    $ip 1;"; done
  echo '}'
  cat <<'EOF'
# $uri is the decoded, tidied address: %61dmin and //admin are the panel too.
map $uri $ns_admin_path { default 0; "~^/((en|ar)/)?(admin|panel)(/|$)" 1; }
map $uri $ns_admin_what { default $uri; "~^/((en|ar)/)?panel/" "/panel/***"; }
map "$request_method:$uri" $ns_admin_key { default ""; "~^POST:/((en|ar)/)?(admin/login|panel)/" $binary_remote_addr; }
limit_req_zone $ns_admin_key zone=ns_admin:5m rate=10r/m;
log_format ns_admin '$time_iso8601 $remote_addr "$remote_user" $request_method $status $ns_admin_what "$http_user_agent"';
EOF
  if [[ -f $HT ]]; then
    echo 'map "$ns_admin_path$ns_admin_ip" $ns_admin_realm { default off; 10 "Panel"; }'
  else
    echo 'map "$ns_admin_path$ns_admin_ip" $ns_admin_no { default 0; 10 1; }'
  fi
} > "$CONF"
{
  echo "# deploy/admin-lock.sh. Included in the site's server blocks."
  # A log of its own here would replace the general one: name both.
  grep -qE '^\s*access_log\s' "$SITE" || echo "access_log $LOG;"
  echo 'access_log /var/log/nginx/nassaji-admin.log ns_admin if=$ns_admin_path;'
  if [[ -f $HT ]]; then
    echo 'auth_basic $ns_admin_realm;'
    echo "auth_basic_user_file $HT;"
  else
    echo 'if ($ns_admin_no) { return 404; }'
  fi
} > "$SNIPPET"
chmod 644 "$CONF" "$SNIPPET"
sed -i '/snippets\/nassaji-admin.conf/d' "$SITE"
sed -i '/^\s*server_name /a\    include snippets/nassaji-admin.conf;' "$SITE"
no_limit
[[ -f $SECURITY ]] && sed -i 's/^\(\s*\)\(limit_req zone=ns_login .*\)/\1\2\n\1limit_req zone=ns_admin burst=8 nodelay;/' "$SECURITY"
# Some nginx packages don't read conf.d/ (harden.sh does the same for its zones).
if ! nginx -T 2>/dev/null | grep -q 'zone=ns_admin:5m' && ! grep -q "nassaji-admin.conf" /etc/nginx/nginx.conf \
  && ! grep -qE '^\s*include\s+/etc/nginx/conf\.d/\*\.conf' /etc/nginx/nginx.conf; then
  sed -i '0,/^\s*http\s*{/s//http {\n    include \/etc\/nginx\/conf.d\/nassaji-admin.conf;/' /etc/nginx/nginx.conf
fi
apply

if [[ -d /etc/fail2ban/jail.d && -f $HT ]]; then
  # Private addresses are routers and proxies here: banning one would shut out every visitor.
  cat > "$JAIL" <<'EOF'
[nginx-http-auth]
enabled = true
port = http,https
logpath = /var/log/nginx/error.log
maxretry = 6
findtime = 10m
bantime = 1h
ignoreip = 127.0.0.1/8 ::1 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16
EOF
  systemctl restart fail2ban 2>/dev/null || true
fi

echo
if [[ -f $HT ]]; then
  echo "The panel now asks for a name and password first${IPS:+ (not from: $IPS)}."
  if [[ -n ${MADE:-} ]]; then echo "  Name: $NAME   Password: $PASS   (write it down; it isn't shown again)"; fi
else
  echo "The panel opens only from: $IPS (others: not found)."
fi
echo "Keep this SSH window open, try the panel in a private window. Trouble? sudo bash deploy/admin-lock.sh off"
