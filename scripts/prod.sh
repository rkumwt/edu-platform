#!/usr/bin/env bash
# Production helper for the Mac mini. Wraps `docker compose` with the right
# files and adds a few tasks. See docs/DEPLOYMENT.md.
#
#   ./scripts/prod.sh up -d --build        build + start (or update) everything
#   ./scripts/prod.sh ps | logs -f api     any other docker compose command
#   ./scripts/prod.sh tunnel-config        write deploy/cloudflared/config.yml
#   ./scripts/prod.sh invite-admin EMAIL   email + print a Super Admin invite link
#   ./scripts/prod.sh backup               run a backup now
#   ./scripts/prod.sh verify-backup [DB] [UPLOADS]   test-restore into a scratch DB
#   ./scripts/prod.sh restore [DB] [UPLOADS|none]    replace live data from a backup
set -euo pipefail
cd "$(dirname "$0")/.."

# PROD_ENV_FILE lets you point at another env file (e.g. a staging box).
ENV_FILE=${PROD_ENV_FILE:-.env.production}
export PROD_ENV_FILE=$ENV_FILE
if [[ ! -f $ENV_FILE ]]; then
  echo "Missing $ENV_FILE. Copy .env.production.example to $ENV_FILE and fill it in." >&2
  exit 1
fi

compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.prod.yml "$@"; }
env_value() { grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true; }

cmd=${1:-help}
case $cmd in
  tunnel-config)
    id=$(env_value TUNNEL_ID)
    domain=$(env_value DOMAIN)
    if [[ -z $id || -z $domain ]]; then
      echo "Set TUNNEL_ID and DOMAIN in $ENV_FILE first." >&2
      exit 1
    fi
    sed -e "s/__TUNNEL_ID__/$id/g" -e "s/__DOMAIN__/$domain/g" \
      deploy/cloudflared/config.yml.template >deploy/cloudflared/config.yml
    echo "Wrote deploy/cloudflared/config.yml for $domain, admin.$domain, api.$domain"
    if [[ ! -f deploy/cloudflared/$id.json ]]; then
      echo "Warning: deploy/cloudflared/$id.json is missing (copy it from ~/.cloudflared/)." >&2
    fi
    ;;
  invite-admin)
    [[ -n ${2:-} ]] || { echo "Usage: $0 invite-admin you@example.com" >&2; exit 1; }
    compose exec api node dist/cli.js admin:invite-super "$2"
    ;;
  backup)
    compose exec backup /bin/sh /scripts/backup.sh
    ;;
  verify-backup)
    shift
    compose run --rm restore --verify "${1:-latest}" "${2:-latest}"
    ;;
  restore)
    shift
    db=${1:-latest}
    uploads=${2:-latest}
    echo "This REPLACES the live database (and uploads unless 'none') with: db=$db uploads=$uploads"
    echo "The site is offline while it runs. Take a fresh backup first if unsure: $0 backup"
    read -r -p "Type RESTORE to continue: " answer
    [[ $answer == RESTORE ]] || { echo "Cancelled."; exit 1; }
    compose stop cloudflared web admin api backup
    compose run --rm restore "$db" "$uploads"
    compose up -d
    ;;
  help | -h | --help)
    sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *)
    compose "$@"
    ;;
esac
