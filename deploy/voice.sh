#!/usr/bin/env bash
# Voice rooms: installs the LiveKit sound server next to the site and connects the two.
#   sudo bash deploy/voice.sh                      # asks for the public address if it can't tell
#   sudo bash deploy/voice.sh 1.2.3.4              # the public address visitors reach
#   sudo bash deploy/voice.sh 1.2.3.4 /root/livekit_1.14.1_linux_amd64.tar.gz   # file brought by hand
#   sudo bash deploy/voice.sh remove
# Safe to run again. The sound itself does not go through nginx: UDP 7882 (and TCP 7881 for
# networks that block UDP) must reach this server from the internet.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/voice.sh"; exit 1; }

VERSION=1.14.1
ENV_FILE=/etc/nassaji.env
CONF=/etc/livekit.yaml
BIN=/usr/local/bin/livekit-server
UNIT=/etc/systemd/system/livekit.service
SNIPPET=/etc/nginx/snippets/nassaji-voice.conf
SITE=/etc/nginx/sites-available/nassaji
[[ -f $ENV_FILE ]] || { echo "The site is not installed yet; run deploy/install.sh first."; exit 1; }

if [[ "${1:-}" == remove ]]; then
  sed -i '/^LIVEKIT_\(KEY\|SECRET\)=/d' "$ENV_FILE"
  systemctl restart nassaji
  systemctl disable --now livekit 2>/dev/null || true
  rm -f "$UNIT" "$CONF" "$BIN"
  sed -i '/snippets\/nassaji-voice.conf/d' "$SITE"
  rm -f "$SNIPPET"
  systemctl daemon-reload
  nginx -t && systemctl reload nginx
  if command -v ufw >/dev/null; then ufw delete allow 7882/udp >/dev/null 2>&1 || true; ufw delete allow 7881/tcp >/dev/null 2>&1 || true; fi
  echo "Removed. The voice rooms are off and hidden on the site."
  exit 0
fi

is_ip() { [[ $1 =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; }
is_private() { [[ $1 =~ ^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[01])\.|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.) ]]; }

# ---------------------------------------------------------------- public address
IP="${1:-}"
FILE="${2:-}"
if [[ -z $IP ]]; then
  IP=$(sed -n 's/^ *node_ip: *//p' "$CONF" 2>/dev/null | head -1)
  DOMAIN=$(sed -n 's/^DOMAIN=//p' /etc/nassaji-deploy.conf 2>/dev/null | tr -d "'\"")
  [[ -z $IP && -n $DOMAIN ]] && IP=$(getent ahostsv4 "$DOMAIN" | awk '{print $1; exit}')
  if [[ -z $IP ]] || is_private "$IP"; then
    read -rp "Public address (IPv4) of this server, as the datacenter gave it: " IP
  fi
fi
is_ip "$IP" || { echo "Not an IPv4 address: $IP"; exit 1; }
is_private "$IP" && { echo "$IP is an address inside the datacenter; phones can't reach it. Give the public one."; exit 1; }
echo "Public address: $IP"

# ---------------------------------------------------------------- program
if ! "$BIN" --version 2>/dev/null | grep -qF "$VERSION"; then
  case "$(uname -m)" in x86_64) ARCH=amd64 ;; aarch64) ARCH=arm64 ;; *) echo "Unsupported CPU: $(uname -m)"; exit 1 ;; esac
  TMP=$(mktemp -d)
  trap 'rm -rf "$TMP"' EXIT
  NAME="livekit_${VERSION}_linux_${ARCH}.tar.gz"
  URL="https://github.com/livekit/livekit/releases/download/v$VERSION"
  if [[ -n $FILE ]]; then
    cp "$FILE" "$TMP/$NAME"
  else
    echo "Downloading LiveKit $VERSION"
    if ! { curl -fL --retry 3 --connect-timeout 20 --max-time 900 -o "$TMP/$NAME" "$URL/$NAME" && curl -fsSL --retry 3 --connect-timeout 20 --max-time 60 -o "$TMP/sums" "$URL/checksums.txt"; }; then
      echo
      echo "The download failed; nothing was changed. Get this file on your own computer:"
      echo "  $URL/$NAME"
      echo "copy it to /root on this server, then run:"
      echo "  bash deploy/voice.sh $IP /root/$NAME"
      exit 1
    fi
    (cd "$TMP" && grep -F " $NAME" sums | sed 's/ \*/  /' | sha256sum -c -) || { echo "The downloaded file is damaged (wrong checksum); nothing was changed. Run this again."; exit 1; }
  fi
  tar -xzf "$TMP/$NAME" -C "$TMP" livekit-server
  "$TMP/livekit-server" --version | grep -qF "$VERSION" || { echo "This file is not LiveKit $VERSION for this server; nothing was changed."; exit 1; }
  install -m 755 "$TMP/livekit-server" "$BIN"
fi

# ---------------------------------------------------------------- settings
id -u livekit >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin livekit
KEY=$(sed -n 's/^LIVEKIT_KEY=//p' "$ENV_FILE" | tail -1)
SECRET=$(sed -n 's/^LIVEKIT_SECRET=//p' "$ENV_FILE" | tail -1)
[[ -n $KEY ]] || KEY="ns$(head -c 8 /dev/urandom | od -An -tx1 | tr -d ' \n')"
[[ -n $SECRET ]] || SECRET=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
OLD_UMASK=$(umask)
umask 077
cat > "$CONF" <<EOF
# deploy/voice.sh: voice rooms of the site. Holds a secret; readable by root and livekit only.
port: 7880
# Only nginx on this machine talks to it.
bind_addresses: [127.0.0.1]
rtc:
  udp_port: 7882
  tcp_port: 7881
  use_external_ip: false
  node_ip: $IP
room:
  # Only the site makes rooms.
  auto_create: false
  enabled_codecs: [{mime: audio/opus}, {mime: audio/red}]
token_revocation:
  # Someone sent out of a room can't come back with the entry they had.
  enabled: true
  ttl: 5h
keys:
  $KEY: $SECRET
logging:
  level: warn
EOF
umask "$OLD_UMASK"
chown root:livekit "$CONF" && chmod 640 "$CONF"

cat > "$UNIT" <<EOF
[Unit]
Description=LiveKit sound server (voice rooms of the site)
After=network-online.target
Wants=network-online.target

[Service]
User=livekit
ExecStart=$BIN --config $CONF
Restart=always
# It waits for the rooms to empty before it stops; not longer than this.
TimeoutStopSec=10
RestartSec=3
LimitNOFILE=65536
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable livekit >/dev/null 2>&1
systemctl restart livekit

# ---------------------------------------------------------------- nginx: the connection of the rooms
cat > "$SNIPPET" <<'EOF'
# deploy/voice.sh: the voice rooms' connection (WebSocket). Its address holds the entry token: no log.
location ^~ /voice-rtc/ {
    access_log off;
    proxy_pass http://127.0.0.1:7880/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}
# Its room controls are for the site only (over 127.0.0.1).
location ^~ /voice-rtc/twirp/ { return 404; }
EOF
cp "$SITE" "$SITE.before-voice"
grep -q "snippets/nassaji-voice.conf" "$SITE" || perl -0pi -e 's/^([ \t]*)(location \/ \{[^}]*?proxy_pass)/$1include snippets\/nassaji-voice.conf;\n$1$2/mg' "$SITE"
if nginx -t; then
  systemctl reload nginx
else
  cp "$SITE.before-voice" "$SITE"
  echo "nginx did not accept the change; nginx was left as it was and the voice rooms stay off."
  exit 1
fi

# ---------------------------------------------------------------- firewall
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 7882/udp >/dev/null
  ufw allow 7881/tcp >/dev/null
fi

# ---------------------------------------------------------------- check, then switch on in the site
for _ in $(seq 1 20); do curl -fs -o /dev/null http://127.0.0.1:7880/ && break; sleep 0.5; done
if ! curl -fs -o /dev/null http://127.0.0.1:7880/; then
  journalctl -u livekit -n 20 --no-pager
  echo "The sound server did not start (see above); the voice rooms stay off."
  exit 1
fi
sed -i '/^LIVEKIT_\(KEY\|SECRET\)=/d' "$ENV_FILE"
printf 'LIVEKIT_KEY=%s\nLIVEKIT_SECRET=%s\n' "$KEY" "$SECRET" >> "$ENV_FILE"
systemctl restart nassaji

echo
echo "------------------------------------------------------------"
echo " The sound server is running and the site is connected to it."
if ip -4 -o addr show | grep -qF " $IP/"; then
  echo " This server has the public address $IP itself."
  echo " If the datacenter has its own firewall, open: UDP 7882 and TCP 7881."
else
  LOCAL=$(hostname -I | awk '{print $1}')
  echo " This server is behind the datacenter's router. Ask them for these two"
  echo " forwards (port numbers unchanged):"
  echo "   $IP  UDP 7882  ->  $LOCAL  UDP 7882"
  echo "   $IP  TCP 7881  ->  $LOCAL  TCP 7881"
  echo " Until then fans can open a room page, but the sound does not connect."
fi
echo " Panel: /admin/voice/  (choose who may open rooms)"
echo "------------------------------------------------------------"
