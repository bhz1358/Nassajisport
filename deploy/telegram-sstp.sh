#!/usr/bin/env bash
# Sends ONLY Telegram's traffic through an SSTP VPN (looks like HTTPS, so filtering rarely breaks it),
# so the site's bots reach api.telegram.org from a server in Iran. Everything else keeps the normal
# connection. Replaces the L2TP setup (deploy/telegram-l2tp.sh) if it was installed.
#
#   sudo bash deploy/telegram-sstp.sh            # 1st run creates /etc/nassaji-l2tp.conf if missing
#   sudo bash deploy/telegram-sstp.sh            # installs, connects, routes Telegram
#   sudo bash deploy/telegram-sstp.sh status
#   sudo bash deploy/telegram-sstp.sh undo
#
# Uses VPN_SERVER, VPN_USER, VPN_PASS from /etc/nassaji-l2tp.conf (root, 600) and
# VPN_SSTP_PORT (default 449). Never paste these values in a chat.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/telegram-sstp.sh"; exit 1; }

CONF=/etc/nassaji-l2tp.conf
NAME=nassaji-tg
PEER=/etc/ppp/peers/$NAME-sstp
HOOK=/etc/ppp/ip-up.d/$NAME
UNIT=/etc/systemd/system/$NAME-sstp.service
WATCH=/etc/systemd/system/$NAME-sstp-watch
TG_NETS="91.105.192.0/23 91.108.4.0/22 91.108.8.0/22 91.108.12.0/22 91.108.16.0/22 91.108.20.0/22 91.108.56.0/22 95.161.64.0/20 149.154.160.0/20 185.76.151.0/24"
TG_API_IP=149.154.166.110
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
tg_ok() { curl -s -m 10 -o /dev/null -w "%{http_code}" https://api.telegram.org/ | grep -qE '^(2|3)[0-9]{2}$'; }

if [[ "${1:-}" == "status" ]]; then
  systemctl is-active "$NAME-sstp.service" || true
  ip -brief addr show | grep -E '^ppp' || echo "No VPN interface (ppp) is up."
  ip route | grep -E "149\.154\.160\.0/20" || echo "No Telegram route."
  if tg_ok; then echo "Telegram: reachable ✅"; else echo "Telegram: NOT reachable ❌"; fi
  exit 0
fi

if [[ "${1:-}" == "undo" ]]; then
  systemctl disable --now "$NAME-sstp.service" "$NAME-sstp-watch.timer" 2>/dev/null || true
  rm -f "$UNIT" "$WATCH.service" "$WATCH.timer" "$PEER" "$HOOK"
  sed -i "/# $NAME/d" /etc/hosts
  for n in $TG_NETS; do ip route del "$n" 2>/dev/null || true; done
  systemctl daemon-reload
  echo "Removed the SSTP connection."
  exit 0
fi

if [[ ! -f $CONF ]]; then
  umask 077
  cat > "$CONF" <<'EOF'
# VPN for Telegram only. Fill in, save, and run the script again. Never paste these values in a chat.
VPN_SERVER=""      # the VPN server's address (IP or host name)
VPN_USER=""        # username
VPN_PASS=""        # password
VPN_SSTP_PORT="449"
EOF
  chmod 600 "$CONF"
  echo "Created $CONF. Fill it in with:  nano $CONF   then run this script again."
  exit 0
fi
chmod 600 "$CONF"
# shellcheck disable=SC1090
. "$CONF"
PORT="${VPN_SSTP_PORT:-449}"
[[ -n "${VPN_SERVER:-}" && -n "${VPN_USER:-}" && -n "${VPN_PASS:-}" ]] || { echo "Fill in VPN_SERVER, VPN_USER and VPN_PASS in $CONF first."; exit 1; }
[[ $VPN_SERVER =~ ^[A-Za-z0-9.:-]+$ && $PORT =~ ^[0-9]{1,5}$ ]] || { echo "VPN_SERVER or VPN_SSTP_PORT doesn't look right."; exit 1; }
for v in VPN_USER VPN_PASS; do
  [[ "${!v}" != *'"'* && "${!v}" != *$'\n'* ]] || { echo "$v must not contain double quotes."; exit 1; }
done

say "Stopping the L2TP setup (if any)"
systemctl disable --now nassaji-tg.service nassaji-tg-watch.timer 2>/dev/null || true
echo "d $NAME" > /var/run/xl2tpd/l2tp-control 2>/dev/null || true
command -v ipsec >/dev/null && ipsec down "$NAME" >/dev/null 2>&1 || true
systemctl disable --now xl2tpd 2>/dev/null || true

say "Checking that the SSTP port answers"
if ! timeout 8 bash -c "exec 3<>/dev/tcp/$VPN_SERVER/$PORT" 2>/dev/null; then
  echo "Port $PORT on $VPN_SERVER doesn't answer. Turn on the SSTP server on that port (and allow it in the router's firewall), then run again."
  exit 1
fi
echo "Port $PORT answers."

say "Installing the SSTP client"
export DEBIAN_FRONTEND=noninteractive
apt-get install -y -qq sstp-client ppp >/dev/null || { apt-get update -qq && apt-get install -y -qq sstp-client ppp >/dev/null; }
command -v sstpc >/dev/null || { echo "sstp-client could not be installed."; exit 1; }

say "Connection settings"
umask 077
mkdir -p /etc/ppp/peers
cat > "$PEER" <<EOF
# deploy/telegram-sstp.sh
remotename $NAME
linkname $NAME
ipparam $NAME
name "$VPN_USER"
password "$VPN_PASS"
noauth
refuse-eap
noipdefault
nodefaultroute
nodeflate
nobsdcomp
noccp
mtu 1400
mru 1400
lcp-echo-interval 20
lcp-echo-failure 4
EOF
chmod 600 "$PEER"
umask 022

cat > "$HOOK" <<EOF
#!/bin/sh
# deploy/telegram-sstp.sh: \$1 = interface, \$6 = ipparam. Telegram's ranges (and only those) go through the VPN.
[ "\$6" = "$NAME" ] || exit 0
for n in $TG_NETS; do ip route replace "\$n" dev "\$1"; done
EOF
chmod 755 "$HOOK"

sed -i "/# $NAME/d" /etc/hosts
echo "$TG_API_IP api.telegram.org # $NAME" >> /etc/hosts

say "Service (starts at boot, reconnects by itself)"
# --cert-warn: a router's SSTP certificate is usually self-made; Telegram's own traffic inside is TLS anyway.
cat > "$UNIT" <<EOF
[Unit]
Description=SSTP VPN for Telegram only (Nassaji Sport)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/sbin/sstpc --log-stderr --log-level 2 --cert-warn --tls-ext --ipparam $NAME $VPN_SERVER:$PORT call $NAME-sstp nodetach
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
cat > "$WATCH.service" <<EOF
[Unit]
Description=Reconnect the Telegram VPN when Telegram doesn't answer

[Service]
Type=oneshot
ExecStart=/bin/bash -c 'curl -s -m 10 -o /dev/null https://api.telegram.org/ || systemctl restart $NAME-sstp.service'
EOF
cat > "$WATCH.timer" <<EOF
[Unit]
Description=Check the Telegram VPN every 2 minutes

[Timer]
OnBootSec=3min
OnUnitActiveSec=2min

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable "$NAME-sstp.service" "$NAME-sstp-watch.timer" >/dev/null
systemctl restart "$NAME-sstp.service"

say "Checking"
for i in $(seq 1 20); do
  ip -brief addr show | grep -qE '^ppp' && break
  sleep 2
done
ip -brief addr show | grep -E '^ppp' || echo "The VPN didn't come up. See: journalctl -u $NAME-sstp --since '5 min ago' --no-pager | tail -30"
if tg_ok; then
  echo "Telegram: reachable ✅  (the site checks again within 5 minutes; then «ورود با تلگرام» appears)"
  systemctl restart nassaji 2>/dev/null || true
else
  echo "Telegram: still NOT reachable ❌"
fi
