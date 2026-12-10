#!/bin/sh
set -u

attempts=0
if ls prisma/migrations/*/migration.sql >/dev/null 2>&1; then
  echo "Applying Prisma migrations"
  until npx prisma migrate deploy; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 30 ]; then
      echo "Database migration failed after ${attempts} attempts"
      exit 1
    fi
    echo "Database not ready, retrying (${attempts}/30)..."
    sleep 3
  done
else
  echo "No migration history found; synchronizing schema"
  until npx prisma db push --skip-generate; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 30 ]; then
      echo "Database schema sync failed after ${attempts} attempts"
      exit 1
    fi
    echo "Database not ready, retrying (${attempts}/30)..."
    sleep 3
  done
fi

if [ "${SEED_ON_START:-false}" = "true" ]; then
  node dist/seed.js
fi

exec node dist/index.js
