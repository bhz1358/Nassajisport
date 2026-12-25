#!/usr/bin/env bash
# The site's own translator: an open model (Gemma 4, Apache 2.0) on this server, no key, no fee.
#   sudo bash deploy/translator.sh           set it up (safe to run again; downloads continue)
#   sudo bash deploy/translator.sh remove    take it away again
# Optional: MODEL=small|large (default: by the free memory), NPM_REGISTRY=https://... as in install.sh
set -euo pipefail

DIR=/opt/nassaji/translator
ENV_FILE=/etc/nassaji.env
OWN_ENV=/etc/nassaji-translator.env
UNIT=/etc/systemd/system/nassaji-translator.service
PORT=8089
LIB=3.22.5 # node-llama-cpp
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

say() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mxx %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "Run with sudo: sudo bash deploy/translator.sh"
[[ -f $ENV_FILE ]] || die "The site is not installed yet; run deploy/install.sh first."

drop_settings() { sed -i '/^TRANSLATE_\(API_URL\|API_KEY\|MODEL\|LOCAL\)=/d' "$ENV_FILE"; }

if [[ "${1:-}" == remove ]]; then
  systemctl disable --now nassaji-translator 2>/dev/null || true
  rm -rf "$DIR" "$UNIT" "$OWN_ENV"
  grep -q '^TRANSLATE_LOCAL=1' "$ENV_FILE" && drop_settings
  systemctl daemon-reload
  systemctl restart nassaji
  say "The translator is removed. Finished translations stay on the site."
  exit 0
fi

if grep -q '^TRANSLATE_API_URL=' "$ENV_FILE" && ! grep -q '^TRANSLATE_LOCAL=1' "$ENV_FILE"; then
  die "Another translation service is set in $ENV_FILE. Delete its TRANSLATE_ lines first."
fi

# ---------------------------------------------------------------- does it fit?
systemctl stop nassaji-translator 2>/dev/null || true # its own memory counts as free
FREE_MB=$(awk '/^MemAvailable/ {print int($2/1024)}' /proc/meminfo)
CORES=$(nproc)
MODEL="${MODEL:-}"
if [[ -z "$MODEL" ]]; then
  if ((FREE_MB >= 8500 && CORES >= 4)); then MODEL=large; else MODEL=small; fi
fi
case "$MODEL" in
  small) NAME=gemma-4-E2B-it; NEED_MB=4500; MAX_MB=5000; SIZE=2841481184; SHA=8e30dff3ac4c8434c49a7036fa15564bdbb6044e42bf04550bf1a096ad7e6a52 ;;
  large) NAME=gemma-4-E4B-it; NEED_MB=7000; MAX_MB=7500; SIZE=4590807392; SHA=a555b900214b477d8880e7832e0b8925e139b0159640036b09fe472b6f2097f2 ;;
  *) die "MODEL must be small or large." ;;
esac
FILE="$DIR/$NAME-Q4_0.gguf"
echo "Free memory: ${FREE_MB} MB, processor cores: ${CORES}, model: ${NAME}"
((FREE_MB >= NEED_MB)) || [[ ! -f "$UNIT" ]] || systemctl start nassaji-translator # the one already here goes on
((FREE_MB >= NEED_MB)) || die "Not enough free memory: ${FREE_MB} MB free, ${NEED_MB} MB needed. Nothing was changed; the site is not affected."
[[ "$(uname -m)" != x86_64 ]] || grep -qw avx2 /proc/cpuinfo || die "This processor has no AVX2: translating would take hours. Nothing was changed."
mkdir -p "$DIR"
HAVE=$(stat -c %s "$FILE" 2>/dev/null || stat -c %s "$FILE.part" 2>/dev/null || echo 0)
DISK_MB=$(df -Pm "$DIR" | awk 'NR==2 {print $4}')
WANT_MB=$(((SIZE - HAVE) / 1048576 + 2500))
((DISK_MB >= WANT_MB)) || die "Not enough disk space: ${DISK_MB} MB free, ${WANT_MB} MB needed."

# ---------------------------------------------------------------- program
say "Installing the program"
case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; *) die "Unsupported CPU: $(uname -m)" ;; esac
cp "$HERE/translator/server.mjs" "$DIR/server.mjs"
echo "{\"private\":true,\"type\":\"module\",\"dependencies\":{\"node-llama-cpp\":\"$LIB\",\"@node-llama-cpp/linux-$ARCH\":\"$LIB\"}}" > "$DIR/package.json"
if [[ "$(node -p "try{require('$DIR/node_modules/node-llama-cpp/package.json').version}catch{''}")" != "$LIB" || ! -d "$DIR/node_modules/@node-llama-cpp/linux-$ARCH" ]]; then
  FLAGS=(--omit=optional --ignore-scripts --no-audit --no-fund)
  [[ -n "${NPM_REGISTRY:-}" ]] && FLAGS+=(--registry "$NPM_REGISTRY")
  (cd "$DIR" && npm install "${FLAGS[@]}") || die "npm could not download the program. Run this again later, or with NPM_REGISTRY set to a mirror."
fi

# ---------------------------------------------------------------- model
fetch() {
  curl -fL --retry 5 --retry-delay 5 --connect-timeout 20 --speed-limit 1000 --speed-time 60 -C - -o "$FILE.part" "$1/ggml-org/$NAME-GGUF/resolve/main/$NAME-Q4_0.gguf"
}
if [[ ! -f "$FILE" ]]; then
  say "Downloading the model ($((SIZE / 1048576)) MB; if it stops, run the same command again and it continues)"
  if [[ "$(stat -c %s "$FILE.part" 2>/dev/null || echo 0)" != "$SIZE" ]]; then
    fetch https://huggingface.co || fetch https://hf-mirror.com || die "The download stopped. Run the same command again: it goes on from where it was."
  fi
  echo "Checking the file ..."
  if ! echo "$SHA  $FILE.part" | sha256sum -c --quiet; then
    rm -f "$FILE.part"
    die "The downloaded file was damaged and is deleted. Run the same command again."
  fi
  mv "$FILE.part" "$FILE"
fi
chown -R nassaji:nassaji "$DIR"

# ---------------------------------------------------------------- service
say "Setting up the service"
KEY=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
# One core stays free for the site.
THREADS=$((CORES > 1 ? CORES - 1 : 1))
(umask 077; printf 'MODEL_FILE=%s\nTRANSLATOR_KEY=%s\nPORT=%s\nTHREADS=%s\nNODE_ENV=production\n' "$FILE" "$KEY" "$PORT" "$THREADS" > "$OWN_ENV")
cat > "$UNIT" <<UNITEOF
[Unit]
Description=Nassaji Sport translator (Persian news into English and Arabic)
After=network.target

[Service]
User=nassaji
WorkingDirectory=$DIR
EnvironmentFile=$OWN_ENV
ExecStart=$(command -v node) $DIR/server.mjs
Restart=on-failure
RestartSec=20
SuccessExitStatus=143
# The site always goes first: lowest priority for the processor, a ceiling for memory, and the
# first to be stopped if the server runs out of it.
Nice=19
CPUWeight=5
IOWeight=5
MemoryMax=${MAX_MB}M
MemorySwapMax=0
OOMScoreAdjust=900
# It only reads its model and talks to this server.
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
IPAddressDeny=any
IPAddressAllow=localhost

[Install]
WantedBy=multi-user.target
UNITEOF
systemctl daemon-reload
systemctl enable nassaji-translator >/dev/null 2>&1
systemctl restart nassaji-translator

say "Trying one sentence (up to a few minutes)"
for _ in $(seq 60); do curl -fs --noproxy '*' "http://127.0.0.1:$PORT/health" >/dev/null && break; sleep 2; done
ANSWER=$(curl -s --noproxy '*' --max-time 900 -H "Authorization: Bearer $KEY" "http://127.0.0.1:$PORT/v1/chat/completions" \
  -d '{"messages":[{"role":"system","content":"Translate this Persian football news into English. نساجی مازندران = Nassaji Mazandaran (a football club), ورزشگاه وطنی = Vatani Stadium, قائمشهر = Qaem Shahr. Answer with only the translation."},{"role":"user","content":"نساجی مازندران در ورزشگاه وطنی قائمشهر پیروز شد."}]}' |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).choices[0].message.content)}catch{}})')
if [[ -z "$ANSWER" ]]; then
  journalctl -u nassaji-translator -n 15 --no-pager || true
  systemctl disable --now nassaji-translator >/dev/null 2>&1 || true
  die "The translator did not answer (see above). It is switched off; the site is not affected."
fi
echo "$ANSWER"

drop_settings
[[ -z "$(tail -c1 "$ENV_FILE")" ]] || echo >> "$ENV_FILE"
printf 'TRANSLATE_API_URL=http://127.0.0.1:%s/v1\nTRANSLATE_API_KEY=%s\nTRANSLATE_MODEL=%s\nTRANSLATE_LOCAL=1\n' "$PORT" "$KEY" "$NAME" >> "$ENV_FILE"
systemctl restart nassaji
say "Translator is running. News are translated one by one, starting within a minute; see the panel, «ترجمه»."
