#!/bin/sh
# One backup run (inside the `backup` container):
#   /backups/db/<db>-<UTC stamp>.dump          pg_dump custom format (pg_restore-able)
#   /backups/storage/storage-<UTC stamp>.tar.gz  uploaded files (avatars, PDFs, imports)
# Then test-restores the dump into a scratch database (BACKUP_VERIFY=true) and
# deletes backups older than BACKUP_RETENTION_DAYS. Old backups are only pruned
# after a successful run, so a broken backup never eats the good ones.
set -eu

stamp=$(date -u +%Y%m%d-%H%M%S)
retention=${BACKUP_RETENTION_DAYS:-14}
mkdir -p /backups/db /backups/storage

db_file="/backups/db/${PGDATABASE}-${stamp}.dump"
pg_dump --format=custom --compress=6 --no-owner --file="${db_file}.partial"
pg_restore --list "${db_file}.partial" >/dev/null
mv "${db_file}.partial" "$db_file"
echo "backup: database -> $db_file ($(du -h "$db_file" | cut -f1))"

storage_file="/backups/storage/storage-${stamp}.tar.gz"
tar -czf "${storage_file}.partial" -C /storage .
mv "${storage_file}.partial" "$storage_file"
echo "backup: uploads  -> $storage_file ($(du -h "$storage_file" | cut -f1))"

if [ "${BACKUP_VERIFY:-true}" = "true" ]; then
  /bin/sh /scripts/restore.sh --verify "$db_file" "$storage_file"
fi

find /backups/db -name '*.dump' -mtime +"$retention" -print -exec rm -f {} \;
find /backups/storage -name '*.tar.gz' -mtime +"$retention" -print -exec rm -f {} \;
find /backups -name '*.partial' -mmin +120 -exec rm -f {} \;
echo "backup: done (keeping ${retention} days)"
