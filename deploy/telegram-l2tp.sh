#!/usr/bin/env bash
# Sends ONLY Telegram's traffic through an L2TP VPN (with or without IPsec), so the site's bots
# can reach api.telegram.org from a server in Iran. Everything else (the site, SSH, Bale, updates)
# keeps using the normal connection.
#
#   sudo bash deploy/telegram-l2tp.sh          # 1st run: creates /etc/nassaji-l2tp.conf to fill in
#   sudo bash deploy/telegram-l2tp.sh          # 2nd run: installs, connects, routes Telegram
#   sudo bash deploy/telegram-l2tp.sh status   # is it up, does Telegram answer
#   sudo bash deploy/telegram-l2tp.sh undo     # removes it all
#
# The VPN's address, username, password and IPsec key go ONLY in /etc/nassaji-l2tp.conf (root, 600).
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/telegram-l2tp.sh"; exit 1; }

CONF=/etc/nassaji-l2tp.conf
NAME=nassaji-tg
PPP_OPTS=/etc/ppp/options.$NAME
HOOK=/etc/ppp/ip-up.d/$NAME
UNIT=/etc/systemd/system/$NAME.service
WATCH=/etc/systemd/system/$NAME-watch
CTL=/var/run/xl2tpd/l2tp-control
# Telegram's own address ranges (core.telegram.org/resources/cidr.txt).
TG_NETS="91.105.192.0/23 91.108.4.0/22 91.108.8.0/22 91.108.12.0/22 91.108.16.0/22 91.108.20.0/22 91.108.56.0/22 95.161.64.0/20 149.154.160.0/20 185.76.151.0/24"
# api.telegram.org's address: Iran's DNS answers with a filter address, so it is fixed in /etc/hosts.
TG_API_IP=149.154.166.110
say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }

tg_ok() { curl -s -m 10 -o /dev/null -w "%{http_code}" https://api.telegram.org/ | grep -qE '^(2|3)[0-9]{2}$'; }

if [[ "${1:-}" == "status" ]]; then
  ip -brief addr show | grep -E '^ppp' || echo "No VPN interface (ppp) is up."
  ip route | grep -E "149\.154\.160\.0/20" || echo "No Telegram route."
  getent hosts api.telegram.org
  if tg_ok; then echo "Telegram: reachable ✅"; else echo "Telegram: NOT reachable ❌"; fi
  exit 0
fi

if [[ "${1:-}" == "undo" ]]; then
  systemctl disable --now "$NAME.service" "$NAME-watch.timer" 2>/dev/null || true
  echo "d $NAME" > "$CTL" 2>/dev/null || true
  ipsec down "$NAME" 2>/dev/null || true
  rm -f "$UNIT" "$WATCH.service" "$WATCH.timer" "$HOOK" "$PPP_OPTS"
  sed -i "/# $NAME/d" /etc/hosts
  for f in /etc/ipsec.conf /etc/ipsec.secrets /etc/xl2tpd/xl2tpd.conf; do
    [[ -f $f.before-$NAME ]] && cp "$f.before-$NAME" "$f"
  done
  for n in $TG_NETS; do ip route del "$n" 2>/dev/null || true; done
  systemctl daemon-reload
  systemctl restart xl2tpd 2>/dev/null || true
  echo "Removed. ($CONF is kept; delete it if you don't need it.)"
  exit 0
fi

if [[ ! -f $CONF ]]; then
  umask 077
  cat > "$CONF" <<'EOF'
# L2TP VPN for Telegram only (deploy/telegram-l2tp.sh). Fill in, save, and run the script again.
# Never paste these values in a chat.
VPN_SERVER=""      # the VPN server's address (IP or host name)
VPN_USER=""        # username
VPN_PASS=""        # password
VPN_PSK=""         # IPsec pre-shared key; leave empty for plain L2TP without IPsec
VPN_L2TP_PORT="1702"  # this end's UDP port (not 1701 if another L2TP client shares the public address)
EOF
  chmod 600 "$CONF"
  echo "Created $CONF. Fill it in with:  nano $CONF   then run this script again."
  exit 0
fi
chmod 600 "$CONF"
# shellcheck disable=SC1090
. "$CONF"
[[ -n "${VPN_SERVER:-}" && -n "${VPN_USER:-}" && -n "${VPN_PASS:-}" ]] || { echo "Fill in VPN_SERVER, VPN_USER and VPN_PASS in $CONF first."; exit 1; }
[[ $VPN_SERVER =~ ^[A-Za-z0-9.:-]+$ ]] || { echo "VPN_SERVER doesn't look like an address."; exit 1; }
for v in VPN_USER VPN_PASS VPN_PSK; do
  [[ "${!v:-}" != *'"'* && "${!v:-}" != *$'\n'* ]] || { echo "$v must not contain double quotes."; exit 1; }
done

say "Stopping the other Telegram VPN setups (if any)"
for u in nassaji-tg-sstp.service nassaji-tg-sstp-watch.timer nassaji-tg-l2tpv3.service; do
  systemctl disable --now "$u" 2>/dev/null || true
done
[[ -x /usr/local/sbin/nassaji-tg-l2tpv3 ]] && /usr/local/sbin/nassaji-tg-l2tpv3 down || true

say "Installing the VPN client"
export DEBIAN_FRONTEND=noninteractive
PKGS=(xl2tpd ppp)
[[ -n "${VPN_PSK:-}" ]] && PKGS+=(strongswan-starter)
apt-get install -y -qq "${PKGS[@]}" >/dev/null || { apt-get update -qq && apt-get install -y -qq "${PKGS[@]}" >/dev/null; }

backup() { [[ -f $1 && ! -f $1.before-$NAME ]] && cp "$1" "$1.before-$NAME" || true; }

if [[ -n "${VPN_PSK:-}" ]]; then
  say "IPsec"
  backup /etc/ipsec.conf; backup /etc/ipsec.secrets
  write_ipsec() { # $1 = ESP proposals for the L2TP channel, $2/$3 = local/remote L2TP ports (traffic selectors)
    cat > /etc/ipsec.conf <<EOF
# deploy/telegram-l2tp.sh
config setup

conn $NAME
    keyexchange=ikev1
    authby=secret
    type=transport
    left=%defaultroute
    leftprotoport=17/${2:-1701}
    rightprotoport=17/${3:-1701}
    right=$VPN_SERVER
    ike=aes256-sha1-modp2048,aes128-sha1-modp2048,aes256-sha256-modp2048,aes256-sha1-modp1024,aes128-sha1-modp1024,3des-sha1-modp1024
    esp=$1
    auto=add
EOF
  }
  printf '%%any %s : PSK "%s"\n' "$VPN_SERVER" "$VPN_PSK" > /etc/ipsec.secrets
  chmod 600 /etc/ipsec.secrets
  # The L2TP channel's encryption: the one saved before, else try the usual ones until the server
  # accepts one (servers differ: with or without PFS, SHA1 or SHA256).
  CANDIDATES=(
    "aes128-sha1,aes256-sha1,3des-sha1,aes128-sha256,aes256-sha256"
    "aes128-sha1-modp2048,aes256-sha1-modp2048,aes128-sha256-modp2048,aes256-sha256-modp2048"
    "aes128-sha1-modp1024,aes256-sha1-modp1024,3des-sha1-modp1024"
    "aes256-sha256-modp2048,aes128-sha256-modp2048"
    "aes128-sha1-ecp256,aes256-sha256-ecp384"
  )
  [[ -n "${VPN_ESP:-}" ]] && CANDIDATES=("$VPN_ESP" "${CANDIDATES[@]}")
  write_ipsec "${CANDIDATES[0]}"
  systemctl restart strongswan-starter 2>/dev/null || systemctl restart ipsec 2>/dev/null || true
  sleep 2
  FOUND=""; FOUND_TS=""
  # Some servers also want other L2TP port selectors (Windows/iOS style «any port»).
  TSS=("1701 1701" "%any 1701" "1701 %any" "%any %any")
  [[ -n "${VPN_TS:-}" ]] && TSS=("$VPN_TS" "${TSS[@]}")
  for ts in "${TSS[@]}"; do
    for esp in "${CANDIDATES[@]}"; do
      # shellcheck disable=SC2086
      write_ipsec "$esp" $ts
      ipsec reload >/dev/null 2>&1 || true
      sleep 1
      ipsec down "$NAME" >/dev/null 2>&1 || true
      OUT=$(ipsec up "$NAME" 2>&1 || true)
      if grep -q "CHILD_SA $NAME{.*} established" <<<"$OUT"; then
        FOUND="$esp"; FOUND_TS="$ts"
        break 2
      fi
      WHY=$(grep -oE "received [A-Z_]+ error notify|NO_PROPOSAL_CHOSEN|INVALID_ID_INFORMATION|no matching proposal|TS_UNACCEPTABLE" <<<"$OUT" | tail -1)
      echo "  refused (ports $ts): $esp ${WHY:+— $WHY}"
    done
  done
  if [[ -z "$FOUND" ]]; then
    echo "The VPN server accepted none of the usual IPsec settings for L2TP. Ask its admin which ESP"
    echo "(encryption/hash/PFS group) it uses, put it in $CONF as VPN_ESP=\"...\" and run again."
    exit 1
  fi
  echo "  IPsec channel up with: $FOUND (ports $FOUND_TS)"
  sed -i '/^VPN_ESP=/d;/^VPN_TS=/d' "$CONF"
  echo "VPN_ESP=\"$FOUND\"" >> "$CONF"
  echo "VPN_TS=\"$FOUND_TS\"" >> "$CONF"
fi

say "L2TP"
modprobe l2tp_ppp 2>/dev/null || true
backup /etc/xl2tpd/xl2tpd.conf
mkdir -p /etc/xl2tpd /var/run/xl2tpd
cat > /etc/xl2tpd/xl2tpd.conf <<EOF
; deploy/telegram-l2tp.sh
[global]
; Another L2TP client behind the same public address may already use port 1701: the router
; would mix up the two tunnels, so this one uses its own port.
port = ${VPN_L2TP_PORT:-1702}

[lac $NAME]
lns = $VPN_SERVER
ppp debug = no
pppoptfile = $PPP_OPTS
length bit = yes
redial = yes
redial timeout = 15
EOF
umask 077
cat > "$PPP_OPTS" <<EOF
ipcp-accept-local
ipcp-accept-remote
refuse-eap
noccp
noauth
mtu 1280
mru 1280
noipdefault
nodefaultroute
connect-delay 5000
ipparam $NAME
name "$VPN_USER"
password "$VPN_PASS"
EOF
chmod 600 "$PPP_OPTS"
umask 022

# When the VPN comes up: Telegram's ranges go through it (and only those).
cat > "$HOOK" <<EOF
#!/bin/sh
# deploy/telegram-l2tp.sh: \$1 = interface, \$6 = ipparam
[ "\$6" = "$NAME" ] || exit 0
for n in $TG_NETS; do ip route replace "\$n" dev "\$1"; done
EOF
chmod 755 "$HOOK"

# api.telegram.org's real address (Iran's DNS gives a filter address instead).
sed -i "/# $NAME/d" /etc/hosts
echo "$TG_API_IP api.telegram.org # $NAME" >> /etc/hosts

say "Service (starts at boot, reconnects by itself)"
cat > "$UNIT" <<EOF
[Unit]
Description=L2TP VPN for Telegram only (Nassaji Sport)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/bash -c '${VPN_PSK:+(systemctl restart strongswan-starter || systemctl restart ipsec) && sleep 3 && ipsec up $NAME && }systemctl restart xl2tpd && sleep 2 && echo "c $NAME" > $CTL'
ExecStop=/bin/bash -c 'echo "d $NAME" > $CTL; ${VPN_PSK:+ipsec down $NAME;} true'

[Install]
WantedBy=multi-user.target
EOF
# Every 2 minutes: if Telegram doesn't answer, connect again.
cat > "$WATCH.service" <<EOF
[Unit]
Description=Reconnect the Telegram VPN when Telegram doesn't answer

[Service]
Type=oneshot
ExecStart=/bin/bash -c 'curl -s -m 10 -o /dev/null https://api.telegram.org/ || systemctl restart $NAME.service'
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
systemctl enable "$NAME.service" "$NAME-watch.timer" >/dev/null
systemctl restart "$NAME.service" || true

say "Checking"
for i in $(seq 1 20); do
  ip -brief addr show | grep -qE '^ppp' && break
  sleep 2
done
ip -brief addr show | grep -E '^ppp' || echo "The VPN didn't come up. See: journalctl -u $NAME -u xl2tpd ${VPN_PSK:+-u strongswan-starter }--since '5 min ago'"
if tg_ok; then
  echo "Telegram: reachable ✅  (the site checks again within 5 minutes; then «ورود با تلگرام» appears)"
  systemctl restart nassaji 2>/dev/null || true
else
  echo "Telegram: still NOT reachable ❌"
fi
