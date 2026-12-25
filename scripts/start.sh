#!/usr/bin/env bash
# One command to run OpsPilot locally and open it in the browser.
#
#   start          start everything and open the browser
#   start stop     stop everything (data is kept)
#   start status   show each service
#   start logs     follow logs        (start logs api = one service)
#   start build    rebuild images after changing code, then start
#   start fresh    wipe the local demo database and re-seed it, then start
set -euo pipefail

cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.."

say() { printf '\033[1m▸ %s\033[0m\n' "$*"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

env_value() { sed -n "s/^$1=//p" .env | tail -1; }
port_busy() { ss -ltnH "sport = :$1" | grep -q .; }

# Keeps the port of a service that is already running; otherwise takes the
# preferred port, or the next free one if another project is using it.
choose_port() {
  local var=$1 service=$2 inner=$3 port current
  current=$(docker compose port "$service" "$inner" 2>/dev/null | head -1 | sed 's/.*://') || true
  if [[ -n $current && $current != 0 ]]; then
    export "$var=$current"
    return
  fi
  port=$(env_value "$var")
  port=${port:-$4}
  while port_busy "$port"; do port=$((port + 1)); done
  export "$var=$port"
}

preflight() {
  docker info >/dev/null 2>&1 || die "Docker is not running. Try: sudo systemctl start docker"
  if [[ ! -f .env ]]; then
    cp .env.example .env
    say "Created .env from .env.example"
  fi
  choose_port WEB_HOST_PORT web 3000 3000
  choose_port API_HOST_PORT api 4000 4000
  choose_port WORKER_HOST_PORT worker 4100 4100
  choose_port AI_SERVICE_HOST_PORT ai-service 8000 8000
  choose_port POSTGRES_HOST_PORT postgres 5432 5432
  choose_port REDIS_HOST_PORT redis 6379 6379
  choose_port QDRANT_HOST_PORT qdrant 6333 6333
}

up() {
  local url
  url="http://localhost:$WEB_HOST_PORT"
  export CORS_ORIGINS=$url
  say "Starting OpsPilot (the first run builds images and takes several minutes)"
  docker compose up -d "$@"

  say "Waiting for it to be ready"
  for _ in $(seq 1 90); do
    if curl -fs -o /dev/null --max-time 3 "$url/api/status"; then
      cat <<TEXT

  OpsPilot   $url
  Sign in    ada@acme.test / demo-password-1234
  Stop       start stop

TEXT
      [[ -n ${NO_BROWSER:-} ]] || xdg-open "$url" >/dev/null 2>&1 &
      return 0
    fi
    sleep 2
  done
  docker compose ps -a
  die "Not ready after 3 minutes. Look at: start logs"
}

case "${1:-up}" in
  up) preflight; up ;;
  build)
    preflight
    # One image at a time: compiling them all at once can freeze a laptop.
    for service in migrate api worker ai-service web; do
      say "Building $service"
      docker compose build --quiet "$service"
    done
    # Again, because a port may have been taken while the images were building.
    preflight
    up
    ;;
  stop) docker compose stop ;;
  status) docker compose ps -a ;;
  logs) shift; docker compose logs -f --tail 100 "$@" ;;
  fresh)
    read -rp "This deletes your local OpsPilot incidents, runs and audit log. Type yes: " answer
    [[ $answer == yes ]] || die "Cancelled, nothing was deleted"
    docker compose down
    # Redis goes too: it remembers finished ingestion jobs by id, which would
    # stop the freshly seeded documents from being indexed. Loki holds logs for
    # the old incident time.
    docker volume rm -f opspilot_postgres-data opspilot_redis-data opspilot_loki-data >/dev/null
    preflight
    up
    ;;
  *) sed -n '2,9s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"; exit 1 ;;
esac
