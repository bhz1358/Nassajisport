#!/usr/bin/env bash
# Sends ONLY Telegram's traffic through a static L2TPv3 tunnel over UDP (Linux "ip l2tp", no PPP,
# no username) to a MikroTik "l2tp-ether" interface in unmanaged mode. The router gives the tunnel
# internet access (NAT); everything else on this server keeps its normal connection.
# Replaces the L2TPv2/IPsec and SSTP setups (deploy/telegram-l2tp.sh, deploy/telegram-sstp.sh).
#
#   sudo bash deploy/telegram-l2tpv3.sh            # set up (reads /etc/nassaji-l2tp.conf)
#   sudo bash deploy/telegram-l2tpv3.sh status
#   sudo bash deploy/telegram-l2tpv3.sh undo
#
# Settings in /etc/nassaji-l2tp.conf (defaults in brackets):
#   VPN_SERVER            the router's public address
#   V3_SESSION_ID [100]   the same number on both sides (MikroTik local- and remote-session-id)
#   V3_PORT [1701]        UDP port on both sides
#   V3_LOCAL_IP [10.99.0.2/30]  this end's tunnel address;  V3_PEER_IP [10.99.0.1] the router's end
#   V3_PUBLIC_IP          this server's address as the router sees it (only for the printed MikroTik command)
#   V3_USE_COOKIE=yes + V3_COOKIE  optional session cookie (8/16 hex digits). Off by default: RouterOS 7
#                         has no setting for the cookie's value, so both ends must leave it off there.
# L2TPv3 has no encryption of its own; Telegram's traffic inside it is TLS.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/telegram-l2tpv3.sh"; exit 1; }

CONF=/etc/nassaji-l2tp.conf
NAME=nassaji-tg
UPSCRIPT=/usr/local/sbin/$NAME-l2tpv3
UNIT=/etc/systemd/system/$NAME-l2tpv3.service
IFACE=l2tpv3tg
TG_NETS="91.105.192.0/23 91.108.4.0/22 91.108.8.0/22 91.108.12.0/22 91.108.16.0/22 91.108.20.0/22 91.108.56.0/22 95.161.64.0/20 149.154.160.0/20 185.76.151.0/24"
TG_API_IP=149.154.166.110
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
tg_ok() { curl -s -m 10 -o /dev/null -w "%{http_code}" https://api.telegram.org/ | grep -qE '^(2|3)[0-9]{2}$'; }

if [[ "${1:-}" == "status" ]]; then
  systemctl is-active "$NAME-l2tpv3.service" || true
  ip -brief addr show "$IFACE" 2>/dev/null || echo "No tunnel interface."
  ip route | grep -E "149\.154\.160\.0/20" || echo "No Telegram route."
  # shellcheck disable=SC1090
  . "$CONF" 2>/dev/null || true
  ping -c 2 -W 2 "${V3_PEER_IP:-10.99.0.1}" >/dev/null 2>&1 && echo "Router end of the tunnel: answers ✅" || echo "Router end of the tunnel: no answer ❌"
  if tg_ok; then echo "Telegram: reachable ✅"; else echo "Telegram: NOT reachable ❌"; fi
  exit 0
fi

if [[ "${1:-}" == "undo" ]]; then
  systemctl disable --now "$NAME-l2tpv3.service" 2>/dev/null || true
  [[ -x $UPSCRIPT ]] && "$UPSCRIPT" down || true
  rm -f "$UNIT" "$UPSCRIPT"
  sed -i "/# $NAME/d" /etc/hosts
  systemctl daemon-reload
  echo "Removed the L2TPv3 tunnel."
  exit 0
fi

[[ -f $CONF ]] || { echo "Missing $CONF (VPN_SERVER=...). Create it with: nano $CONF"; exit 1; }
chmod 600 "$CONF"
# shellcheck disable=SC1090
. "$CONF"
SERVER="${VPN_SERVER:-}"
SID="${V3_SESSION_ID:-100}"
PORT="${V3_PORT:-1701}"
LOCAL_IP="${V3_LOCAL_IP:-10.99.0.2/30}"
PEER_IP="${V3_PEER_IP:-10.99.0.1}"
[[ $SERVER =~ ^[0-9.]+$ ]] || { echo "VPN_SERVER in $CONF must be the router's IPv4 address."; exit 1; }
[[ $SID =~ ^[0-9]+$ && $PORT =~ ^[0-9]+$ ]] || { echo "V3_SESSION_ID and V3_PORT must be numbers."; exit 1; }
# Optional cookie (MikroTik RouterOS 7 has no setting for its value, so it's off unless set).
COOKIE=""
[[ "${V3_USE_COOKIE:-no}" == "yes" ]] && COOKIE=$(echo "${V3_COOKIE:-}" | tr 'A-F' 'a-f' | sed 's/^0x//')
[[ -z "$COOKIE" || $COOKIE =~ ^([0-9a-f]{8}|[0-9a-f]{16})$ ]] || { echo "V3_COOKIE must be 8 or 16 hex digits (or empty)."; exit 1; }
COOKIE_ARGS=""
[[ -n "$COOKIE" ]] && COOKIE_ARGS="cookie $COOKIE peer_cookie $COOKIE"
MY_PUBLIC="${V3_PUBLIC_IP:-93.118.165.183}"

say "Stopping the other VPN setups (if any)"
for u in nassaji-tg.service nassaji-tg-watch.timer nassaji-tg-sstp.service nassaji-tg-sstp-watch.timer xl2tpd.service; do
  systemctl disable --now "$u" 2>/dev/null || true
done
command -v ipsec >/dev/null && ipsec down "$NAME" >/dev/null 2>&1 || true

say "Kernel support"
modprobe l2tp_eth && modprobe l2tp_netlink || { echo "This kernel has no L2TPv3 (l2tp_eth) support."; exit 1; }
echo -e "l2tp_eth\nl2tp_netlink" > /etc/modules-load.d/$NAME-l2tpv3.conf

say "Tunnel"
cat > "$UPSCRIPT" <<EOF
#!/bin/bash
# deploy/telegram-l2tpv3.sh: brings the L2TPv3 tunnel up or down.
SRC=\$(ip route get $SERVER | grep -oP 'src \K[0-9.]+')
down() {
  for n in $TG_NETS; do ip route del "\$n" 2>/dev/null; done
  ip l2tp del session tunnel_id $SID session_id $SID 2>/dev/null
  ip l2tp del tunnel tunnel_id $SID 2>/dev/null
  true
}
if [ "\$1" = down ]; then down; exit 0; fi
down
ip l2tp add tunnel tunnel_id $SID peer_tunnel_id $SID encap udp local "\$SRC" remote $SERVER udp_sport $PORT udp_dport $PORT
ip l2tp add session name $IFACE tunnel_id $SID session_id $SID peer_session_id $SID l2spec_type none $COOKIE_ARGS
ip link set $IFACE mtu 1400 up
ip addr replace $LOCAL_IP dev $IFACE
for n in $TG_NETS; do ip route replace "\$n" via $PEER_IP dev $IFACE; done
EOF
chmod 755 "$UPSCRIPT"

# A ping through the tunnel every 15 s keeps the NAT on the way open (L2TPv3 has no keepalive);
# if the tunnel is gone the service restarts and builds it again.
cat > "$UNIT" <<EOF
[Unit]
Description=L2TPv3 tunnel for Telegram only (Nassaji Sport)
After=network-online.target
Wants=network-online.target

[Service]
ExecStartPre=$UPSCRIPT up
ExecStart=/bin/ping -n -i 15 $PEER_IP
ExecStopPost=$UPSCRIPT down
Restart=always
RestartSec=15

[Install]
WantedBy=multi-user.target
EOF
sed -i "/# $NAME/d" /etc/hosts
echo "$TG_API_IP api.telegram.org # $NAME" >> /etc/hosts
systemctl daemon-reload
systemctl enable "$NAME-l2tpv3.service" >/dev/null
systemctl restart "$NAME-l2tpv3.service"

say "On the MikroTik (RouterOS 7), if not done yet"
echo "/interface l2tp-ether add name=l2tpv3-iran connect-to=${MY_PUBLIC:-THIS-SERVER-PUBLIC-IP} local-address=$SERVER l2tp-proto-version=l2tpv3-udp unmanaged-mode=yes local-tunnel-id=$SID remote-tunnel-id=$SID local-session-id=$SID remote-session-id=$SID use-l2-specific-sublayer=no cookie-length=0 digest-hash=none mtu=1400"
echo "/ip address add address=$PEER_IP/30 interface=l2tpv3-iran"
echo "  (connect-to = the address the router sees this server coming from; in the router log it was 93.118.165.183)"

say "Checking"
sleep 4
ip -brief addr show "$IFACE" || true
if ping -c 3 -W 2 "$PEER_IP" >/dev/null 2>&1; then echo "Router end of the tunnel: answers ✅"; else echo "Router end of the tunnel: no answer ❌ (check the MikroTik side)"; fi
if tg_ok; then
  echo "Telegram: reachable ✅  (the site checks again within 5 minutes; then «ورود با تلگرام» appears)"
  systemctl restart nassaji 2>/dev/null || true
else
  echo "Telegram: still NOT reachable ❌"
fi
