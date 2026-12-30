#!/bin/sh
set -e
cd /repo/packages/db
npx prisma migrate deploy
# Baseline (brand defaults, built-in profiles) and, while there is none, the first super admin from ADMIN_MOBILE.
npx tsx src/bootstrap.ts
# Separate opt-in: do not enable the development seed or modify OTP settings in Production.
if [ "$APP_ENV" = "production" ] && [ "$SEED_PRODUCTION_DEMO_ON_START" = "true" ]; then
  if ! npx tsx src/seed.ts --production-demo; then
    echo "Production demo import failed; transaction rolled back. API will still start." >&2
  fi
fi
if [ "$SEED_ON_START" = "true" ]; then
  if [ "$APP_ENV" = "production" ]; then
    echo "Refusing to seed test accounts in production" >&2
  else
    npx tsx src/seed.ts
  fi
fi
cd /repo/apps/api
exec node dist/main.js
