#!/usr/bin/env bash
# LOCAL TEST ONLY. Fresh Postgres 17 + real GoTrue + real PostgREST + gateway/storage emulator.
# Needs: STACK_DIR containing the `auth` binary with its migrations/ folder and `postgrest`,
# and `pg` installed in $STACK_DIR/node_modules. Linux, run as a sudo-capable user.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."
STACK_DIR="${STACK_DIR:-/tmp/stack}"
export JWT_SECRET="${JWT_SECRET:-local-test-secret-local-test-secret-0123}"
pkill -f "$STACK_DIR/auth" || true; pkill -f "$STACK_DIR/postgrest" || true; pkill -f gateway.mjs || true; pkill -f smtp-sink.mjs || true
sudo pg_ctlcluster 17 main start || true; sleep 2
sudo -u postgres psql -qc "drop database if exists app with (force)"
for r in anon authenticated service_role authenticator supabase_auth_admin postgres_placeholder; do sudo -u postgres psql -qc "drop role if exists $r"; done
sudo -u postgres psql -qc "create database app"
run() { sudo -u postgres psql -q -v ON_ERROR_STOP=1 -d app < "$1"; }
run "$HERE/bootstrap.sql"

export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:local@127.0.0.1:5432/app?sslmode=disable" GOTRUE_DB_NAMESPACE=auth \
  GOTRUE_DB_MIGRATIONS_PATH="$STACK_DIR/migrations" GOTRUE_JWT_SECRET="$JWT_SECRET" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated \
  GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
  GOTRUE_SITE_URL=http://localhost:3000 GOTRUE_URI_ALLOW_LIST="http://localhost:3000/**" API_EXTERNAL_URL=http://localhost:54321/auth/v1 \
  GOTRUE_API_HOST=127.0.0.1 PORT=9999 \
  GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2525 GOTRUE_SMTP_ADMIN_EMAIL=noreply@example.test GOTRUE_SMTP_MAX_FREQUENCY=1s \
  GOTRUE_MAILER_AUTOCONFIRM=false GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 \
  GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify GOTRUE_MAILER_URLPATHS_RECOVERY=/auth/v1/verify \
  GOTRUE_EXTERNAL_PHONE_ENABLED=true GOTRUE_SMS_AUTOCONFIRM=false GOTRUE_SMS_PROVIDER=twilio \
  GOTRUE_SMS_TWILIO_ACCOUNT_SID=local GOTRUE_SMS_TWILIO_AUTH_TOKEN=local GOTRUE_SMS_TWILIO_MESSAGE_SERVICE_SID=local \
  GOTRUE_SMS_TEST_OTP="15555550100:123456"
"$STACK_DIR/auth" migrate >"$STACK_DIR/auth-migrate.log" 2>&1
run "$HERE/post-auth.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do run "$f"; echo "applied $(basename "$f")"; done

setsid nohup node "$HERE/smtp-sink.mjs" >"$STACK_DIR/smtp.log" 2>&1 </dev/null &
setsid nohup "$STACK_DIR/auth" serve >"$STACK_DIR/auth.log" 2>&1 </dev/null &
PGRST_DB_URI="postgres://authenticator:local@127.0.0.1:5432/app" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
  PGRST_JWT_SECRET="$JWT_SECRET" PGRST_SERVER_PORT=3001 setsid nohup "$STACK_DIR/postgrest" >"$STACK_DIR/postgrest.log" 2>&1 </dev/null &
rm -rf "$STACK_DIR/files"
cp "$HERE/gateway.mjs" "$STACK_DIR/gateway.mjs"   # resolves `pg` from STACK_DIR
(cd "$STACK_DIR" && setsid nohup node gateway.mjs >"$STACK_DIR/gateway.log" 2>&1 </dev/null &)
sleep 3
curl -sf http://127.0.0.1:54321/auth/v1/health && echo && curl -sf "http://127.0.0.1:54321/rest/v1/destinations?select=slug" && echo
ANON=$(node -e 'const c=require("crypto"),b=o=>Buffer.from(JSON.stringify(o)).toString("base64url");const d=b({alg:"HS256",typ:"JWT"})+"."+b({role:"anon",iss:"local",exp:2000000000});console.log(d+"."+c.createHmac("sha256",process.env.JWT_SECRET).update(d).digest("base64url"))')
printf 'NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321\nNEXT_PUBLIC_SUPABASE_ANON_KEY=%s\n' "$ANON" > "$STACK_DIR/env.local"
