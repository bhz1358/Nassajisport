#!/usr/bin/env bash
# Makes the command "sudo nassaji-update": the site is updated without a root shell, from a copy of
# the code only root can change (a copy in a user's home could be changed by anyone who gets into
# that account, and would then run as root).
#   sudo bash deploy/update-command.sh              # make the command
#   sudo bash deploy/update-command.sh <user>       # and let <user> run it, and nothing else, as root
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run as root: sudo bash deploy/update-command.sh"; exit 1; }
REPO="${REPO:-https://github.com/bhz1358/Nassajisport.git}"
SRC=/opt/nassaji-src
CMD=/usr/local/sbin/nassaji-update

if [[ ! -d $SRC/.git ]]; then
  NEW=$(mktemp -d /opt/nassaji-src.XXXXXX)
  git clone -q --branch main --single-branch --depth 50 "$REPO" "$NEW" || { rm -rf "$NEW"; echo "Could not get the code; nothing was changed."; exit 1; }
  mv "$NEW" "$SRC"
fi
chown -R root:root "$SRC"
chmod 700 "$SRC"

cat > "$CMD" <<'EOF'
#!/usr/bin/env bash
# deploy/update-command.sh: brings the newest version of the site. The update goes on if the
# connection drops; its log is /var/log/nassaji-update.log.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Run: sudo nassaji-update"; exit 1; }
[[ $# -eq 0 ]] || { echo "nassaji-update takes no options."; exit 1; }
cd /opt/nassaji-src
umask 077
OLD=$(git rev-parse --short HEAD)
git fetch -q origin main
# Only what comes after the version here; a rewritten history is refused.
git merge -q --ff-only FETCH_HEAD || { echo "The code on GitHub doesn't follow this version; nothing was changed."; exit 1; }
echo "$OLD → $(git rev-parse --short HEAD)"
git --no-pager log --format='  %h %s' "$OLD..HEAD" | head -20
LOG=/var/log/nassaji-update.log
: > "$LOG"
setsid nohup bash -c 'bash deploy/update.sh; echo "exit $?"' >> "$LOG" 2>&1 < /dev/null &
tail --pid=$! -n +1 -f "$LOG"
grep -qx "exit 0" "$LOG"
EOF
chown root:root "$CMD"
chmod 755 "$CMD"
echo "Made: sudo nassaji-update"

if [[ -n "${1:-}" ]]; then
  id "$1" >/dev/null
  T=$(mktemp)
  echo "$1 ALL=(root) $CMD \"\"" > "$T"
  visudo -cqf "$T"
  install -m 440 -o root -g root "$T" /etc/sudoers.d/nassaji-update
  rm -f "$T"
  echo "$1 may run it (with their own password)."
  id -nG "$1" | tr ' ' '\n' | grep -qxE 'sudo|admin' && echo "Note: $1 is still in the sudo group and can do everything as root."
fi
exit 0
