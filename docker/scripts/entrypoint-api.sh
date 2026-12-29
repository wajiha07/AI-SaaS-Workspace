#!/bin/sh
set -e

echo "[api] waiting for database…"
# Prisma migrate deploy is idempotent; retries briefly if Postgres is still booting.
i=0
until node -e "const {PrismaClient}=require('@prisma/client'); const p=new PrismaClient(); p.\$connect().then(()=>p.\$disconnect()).catch(e=>{console.error(e); process.exit(1)})" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -ge 30 ]; then
    echo "[api] database not ready"
    exit 1
  fi
  sleep 2
done

if [ "${SKIP_MIGRATE:-false}" != "true" ]; then
  echo "[api] running prisma migrate deploy…"
  npx prisma migrate deploy
fi

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[api] seeding database…"
  npx prisma db seed || echo "[api] seeding failed; starting without it"
fi

echo "[api] starting: $*"
exec "$@"
