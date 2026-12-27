#!/usr/bin/env bash
# Sets the Melipayamak API key for sign-in by text message.
#   sudo bash deploy/sms-key.sh            asks for the key (what you paste is not shown)
#   sudo bash deploy/sms-key.sh remove     turns sign-in by text message off
set -euo pipefail
ENV_FILE="${ENV_FILE:-/etc/nassaji.env}"
[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo bash deploy/sms-key.sh"; exit 1; }
[[ -f $ENV_FILE ]] || { echo "The site is not installed yet; run deploy/install.sh first."; exit 1; }

if [[ "${1:-}" == remove ]]; then
  sed -i '/^MELIPAYAMAK_\(KEY\|BODY_ID\)=/d' "$ENV_FILE"
  systemctl restart nassaji
  echo "Removed. Sign-in by text message is off."
  exit 0
fi

read -rsp "Paste the Melipayamak key and press Enter (nothing is shown): " KEY; echo
KEY="${KEY//[[:space:]]/}"
# The whole address from the console works too: its last part is the key.
KEY="${KEY%/}"; KEY="${KEY##*/}"
[[ $KEY =~ ^[A-Za-z0-9-]{16,64}$ ]] || { echo "This does not look like a key. Nothing was changed."; exit 1; }
read -rp "Pattern number (bodyId), or just Enter if you have none: " BODY
BODY="${BODY//[[:space:]]/}"
[[ -z $BODY || $BODY =~ ^[0-9]{1,10}$ ]] || { echo "The pattern number is digits only. Nothing was changed."; exit 1; }

sed -i '/^MELIPAYAMAK_\(KEY\|BODY_ID\)=/d' "$ENV_FILE"
[[ -z $(tail -c1 "$ENV_FILE") ]] || echo >> "$ENV_FILE"
echo "MELIPAYAMAK_KEY=$KEY" >> "$ENV_FILE"
[[ -z $BODY ]] || echo "MELIPAYAMAK_BODY_ID=$BODY" >> "$ENV_FILE"
systemctl restart nassaji
echo "Saved. Now send a test message from the panel: مسابقهٔ پیش‌بینی > ورود با پیامک"
