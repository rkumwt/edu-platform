#!/bin/sh
# Runs backup.sh once a day at BACKUP_TIME_UTC (HH:MM in UTC; 21:00 UTC = 02:30 IST).
set -eu
: "${BACKUP_TIME_UTC:=21:00}"
trap 'echo "backup scheduler: stopping"; exit 0' TERM INT

echo "backup scheduler: daily at ${BACKUP_TIME_UTC} UTC, keeping ${BACKUP_RETENTION_DAYS:-14} days"
while true; do
  now=$(date -u +%s)
  target=$(date -u -d "$(date -u +%Y-%m-%d) ${BACKUP_TIME_UTC}:00" +%s)
  [ "$target" -le "$now" ] && target=$((target + 86400))
  echo "backup scheduler: next run $(date -u -d "@$target" '+%Y-%m-%d %H:%M') UTC"
  # Background sleep + wait so `docker stop` (SIGTERM) is handled immediately.
  sleep $((target - now)) &
  wait $!
  if /bin/sh /scripts/backup.sh; then
    echo "backup scheduler: run finished"
  else
    echo "backup scheduler: run FAILED, see the lines above" >&2
  fi
done
