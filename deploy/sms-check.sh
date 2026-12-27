#!/usr/bin/env bash
# Finds out why the site can't reach Melipayamak: the same connections are tried as root and as
# the site itself. Sends no message, changes nothing, and prints no key or password.
#   sudo bash deploy/sms-check.sh
set -uo pipefail
[[ $EUID -eq 0 ]] || { echo "Run with sudo: sudo bash deploy/sms-check.sh"; exit 1; }
SVC=nassaji
PID=$(systemctl show -p MainPID --value $SVC)
SITE_USER=$(systemctl show -p User --value $SVC)
NODE=$(readlink -f "/proc/$PID/exe" 2>/dev/null || command -v node)
echo "== site: user=$SITE_USER node=$("$NODE" -v)"

read -r -d '' JS <<'EOF'
const net = require("net"), dns = require("dns").promises;
const hosts = ["console.melipayamak.com", "rest.payamak-panel.com", "tapi.bale.ai"];
const one = (address) => new Promise((done) => {
  const t = Date.now(), s = net.connect({ host: address, port: 443, family: net.isIP(address) });
  const end = (r) => { clearTimeout(k); s.destroy(); done(r); };
  const k = setTimeout(() => end("TIMEOUT"), 5000);
  s.on("connect", () => end(`ok ${Date.now() - t}ms from ${s.localAddress}`)).on("error", (e) => end(e.code));
});
(async () => {
  await Promise.all(hosts.map(async (h) => {
    const list = await dns.lookup(h, { all: true }).catch((e) => e.code);
    if (!Array.isArray(list)) return console.log(`  ${h}: DNS ${list}`);
    for (const { address } of list) {
      const r = [];
      for (let i = 0; i < 3; i++) r.push(await one(address));
      console.log(`  ${h} ${address}: ${r.join(" | ")}`);
    }
  }));
})();
EOF

echo "== as root"
"$NODE" -e "$JS"
echo "== as the site's user"
runuser -u "$SITE_USER" -- "$NODE" -e "$JS"
echo "== inside the running site (its network and files)"
nsenter -t "$PID" -n -m -S "$(id -u "$SITE_USER")" -G "$(id -g "$SITE_USER")" "$NODE" -e "$JS"
echo "== inside the service's own limits (cgroup)"
systemd-run --quiet --wait --pipe --collect --slice="$(systemctl show -p Slice --value $SVC)" -p User="$SITE_USER" -p EnvironmentFile=/etc/nassaji.env "$NODE" -e "${JS//\$/\$\$}"

echo "== limits of the service"
systemctl show $SVC -p IPAddressAllow -p IPAddressDeny -p RestrictNetworkInterfaces -p PrivateNetwork -p DropInPaths
echo "== proxy settings (names only): root / site"
env | cut -d= -f1 | grep -iE '_proxy$|^NODE_' | tr '\n' ' '; echo "/"
tr '\0' '\n' < "/proc/$PID/environ" | cut -d= -f1 | grep -iE '_proxy$|^NODE_' | tr '\n' ' '; echo
echo "== firewall rules about users or these addresses"
{ iptables-save; nft list ruleset; } 2>/dev/null | grep -iE 'owner|skuid|85\.198\.|46\.245\.|dport 443' | sort -u | head -20
echo "== hosts file and route"
grep -iE 'payamak' /etc/hosts || echo "  nothing about payamak in /etc/hosts"
ip route get 85.198.11.3 uid "$(id -u "$SITE_USER")" | head -1
ip rule | head -8
echo "== done"
