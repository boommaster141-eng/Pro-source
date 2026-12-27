# Status

## Tested locally (real Postgres 17, GoTrue 2.200, PostgREST 18; storage emulated)
* `tests/db.test.mjs`: 18/18 passed (RLS, role escalation, workflows, ledger, concurrency, email reset, phone test OTP).
* `tests/e2e.mjs` (headless Chromium, software WebGL): last full run 27/29. The two failures (keyboard walking during a camera fly-to; mobile overflow on the property page) were patched afterwards; see the final report for the re-check. The full suite has not been re-run since those patches.

## Built, not tested end to end
Hosted Supabase (storage service, Realtime notifications, real email/SMS delivery), Vercel deployment, GPU/real-device 3D performance, Safari/Firefox, many admin/dashboard buttons not exercised by the suite (reject, suspend, refund, cancel, reply variants, staff-permission form, asset delete, several CSV exports). Most of the underlying database functions are covered by db tests.

## Not started / missing
* Real payments, real token issuance, investor-to-investor transfers (deliberately deferred).
* Automated KYC vendor, MFA, CAPTCHA, IP rate limiting.
* PDF statements (CSV download and browser print only).
* Photorealistic art: buildings, landmarks and furniture are simple procedural/low-poly geometry, not Burj Khalifa-grade visualisation.
* Editing existing buildings/floors/apartments/rooms in the UI (add and delete only; apartment availability is editable).
* Editing offer drafts, pagination, translations, accessibility audit, emails for notifications.
* Cloudflare configuration (documented only).

## Patched after the last full run
* Walking during a camera fly-to: re-checked, camera moved 1.2 m.
* Property page mobile overflow: re-checked, fixed (public pages clean at 390 and 820 px).
* Dashboard horizontal overflow at 390 and 820 px: patched, **not re-verified**.
* Selected 3D HUD buttons showed dark text on a dark background (visible in the screenshots): patched, not re-rendered.
* The day/night, 360 degree and kitchen-camera assertions that follow the walking check have not executed successfully.
