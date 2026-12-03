#!/bin/sh
set -eu
umask 077

prompt_password=
if [ "${1:-}" = "--prompt-password" ]; then
  prompt_password=1
  shift
fi
destination=${1:?Usage: scripts/backup-db.sh [--prompt-password] /private/path/outside/repository}
: "${PGHOST:?Set PGHOST from the Supabase connection dialog}"
: "${PGDATABASE:?Set PGDATABASE}"
: "${PGUSER:?Set PGUSER}"
: "${PGSSLMODE:=verify-full}"
export PGSSLMODE
# Use the declared endpoint, even when called from a shell with a saved service.
unset PGSERVICE PGHOSTADDR

mkdir -p "$destination"
destination=$(cd "$destination" && pwd -P)
repo=$(cd "$(dirname "$0")/.." && pwd -P)
case "$destination/" in
  "$repo/"*) printf '%s\n' 'Choose an encrypted directory outside this repository.' >&2; exit 2 ;;
esac

folder=$(mktemp -d "$destination/rajan-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
archive="$folder/database.dump"
trap 'printf "%s\n" "Backup incomplete. Do not use $folder for recovery." >&2' EXIT
set -- --host="$PGHOST" --port="${PGPORT:-5432}" --username="$PGUSER" \
  --dbname="$PGDATABASE" --format=custom --file="$archive"
if [ "$prompt_password" ]; then
  set -- "$@" --password
fi
pg_dump "$@"
pg_restore --list "$archive" > "$folder/contents.txt"
(cd "$folder" && shasum -a 256 database.dump > SHA256SUMS)
trap - EXIT
printf 'Backup verified and saved in %s\n' "$folder"
