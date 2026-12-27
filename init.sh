#!/bin/bash
# Installs what's missing, starts the database, then runs every check at once.
# ./init.sh live also tests against the real Sarvam: about 6 minutes and Rs 6 of credit.
set -euo pipefail
cd "$(dirname "$0")"

if ! docker info >/dev/null 2>&1 && [ -z "${TEST_DATABASE_URL:-}" ]; then
  echo "Docker isn't running. Start it, or set TEST_DATABASE_URL to a Postgres database ending in _test."
  exit 1
fi

[ -f .env ] || echo "Note: no .env file. Copy .env.example to .env to use voice and scanning."
[ -n "${TEST_DATABASE_URL:-}" ] || docker compose up -d --wait db >/dev/null 2>&1
uv sync --quiet
[ web/node_modules/.package-lock.json -nt web/package-lock.json ] || npm --prefix web ci --silent --no-audit --no-fund
# Not when it's there already: replacing the packages breaks an Expo server that's running
[ -d app/node_modules ] || npm --prefix app ci --silent --no-audit --no-fund

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT

names=("server tests" "lint" "format" "app tests" "app types" "shared tests" "web build")
commands=(
  "uv run pytest -q --ignore tests/live"
  "uv run ruff check ."
  "uv run ruff format --check ."
  "npm --prefix app test"
  "npm --prefix app run typecheck"
  "node --test shared/*.test.ts"
  "npm --prefix web run build"
)

if [ "${1:-}" = live ]; then
  # Its own database, because every test empties the tables
  live_db="${TEST_DATABASE_URL:-postgresql://paisay:paisay@localhost:5433/paisay_test}"
  names+=("live Sarvam tests")
  commands+=("env TEST_DATABASE_URL=${live_db%_test}_live_test uv run pytest -q -s tests/live")
fi

pids=()
for i in "${!commands[@]}"; do
  ${commands[$i]} >"$logs/$i" 2>&1 &
  pids+=($!)
done

failed=0
for i in "${!pids[@]}"; do
  if wait "${pids[$i]}"; then
    echo "ok      ${names[$i]}"
    # The live score, and any sentence that went wrong
    [ "${names[$i]}" != "live Sarvam tests" ] || sed -n '/^Half within/,/^Understood/p' "$logs/$i"
  else
    echo "FAILED  ${names[$i]}: ${commands[$i]}"
    tail -40 "$logs/$i"
    failed=1
  fi
done
exit $failed
