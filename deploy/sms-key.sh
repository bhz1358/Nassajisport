#!/usr/bin/env bash
# Sets the Melipayamak API key for sign-in by text message.
#   sudo bash deploy/sms-key.sh            asks for the key (what you paste is not shown)
#   sudo bash deploy/sms-key.sh remove     turns sign-in by text message off
set -euo pipefail
ENV_FILE="${ENV_FILE:-/etc/nassaji.env}"
[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo bash deploy/sms-key.sh"; exit 1; }
[[ -f $ENV_FILE ]] || { echo "The site is not installed yet; run deploy/install.sh first."; exit 1; }

if [[ "${1:-}" == remove ]]; then
  sed -i '/^MELIPAYAMAK_\(KEY\|USER\|FROM\|BODY_ID\)=/d' "$ENV_FILE"
  systemctl restart nassaji
  echo "Removed. Sign-in by text message is off."
  exit 0
fi

OLD=$(sed -n 's/^MELIPAYAMAK_KEY=//p' "$ENV_FILE" | tail -1)
read -rsp "1) Paste the Melipayamak key and press Enter (nothing is shown)${OLD:+; just Enter keeps the saved one}: " KEY; echo
KEY="${KEY//[[:space:]]/}"
KEY="${KEY:-$OLD}"
# The whole address from the console works too: its last part is the key.
KEY="${KEY%/}"; KEY="${KEY##*/}"
[[ $KEY =~ ^[A-Za-z0-9-]{16,64}$ ]] || { echo "This does not look like a key. Nothing was changed."; exit 1; }

echo "2) Is this the APIKey of the SMS panel itself? Then type the panel's username."
read -rp "   A key made in console.melipayamak.com: just Enter: " NAME
NAME="${NAME//[[:space:]]/}"
[[ -z $NAME || $NAME =~ ^[A-Za-z0-9._@+-]{2,64}$ ]] || { echo "The username has other characters than expected. Nothing was changed."; exit 1; }

read -rp "3) Pattern number (bodyId), or just Enter if you have none: " BODY
BODY="${BODY//[[:space:]]/}"
[[ -z $BODY || $BODY =~ ^[0-9]{1,10}$ ]] || { echo "The pattern number is digits only. Nothing was changed."; exit 1; }

LINE=""
if [[ -n $NAME && -z $BODY ]]; then
  read -rp "4) Your own SMS line number (needed without a pattern): " LINE
  LINE="${LINE//[[:space:]]/}"
  [[ $LINE =~ ^[+]?[0-9]{4,16}$ ]] || { echo "With the panel's key a pattern number or your own line is needed. Nothing was changed."; exit 1; }
fi

sed -i '/^MELIPAYAMAK_\(KEY\|USER\|FROM\|BODY_ID\)=/d' "$ENV_FILE"
[[ -z $(tail -c1 "$ENV_FILE") ]] || echo >> "$ENV_FILE"
echo "MELIPAYAMAK_KEY=$KEY" >> "$ENV_FILE"
[[ -z $NAME ]] || echo "MELIPAYAMAK_USER=$NAME" >> "$ENV_FILE"
[[ -z $LINE ]] || echo "MELIPAYAMAK_FROM=$LINE" >> "$ENV_FILE"
[[ -z $BODY ]] || echo "MELIPAYAMAK_BODY_ID=$BODY" >> "$ENV_FILE"
systemctl restart nassaji
echo "Saved. Now send a test message from the panel: مسابقهٔ پیش‌بینی > ورود با پیامک"
