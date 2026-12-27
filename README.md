# Estate Platform (placeholder name)

Next.js 15 + TypeScript + Tailwind + React Three Fiber + Supabase. Sandbox payments only. No blockchain. Units are not legal title.

## Setup (hosted Supabase + local app)
1. Create a Supabase project. Note the **Project URL** and **anon public key** (Project Settings → API).
2. Apply `supabase/migrations/0001…0004` in order (SQL editor, or `supabase link` then `supabase db push`). Do **not** run anything from `tests/`.
3. Authentication → URL Configuration: Site URL = your app URL; add `<app URL>/auth/callback` (with `?next=/reset-password` allowed, e.g. `<app URL>/**`) to Redirect URLs.
4. Authentication → Providers → Email: keep "Confirm email" on. Configure custom SMTP before real users.
5. Phone OTP: Providers → Phone, add Twilio (or another supported SMS vendor) credentials. They live in Supabase only.
6. `cp .env.example .env.local`, fill the values, `npm install`, `npm run dev`.
7. Create the first super admin: register normally, verify, then run once in the SQL editor:
   `update public.users set role_key='super_admin', status='approved' where email='you@example.com';`
8. Admin → Staff & permissions to grant staff access.

## Deploying (not done; your decision)
Vercel: import the repo, set the `NEXT_PUBLIC_*` variables, set `NEXT_PUBLIC_SITE_URL` to the public URL, deploy.
Cloudflare: point DNS at Vercel, SSL mode Full (strict), enable WAF managed rules and rate limiting on auth/enquiry paths. Follow Vercel's guidance if proxying through Cloudflare.

## Tests (Linux, local stack without Docker)
Needs PostgreSQL 17, sudo, and `STACK_DIR` (default `/tmp/stack`) containing the GoTrue release (`auth` + `migrations/`), the PostgREST binary and `npm i pg`.
```
bash tests/local-stack/start.sh
npm run test:db                       # API + negative RLS tests
cp /tmp/stack/env.local .env.local && echo NEXT_PUBLIC_SITE_URL=http://localhost:3000 >> .env.local
npm run build && npm start &
bash tests/local-stack/start.sh && npx playwright install chromium && npm run test:e2e
```
Auth and data APIs are the real GoTrue and PostgREST. **Storage is a small local emulator** that enforces the migration's RLS policies; retest uploads and signed URLs on hosted Supabase. Realtime is not run locally.

## Before real money or public launch
Legal review of the structure, offers and the draft Privacy/Terms/Risk pages; securities and payment authorisation; a payment provider; KYC vendor; MFA for admins; security review; rate limiting and CAPTCHA.

See `docs/ARCHITECTURE.md`, `docs/STATUS.md` and `public/assets/LICENSES.md`.

## Cloudflare Workers
The app builds for Cloudflare Workers with `@opennextjs/cloudflare` (worker name `pro-source`, see `wrangler.jsonc`).

| Setting (Workers Builds) | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | the folder that holds `package.json` |

`npm run preview` runs the production Worker locally. Without Supabase variables the public pages load and show empty states.
When connecting Supabase, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as **build** variables (they are compiled into the app) and as Worker runtime variables, then redeploy. Never add the service-role key.
