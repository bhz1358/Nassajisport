#!/usr/bin/env bash
# For a front proxy that passes HTTPS through untouched (nginx "stream" with proxy_protocol) and
# forwards plain HTTP: the certificate stays on this server (certbot renews it here).
#   sudo bash deploy/edge-passthrough.sh 172.27.110.4     # the proxy's address
#   sudo bash deploy/edge-passthrough.sh undo
# Afterwards:
#   - port 443 expects the PROXY protocol header from the proxy (the visitor's real address);
#   - port 80 sends every visitor to HTTPS (Let's Encrypt renewals still work there);
#   - fail2ban never bans the proxy.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/edge-passthrough.sh <proxy address>"; exit 1; }

SITE=/etc/nginx/sites-available/nassaji
EDGE=/etc/nginx/conf.d/nassaji-edge.conf
JAIL=/etc/fail2ban/jail.d/nassaji-edge.local
BACKUP=$SITE.before-passthrough

if [[ "${1:-}" == "undo" ]]; then
  [[ -f $BACKUP ]] && cp "$BACKUP" "$SITE"
  [[ -f $EDGE.before-passthrough ]] && cp "$EDGE.before-passthrough" "$EDGE"
  nginx -t && systemctl reload nginx
  echo "Back to the previous nginx setup."
  exit 0
fi

PROXY="${1:-}"
[[ $PROXY =~ ^[0-9a-fA-F.:/]+$ ]] || { echo "Give the proxy's address, e.g.: sudo bash deploy/edge-passthrough.sh 172.27.110.4"; exit 1; }
[[ -f $SITE ]] || { echo "$SITE not found"; exit 1; }
grep -qE 'listen\s+[^;]*443' "$SITE" || { echo "No HTTPS block in $SITE (run certbot first)."; exit 1; }

[[ -f $BACKUP ]] || cp "$SITE" "$BACKUP"
[[ -f $EDGE && ! -f $EDGE.before-passthrough ]] && cp "$EDGE" "$EDGE.before-passthrough"

# Real addresses: X-Forwarded-For on port 80 (from the proxy's HTTP part), the PROXY protocol on 443.
# $ns_from_edge is 0 for everyone now, so port 80 always sends visitors to HTTPS.
cat > "$EDGE" <<EOF
# deploy/edge-passthrough.sh: front proxy $PROXY (HTTP forwarded, HTTPS passed through).
set_real_ip_from $PROXY;
real_ip_header X-Forwarded-For;
real_ip_recursive on;
geo \$ns_from_edge { default 0; }
map \$ns_from_edge \$ns_proto { default \$scheme; }
EOF

python3 - "$SITE" "$PROXY" <<'PY'
import re, sys
path, proxy = sys.argv[1], sys.argv[2]
text = open(path).read()
def fix_listen(m):
    line = m.group(0)
    return line if "proxy_protocol" in line else line.replace(" ssl", " ssl proxy_protocol", 1)
text = re.sub(r"listen\s+[^;]*443\s+ssl[^;]*;", fix_listen, text)
# In each HTTPS block, take the visitor's address from the PROXY protocol header.
def add_realip(block):
    if "real_ip_header proxy_protocol" in block:
        return block
    return re.sub(r"(server_name[^;]*;)", r"\1\n    set_real_ip_from " + proxy + r";\n    real_ip_header proxy_protocol;", block, count=1)
out, depth, start, last = [], 0, None, 0
for i, ch in enumerate(text):
    if ch == "{":
        if depth == 0:
            start = text.rfind("server", 0, i)
        depth += 1
    elif ch == "}":
        depth -= 1
        if depth == 0 and start is not None:
            block = text[start:i + 1]
            if re.search(r"listen\s+[^;]*443", block):
                block = add_realip(block)
            out.append(text[last:start] + block)
            last = i + 1
            start = None
out.append(text[last:])
open(path, "w").write("".join(out))
PY

if nginx -t; then
  systemctl reload nginx
else
  echo "nginx config test failed; restoring."
  cp "$BACKUP" "$SITE"
  [[ -f $EDGE.before-passthrough ]] && cp "$EDGE.before-passthrough" "$EDGE"
  nginx -t && systemctl reload nginx
  exit 1
fi
if [[ -d /etc/fail2ban/jail.d ]]; then
  printf '[DEFAULT]\nignoreip = 127.0.0.1/8 ::1 %s\n' "$PROXY" > "$JAIL"
  systemctl restart fail2ban 2>/dev/null || true
  fail2ban-client unban "$PROXY" >/dev/null 2>&1 || true
fi
echo
echo "Done: HTTPS comes through the proxy with the PROXY protocol; HTTP goes to HTTPS."
grep -nE 'listen|real_ip' "$SITE" | sed 's/^/  /'
