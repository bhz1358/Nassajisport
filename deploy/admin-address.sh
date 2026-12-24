#!/usr/bin/env bash
# Shows the address of the panel's sign-in page (chosen in the panel → «تنظیمات»), when it's lost.
#   sudo bash deploy/admin-address.sh            # show it
#   sudo bash deploy/admin-address.sh --reset    # back to /admin/login/
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/admin-address.sh"; exit 1; }
ENV_FILE="${ENV_FILE:-/etc/nassaji.env}"
DATA_DIR=$(grep -oP '^DATA_DIR=\K.*' "$ENV_FILE" 2>/dev/null || echo /var/lib/nassaji/data)
SITE_URL=$(grep -oP '^SITE_URL=\K.*' "$ENV_FILE" 2>/dev/null || true)
FILE="$DATA_DIR/admin-door.json"
[[ "${1:-}" == "--reset" ]] && rm -f "$FILE"
NAME=$(grep -oP '"name"\s*:\s*"\K[a-z0-9-]+' "$FILE" 2>/dev/null || true)
if [[ -n "$NAME" ]]; then echo "Panel sign-in: ${SITE_URL%/}/panel/$NAME/"; else echo "Panel sign-in: ${SITE_URL%/}/admin/login/"; fi
