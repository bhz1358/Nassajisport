#!/usr/bin/env bash
# Runs the site inside a fence (systemd): the whole system is read-only for it, it can write only to
# its data and its cache, and can't see the backups, the settings files or people's home folders.
# Run by install.sh on every update. If the site doesn't answer with it, it is taken away again.
#   sudo bash deploy/sandbox.sh          # on
#   sudo bash deploy/sandbox.sh off      # off, also for later updates (on brings it back)
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/sandbox.sh"; exit 1; }

UNIT=/etc/systemd/system/nassaji.service
DROP=/etc/systemd/system/nassaji.service.d/sandbox.conf
OFF=/etc/nassaji-sandbox.off
[[ -f $UNIT ]] || { echo "$UNIT not found; run deploy/install.sh first."; exit 1; }
DATA_DIR=${DATA_DIR:-/var/lib/nassaji/data}
APP_DIR=$(sed -n 's/^WorkingDirectory=//p' "$UNIT")
PORT=$(grep -oP '(?<=-p )\d+' "$UNIT" || echo 3000)

restart() { systemctl daemon-reload; systemctl restart nassaji; }
answers() {
  for _ in $(seq 1 40); do
    curl -fs -o /dev/null --max-time 5 "http://127.0.0.1:$PORT/" && return 0
    sleep 0.5
  done
  return 1
}

if [[ "${1:-}" == "off" ]]; then
  touch "$OFF"; rm -f "$DROP"; restart
  echo "The fence is off (sudo bash deploy/sandbox.sh on turns it on)."
  exit 0
fi
[[ "${1:-}" == "on" ]] && rm -f "$OFF"
if [[ -f $OFF ]]; then echo "The fence was turned off on this server; left off."; exit 0; fi

mkdir -p "$(dirname "$DROP")"
OLD=""
[[ -f $DROP ]] && OLD=$(cat "$DROP")
cat > "$DROP" <<EOF
# deploy/sandbox.sh
[Service]
ProtectSystem=strict
ReadWritePaths=
ReadWritePaths=$DATA_DIR $APP_DIR/.next/cache
CacheDirectory=nassaji
CacheDirectoryMode=0700
Environment=XDG_CACHE_HOME=/var/cache/nassaji
InaccessiblePaths=-/var/backups/nassaji -/etc/nassaji.env -/etc/nassaji-deploy.conf -/etc/nassaji-l2tp.conf -/etc/livekit.yaml -/etc/letsencrypt -/etc/nginx
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectProc=invisible
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectKernelLogs=true
ProtectControlGroups=true
ProtectClock=true
ProtectHostname=true
NoNewPrivileges=true
CapabilityBoundingSet=
AmbientCapabilities=
RestrictSUIDSGID=true
RestrictRealtime=true
RestrictNamespaces=true
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
LockPersonality=true
RemoveIPC=true
SystemCallArchitectures=native
SystemCallFilter=@system-service
SystemCallErrorNumber=EPERM
UMask=0027
EOF
chmod 644 "$DROP"
if [[ "$OLD" == "$(cat "$DROP")" ]] && [[ $(systemctl show nassaji -p ProtectSystem --value) == strict ]] && answers; then
  echo "The site already runs inside its fence."
  exit 0
fi
restart
if answers; then
  echo "The site runs inside its fence: read-only system, writes only to $DATA_DIR and its cache."
else
  echo "The site did not answer inside the fence; taking it away. Last lines of its log:"
  journalctl -u nassaji -n 15 --no-pager || true
  rm -f "$DROP"
  restart
  answers && echo "The site is running as before."
  exit 1
fi
