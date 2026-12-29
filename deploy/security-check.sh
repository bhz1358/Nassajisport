#!/usr/bin/env bash
# Checks the server's and the site's safety settings. Changes nothing, prints no secrets.
#   sudo bash deploy/security-check.sh                  # the domain of the installation
#   sudo bash deploy/security-check.sh example.com
set -uo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/security-check.sh"; exit 1; }
ENV_FILE=/etc/nassaji.env
DATA_DIR=$(sed -n 's/^DATA_DIR=//p' "$ENV_FILE" 2>/dev/null | tail -1); DATA_DIR=${DATA_DIR:-/var/lib/nassaji/data}
DOMAIN=${1:-$(. /etc/nassaji-deploy.conf 2>/dev/null && echo "${DOMAIN:-}")}
UNIT=/etc/systemd/system/nassaji.service
APP_DIR=$(sed -n 's/^WorkingDirectory=//p' "$UNIT" 2>/dev/null); APP_DIR=${APP_DIR:-/opt/nassaji/app}
PORT=$(grep -oP '(?<=-p )\d+' "$UNIT" 2>/dev/null || echo 3000)
APP="http://127.0.0.1:$PORT"
BAD=0; WARN=0
ok() { printf '  \033[32mOK\033[0m    %s\n' "$*"; }
bad() { printf '  \033[31mFAIL\033[0m  %s\n' "$*"; BAD=$((BAD + 1)); }
warn() { printf '  \033[33mWARN\033[0m  %s\n' "$*"; WARN=$((WARN + 1)); }
is() { if [[ "$2" == "$3" ]]; then ok "$1: $2"; else bad "$1: $2 (should be $3)"; fi; }

echo "== Headers, one answer at a time"
NAMES="strict-transport-security content-security-policy permissions-policy x-frame-options x-content-type-options referrer-policy"
look() { # address: checks one answer; sets NEXT to where it leads
  local out h n want="$2"
  out=$(curl -sS -m 15 -o /dev/null -D - "$1" 2>&1 | tr -d '\r')
  NEXT=$(sed -n 's/^[Ll]ocation: *//p' <<<"$out" | head -1)
  echo " $1 → $(head -1 <<<"$out" | cut -c1-80)${NEXT:+ → $NEXT}"
  grep -q '^HTTP' <<<"$out" || { warn "no answer from here (a router may not let the server reach its own domain): test from another computer"; return 1; }
  for h in $NAMES; do
    n=$(grep -ic "^$h:" <<<"$out")
    if (( n > 1 )); then bad "$h sent $n times in ONE answer (two sources)"
    elif (( n == 0 )) && [[ -n $want ]]; then bad "$h missing$([[ $h == strict* ]] && echo ' (sudo bash deploy/harden.sh adds it)')"; fi
  done
  if [[ -n $want ]]; then
    grep -i '^content-security-policy:' <<<"$out" | grep -o "script-src [^;]*" | grep -q "unsafe-inline" && bad "script-src still has 'unsafe-inline'" || ok "script-src without 'unsafe-inline'"
  fi
}
if [[ -n $DOMAIN ]]; then
  U="http://$DOMAIN/"
  for _ in 1 2 3; do
    # The page itself (not the hops before it) must have them all.
    if [[ $U == "https://$DOMAIN/" ]]; then look "$U" all; break; fi
    look "$U" "" && [[ -n ${NEXT:-} ]] || break
    U=$NEXT
  done
fi
echo " Who adds headers in nginx (none besides Strict-Transport-Security is expected):"
nginx -T 2>/dev/null | grep -E '^\s*add_header' | sort | uniq -c | sed 's/^/   /'

echo "== Service"
P=$(systemctl show nassaji -p MainPID --value 2>/dev/null)
is "runs as" "$(ps -o user= -p "${P:-0}" 2>/dev/null | tr -d ' ')" nassaji
is "ProtectSystem" "$(systemctl show nassaji -p ProtectSystem --value)" strict
is "NoNewPrivileges" "$(systemctl show nassaji -p NoNewPrivileges --value)" yes
echo "        may write to: $(systemctl show nassaji -p ReadWritePaths --value)"
systemd-analyze security nassaji --no-pager 2>/dev/null | tail -1 | sed 's/^/        /'
if ss -Hltn "sport = :$PORT" | awk '{print $4}' | grep -qvE '^(127\.0\.0\.1|\[::1\]):'; then bad "port $PORT is open to the network"; else ok "port $PORT only on this machine"; fi

echo "== Files"
mode() { [[ -e $1 ]] || return 0; is "$1" "$(stat -c '%U %a' "$1")" "$2"; }
mode "$ENV_FILE" "root 600"
mode /var/backups/nassaji "root 700"
mode "$DATA_DIR" "nassaji 750"
mode /etc/nassaji-l2tp.conf "root 600"
is "code belongs to" "$(stat -c %U "$APP_DIR/package.json" 2>/dev/null)" root
N=$(find "$DATA_DIR" -maxdepth 1 -type f -perm /007 | wc -l); [[ $N == 0 ]] && ok "no data file is readable by other users" || bad "$N data files are readable by other users"
N=$(find /var/backups/nassaji -maxdepth 1 -type f -perm /077 2>/dev/null | wc -l); [[ $N == 0 ]] && ok "backups are root's only" || bad "$N backup files are readable by others (chmod 600)"
SELF=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
[[ $(stat -c %U "$SELF") == root && $SELF != /home/* ]] || warn "updates run as root from $SELF, which another user can change: sudo bash deploy/update-command.sh"

echo "== What strangers can see"
for p in /.env /.git/config /data/users.json /uploads/../users.json /uploads/%2e%2e%2fusers.json /package.json /deploy/install.sh /admin/users/; do
  c=$(curl -s -m 10 --path-as-is -o /dev/null -w '%{http_code}' "$APP$p")
  case $c in 200) bad "$p answers $c" ;; *) ok "$p → $c" ;; esac
done
HOME_PAGE=$(curl -s -m 15 "$APP/"; curl -s -m 10 "$APP/robots.txt"; curl -s -m 10 "$APP/sitemap.xml")
DOOR=$(grep -oP '"name"\s*:\s*"\K[a-z0-9-]+' "$DATA_DIR/admin-door.json" 2>/dev/null || true)
grep -qE '/var/lib/nassaji|/var/backups|/opt/nassaji|/etc/nassaji' <<<"$HOME_PAGE" && bad "a public page names the server's folders" || ok "no server folder in public pages"
if [[ -n $DOOR ]]; then
  grep -qF "$DOOR" <<<"$HOME_PAGE" && bad "a public page holds the panel's address" || ok "the panel's address isn't in public pages"
else warn "the panel is at /admin/login/ (panel → تنظیمات → آدرس ورود به پنل)"; fi
[[ -f /etc/nassaji-admin-lock.conf ]] && ok "the panel's extra lock is on" || warn "no extra lock on the panel: sudo bash deploy/admin-lock.sh password"

echo "== Logs (last 7 days)"
JOURNAL=$(journalctl -u nassaji --since -7d --no-pager -o cat 2>/dev/null)
while IFS='=' read -r k v; do
  [[ $k =~ (TOKEN|KEY|SECRET|PASSWORD)$ && ${#v} -ge 8 ]] || continue
  grep -qF -- "$v" <<<"$JOURNAL" && bad "$k is written in the site's log: change it" || ok "$k isn't in the log"
done < <(grep -E '^[A-Z_]+=' "$ENV_FILE")
N=$(grep -cE ' 401 | 429 ' /var/log/nginx/nassaji-admin.log 2>/dev/null || true); [[ -n $N ]] && echo "        refused at the panel's extra lock: $N (/var/log/nginx/nassaji-admin.log)"

echo "== Sign-in cookie"
C=$(for p in "admin/login" "predict/login" "panel/$DOOR"; do curl -s -m 10 -o /dev/null -D - "$APP/$p/captcha/"; done | grep -i '^set-cookie:' | head -1)
if [[ -n $C ]]; then for f in HttpOnly Secure SameSite; do grep -qi "$f" <<<"$C" && ok "$f" || bad "cookie without $f"; done; fi
grep -q '^INSECURE_COOKIES=1' "$ENV_FILE" && bad "INSECURE_COOKIES=1 is set: remove it (HTTPS is on)"

echo "== Android app"
WANT=$(cut -d' ' -f1 "$SELF/public/nassajisport.apk.sha256" 2>/dev/null)
FILE=$(sha256sum "$APP_DIR/app-files/nassajisport.apk" 2>/dev/null | cut -d' ' -f1)
is "file on the server" "${FILE:-none}" "${WANT:-none}"

echo
echo "$BAD to fix, $WARN to look at."
[[ $BAD == 0 ]]
