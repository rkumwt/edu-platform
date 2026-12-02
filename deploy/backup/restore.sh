#!/bin/sh
# Restore tool (inside the `restore` / `backup` containers).
#
#   restore.sh --verify [DB_DUMP] [STORAGE_TAR]
#       Restores the dump into a scratch database, checks it, drops it.
#       Touches nothing live. Runs automatically after every nightly backup.
#
#   restore.sh [DB_DUMP] [STORAGE_TAR|none]
#       REPLACES the live database (and uploaded files, unless "none").
#       Use ./scripts/prod.sh restore, which stops the apps first and asks you to confirm.
#
# DB_DUMP / STORAGE_TAR: "latest" (default), a file name, or a path such as
# backups/db/edu-20261202-210000.dump.
set -eu

mode=restore
if [ "${1:-}" = "--verify" ]; then
  mode=verify
  shift
fi

# Finds a backup file: "latest", an absolute path, backups/..., or a bare name.
resolve() {
  arg=$1 dir=$2 suffix=$3
  if [ "$arg" = "latest" ]; then
    ls -1t "$dir"/*"$suffix" 2>/dev/null | head -n 1
    return
  fi
  rel=${arg#./}
  rel=${rel#backups/}
  for candidate in "$arg" "/backups/$rel" "$dir/$rel"; do
    if [ -f "$candidate" ]; then
      echo "$candidate"
      return
    fi
  done
}

db_file=$(resolve "${1:-latest}" /backups/db .dump)
[ -n "$db_file" ] || { echo "restore: database backup not found: ${1:-latest}" >&2; exit 1; }

storage_arg=${2:-latest}
storage_file=""
if [ "$storage_arg" != "none" ]; then
  storage_file=$(resolve "$storage_arg" /backups/storage .tar.gz)
  [ -n "$storage_file" ] || { echo "restore: uploads backup not found: $storage_arg" >&2; exit 1; }
fi

load_dump() { # $1 database, $2 dump file
  dropdb --if-exists --force "$1"
  createdb "$1"
  pg_restore --no-owner --exit-on-error --single-transaction --dbname="$1" "$2"
}

if [ "$mode" = "verify" ]; then
  scratch="${PGDATABASE}_restore_check"
  echo "verify: restoring $db_file into scratch database $scratch"
  load_dump "$scratch" "$db_file"
  migrations=$(psql -d "$scratch" -tAc "select count(*) from _prisma_migrations where finished_at is not null")
  tables=$(psql -d "$scratch" -tAc "select count(*) from information_schema.tables where table_schema = 'public'")
  users=$(psql -d "$scratch" -tAc "select count(*) from users")
  dropdb --force "$scratch"
  if [ "$migrations" -lt 1 ] || [ "$tables" -lt 10 ]; then
    echo "verify: FAILED (migrations=$migrations tables=$tables)" >&2
    exit 1
  fi
  files="-"
  if [ -n "$storage_file" ]; then
    files=$(tar -tzf "$storage_file" | grep -vc '/$' || true)
  fi
  echo "verify: OK ($tables tables, $migrations migrations, $users users, $files uploaded files)"
  exit 0
fi

echo "restore: replacing database $PGDATABASE with $db_file"
load_dump "$PGDATABASE" "$db_file"
if [ -n "$storage_file" ]; then
  echo "restore: replacing uploaded files with $storage_file"
  find /storage -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  tar -xzf "$storage_file" -C /storage
  # The API runs as the image's "node" user (uid 1000).
  chown -R 1000:1000 /storage
fi
echo "restore: done"
