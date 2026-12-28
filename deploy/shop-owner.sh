#!/usr/bin/env bash
# Chooses the only panel account that sees and manages the shop (until it is opened to everyone).
#   bash deploy/shop-owner.sh              # lists the panel accounts and the current owner
#   bash deploy/shop-owner.sh someone      # makes "someone" the owner
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/shop-owner.sh"; exit 1; }
DATA_DIR=$(grep -oP '^DATA_DIR=\K.*' "${ENV_FILE:-/etc/nassaji.env}" 2>/dev/null || echo /var/lib/nassaji/data)
DIR="$DATA_DIR" NAME="${1:-}" node -e '
const fs = require("fs"), dir = process.env.DIR, file = dir + "/shop-owner.json";
const users = JSON.parse(fs.readFileSync(dir + "/users.json", "utf8"));
let owner; try { owner = JSON.parse(fs.readFileSync(file, "utf8")).username; } catch {}
if (process.env.NAME) {
  const u = users.find((x) => x.username.toLowerCase() === process.env.NAME.toLowerCase());
  if (!u) { console.error("No such account."); process.exitCode = 2; }
  else { owner = u.username; fs.writeFileSync(file, JSON.stringify({ username: owner }) + "\n"); }
}
console.log("Shop owner: " + (owner || "nobody yet"));
console.log("Panel accounts:");
for (const u of users) console.log("  " + u.username + (u.name ? " (" + u.name + ")" : "") + " - " + (u.role || "admin"));
'
[[ -f "$DATA_DIR/shop-owner.json" ]] && chown --reference="$DATA_DIR/users.json" "$DATA_DIR/shop-owner.json"
