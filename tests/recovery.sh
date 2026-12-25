#!/usr/bin/env bash
# Offline rehearsal only. Never connect to a configured database or listen outside loopback.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
for cmd in initdb pg_ctl node; do command -v "$cmd" >/dev/null; done
root=$(mktemp -d /tmp/heydraw-restore.XXXXXXXX)
compiled=$(mktemp -d "$PWD/.recovery.XXXXXXXX")
active=""
cleanup() {
  if [[ -n "$active" ]]; then pg_ctl -D "$active" -m fast -w stop || return; fi
  rm -rf -- "$root" "$compiled"
}
trap cleanup EXIT
unset DATABASE_URL PGHOST PGPORT PGPASSWORD PGSERVICE PGOPTIONS PGUSER PGDATABASE
export HEYDRAW_DRILL="$root" HEYDRAW_COMPILED="$compiled"
./node_modules/.bin/tsc --target es2022 --module commonjs --moduleResolution node --skipLibCheck --esModuleInterop --outDir "$compiled" lib/*.ts
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > "$root/password"
initdb -D "$root/original" -U drill --auth-local=reject --auth-host=scram-sha-256 --pwfile="$root/password" --locale=C -E UTF8 > "$root/setup.log"
start_drill() {
  pg_ctl -D "$1" -l "$root/log" -o "-p 56744 -h 127.0.0.1 -c unix_socket_directories=" -w start || { cat "$root/log"; return 1; }
  active="$1"
}
start_drill "$root/original"
node tests/recovery.mjs populate
pg_ctl -D "$active" -m fast -w stop
active=""
# Use a clean, stopped cluster. Never copy the data directory of a running server.
cp -a "$root/original" "$root/backup"
start=$(date +%s)
cp -a "$root/backup" "$root/restored"
start_drill "$root/restored"
node tests/recovery.mjs check
echo "Offline restore and verification took $(( $(date +%s) - start )) seconds"
